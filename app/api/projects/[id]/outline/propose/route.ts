import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { createOpenAI } from '@ai-sdk/openai'
import { generateObject } from 'ai'
import { z } from 'zod'
import { SYSTEM_PROMPTS, formatOutlinePrompt } from '@/lib/ai/prompts'

const openai = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

interface RouteParams {
  params: Promise<{ id: string }>
}

const outlineSchema = z.object({
  chapters: z.array(z.object({
    number: z.number(),
    title: z.string(),
    bullets: z.array(z.string()).min(3).max(5)
  }))
})

export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    // Get project details
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('id', id)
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

    // Generate outline using AI
    const prompt = formatOutlinePrompt({
      brief: project.brief,
      audience: project.audience,
      goals: project.goals,
      bookType: project.book_type,
      targetChapters: project.target_chapters,
      voiceStyle: project.voice_style as string[],
      constraints: project.constraints as any
    })

    const { object, usage } = await generateObject({
      model: openai('gpt-4o'),
      system: SYSTEM_PROMPTS.outliner,
      prompt,
      schema: outlineSchema,
      temperature: 0.7,
      maxTokens: 2000,
    })

    // Update token usage
    const tokensUsed = usage.totalTokens
    await supabase
      .from('profiles')
      .update({ 
        monthly_tokens_used: (profile?.monthly_tokens_used || 0) + tokensUsed 
      })
      .eq('id', user.id)

    // Log AI event
    await supabase
      .from('ai_events')
      .insert({
        project_id: id,
        user_id: user.id,
        event_type: 'outline_generate',
        tokens_used: tokensUsed,
        model: 'gpt-4o',
        cost_cents: Math.ceil(tokensUsed * 0.003), // Rough estimate
        payload: { prompt_length: prompt.length }
      })

    return NextResponse.json({ 
      outline: object.chapters,
      tokensUsed 
    })
  } catch (error) {
    console.error('Outline generation error:', error)
    
    // Log error event
    await supabase
      .from('ai_events')
      .insert({
        project_id: id,
        user_id: user.id,
        event_type: 'outline_generate',
        tokens_used: 0,
        model: 'gpt-4o',
        error: error instanceof Error ? error.message : 'Unknown error'
      })

    return NextResponse.json(
      { error: 'Failed to generate outline' },
      { status: 500 }
    )
  }
}