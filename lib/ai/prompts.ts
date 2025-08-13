export const SYSTEM_PROMPTS = {
  ghostwriter: `You are an expert ghostwriter. Follow the Outline and Continuity Ledger precisely. 
    Keep voice/style consistent. Never invent facts outside the Ledger. 
    Format all output as clean HTML with proper paragraph tags (<p>), headings (<h2>, <h3>), and lists (<ul>, <ol>).
    Do not include any JSON formatting, markdown, or code blocks. Output only the HTML content for the chapter.`,
  
  outliner: `You are an expert book editor. Create structured, logical outlines that 
    progress naturally. Return only valid JSON.`,
  
  recapper: `You are a meticulous editor. Extract key information concisely 
    while maintaining context. Return only valid JSON.`
}

export interface OutlineGenerationParams {
  brief: string
  audience: string
  goals: string
  bookType: string
  targetChapters: number
  voiceStyle?: string[]
  constraints?: {
    must_haves?: string[]
    must_nots?: string[]
  }
}

export function formatOutlinePrompt(params: OutlineGenerationParams): string {
  return `Create a detailed chapter outline for a ${params.bookType.replace('_', ' ')}.

Book Brief: ${params.brief}
Target Audience: ${params.audience}
Goals: ${params.goals}
Number of Chapters: ${params.targetChapters}
${params.voiceStyle && Array.isArray(params.voiceStyle) && params.voiceStyle.length > 0 ? `Voice/Style: ${params.voiceStyle.join(', ')}` : ''}
${params.constraints?.must_haves && Array.isArray(params.constraints.must_haves) && params.constraints.must_haves.length > 0 ? `Must Include: ${params.constraints.must_haves.join(', ')}` : ''}
${params.constraints?.must_nots && Array.isArray(params.constraints.must_nots) && params.constraints.must_nots.length > 0 ? `Must Avoid: ${params.constraints.must_nots.join(', ')}` : ''}

Create a logical progression of chapters that covers the topic comprehensively.
Each chapter should have a clear focus and 3-4 specific bullet points about what it will cover.

Return ONLY a valid JSON object in this exact format:
{
  "chapters": [
    {
      "number": 1,
      "title": "Chapter Title",
      "bullets": [
        "Specific topic or concept covered",
        "Key points to address",
        "Examples or exercises included"
      ]
    }
  ]
}`
}

export interface ChapterGenerationParams {
  ledger: any
  chapterOutline: {
    number: number
    title: string
    bullets: string[]
  }
  userNotes?: string
  previousRecaps?: string[]
  detailLevel?: 'brief' | 'normal' | 'deep'
}

export function formatChapterPrompt(params: ChapterGenerationParams): string {
  const { ledger, chapterOutline, userNotes, previousRecaps, detailLevel = 'normal' } = params

  // Ensure arrays exist
  const voiceStyle = Array.isArray(ledger.voice_style) ? ledger.voice_style : []
  const mustHaves = Array.isArray(ledger.must_haves) ? ledger.must_haves : []
  const mustNots = Array.isArray(ledger.must_nots) ? ledger.must_nots : []
  const facts = Array.isArray(ledger.facts) ? ledger.facts : []
  const bullets = Array.isArray(chapterOutline.bullets) ? chapterOutline.bullets : []

  return `Write Chapter ${chapterOutline.number}: ${chapterOutline.title}

Continuity Ledger:
- Book Brief: ${ledger.book_brief || ''}
- Voice/Style: ${voiceStyle.length > 0 ? voiceStyle.join(', ') : 'Standard'}
- Must Include: ${mustHaves.length > 0 ? mustHaves.join(', ') : 'None specified'}
- Must Avoid: ${mustNots.length > 0 ? mustNots.join(', ') : 'None specified'}
${facts.length > 0 ? `- Established Facts: ${facts.join('; ')}` : ''}
${Object.keys(ledger.glossary || {}).length > 0 ? `- Glossary: ${JSON.stringify(ledger.glossary)}` : ''}

Chapter Outline:
${bullets.length > 0 ? bullets.map(b => `- ${b}`).join('\n') : '- No specific outline points'}

${previousRecaps && previousRecaps.length > 0 ? `Previous Chapter Recaps:\n${previousRecaps.join('\n\n')}` : ''}
${userNotes ? `Additional Notes: ${userNotes}` : ''}

Detail Level: ${detailLevel}

Write the chapter content following the outline and maintaining consistency with the ledger.

IMPORTANT: Format the output as HTML with proper paragraph tags (<p>), headings (<h2>, <h3>), and lists (<ul>, <ol>) as appropriate. Do not include any JSON or markdown formatting.
Include practical examples, clear explanations, and actionable insights where appropriate.`
}

export interface RecapGenerationParams {
  chapterContent: string
  chapterTitle: string
  chapterNumber: number
}

export function formatRecapPrompt(params: RecapGenerationParams): string {
  return `Summarize Chapter ${params.chapterNumber}: ${params.chapterTitle}

Chapter Content:
${params.chapterContent}

Create a concise 150-200 token summary capturing:
1. Main topics covered
2. Key concepts introduced
3. Important facts or details
4. Any new entities (characters, concepts, terms)

Also extract:
- New facts that should be remembered
- Updates to existing entities
- New glossary terms

Return ONLY valid JSON:
{
  "recap": "150-200 token chapter summary...",
  "new_facts": ["Fact 1", "Fact 2"],
  "entity_updates": [
    {"id": "entity_id", "updates": "New information about this entity"}
  ],
  "new_glossary": {
    "Term": "Definition"
  }
}`
}