import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { ArrowLeft, BookOpen, FileText, Edit3, Package, Settings } from 'lucide-react'

interface ProjectLayoutProps {
  children: React.ReactNode
  params: Promise<{ id: string }>
}

export default async function ProjectLayout({ children, params }: ProjectLayoutProps) {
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

  const navItems = [
    { href: `/projects/${id}`, label: 'Overview', icon: BookOpen },
    { href: `/projects/${id}/outline`, label: 'Outline', icon: FileText },
    { href: `/projects/${id}/workbench`, label: 'Workbench', icon: Edit3 },
    { href: `/projects/${id}/export`, label: 'Export', icon: Package },
    { href: `/projects/${id}/settings`, label: 'Settings', icon: Settings },
  ]

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <Link href="/projects">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Projects
                </Button>
              </Link>
              <div className="border-l border-gray-200 dark:border-gray-700 h-6" />
              <div>
                <h1 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {project.title}
                </h1>
                <p className="text-sm text-gray-600 dark:text-gray-400 capitalize">
                  {project.status.replace('_', ' ')}
                </p>
              </div>
            </div>
          </div>
          <nav className="flex space-x-8 -mb-px">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center space-x-2 py-3 px-1 border-b-2 border-transparent hover:border-gray-300 dark:hover:border-gray-600 text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  )
}