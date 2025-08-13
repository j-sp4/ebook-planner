import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: outline, error } = await supabase
    .from('outlines')
    .select('*')
    .eq('project_id', id)
    .order('chapter_index', { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Verify user owns the project
  const { data: project } = await supabase
    .from('projects')
    .select('id')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  return NextResponse.json({ outline })
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    
    // Verify user owns the project
    const { data: project } = await supabase
      .from('projects')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    // Delete existing outline
    await supabase
      .from('outlines')
      .delete()
      .eq('project_id', id)

    // Insert new outline
    if (body.chapters && body.chapters.length > 0) {
      const { error } = await supabase
        .from('outlines')
        .insert(
          body.chapters.map((chapter: any) => ({
            project_id: id,
            chapter_index: chapter.chapter_index,
            title: chapter.title,
            bullets: chapter.bullets,
            locked: chapter.locked || false
          }))
        )

      if (error) throw error
    }

    // Update project status if needed
    if (body.updateStatus) {
      await supabase
        .from('projects')
        .update({ status: body.status })
        .eq('id', id)
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Update outline error:', error)
    return NextResponse.json(
      { error: 'Failed to update outline' },
      { status: 500 }
    )
  }
}