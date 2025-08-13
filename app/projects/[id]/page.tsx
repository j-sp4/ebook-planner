import { createClient } from '@/lib/supabase/server'
import { notFound, redirect } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { BookOpen, Target, Users, FileText, ArrowRight } from 'lucide-react'
import Link from 'next/link'

interface ProjectPageProps {
  params: Promise<{ id: string }>
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    notFound()
  }

  const { data: project, error } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (error || !project) {
    notFound()
  }

  // Get outline count
  const { count: outlineCount } = await supabase
    .from('outlines')
    .select('*', { count: 'exact', head: true })
    .eq('project_id', id)

  // Get chapters count
  const { count: chaptersCount } = await supabase
    .from('chapters')
    .select('*', { count: 'exact', head: true })
    .eq('project_id', id)

  // Check if outline is locked
  const { data: lockedOutline } = await supabase
    .from('outlines')
    .select('locked')
    .eq('project_id', id)
    .eq('locked', true)
    .limit(1)
    .single()

  const getNextAction = () => {
    if (!outlineCount || outlineCount === 0) {
      return { href: `/projects/${id}/outline`, label: 'Create Outline' }
    }
    
    if (!lockedOutline) {
      return { href: `/projects/${id}/outline`, label: 'Finalize Outline' }
    }
    
    if (!chaptersCount || chaptersCount === 0) {
      return { href: `/projects/${id}/workbench/1`, label: 'Start Writing' }
    }
    return { href: `/projects/${id}/workbench`, label: 'Continue Writing' }
  }

  const nextAction = getNextAction()

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-3xl font-bold text-gray-900 dark:text-white">
            {project.title}
          </h2>
          {project.subtitle && (
            <p className="mt-2 text-lg text-gray-600 dark:text-gray-400">
              {project.subtitle}
            </p>
          )}
        </div>
        <Link href={nextAction.href}>
          <Button>
            {nextAction.label}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <BookOpen className="mr-2 h-5 w-5" />
              Book Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h4 className="font-medium text-sm text-gray-500 dark:text-gray-400">Type</h4>
              <p className="capitalize">{project.book_type.replace('_', ' ')}</p>
            </div>
            <div>
              <h4 className="font-medium text-sm text-gray-500 dark:text-gray-400">Brief</h4>
              <p className="text-sm">{project.brief}</p>
            </div>
            <div>
              <h4 className="font-medium text-sm text-gray-500 dark:text-gray-400">Target Chapters</h4>
              <p>{project.target_chapters} chapters</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Users className="mr-2 h-5 w-5" />
              Audience & Goals
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h4 className="font-medium text-sm text-gray-500 dark:text-gray-400">Target Audience</h4>
              <p className="text-sm">{project.audience}</p>
            </div>
            <div>
              <h4 className="font-medium text-sm text-gray-500 dark:text-gray-400">Goals</h4>
              <p className="text-sm">{project.goals}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Target className="mr-2 h-5 w-5" />
              Writing Style
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {project.voice_style && Array.isArray(project.voice_style) && project.voice_style.length > 0 ? (
              <div>
                <h4 className="font-medium text-sm text-gray-500 dark:text-gray-400 mb-2">Voice & Style</h4>
                <ul className="list-disc list-inside text-sm space-y-1">
                  {(project.voice_style as string[]).map((style, i) => (
                    <li key={i}>{style}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-gray-500">No specific style preferences set</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <FileText className="mr-2 h-5 w-5" />
              Progress
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600 dark:text-gray-400">Outline</span>
              <span className="font-medium">
                {outlineCount && outlineCount > 0 ? 'Complete' : 'Not started'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600 dark:text-gray-400">Chapters Written</span>
              <span className="font-medium">
                {chaptersCount || 0} / {project.target_chapters}
              </span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700 mt-2">
              <div
                className="bg-blue-600 h-2 rounded-full dark:bg-blue-400"
                style={{
                  width: `${((chaptersCount || 0) / project.target_chapters) * 100}%`
                }}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}