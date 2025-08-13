'use client'

import { useState, useEffect, use } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { TipTapEditor } from '@/components/editor/TipTapEditor'
import { LedgerSidebar } from '@/components/ledger/LedgerSidebar'
import { GenerationPanel, GenerationParams } from '@/components/generation/GenerationPanel'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { 
  ArrowLeft, ArrowRight, Save, Loader2, CheckCircle, 
  AlertCircle, FileText, Sparkles 
} from 'lucide-react'
import { Database, LedgerData } from '@/types/database'

type Chapter = Database['public']['Tables']['chapters']['Row']
type Outline = Database['public']['Tables']['outlines']['Row']

interface ChapterWorkbenchPageProps {
  params: Promise<{ id: string; chapter: string }>
}

export default function ChapterWorkbenchPage({ params: paramsPromise }: ChapterWorkbenchPageProps) {
  const params = use(paramsPromise)
  const projectId = params.id
  const chapterIndex = parseInt(params.chapter)
  
  const [content, setContent] = useState('')
  const [chapter, setChapter] = useState<Chapter | null>(null)
  const [outline, setOutline] = useState<Outline | null>(null)
  const [ledger, setLedger] = useState<LedgerData | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)
  const [tokenCount, setTokenCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)

  const router = useRouter()
  const supabase = createClient()
  
  // Validate chapter index
  const isInvalidChapter = isNaN(chapterIndex) || chapterIndex < 1

  useEffect(() => {
    const loadChapterData = async () => {
      if (isInvalidChapter) {
        setIsLoading(false)
        return
      }
      
      try {
        // First check if user is authenticated
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          toast.error('Please log in to continue')
          router.push('/login')
          return
        }

        // Load outline for this chapter
        const { data: outlineData, error: outlineError } = await supabase
          .from('outlines')
          .select('*')
          .eq('project_id', projectId)
          .eq('chapter_index', chapterIndex)
          .single()

        if (outlineError) {
          console.error('Outline error:', outlineError)
          toast.error(`Failed to load outline: ${outlineError.message}`)
          router.push(`/projects/${projectId}/outline`)
          return
        }

        if (!outlineData) {
          toast.error('Chapter outline not found. Please create an outline first.')
          router.push(`/projects/${projectId}/outline`)
          return
        }

        setOutline(outlineData)

        // Load existing chapter if any
        const { data: chapterData, error: chapterError } = await supabase
          .from('chapters')
          .select('*')
          .eq('project_id', projectId)
          .eq('chapter_index', chapterIndex)
          .order('version', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (chapterError) {
          console.error('Chapter error:', chapterError)
        }

        if (chapterData) {
          setChapter(chapterData)
          setContent(chapterData.content || '')
        }

        // Load ledger
        const { data: ledgerData, error: ledgerError } = await supabase
          .from('ledgers')
          .select('*')
          .eq('project_id', projectId)
          .single()

        if (ledgerError) {
          console.error('Ledger error:', ledgerError)
          toast.error('Failed to load project ledger. Please ensure the project is properly initialized.')
          return
        }

        if (!ledgerData || !ledgerData.data) {
          toast.error('Project ledger not found. Please initialize the project first.')
          router.push(`/projects/${projectId}`)
          return
        }

        // Ensure the ledger data has all required fields
        const ledgerContent = ledgerData.data as any
        const completeLedger: LedgerData = {
          book_brief: ledgerContent?.book_brief || '',
          voice_style: Array.isArray(ledgerContent?.voice_style) ? ledgerContent.voice_style : [],
          must_haves: Array.isArray(ledgerContent?.must_haves) ? ledgerContent.must_haves : [],
          must_nots: Array.isArray(ledgerContent?.must_nots) ? ledgerContent.must_nots : [],
          outline: Array.isArray(ledgerContent?.outline) ? ledgerContent.outline : [],
          entities: ledgerContent?.entities || { characters: [], concepts: [] },
          facts: Array.isArray(ledgerContent?.facts) ? ledgerContent.facts : [],
          glossary: ledgerContent?.glossary || {},
          recaps: ledgerContent?.recaps || {}
        }
        setLedger(completeLedger)
      } catch (error) {
        console.error('Load chapter data error:', error)
        toast.error('An unexpected error occurred. Please try again.')
      } finally {
        setIsLoading(false)
      }
    }
    
    loadChapterData()
  }, [chapterIndex, projectId, isInvalidChapter, router, supabase])


  const generateChapter = async (params: GenerationParams) => {
    if (!outline || !ledger) return

    setIsGenerating(true)

    try {
      const response = await fetch(`/api/projects/${projectId}/chapters/${chapterIndex}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: params.goal,
          includePoints: params.includePoints,
          avoidPoints: params.avoidPoints,
          detailLevel: params.detailLevel
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to generate chapter')
      }

      // Handle streaming response
      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let fullContent = ''

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          
          const chunk = decoder.decode(value)
          console.log('Raw chunk:', chunk)
          
          // The AI is streaming raw HTML directly, just accumulate it
          fullContent += chunk
          setContent(fullContent)
          console.log('Current content length:', fullContent.length)
        }
      }

      console.log('Final fullContent:', fullContent)
      console.log('Final fullContent length:', fullContent.length)
      
      if (fullContent && fullContent.trim().length > 0) {
        // Make sure to set the final content
        setContent(fullContent)
        setHasChanges(true)
        toast.success('Chapter generated successfully!')
      } else {
        console.error('No content captured from stream')
        toast.error('No content was generated')
      }
    } catch (error) {
      console.error('Generate chapter error:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to generate chapter')
    } finally {
      setIsGenerating(false)
    }
  }

  const saveChapter = async () => {
    if (!outline) return

    setIsSaving(true)

    try {
      const chapterData = {
        project_id: projectId,
        chapter_index: chapterIndex,
        title: outline.title,
        content,
        status: 'draft' as const,
        tokens_used: tokenCount,
        version: (chapter?.version || 0) + 1
      }

      const { data, error } = await supabase
        .from('chapters')
        .upsert(chapterData)
        .select()
        .single()

      if (error) throw error

      setChapter(data)
      setHasChanges(false)
      toast.success('Chapter saved successfully!')
    } catch (error) {
      console.error('Save chapter error:', error)
      toast.error('Failed to save chapter')
    } finally {
      setIsSaving(false)
    }
  }

  const generateRecap = async () => {
    if (!chapter || !chapter.content) {
      toast.error('Save the chapter first before generating a recap')
      return
    }

    try {
      const response = await fetch(`/api/projects/${projectId}/chapters/${chapterIndex}/recap`, {
        method: 'POST'
      })

      if (!response.ok) {
        throw new Error('Failed to generate recap')
      }

      const data = await response.json()
      toast.success('Recap generated and ledger updated!')
      
      // Reload ledger
      const { data: ledgerData } = await supabase
        .from('ledgers')
        .select('*')
        .eq('project_id', projectId)
        .single()

      if (ledgerData) {
        // Ensure the ledger data has all required fields
        const ledgerContent = ledgerData.data as any
        const completeLedger: LedgerData = {
          book_brief: ledgerContent?.book_brief || '',
          voice_style: Array.isArray(ledgerContent?.voice_style) ? ledgerContent.voice_style : [],
          must_haves: Array.isArray(ledgerContent?.must_haves) ? ledgerContent.must_haves : [],
          must_nots: Array.isArray(ledgerContent?.must_nots) ? ledgerContent.must_nots : [],
          outline: Array.isArray(ledgerContent?.outline) ? ledgerContent.outline : [],
          entities: ledgerContent?.entities || { characters: [], concepts: [] },
          facts: Array.isArray(ledgerContent?.facts) ? ledgerContent.facts : [],
          glossary: ledgerContent?.glossary || {},
          recaps: ledgerContent?.recaps || {}
        }
        setLedger(completeLedger)
      }
    } catch (error) {
      console.error('Generate recap error:', error)
      toast.error('Failed to generate recap')
    }
  }

  const navigateChapter = (direction: 'prev' | 'next') => {
    const newIndex = direction === 'prev' ? chapterIndex - 1 : chapterIndex + 1
    router.push(`/projects/${projectId}/workbench/${newIndex}`)
  }

  const updateLedger = async (updates: Partial<LedgerData>) => {
    if (!ledger) return

    // Ensure the ledger has all required properties before updating
    const currentLedger: LedgerData = {
      book_brief: ledger.book_brief || '',
      voice_style: ledger.voice_style || [],
      must_haves: ledger.must_haves || [],
      must_nots: ledger.must_nots || [],
      outline: ledger.outline || [],
      entities: ledger.entities || { characters: [], concepts: [] },
      facts: ledger.facts || [],
      glossary: ledger.glossary || {},
      recaps: ledger.recaps || {}
    }

    const newLedger = { ...currentLedger, ...updates }
    setLedger(newLedger)

    try {
      await supabase
        .from('ledgers')
        .update({ data: newLedger })
        .eq('project_id', projectId)
    } catch (error) {
      console.error('Update ledger error:', error)
      toast.error('Failed to update ledger')
    }
  }

  // Estimate token count (rough approximation)
  useEffect(() => {
    const words = content.split(/\s+/).length
    setTokenCount(Math.ceil(words * 1.3))
  }, [content])

  if (isInvalidChapter) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-8rem)]">
        <Card className="max-w-md">
          <CardContent className="p-6 text-center space-y-4">
            <AlertCircle className="h-12 w-12 text-red-500 mx-auto" />
            <h3 className="text-lg font-semibold">Invalid Chapter</h3>
            <p className="text-sm text-gray-600">
              The chapter number is invalid. Please select a valid chapter.
            </p>
            <Button
              onClick={() => router.push(`/projects/${projectId}/outline`)}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Go to Outline
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-8rem)]">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin mx-auto" />
          <p className="text-sm text-gray-500">Loading chapter {chapterIndex}...</p>
        </div>
      </div>
    )
  }

  if (!outline || !ledger) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-8rem)]">
        <Card className="max-w-md">
          <CardContent className="p-6 text-center space-y-4">
            <AlertCircle className="h-12 w-12 text-orange-500 mx-auto" />
            <h3 className="text-lg font-semibold">Chapter Not Ready</h3>
            <p className="text-sm text-gray-600">
              This chapter requires an outline and initialized project ledger.
            </p>
            <div className="flex gap-2 justify-center">
              <Button
                variant="outline"
                onClick={() => router.push(`/projects/${projectId}/outline`)}
              >
                <FileText className="h-4 w-4 mr-2" />
                Create Outline
              </Button>
              <Button
                onClick={() => router.push(`/projects/${projectId}`)}
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Project
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  const getStatusBadge = () => {
    if (!chapter) return <Badge variant="secondary">Not Started</Badge>
    switch (chapter.status) {
      case 'draft':
        return <Badge variant="default">Draft</Badge>
      case 'edited':
        return <Badge variant="default">Edited</Badge>
      case 'recapped':
        return <Badge className="bg-green-600">Recapped</Badge>
      case 'final':
        return <Badge className="bg-blue-600">Final</Badge>
      default:
        return <Badge variant="secondary">{chapter.status}</Badge>
    }
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigateChapter('prev')}
            disabled={chapterIndex === 1}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Previous
          </Button>
          <div className="text-center">
            <h2 className="text-2xl font-bold">
              Chapter {chapterIndex}: {outline.title}
            </h2>
            <div className="flex items-center justify-center gap-2 mt-1">
              {getStatusBadge()}
              <span className="text-sm text-gray-500">~{tokenCount} tokens</span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigateChapter('next')}
          >
            Next
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        </div>
        <div className="flex items-center space-x-2">
          {hasChanges && (
            <Badge variant="outline" className="text-orange-600">
              <AlertCircle className="h-3 w-3 mr-1" />
              Unsaved changes
            </Badge>
          )}
          <Button
            variant="outline"
            onClick={saveChapter}
            disabled={isSaving || !hasChanges}
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Save
              </>
            )}
          </Button>
          {chapter && chapter.content && (
            <Button
              variant="outline"
              onClick={generateRecap}
            >
              <FileText className="mr-2 h-4 w-4" />
              Generate Recap
            </Button>
          )}
        </div>
      </div>

      {/* Main content area */}
      <div className="flex-1 grid grid-cols-12 gap-4 overflow-hidden">
        {/* Left sidebar - Ledger */}
        <div className="col-span-3 overflow-hidden">
          <LedgerSidebar
            ledger={ledger}
            currentChapter={chapterIndex}
            onUpdate={updateLedger}
          />
        </div>

        {/* Center - Editor */}
        <div className="col-span-6 overflow-hidden">
          <Card className="h-full">
            <CardContent className="p-0 h-full">
              <TipTapEditor
                content={content}
                onChange={(newContent) => {
                  setContent(newContent)
                  setHasChanges(true)
                }}
                placeholder={`Start writing Chapter ${chapterIndex}: ${outline.title}...`}
                className="h-full border-0"
              />
            </CardContent>
          </Card>
        </div>

        {/* Right sidebar - Generation options */}
        <div className="col-span-3 overflow-hidden">
          <GenerationPanel
            chapterTitle={outline.title}
            chapterGoal={(outline.bullets as string[]).join('. ')}
            onGenerate={generateChapter}
            isGenerating={isGenerating}
            canRegenerate={!!chapter?.content}
          />
        </div>
      </div>
    </div>
  )
}