import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { openai } from '@ai-sdk/openai'
import { streamText } from 'ai'
import { SYSTEM_PROMPTS, formatChapterPrompt } from '@/lib/ai/prompts'
import { LedgerData } from '@/types/database'

interface RouteParams {
  params: Promise<{ id: string; index: string }>
}

export async function POST(request: Request, { params }: RouteParams) {
  const { id: projectId, index } = await params
  const chapterIndex = parseInt(index)
  
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    
    // Get project and verify ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single()

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    // Check user's token usage
    const { data: profile } = await supabase
      .from('profiles')
      .select('monthly_tokens_used, monthly_tokens_limit, subscription_tier')
      .eq('id', user.id)
      .single()

    if (profile && profile.monthly_tokens_used >= profile.monthly_tokens_limit) {
      return NextResponse.json(
        { error: 'Monthly token limit exceeded. Please upgrade your plan.' },
        { status: 429 }
      )
    }

    // Get outline for this chapter
    const { data: outline, error: outlineError } = await supabase
      .from('outlines')
      .select('*')
      .eq('project_id', projectId)
      .eq('chapter_index', chapterIndex)
      .single()

    if (outlineError || !outline) {
      return NextResponse.json({ error: 'Chapter outline not found' }, { status: 404 })
    }

    // Get ledger
    const { data: ledgerData, error: ledgerError } = await supabase
      .from('ledgers')
      .select('*')
      .eq('project_id', projectId)
      .single()

    if (ledgerError || !ledgerData) {
      return NextResponse.json({ error: 'Project ledger not found' }, { status: 404 })
    }

    const ledger = ledgerData.data as LedgerData

    // Get previous chapter recaps (last 2-3 chapters)
    const previousRecaps: string[] = []
    for (let i = Math.max(1, chapterIndex - 3); i < chapterIndex; i++) {
      if (ledger.recaps[i.toString()]) {
        previousRecaps.push(`Chapter ${i}: ${ledger.recaps[i.toString()]}`)
      }
    }

    // Build user notes from request
    const userNotes = [
      body.goal ? `Chapter Goal: ${body.goal}` : '',
      body.includePoints?.length > 0 ? `Include: ${body.includePoints.join(', ')}` : '',
      body.avoidPoints?.length > 0 ? `Avoid: ${body.avoidPoints.join(', ')}` : ''
    ].filter(Boolean).join('\n')

    // Generate chapter content
    const prompt = formatChapterPrompt({
      ledger,
      chapterOutline: {
        number: chapterIndex,
        title: outline.title,
        bullets: outline.bullets as string[]
      },
      userNotes: userNotes || undefined,
      previousRecaps: previousRecaps.length > 0 ? previousRecaps : undefined,
      detailLevel: body.detailLevel || 'normal'
    })

    const result = await streamText({
      model: openai('gpt-4o'),
      system: SYSTEM_PROMPTS.ghostwriter,
      prompt,
      temperature: 0.7,
      maxTokens: body.detailLevel === 'deep' ? 4000 : body.detailLevel === 'brief' ? 2000 : 3000,
    })

    // Log AI event (we'll update token count later)
    const { data: aiEvent } = await supabase
      .from('ai_events')
      .insert({
        project_id: projectId,
        user_id: user.id,
        event_type: 'chapter_generate',
        tokens_used: 0, // Will update when generation completes
        model: 'gpt-4o',
        payload: { 
          chapter_index: chapterIndex,
          detail_level: body.detailLevel 
        }
      })
      .select()
      .single()

    // Return the streaming response
    const response = result.toTextStreamResponse()
    
    // Track token usage after stream completes
    result.usage.then(async (usage) => {
      const tokensUsed = usage.totalTokens
      
      // Update user's token usage
      await supabase
        .from('profiles')
        .update({ 
          monthly_tokens_used: (profile?.monthly_tokens_used || 0) + tokensUsed 
        })
        .eq('id', user.id)

      // Update AI event with actual token count
      if (aiEvent) {
        await supabase
          .from('ai_events')
          .update({ 
            tokens_used: tokensUsed,
            cost_cents: Math.ceil(tokensUsed * 0.003)
          })
          .eq('id', aiEvent.id)
      }
    })

    return response
  } catch (error) {
    console.error('Chapter generation error:', error)
    
    // Log error event
    await supabase
      .from('ai_events')
      .insert({
        project_id: projectId,
        user_id: user.id,
        event_type: 'chapter_generate',
        tokens_used: 0,
        model: 'gpt-4o',
        error: error instanceof Error ? error.message : 'Unknown error'
      })

    return NextResponse.json(
      { error: 'Failed to generate chapter' },
      { status: 500 }
    )
  }
}