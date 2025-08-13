import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from 'docx'
import { saveAs } from 'file-saver'

interface RouteParams {
  params: Promise<{ id: string }>
}

interface ExportRequest {
  format: 'markdown' | 'docx'
  metadata: {
    author: string
    description: string
    publisher: string
    copyright: string
  }
  includeWatermark: boolean
}

export async function POST(request: Request, { params }: RouteParams) {
  const { id: projectId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body: ExportRequest = await request.json()

    // Get project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single()

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    // Get chapters
    const { data: chapters, error: chaptersError } = await supabase
      .from('chapters')
      .select('*')
      .eq('project_id', projectId)
      .order('chapter_index', { ascending: true })

    if (chaptersError || !chapters || chapters.length === 0) {
      return NextResponse.json({ error: 'No chapters found' }, { status: 404 })
    }

    // Get latest version of each chapter with content
    const latestChapters = chapters
      .reduce((acc, chapter) => {
        if (!chapter.content) return acc
        const existing = acc.find(ch => ch.chapter_index === chapter.chapter_index)
        if (!existing || chapter.version > existing.version) {
          return [...acc.filter(ch => ch.chapter_index !== chapter.chapter_index), chapter]
        }
        return acc
      }, [] as typeof chapters)
      .sort((a, b) => a.chapter_index - b.chapter_index)

    if (latestChapters.length === 0) {
      return NextResponse.json({ error: 'No completed chapters to export' }, { status: 400 })
    }

    // Log export event
    await supabase
      .from('ai_events')
      .insert({
        project_id: projectId,
        user_id: user.id,
        event_type: 'export',
        tokens_used: 0,
        model: 'none',
        payload: { format: body.format, chapters: latestChapters.length }
      })

    // Generate content based on format
    if (body.format === 'markdown') {
      const markdown = generateMarkdown(project, latestChapters, body.metadata, body.includeWatermark)
      
      return new NextResponse(markdown, {
        headers: {
          'Content-Type': 'text/markdown',
          'Content-Disposition': `attachment; filename="${project.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md"`
        }
      })
    } else {
      const docxBuffer = await generateDocx(project, latestChapters, body.metadata, body.includeWatermark)
      
      return new NextResponse(docxBuffer, {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="${project.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.docx"`
        }
      })
    }
  } catch (error) {
    console.error('Export error:', error)
    return NextResponse.json(
      { error: 'Failed to export project' },
      { status: 500 }
    )
  }
}

function generateMarkdown(
  project: any,
  chapters: any[],
  metadata: any,
  includeWatermark: boolean
): string {
  let markdown = `# ${project.title}\n\n`
  
  if (project.subtitle) {
    markdown += `## ${project.subtitle}\n\n`
  }

  if (metadata.author) {
    markdown += `**Author:** ${metadata.author}\n\n`
  }

  if (metadata.description) {
    markdown += `${metadata.description}\n\n`
  }

  markdown += `---\n\n`

  // Add chapters
  for (const chapter of chapters) {
    markdown += `# Chapter ${chapter.chapter_index}: ${chapter.title}\n\n`
    
    // Convert HTML to markdown (basic conversion)
    const content = chapter.content
      .replace(/<h1[^>]*>(.*?)<\/h1>/g, '# $1\n')
      .replace(/<h2[^>]*>(.*?)<\/h2>/g, '## $1\n')
      .replace(/<h3[^>]*>(.*?)<\/h3>/g, '### $1\n')
      .replace(/<p[^>]*>(.*?)<\/p>/g, '$1\n\n')
      .replace(/<strong[^>]*>(.*?)<\/strong>/g, '**$1**')
      .replace(/<b[^>]*>(.*?)<\/b>/g, '**$1**')
      .replace(/<em[^>]*>(.*?)<\/em>/g, '*$1*')
      .replace(/<i[^>]*>(.*?)<\/i>/g, '*$1*')
      .replace(/<ul[^>]*>(.*?)<\/ul>/g, '$1')
      .replace(/<ol[^>]*>(.*?)<\/ol>/g, '$1')
      .replace(/<li[^>]*>(.*?)<\/li>/g, '- $1\n')
      .replace(/<blockquote[^>]*>(.*?)<\/blockquote>/g, '> $1\n')
      .replace(/<code[^>]*>(.*?)<\/code>/g, '`$1`')
      .replace(/<[^>]*>/g, '') // Remove any remaining HTML tags

    markdown += content + '\n\n'
  }

  // Add metadata footer
  markdown += `---\n\n`
  
  if (metadata.copyright) {
    markdown += `${metadata.copyright}\n\n`
  }

  if (includeWatermark) {
    markdown += `\n---\n\n*This ebook was created with Ebook Planner (Free Plan)*\n`
  }

  return markdown
}

async function generateDocx(
  project: any,
  chapters: any[],
  metadata: any,
  includeWatermark: boolean
): Promise<Buffer> {
  const doc = new Document({
    sections: [{
      properties: {},
      children: [
        // Title page
        new Paragraph({
          text: project.title,
          heading: HeadingLevel.TITLE,
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 }
        }),
        ...(project.subtitle ? [
          new Paragraph({
            text: project.subtitle,
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
            spacing: { after: 600 }
          })
        ] : []),
        ...(metadata.author ? [
          new Paragraph({
            text: `by ${metadata.author}`,
            alignment: AlignmentType.CENTER,
            spacing: { after: 1200 }
          })
        ] : []),
        ...(metadata.description ? [
          new Paragraph({
            text: metadata.description,
            alignment: AlignmentType.CENTER,
            spacing: { after: 800 }
          })
        ] : []),
        new Paragraph({ text: '', spacing: { after: 2400 } }), // Page break

        // Chapters
        ...chapters.flatMap(chapter => [
          new Paragraph({
            text: `Chapter ${chapter.chapter_index}: ${chapter.title}`,
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 600, after: 400 }
          }),
          ...convertHtmlToDocx(chapter.content),
          new Paragraph({ text: '', spacing: { after: 1200 } })
        ]),

        // Footer
        ...(metadata.copyright ? [
          new Paragraph({
            text: metadata.copyright,
            alignment: AlignmentType.CENTER,
            spacing: { before: 1200 }
          })
        ] : []),
        ...(includeWatermark ? [
          new Paragraph({
            text: 'This ebook was created with Ebook Planner (Free Plan)',
            alignment: AlignmentType.CENTER,
            spacing: { before: 400 }
          })
        ] : [])
      ]
    }]
  })

  const buffer = await Packer.toBuffer(doc)
  return Buffer.from(buffer)
}

function convertHtmlToDocx(html: string): Paragraph[] {
  // This is a simplified conversion - in production you'd use a proper HTML parser
  const paragraphs: Paragraph[] = []
  
  // Split by paragraph tags and process
  const blocks = html.split(/<\/?(p|h1|h2|h3|ul|ol|li|blockquote)[^>]*>/gi)
  
  for (const block of blocks) {
    const text = block
      .replace(/<strong[^>]*>(.*?)<\/strong>/g, '$1')
      .replace(/<b[^>]*>(.*?)<\/b>/g, '$1')
      .replace(/<em[^>]*>(.*?)<\/em>/g, '$1')
      .replace(/<i[^>]*>(.*?)<\/i>/g, '$1')
      .replace(/<[^>]*>/g, '')
      .trim()

    if (text) {
      paragraphs.push(
        new Paragraph({
          text,
          spacing: { after: 240 }
        })
      )
    }
  }

  return paragraphs
}