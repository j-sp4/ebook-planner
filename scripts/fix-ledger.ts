import { createClient } from '@supabase/supabase-js'
import * as dotenv from 'dotenv'

// Load environment variables
dotenv.config({ path: '.env.local' })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY!

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing required environment variables')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

async function fixLedgers() {
  console.log('Checking and fixing project ledgers...')

  // Get all projects
  const { data: projects, error: projectsError } = await supabase
    .from('projects')
    .select('id, brief, voice_style, constraints')

  if (projectsError) {
    console.error('Error fetching projects:', projectsError)
    return
  }

  console.log(`Found ${projects?.length || 0} projects`)

  for (const project of projects || []) {
    // Check if ledger exists
    const { data: ledger, error: ledgerError } = await supabase
      .from('ledgers')
      .select('*')
      .eq('project_id', project.id)
      .single()

    if (ledgerError?.code === 'PGRST116') {
      // No ledger found, create one
      console.log(`Creating ledger for project ${project.id}`)
      
      const { error: insertError } = await supabase
        .from('ledgers')
        .insert({
          project_id: project.id,
          data: {
            book_brief: project.brief || '',
            voice_style: project.voice_style || [],
            must_haves: (project.constraints as any)?.must_haves || [],
            must_nots: (project.constraints as any)?.must_nots || [],
            outline: [],
            entities: { characters: [], concepts: [] },
            facts: [],
            glossary: {},
            recaps: {}
          }
        })

      if (insertError) {
        console.error(`Error creating ledger for project ${project.id}:`, insertError)
      } else {
        console.log(`✓ Created ledger for project ${project.id}`)
      }
    } else if (ledger) {
      // Ledger exists, check if data structure is complete
      const ledgerData = ledger.data as any
      let needsUpdate = false
      const updatedData = { ...ledgerData }

      // Check and fix missing properties
      if (!ledgerData.book_brief) {
        updatedData.book_brief = project.brief || ''
        needsUpdate = true
      }
      if (!Array.isArray(ledgerData.voice_style)) {
        updatedData.voice_style = project.voice_style || []
        needsUpdate = true
      }
      if (!Array.isArray(ledgerData.must_haves)) {
        updatedData.must_haves = (project.constraints as any)?.must_haves || []
        needsUpdate = true
      }
      if (!Array.isArray(ledgerData.must_nots)) {
        updatedData.must_nots = (project.constraints as any)?.must_nots || []
        needsUpdate = true
      }
      if (!Array.isArray(ledgerData.outline)) {
        updatedData.outline = []
        needsUpdate = true
      }
      if (!ledgerData.entities || typeof ledgerData.entities !== 'object') {
        updatedData.entities = { characters: [], concepts: [] }
        needsUpdate = true
      }
      if (!Array.isArray(ledgerData.facts)) {
        updatedData.facts = []
        needsUpdate = true
      }
      if (!ledgerData.glossary || typeof ledgerData.glossary !== 'object') {
        updatedData.glossary = {}
        needsUpdate = true
      }
      if (!ledgerData.recaps || typeof ledgerData.recaps !== 'object') {
        updatedData.recaps = {}
        needsUpdate = true
      }

      if (needsUpdate) {
        console.log(`Updating ledger structure for project ${project.id}`)
        
        const { error: updateError } = await supabase
          .from('ledgers')
          .update({ data: updatedData })
          .eq('project_id', project.id)

        if (updateError) {
          console.error(`Error updating ledger for project ${project.id}:`, updateError)
        } else {
          console.log(`✓ Updated ledger for project ${project.id}`)
        }
      } else {
        console.log(`✓ Ledger for project ${project.id} is already complete`)
      }
    }
  }

  console.log('Done!')
}

fixLedgers().catch(console.error)