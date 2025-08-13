import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { createOpenAI } from '@ai-sdk/openai'
import { generateObject } from 'ai'
import { z } from 'zod'
import { SYSTEM_PROMPTS, formatRecapPrompt } from '@/lib/ai/prompts'
import { LedgerData } from '@/types/database'

const openai = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

interface RouteParams {
  params: Promise<{ id: string; index: string }>
}

const recapSchema = z.object({
  recap: z.string(),
  new_facts: z.array(z.string()),
  entity_updates: z.array(z.object({
    id: z.string(),
    updates: z.string()
  })),
  new_glossary: z.record(z.string())
})

export async function POST(request: Request, { params }: RouteParams) {
  const { id: projectId, index } = await params
  const chapterIndex = parseInt(index)
  
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    // Get chapter content
    const { data: chapter, error: chapterError } = await supabase
      .from('chapters')
      .select('*')
      .eq('project_id', projectId)
      .eq('chapter_index', chapterIndex)
      .order('version', { ascending: false })
      .limit(1)
      .single()

    if (chapterError || !chapter || !chapter.content) {
      return NextResponse.json({ error: 'Chapter not found or has no content' }, { status: 404 })
    }

    // Verify user owns the project
    const { data: project } = await supabase
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single()

    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    // Check token usage
    const { data: profile } = await supabase
      .from('profiles')
      .select('monthly_tokens_used, monthly_tokens_limit')
      .eq('id', user.id)
      .single()

    if (profile && profile.monthly_tokens_used >= profile.monthly_tokens_limit) {
      return NextResponse.json(
        { error: 'Monthly token limit exceeded. Please upgrade your plan.' },
        { status: 429 }
      )
    }

    // Generate recap
    const prompt = formatRecapPrompt({
      chapterContent: chapter.content,
      chapterTitle: chapter.title,
      chapterNumber: chapterIndex
    })

    const { object, usage } = await generateObject({
      model: openai('gpt-4o-mini'), // Use smaller model for recaps
      system: SYSTEM_PROMPTS.recapper,
      prompt,
      schema: recapSchema,
      temperature: 0.3, // Lower temperature for more consistent summaries
      maxTokens: 1000,
    })

    // Update token usage
    const tokensUsed = usage.totalTokens
    await supabase
      .from('profiles')
      .update({ 
        monthly_tokens_used: (profile?.monthly_tokens_used || 0) + tokensUsed 
      })
      .eq('id', user.id)

    // Get current ledger
    const { data: ledgerData, error: ledgerError } = await supabase
      .from('ledgers')
      .select('*')
      .eq('project_id', projectId)
      .single()

    if (ledgerError || !ledgerData) {
      return NextResponse.json({ error: 'Project ledger not found' }, { status: 404 })
    }

    const currentLedger = ledgerData.data as LedgerData

    // Update ledger with recap and new information
    const updatedLedger: LedgerData = {
      ...currentLedger,
      recaps: {
        ...currentLedger.recaps,
        [chapterIndex.toString()]: object.recap
      },
      facts: [...currentLedger.facts, ...object.new_facts],
      glossary: {
        ...currentLedger.glossary,
        ...object.new_glossary
      }
    }

    // Apply entity updates
    if (object.entity_updates.length > 0) {
      // This is simplified - in a real app you'd merge entity updates more carefully
      console.log('Entity updates to apply:', object.entity_updates)
    }

    // Update ledger in database
    const { error: updateError } = await supabase
      .from('ledgers')
      .update({ 
        data: updatedLedger,
        token_count: JSON.stringify(updatedLedger).length // Rough estimate
      })
      .eq('project_id', projectId)

    if (updateError) throw updateError

    // Update chapter status and recap
    await supabase
      .from('chapters')
      .update({ 
        status: 'recapped',
        recap: object.recap,
        continuity_notes: object.new_facts
      })
      .eq('id', chapter.id)

    // Log AI event
    await supabase
      .from('ai_events')
      .insert({
        project_id: projectId,
        user_id: user.id,
        event_type: 'recap_generate',
        tokens_used: tokensUsed,
        model: 'gpt-4o-mini',
        cost_cents: Math.ceil(tokensUsed * 0.0015), // Cheaper model
        payload: { chapter_index: chapterIndex }
      })

    return NextResponse.json({ 
      recap: object.recap,
      factsAdded: object.new_facts.length,
      glossaryAdded: Object.keys(object.new_glossary).length,
      tokensUsed 
    })
  } catch (error) {
    console.error('Recap generation error:', error)
    
    // Log error event
    await supabase
      .from('ai_events')
      .insert({
        project_id: projectId,
        user_id: user.id,
        event_type: 'recap_generate',
        tokens_used: 0,
        model: 'gpt-4o-mini',
        error: error instanceof Error ? error.message : 'Unknown error'
      })

    return NextResponse.json(
      { error: 'Failed to generate recap' },
      { status: 500 }
    )
  }
}