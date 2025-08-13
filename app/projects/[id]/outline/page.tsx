'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { 
  Loader2, Sparkles, Lock, Unlock, Plus, Trash2, 
  GripVertical, Edit2, Check, X, RefreshCw 
} from 'lucide-react'
import { Database } from '@/types/database'

type Project = Database['public']['Tables']['projects']['Row']
type Outline = Database['public']['Tables']['outlines']['Row']

interface OutlinePageProps {
  params: Promise<{ id: string }>
}

interface ChapterOutline {
  id?: string
  chapter_index: number
  title: string
  bullets: string[]
  locked: boolean
}

export default function OutlinePage({ params }: OutlinePageProps) {
  const [projectId, setProjectId] = useState<string>('')
  const [project, setProject] = useState<Project | null>(null)
  const [outline, setOutline] = useState<ChapterOutline[]>([])
  const [isGenerating, setIsGenerating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isLocked, setIsLocked] = useState(false)
  const [editingChapter, setEditingChapter] = useState<number | null>(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [editingBullets, setEditingBullets] = useState<string[]>([])

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function loadProjectAndOutline() {
      const { id } = await params
      setProjectId(id)

      // Load project
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('*')
        .eq('id', id)
        .single()

      if (projectError || !projectData) {
        toast.error('Failed to load project')
        router.push('/projects')
        return
      }

      setProject(projectData)

      // Load existing outline
      const { data: outlineData, error: outlineError } = await supabase
        .from('outlines')
        .select('*')
        .eq('project_id', id)
        .order('chapter_index', { ascending: true })

      if (!outlineError && outlineData && outlineData.length > 0) {
        setOutline(outlineData.map(o => ({
          id: o.id,
          chapter_index: o.chapter_index,
          title: o.title,
          bullets: o.bullets as string[],
          locked: o.locked
        })))
        setIsLocked(outlineData.every(o => o.locked))
      }
    }

    loadProjectAndOutline()
  }, [params, router, supabase])

  const generateOutline = async () => {
    if (!project) return

    setIsGenerating(true)

    try {
      const response = await fetch(`/api/projects/${projectId}/outline/propose`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to generate outline')
      }

      const data = await response.json()
      
      if (data.outline && Array.isArray(data.outline)) {
        setOutline(data.outline.map((chapter: any, index: number) => ({
          chapter_index: index + 1,
          title: chapter.title,
          bullets: chapter.bullets,
          locked: false
        })))
        toast.success('Outline generated successfully!')
      }
    } catch (error) {
      console.error('Generate outline error:', error)
      toast.error('Failed to generate outline')
    } finally {
      setIsGenerating(false)
    }
  }

  const saveOutline = async () => {
    setIsSaving(true)

    try {
      // Delete existing outline
      await supabase
        .from('outlines')
        .delete()
        .eq('project_id', projectId)

      // Insert new outline
      const { error } = await supabase
        .from('outlines')
        .insert(
          outline.map(chapter => ({
            project_id: projectId,
            chapter_index: chapter.chapter_index,
            title: chapter.title,
            bullets: chapter.bullets,
            locked: chapter.locked
          }))
        )

      if (error) throw error

      // Update project status
      await supabase
        .from('projects')
        .update({ status: 'outlining' })
        .eq('id', projectId)

      toast.success('Outline saved successfully!')
    } catch (error) {
      console.error('Save outline error:', error)
      toast.error('Failed to save outline')
    } finally {
      setIsSaving(false)
    }
  }

  const lockOutline = async () => {
    if (outline.length === 0) {
      toast.error('Generate an outline first')
      return
    }

    setIsSaving(true)

    try {
      // Save outline with all chapters locked
      await supabase
        .from('outlines')
        .delete()
        .eq('project_id', projectId)

      const { error } = await supabase
        .from('outlines')
        .insert(
          outline.map(chapter => ({
            project_id: projectId,
            chapter_index: chapter.chapter_index,
            title: chapter.title,
            bullets: chapter.bullets,
            locked: true
          }))
        )

      if (error) throw error

      // Update project status
      await supabase
        .from('projects')
        .update({ status: 'drafting' })
        .eq('id', projectId)

      // Update ledger with outline
      await supabase
        .from('ledgers')
        .update({
          data: {
            outline: outline.map(ch => ({ ch: ch.chapter_index, title: ch.title }))
          }
        })
        .eq('project_id', projectId)

      setIsLocked(true)
      setOutline(outline.map(ch => ({ ...ch, locked: true })))
      toast.success('Outline locked! You can now start writing.')
      
      // Redirect to workbench
      setTimeout(() => {
        router.push(`/projects/${projectId}/workbench/1`)
      }, 1500)
    } catch (error) {
      console.error('Lock outline error:', error)
      toast.error('Failed to lock outline')
    } finally {
      setIsSaving(false)
    }
  }

  const addChapter = () => {
    const newChapter: ChapterOutline = {
      chapter_index: outline.length + 1,
      title: 'New Chapter',
      bullets: ['Topic 1', 'Topic 2', 'Topic 3'],
      locked: false
    }
    setOutline([...outline, newChapter])
  }

  const removeChapter = (index: number) => {
    const newOutline = outline.filter((_, i) => i !== index)
      .map((ch, i) => ({ ...ch, chapter_index: i + 1 }))
    setOutline(newOutline)
  }

  const startEditingChapter = (index: number) => {
    setEditingChapter(index)
    setEditingTitle(outline[index].title)
    setEditingBullets([...outline[index].bullets])
  }

  const saveChapterEdit = () => {
    if (editingChapter === null) return

    const newOutline = [...outline]
    newOutline[editingChapter] = {
      ...newOutline[editingChapter],
      title: editingTitle,
      bullets: editingBullets.filter(b => b.trim())
    }
    setOutline(newOutline)
    setEditingChapter(null)
  }

  const cancelChapterEdit = () => {
    setEditingChapter(null)
    setEditingTitle('')
    setEditingBullets([])
  }

  const moveChapter = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= outline.length) return

    const newOutline = [...outline]
    const [movedChapter] = newOutline.splice(fromIndex, 1)
    newOutline.splice(toIndex, 0, movedChapter)
    
    // Renumber chapters
    newOutline.forEach((ch, i) => {
      ch.chapter_index = i + 1
    })
    
    setOutline(newOutline)
  }

  if (!project) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 dark:text-white">
          Book Outline
        </h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          {isLocked 
            ? 'Your outline is locked. Head to the workbench to start writing!'
            : 'Generate and customize your chapter outline'}
        </p>
      </div>

      {outline.length === 0 && !isLocked && (
        <Card className="text-center py-12">
          <CardContent>
            <Sparkles className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
              No outline yet
            </h3>
            <p className="text-gray-600 dark:text-gray-400 mb-6 max-w-md mx-auto">
              Generate an AI-powered outline based on your project details, or create one manually
            </p>
            <div className="flex gap-4 justify-center">
              <Button onClick={generateOutline} disabled={isGenerating}>
                {isGenerating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Generate with AI
                  </>
                )}
              </Button>
              <Button variant="outline" onClick={addChapter}>
                <Plus className="mr-2 h-4 w-4" />
                Add Chapter Manually
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {outline.length > 0 && (
        <>
          <div className="space-y-4">
            {outline.map((chapter, index) => (
              <Card key={chapter.chapter_index} className={chapter.locked ? 'opacity-75' : ''}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3 flex-1">
                      {!isLocked && (
                        <button
                          className="cursor-move text-gray-400 hover:text-gray-600"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            // Simple move up/down for now
                            const handleKeyDown = (evt: KeyboardEvent) => {
                              if (evt.key === 'ArrowUp' && index > 0) {
                                moveChapter(index, index - 1)
                              } else if (evt.key === 'ArrowDown' && index < outline.length - 1) {
                                moveChapter(index, index + 1)
                              } else if (evt.key === 'Escape') {
                                document.removeEventListener('keydown', handleKeyDown)
                              }
                            }
                            document.addEventListener('keydown', handleKeyDown)
                          }}
                        >
                          <GripVertical className="h-5 w-5" />
                        </button>
                      )}
                      {editingChapter === index ? (
                        <Input
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          className="text-lg font-semibold"
                          autoFocus
                        />
                      ) : (
                        <CardTitle className="text-lg">
                          Chapter {chapter.chapter_index}: {chapter.title}
                        </CardTitle>
                      )}
                    </div>
                    {!isLocked && (
                      <div className="flex items-center space-x-2">
                        {editingChapter === index ? (
                          <>
                            <Button size="sm" variant="ghost" onClick={saveChapterEdit}>
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button size="sm" variant="ghost" onClick={cancelChapterEdit}>
                              <X className="h-4 w-4" />
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => startEditingChapter(index)}
                            >
                              <Edit2 className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => removeChapter(index)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {editingChapter === index ? (
                    <div className="space-y-2">
                      {editingBullets.map((bullet, bulletIndex) => (
                        <div key={bulletIndex} className="flex items-center space-x-2">
                          <span className="text-gray-400">•</span>
                          <Input
                            value={bullet}
                            onChange={(e) => {
                              const newBullets = [...editingBullets]
                              newBullets[bulletIndex] = e.target.value
                              setEditingBullets(newBullets)
                            }}
                            className="flex-1"
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingBullets(editingBullets.filter((_, i) => i !== bulletIndex))
                            }}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingBullets([...editingBullets, ''])}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Add Bullet
                      </Button>
                    </div>
                  ) : (
                    <ul className="list-disc list-inside space-y-1 text-gray-600 dark:text-gray-400">
                      {chapter.bullets.map((bullet, bulletIndex) => (
                        <li key={bulletIndex}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {!isLocked && (
            <div className="flex justify-between items-center pt-4">
              <div className="space-x-4">
                <Button variant="outline" onClick={addChapter}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Chapter
                </Button>
                <Button variant="outline" onClick={generateOutline}>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Regenerate
                </Button>
              </div>
              <div className="space-x-4">
                <Button variant="outline" onClick={saveOutline} disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Draft'
                  )}
                </Button>
                <Button onClick={lockOutline} disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Locking...
                    </>
                  ) : (
                    <>
                      <Lock className="mr-2 h-4 w-4" />
                      Lock & Continue
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}