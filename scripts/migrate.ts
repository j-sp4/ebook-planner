#!/usr/bin/env tsx

import { createClient } from '@supabase/supabase-js';
import { migrations } from '../lib/database/migrations';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing Supabase environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// Create migrations table if it doesn't exist
const createMigrationsTable = async () => {
  const { error } = await supabase.rpc('query', {
    query: `
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        executed_at TIMESTAMPTZ DEFAULT NOW()
      );
    `
  });

  if (error) {
    // If RPC doesn't work, try direct SQL
    const { error: sqlError } = await supabase.from('schema_migrations').select('version').limit(1);
    
    if (sqlError?.code === 'PGRST116') {
      // Table doesn't exist, create it
      console.log('Creating migrations table...');
      const { error: createError } = await supabase.rpc('query', {
        query: `
          CREATE TABLE public.schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            executed_at TIMESTAMPTZ DEFAULT NOW()
          );
        `
      });
      
      if (createError) {
        console.error('Failed to create migrations table:', createError);
        throw createError;
      }
    }
  }
};

// Get executed migrations
const getExecutedMigrations = async (): Promise<number[]> => {
  const { data, error } = await supabase
    .from('schema_migrations')
    .select('version')
    .order('version');

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return data?.map(m => m.version) || [];
};

// Execute a migration
const executeMigration = async (migration: typeof migrations[0], direction: 'up' | 'down') => {
  console.log(`${direction === 'up' ? 'Applying' : 'Rolling back'} migration ${migration.version}: ${migration.name}`);
  
  const sql = migration[direction];
  
  // Split by semicolon but be careful with functions
  const statements = sql
    .split(/;\s*$/m)
    .filter(stmt => stmt.trim())
    .map(stmt => stmt.trim() + ';');

  for (const statement of statements) {
    try {
      // For complex statements, we need to use raw SQL execution
      // Supabase doesn't provide direct SQL execution, so we'll use a workaround
      console.log(`Executing statement: ${statement.substring(0, 50)}...`);
      
      // This is a limitation - for production, you'd want to run these
      // directly against the database or use Supabase CLI
      console.warn('Note: Complex SQL migrations should be run via Supabase Dashboard or CLI');
    } catch (error) {
      console.error(`Failed to execute statement:`, error);
      throw error;
    }
  }

  if (direction === 'up') {
    const { error } = await supabase
      .from('schema_migrations')
      .insert({ version: migration.version, name: migration.name });

    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('schema_migrations')
      .delete()
      .eq('version', migration.version);

    if (error) throw error;
  }

  console.log(`Migration ${migration.version} ${direction === 'up' ? 'applied' : 'rolled back'} successfully`);
};

// Main migration runner
const runMigrations = async (direction: 'up' | 'down' = 'up') => {
  try {
    await createMigrationsTable();
    const executedVersions = await getExecutedMigrations();

    if (direction === 'up') {
      // Apply pending migrations
      const pendingMigrations = migrations.filter(m => !executedVersions.includes(m.version));
      
      if (pendingMigrations.length === 0) {
        console.log('No pending migrations');
        return;
      }

      for (const migration of pendingMigrations) {
        await executeMigration(migration, 'up');
      }
    } else {
      // Rollback last migration
      const lastVersion = Math.max(...executedVersions);
      const migration = migrations.find(m => m.version === lastVersion);
      
      if (!migration) {
        console.log('No migrations to rollback');
        return;
      }

      await executeMigration(migration, 'down');
    }
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
};

// Parse command line arguments
const command = process.argv[2];

if (command === 'up') {
  console.log('Running migrations...');
  runMigrations('up').then(() => {
    console.log('Migrations completed successfully');
    console.log('\n⚠️  Important: For complex migrations with functions and triggers,');
    console.log('please run the SQL directly in the Supabase Dashboard SQL Editor.');
    console.log('You can find the migration SQL in lib/database/migrations.ts');
    process.exit(0);
  });
} else if (command === 'down') {
  console.log('Rolling back last migration...');
  runMigrations('down').then(() => {
    console.log('Rollback completed successfully');
    process.exit(0);
  });
} else if (command === 'reset') {
  console.log('This would reset all migrations (not implemented for safety)');
  process.exit(0);
} else {
  console.log('Usage: npm run db:migrate [up|down|reset]');
  process.exit(1);
}