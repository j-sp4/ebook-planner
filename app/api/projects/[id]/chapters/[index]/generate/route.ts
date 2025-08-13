import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { createOpenAI } from '@ai-sdk/openai'
import { streamText } from 'ai'
import { SYSTEM_PROMPTS, formatChapterPrompt } from '@/lib/ai/prompts'
import { LedgerData } from '@/types/database'

const openai = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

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
    console.log('Generate chapter request body:', body)
    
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
      console.error('Outline error:', outlineError)
      return NextResponse.json({ error: 'Chapter outline not found' }, { status: 404 })
    }
    
    console.log('Outline data:', outline)
    console.log('Outline bullets:', outline.bullets, 'Type:', typeof outline.bullets)

    // Get ledger
    const { data: ledgerData, error: ledgerError } = await supabase
      .from('ledgers')
      .select('*')
      .eq('project_id', projectId)
      .single()

    if (ledgerError || !ledgerData) {
      return NextResponse.json({ error: 'Project ledger not found' }, { status: 404 })
    }

    // Ensure the ledger data has all required properties
    const rawLedger = ledgerData.data as any
    const ledger: LedgerData = {
      book_brief: rawLedger?.book_brief || '',
      voice_style: Array.isArray(rawLedger?.voice_style) ? rawLedger.voice_style : [],
      must_haves: Array.isArray(rawLedger?.must_haves) ? rawLedger.must_haves : [],
      must_nots: Array.isArray(rawLedger?.must_nots) ? rawLedger.must_nots : [],
      outline: Array.isArray(rawLedger?.outline) ? rawLedger.outline : [],
      entities: rawLedger?.entities || { characters: [], concepts: [] },
      facts: Array.isArray(rawLedger?.facts) ? rawLedger.facts : [],
      glossary: rawLedger?.glossary || {},
      recaps: rawLedger?.recaps || {}
    }

    // Get previous chapter recaps (last 2-3 chapters)
    const previousRecaps: string[] = []
    for (let i = Math.max(1, chapterIndex - 3); i < chapterIndex; i++) {
      if (ledger.recaps && ledger.recaps[i.toString()]) {
        previousRecaps.push(`Chapter ${i}: ${ledger.recaps[i.toString()]}`)
      }
    }

    // Build user notes from request
    const includePoints = Array.isArray(body.includePoints) ? body.includePoints : []
    const avoidPoints = Array.isArray(body.avoidPoints) ? body.avoidPoints : []
    
    const userNotes = [
      body.goal ? `Chapter Goal: ${body.goal}` : '',
      includePoints.length > 0 ? `Include: ${includePoints.join(', ')}` : '',
      avoidPoints.length > 0 ? `Avoid: ${avoidPoints.join(', ')}` : ''
    ].filter(Boolean).join('\n')

    // Ensure bullets is an array and handle JSON strings
    let bullets: string[] = []
    if (Array.isArray(outline.bullets)) {
      bullets = outline.bullets
    } else if (typeof outline.bullets === 'string') {
      try {
        bullets = JSON.parse(outline.bullets)
      } catch (e) {
        bullets = []
      }
    }

    // Generate chapter content
    const prompt = formatChapterPrompt({
      ledger,
      chapterOutline: {
        number: chapterIndex,
        title: outline.title,
        bullets: bullets as string[]
      },
      userNotes: userNotes || undefined,
      previousRecaps: previousRecaps.length > 0 ? previousRecaps : undefined,
      detailLevel: body.detailLevel || 'normal'
    })

    const result = await streamText({
      model: openai('gpt-5'),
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
        model: 'gpt-5',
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
    console.error('Error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      projectId,
      chapterIndex,
      hasApiKey: !!process.env.OPENAI_API_KEY,
      apiKeyPrefix: process.env.OPENAI_API_KEY?.substring(0, 10)
    })
    
    // Log error event
    await supabase
      .from('ai_events')
      .insert({
        project_id: projectId,
        user_id: user.id,
        event_type: 'chapter_generate',
        tokens_used: 0,
        model: 'gpt-5',
        error: error instanceof Error ? error.message : 'Unknown error'
      })

    const errorMessage = error instanceof Error ? error.message : 'Failed to generate chapter'
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    )
  }
}