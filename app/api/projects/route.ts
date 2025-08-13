import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: projects, error } = await supabase
    .from('projects')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ projects })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    
    // Validate required fields
    const requiredFields = ['title', 'book_type', 'brief', 'audience', 'goals']
    for (const field of requiredFields) {
      if (!body[field]) {
        return NextResponse.json(
          { error: `Missing required field: ${field}` },
          { status: 400 }
        )
      }
    }

    // Create project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .insert({
        user_id: user.id,
        ...body,
      })
      .select()
      .single()

    if (projectError) {
      return NextResponse.json({ error: projectError.message }, { status: 500 })
    }

    // Create initial ledger
    const { error: ledgerError } = await supabase
      .from('ledgers')
      .insert({
        project_id: project.id,
        data: {
          book_brief: body.brief,
          voice_style: body.voice_style || [],
          must_haves: body.constraints?.must_haves || [],
          must_nots: body.constraints?.must_nots || [],
          outline: [],
          entities: { characters: [], concepts: [] },
          facts: [],
          glossary: {},
          recaps: {},
        },
      })

    if (ledgerError) {
      // Rollback project creation
      await supabase.from('projects').delete().eq('id', project.id)
      return NextResponse.json({ error: ledgerError.message }, { status: 500 })
    }

    return NextResponse.json({ project })
  } catch (error) {
    return NextResponse.json(
      { error: 'Invalid request body' },
      { status: 400 }
    )
  }
}