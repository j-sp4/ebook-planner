import { createClient } from '@supabase/supabase-js'
import * as dotenv from 'dotenv'

// Load environment variables
dotenv.config({ path: '.env.local' })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing required environment variables')
  console.log('Using anon key instead...')
}

// Use anon key if service key is not available
const supabaseKey = supabaseServiceKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

async function resetTokenUsage(email?: string) {
  try {
    if (email) {
      // Reset specific user
      const { data, error } = await supabase
        .from('profiles')
        .update({ 
          monthly_tokens_used: 0,
          monthly_tokens_limit: 1000000 // Set to 1 million for development
        })
        .eq('email', email)
        .select()

      if (error) {
        console.error('Error updating profile:', error)
        return
      }

      console.log(`✓ Reset token usage for ${email}`)
      console.log(`  New limit: 1,000,000 tokens`)
    } else {
      // List all users and their token usage
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('email, monthly_tokens_used, monthly_tokens_limit, subscription_tier')

      if (error) {
        console.error('Error fetching profiles:', error)
        return
      }

      console.log('\nUser Token Usage:')
      console.log('================')
      for (const profile of profiles || []) {
        console.log(`Email: ${profile.email}`)
        console.log(`  Used: ${profile.monthly_tokens_used} / ${profile.monthly_tokens_limit}`)
        console.log(`  Tier: ${profile.subscription_tier}`)
        console.log('')
      }

      console.log('\nTo reset a specific user, run:')
      console.log('npm run tsx scripts/reset-tokens.ts user@example.com')
    }
  } catch (error) {
    console.error('Error:', error)
  }
}

// Get email from command line argument
const email = process.argv[2]
resetTokenUsage(email).then(() => process.exit(0))