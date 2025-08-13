import { redirect } from 'next/navigation'

interface WorkbenchPageProps {
  params: Promise<{ id: string }>
}

export default async function WorkbenchPage({ params }: WorkbenchPageProps) {
  const { id } = await params
  
  // Redirect to the first chapter
  redirect(`/projects/${id}/workbench/1`)
}