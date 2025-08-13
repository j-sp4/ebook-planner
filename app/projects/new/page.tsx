'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, BookOpen, Loader2 } from 'lucide-react'
import Link from 'next/link'

type BookType = 'nonfiction_guide' | 'how_to' | 'fiction'

interface ProjectData {
  title: string
  subtitle: string
  book_type: BookType
  brief: string
  audience: string
  goals: string
  voice_style: string[]
  must_haves: string[]
  must_nots: string[]
  target_chapters: number
}

const BOOK_TYPES = [
  { value: 'nonfiction_guide', label: 'Nonfiction Guide', description: 'Educational or informational content' },
  { value: 'how_to', label: 'How-To Book', description: 'Step-by-step instructional content' },
  { value: 'fiction', label: 'Fiction', description: 'Story-driven narrative content' },
] as const

export default function NewProjectPage() {
  const router = useRouter()
  const supabase = createClient()
  const [currentStep, setCurrentStep] = useState(1)
  const [isLoading, setIsLoading] = useState(false)
  
  const [projectData, setProjectData] = useState<ProjectData>({
    title: '',
    subtitle: '',
    book_type: 'nonfiction_guide',
    brief: '',
    audience: '',
    goals: '',
    voice_style: [],
    must_haves: [],
    must_nots: [],
    target_chapters: 10,
  })

  const totalSteps = 4

  const updateProjectData = (updates: Partial<ProjectData>) => {
    setProjectData(prev => ({ ...prev, ...updates }))
  }

  const handleNext = () => {
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1)
    }
  }

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1)
    }
  }

  const handleCreate = async () => {
    setIsLoading(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      
      if (!user) {
        toast.error('You must be logged in to create a project')
        router.push('/login')
        return
      }

      // Create project
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .insert({
          user_id: user.id,
          title: projectData.title,
          subtitle: projectData.subtitle || null,
          book_type: projectData.book_type,
          brief: projectData.brief,
          audience: projectData.audience,
          goals: projectData.goals,
          voice_style: projectData.voice_style,
          constraints: {
            must_haves: projectData.must_haves,
            must_nots: projectData.must_nots,
          },
          target_chapters: projectData.target_chapters,
          status: 'setup',
        })
        .select()
        .single()

      if (projectError) {
        console.error('Project creation error:', projectError)
        toast.error('Failed to create project')
        return
      }

      // Create initial ledger
      const { error: ledgerError } = await supabase
        .from('ledgers')
        .insert({
          project_id: project.id,
          data: {
            book_brief: projectData.brief,
            voice_style: projectData.voice_style,
            must_haves: projectData.must_haves,
            must_nots: projectData.must_nots,
            outline: [],
            entities: { characters: [], concepts: [] },
            facts: [],
            glossary: {},
            recaps: {},
          },
        })

      if (ledgerError) {
        console.error('Ledger creation error:', ledgerError)
        toast.error('Failed to initialize project ledger')
        return
      }

      toast.success('Project created successfully!')
      router.push(`/projects/${project.id}/outline`)
    } catch (error) {
      console.error('Unexpected error:', error)
      toast.error('An unexpected error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  const isStepValid = () => {
    switch (currentStep) {
      case 1:
        return projectData.title.trim().length > 0 && projectData.book_type
      case 2:
        return projectData.brief.trim().length > 0 && projectData.audience.trim().length > 0
      case 3:
        return projectData.goals.trim().length > 0
      case 4:
        return true
      default:
        return false
    }
  }

  return (
    <div className="max-w-3xl mx-auto">
      <Link href="/projects" className="inline-flex items-center text-sm text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 mb-6">
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Projects
      </Link>

      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Create New Project</h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Step {currentStep} of {totalSteps}
        </p>
      </div>

      <div className="mb-6">
        <div className="flex justify-between">
          {Array.from({ length: totalSteps }, (_, i) => (
            <div
              key={i}
              className={`flex-1 h-2 mx-1 rounded-full ${
                i < currentStep
                  ? 'bg-blue-600 dark:bg-blue-400'
                  : 'bg-gray-200 dark:bg-gray-700'
              }`}
            />
          ))}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {currentStep === 1 && 'Basic Information'}
            {currentStep === 2 && 'Book Details'}
            {currentStep === 3 && 'Writing Goals & Style'}
            {currentStep === 4 && 'Review & Create'}
          </CardTitle>
          <CardDescription>
            {currentStep === 1 && 'Choose your book type and give it a title'}
            {currentStep === 2 && 'Describe your book and target audience'}
            {currentStep === 3 && 'Define your writing goals and style preferences'}
            {currentStep === 4 && 'Review your project details and create'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {currentStep === 1 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="title">Book Title *</Label>
                <Input
                  id="title"
                  value={projectData.title}
                  onChange={(e) => updateProjectData({ title: e.target.value })}
                  placeholder="e.g., The Manager's Handbook"
                  maxLength={100}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="subtitle">Subtitle (optional)</Label>
                <Input
                  id="subtitle"
                  value={projectData.subtitle}
                  onChange={(e) => updateProjectData({ subtitle: e.target.value })}
                  placeholder="e.g., A Practical Guide to Leadership"
                  maxLength={200}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="book_type">Book Type *</Label>
                <Select value={projectData.book_type} onValueChange={(value: BookType) => updateProjectData({ book_type: value })}>
                  <SelectTrigger id="book_type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BOOK_TYPES.map(type => (
                      <SelectItem key={type.value} value={type.value}>
                        <div>
                          <div className="font-medium">{type.label}</div>
                          <div className="text-sm text-gray-600">{type.description}</div>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {currentStep === 2 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="brief">Book Brief *</Label>
                <Textarea
                  id="brief"
                  value={projectData.brief}
                  onChange={(e) => updateProjectData({ brief: e.target.value })}
                  placeholder="What is this book about? Describe the main topic, key themes, and what readers will learn..."
                  className="min-h-[120px]"
                  maxLength={1000}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="audience">Target Audience *</Label>
                <Textarea
                  id="audience"
                  value={projectData.audience}
                  onChange={(e) => updateProjectData({ audience: e.target.value })}
                  placeholder="Who is this book for? Describe their background, experience level, and what they're looking for..."
                  className="min-h-[100px]"
                  maxLength={500}
                />
              </div>
            </div>
          )}

          {currentStep === 3 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="goals">Writing Goals *</Label>
                <Textarea
                  id="goals"
                  value={projectData.goals}
                  onChange={(e) => updateProjectData({ goals: e.target.value })}
                  placeholder="What do you want readers to achieve after reading this book? What outcomes are you aiming for?"
                  className="min-h-[100px]"
                  maxLength={500}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="voice_style">Voice & Style</Label>
                <Textarea
                  id="voice_style"
                  value={projectData.voice_style.join('\n')}
                  onChange={(e) => updateProjectData({ voice_style: e.target.value.split('\n').filter(s => s.trim()) })}
                  placeholder="Enter style preferences (one per line):
• Friendly and conversational
• Use practical examples
• Avoid technical jargon"
                  className="min-h-[100px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="must_haves">Must Include</Label>
                  <Textarea
                    id="must_haves"
                    value={projectData.must_haves.join('\n')}
                    onChange={(e) => updateProjectData({ must_haves: e.target.value.split('\n').filter(s => s.trim()) })}
                    placeholder="Requirements (one per line):
• Include checklists
• Use US English"
                    className="min-h-[80px]"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="must_nots">Must Avoid</Label>
                  <Textarea
                    id="must_nots"
                    value={projectData.must_nots.join('\n')}
                    onChange={(e) => updateProjectData({ must_nots: e.target.value.split('\n').filter(s => s.trim()) })}
                    placeholder="Restrictions (one per line):
• No medical advice
• Avoid buzzwords"
                    className="min-h-[80px]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="target_chapters">Target Number of Chapters</Label>
                <Input
                  id="target_chapters"
                  type="number"
                  min={5}
                  max={30}
                  value={projectData.target_chapters}
                  onChange={(e) => updateProjectData({ target_chapters: parseInt(e.target.value) || 10 })}
                />
              </div>
            </div>
          )}

          {currentStep === 4 && (
            <div className="space-y-6">
              <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-6 space-y-4">
                <h3 className="font-semibold text-lg flex items-center">
                  <BookOpen className="mr-2 h-5 w-5" />
                  {projectData.title}
                </h3>
                {projectData.subtitle && (
                  <p className="text-gray-600 dark:text-gray-400">{projectData.subtitle}</p>
                )}
                
                <div className="grid gap-4 text-sm">
                  <div>
                    <span className="font-medium">Type:</span>{' '}
                    {BOOK_TYPES.find(t => t.value === projectData.book_type)?.label}
                  </div>
                  <div>
                    <span className="font-medium">Brief:</span>
                    <p className="mt-1 text-gray-600 dark:text-gray-400">{projectData.brief}</p>
                  </div>
                  <div>
                    <span className="font-medium">Audience:</span>
                    <p className="mt-1 text-gray-600 dark:text-gray-400">{projectData.audience}</p>
                  </div>
                  <div>
                    <span className="font-medium">Goals:</span>
                    <p className="mt-1 text-gray-600 dark:text-gray-400">{projectData.goals}</p>
                  </div>
                  <div>
                    <span className="font-medium">Target Chapters:</span> {projectData.target_chapters}
                  </div>
                </div>
              </div>
            </div>
          )}
        </CardContent>
        <CardFooter className="flex justify-between">
          <Button
            variant="outline"
            onClick={handleBack}
            disabled={currentStep === 1 || isLoading}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>

          {currentStep < totalSteps ? (
            <Button
              onClick={handleNext}
              disabled={!isStepValid() || isLoading}
            >
              Next
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <Button
              onClick={handleCreate}
              disabled={!isStepValid() || isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create Project'
              )}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  )
}