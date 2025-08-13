'use client'

import { useState, useEffect, use } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { 
  FileText, Download, Loader2, CheckCircle, 
  AlertCircle, FileDown, BookOpen 
} from 'lucide-react'
import { Database } from '@/types/database'

type Project = Database['public']['Tables']['projects']['Row']
type Chapter = Database['public']['Tables']['chapters']['Row']

interface ExportPageProps {
  params: Promise<{ id: string }>
}

interface ExportMetadata {
  author: string
  description: string
  publisher: string
  copyright: string
}

export default function ExportPage({ params: paramsPromise }: ExportPageProps) {
  const params = use(paramsPromise)
  const projectId = params.id
  
  const [project, setProject] = useState<Project | null>(null)
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [isExporting, setIsExporting] = useState(false)
  const [exportFormat, setExportFormat] = useState<'markdown' | 'docx'>('markdown')
  const [metadata, setMetadata] = useState<ExportMetadata>({
    author: '',
    description: '',
    publisher: '',
    copyright: `© ${new Date().getFullYear()}`
  })

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    loadProjectData()
  }, [])

  const loadProjectData = async () => {
    try {
      // Load project
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single()

      if (projectError || !projectData) {
        toast.error('Project not found')
        router.push('/projects')
        return
      }

      setProject(projectData)

      // Load chapters
      const { data: chaptersData, error: chaptersError } = await supabase
        .from('chapters')
        .select('*')
        .eq('project_id', projectId)
        .order('chapter_index', { ascending: true })

      if (!chaptersError && chaptersData) {
        // Get latest version of each chapter
        const latestChapters = chaptersData.reduce((acc, chapter) => {
          const existing = acc.find(ch => ch.chapter_index === chapter.chapter_index)
          if (!existing || chapter.version > existing.version) {
            return [...acc.filter(ch => ch.chapter_index !== chapter.chapter_index), chapter]
          }
          return acc
        }, [] as Chapter[])
        
        setChapters(latestChapters.sort((a, b) => a.chapter_index - b.chapter_index))
      }

      // Load user profile for author name
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('email')
          .eq('id', user.id)
          .single()
        
        if (profile) {
          setMetadata(prev => ({ ...prev, author: profile.email.split('@')[0] }))
        }
      }
    } catch (error) {
      console.error('Load project data error:', error)
      toast.error('Failed to load project data')
    }
  }

  const handleExport = async () => {
    if (!project || chapters.length === 0) {
      toast.error('No chapters to export')
      return
    }

    setIsExporting(true)

    try {
      const response = await fetch(`/api/projects/${projectId}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: exportFormat,
          metadata,
          includeWatermark: project.subscription_tier === 'free'
        })
      })

      if (!response.ok) {
        throw new Error('Export failed')
      }

      // Handle file download
      const blob = await response.blob()
      const filename = `${project.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.${exportFormat === 'markdown' ? 'md' : 'docx'}`
      
      // Create download link
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      toast.success('Export completed successfully!')
    } catch (error) {
      console.error('Export error:', error)
      toast.error('Failed to export project')
    } finally {
      setIsExporting(false)
    }
  }

  if (!project) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    )
  }

  const completedChapters = chapters.filter(ch => ch.content && ch.status !== 'pending')
  const isReadyToExport = completedChapters.length > 0

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 dark:text-white">
          Export Your Book
        </h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Download your completed ebook in various formats
        </p>
      </div>

      {/* Export Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <BookOpen className="mr-2 h-5 w-5" />
            Export Status
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600 dark:text-gray-400">Chapters Written</span>
            <span className="font-medium">
              {completedChapters.length} / {project.target_chapters}
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
            <div
              className="bg-blue-600 h-2 rounded-full dark:bg-blue-400"
              style={{
                width: `${(completedChapters.length / project.target_chapters) * 100}%`
              }}
            />
          </div>
          {!isReadyToExport && (
            <div className="flex items-center text-sm text-amber-600 dark:text-amber-400">
              <AlertCircle className="mr-2 h-4 w-4" />
              Write at least one chapter before exporting
            </div>
          )}
        </CardContent>
      </Card>

      {/* Export Options */}
      <Card>
        <CardHeader>
          <CardTitle>Export Options</CardTitle>
          <CardDescription>
            Choose your export format and add metadata
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Format Selection */}
          <div className="space-y-2">
            <Label>Export Format</Label>
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => setExportFormat('markdown')}
                className={`p-4 rounded-lg border-2 transition-colors ${
                  exportFormat === 'markdown'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950'
                    : 'border-gray-200 dark:border-gray-700'
                }`}
              >
                <FileText className="h-8 w-8 mx-auto mb-2" />
                <div className="font-medium">Markdown</div>
                <div className="text-xs text-gray-600 dark:text-gray-400">
                  Plain text format
                </div>
              </button>
              <button
                onClick={() => setExportFormat('docx')}
                className={`p-4 rounded-lg border-2 transition-colors ${
                  exportFormat === 'docx'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950'
                    : 'border-gray-200 dark:border-gray-700'
                }`}
              >
                <FileDown className="h-8 w-8 mx-auto mb-2" />
                <div className="font-medium">Word Document</div>
                <div className="text-xs text-gray-600 dark:text-gray-400">
                  Microsoft Word format
                </div>
              </button>
            </div>
          </div>

          {/* Metadata */}
          <div className="space-y-4 pt-4 border-t">
            <h4 className="font-medium">Book Metadata</h4>
            
            <div className="space-y-2">
              <Label htmlFor="author">Author Name</Label>
              <Input
                id="author"
                value={metadata.author}
                onChange={(e) => setMetadata({ ...metadata, author: e.target.value })}
                placeholder="Your name"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={metadata.description}
                onChange={(e) => setMetadata({ ...metadata, description: e.target.value })}
                placeholder="A brief description of your book..."
                className="min-h-[80px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="publisher">Publisher (optional)</Label>
                <Input
                  id="publisher"
                  value={metadata.publisher}
                  onChange={(e) => setMetadata({ ...metadata, publisher: e.target.value })}
                  placeholder="Publisher name"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="copyright">Copyright</Label>
                <Input
                  id="copyright"
                  value={metadata.copyright}
                  onChange={(e) => setMetadata({ ...metadata, copyright: e.target.value })}
                  placeholder="© 2024"
                />
              </div>
            </div>
          </div>

          {project.subscription_tier === 'free' && (
            <div className="p-4 bg-amber-50 dark:bg-amber-950 rounded-lg">
              <div className="flex items-start">
                <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 mt-0.5 mr-2" />
                <div className="text-sm">
                  <p className="font-medium text-amber-900 dark:text-amber-100">
                    Free Plan Limitation
                  </p>
                  <p className="text-amber-700 dark:text-amber-300 mt-1">
                    Exported files will include a watermark. Upgrade to remove it.
                  </p>
                </div>
              </div>
            </div>
          )}
        </CardContent>
        <CardFooter>
          <Button
            onClick={handleExport}
            disabled={!isReadyToExport || isExporting}
            className="w-full"
          >
            {isExporting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Exporting...
              </>
            ) : (
              <>
                <Download className="mr-2 h-4 w-4" />
                Export {exportFormat === 'markdown' ? 'as Markdown' : 'as Word Document'}
              </>
            )}
          </Button>
        </CardFooter>
      </Card>

      {/* Chapter List */}
      <Card>
        <CardHeader>
          <CardTitle>Chapters to Export</CardTitle>
          <CardDescription>
            Only completed chapters will be included
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {chapters.map((chapter) => {
              const isCompleted = chapter.content && chapter.status !== 'pending'
              return (
                <div
                  key={chapter.id}
                  className={`flex items-center justify-between p-3 rounded-lg ${
                    isCompleted
                      ? 'bg-green-50 dark:bg-green-950'
                      : 'bg-gray-50 dark:bg-gray-800'
                  }`}
                >
                  <div className="flex items-center">
                    {isCompleted ? (
                      <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400 mr-3" />
                    ) : (
                      <AlertCircle className="h-5 w-5 text-gray-400 mr-3" />
                    )}
                    <span className={isCompleted ? 'font-medium' : 'text-gray-500'}>
                      Chapter {chapter.chapter_index}: {chapter.title}
                    </span>
                  </div>
                  <Badge variant={isCompleted ? 'default' : 'secondary'}>
                    {chapter.status}
                  </Badge>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}