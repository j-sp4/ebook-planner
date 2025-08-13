export interface Migration {
  version: number;
  name: string;
  up: string;
  down: string;
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: `
      -- Users table (extends Supabase auth.users)
      CREATE TABLE public.profiles (
        id UUID REFERENCES auth.users(id) PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        stripe_customer_id TEXT UNIQUE,
        subscription_tier TEXT DEFAULT 'free' CHECK (subscription_tier IN ('free', 'starter', 'pro', 'unlimited')),
        monthly_tokens_used INTEGER DEFAULT 0,
        monthly_tokens_limit INTEGER DEFAULT 5000, -- Free tier limit
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Projects table
      CREATE TABLE public.projects (
        id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        subtitle TEXT,
        book_type TEXT NOT NULL CHECK (book_type IN ('nonfiction_guide', 'how_to', 'fiction')),
        brief TEXT NOT NULL,
        audience TEXT NOT NULL,
        goals TEXT NOT NULL,
        voice_style JSONB DEFAULT '[]'::jsonb,
        constraints JSONB DEFAULT '{}'::jsonb,
        target_chapters INTEGER DEFAULT 10,
        status TEXT DEFAULT 'setup' CHECK (status IN ('setup', 'outlining', 'drafting', 'revising', 'completed')),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Continuity Ledger (single row per project)
      CREATE TABLE public.ledgers (
        project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE PRIMARY KEY,
        data JSONB NOT NULL DEFAULT '{
          "book_brief": "",
          "voice_style": [],
          "must_haves": [],
          "must_nots": [],
          "outline": [],
          "entities": {"characters": [], "concepts": []},
          "facts": [],
          "glossary": {},
          "recaps": {}
        }'::jsonb,
        token_count INTEGER DEFAULT 0,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Outline table
      CREATE TABLE public.outlines (
        id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
        chapter_index INTEGER NOT NULL,
        title TEXT NOT NULL,
        bullets JSONB DEFAULT '[]'::jsonb,
        locked BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(project_id, chapter_index)
      );

      -- Chapters table
      CREATE TABLE public.chapters (
        id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
        chapter_index INTEGER NOT NULL,
        title TEXT NOT NULL,
        content TEXT, -- Markdown content
        status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'generating', 'draft', 'edited', 'recapped', 'final')),
        tokens_used INTEGER DEFAULT 0,
        generation_params JSONB DEFAULT '{}'::jsonb, -- Store generation settings
        recap TEXT,
        continuity_notes JSONB DEFAULT '[]'::jsonb,
        version INTEGER DEFAULT 1,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(project_id, chapter_index, version)
      );

      -- Sources table (optional user inputs)
      CREATE TABLE public.sources (
        id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK (type IN ('note', 'link', 'file')),
        content TEXT NOT NULL,
        summary TEXT,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- AI Generation Events (for analytics and debugging)
      CREATE TABLE public.ai_events (
        id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
        user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
        event_type TEXT NOT NULL CHECK (event_type IN ('outline_generate', 'chapter_generate', 'chapter_rewrite', 'recap_generate', 'export')),
        tokens_used INTEGER NOT NULL,
        model TEXT NOT NULL,
        cost_cents INTEGER,
        payload JSONB DEFAULT '{}'::jsonb,
        error TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Exports table
      CREATE TABLE public.exports (
        id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
        format TEXT NOT NULL CHECK (format IN ('markdown', 'docx', 'epub')),
        file_path TEXT NOT NULL,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Stripe webhook events (for idempotency)
      CREATE TABLE public.stripe_events (
        id TEXT PRIMARY KEY,
        processed BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Indexes
      CREATE INDEX idx_projects_user_id ON public.projects(user_id);
      CREATE INDEX idx_chapters_project_id ON public.chapters(project_id);
      CREATE INDEX idx_ai_events_user_id ON public.ai_events(user_id);
      CREATE INDEX idx_ai_events_created_at ON public.ai_events(created_at);

      -- RLS Policies
      ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.ledgers ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.outlines ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.sources ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.ai_events ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.exports ENABLE ROW LEVEL SECURITY;

      -- Profiles policies
      CREATE POLICY "Users can view own profile" ON public.profiles
        FOR SELECT USING (auth.uid() = id);

      CREATE POLICY "Users can update own profile" ON public.profiles
        FOR UPDATE USING (auth.uid() = id);

      -- Projects policies
      CREATE POLICY "Users can view own projects" ON public.projects
        FOR SELECT USING (auth.uid() = user_id);

      CREATE POLICY "Users can create own projects" ON public.projects
        FOR INSERT WITH CHECK (auth.uid() = user_id);

      CREATE POLICY "Users can update own projects" ON public.projects
        FOR UPDATE USING (auth.uid() = user_id);

      CREATE POLICY "Users can delete own projects" ON public.projects
        FOR DELETE USING (auth.uid() = user_id);

      -- Ledgers policies
      CREATE POLICY "Users can view own ledgers" ON public.ledgers
        FOR SELECT USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = ledgers.project_id 
          AND projects.user_id = auth.uid()
        ));

      CREATE POLICY "Users can manage own ledgers" ON public.ledgers
        FOR ALL USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = ledgers.project_id 
          AND projects.user_id = auth.uid()
        ));

      -- Outlines policies
      CREATE POLICY "Users can view own outlines" ON public.outlines
        FOR SELECT USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = outlines.project_id 
          AND projects.user_id = auth.uid()
        ));

      CREATE POLICY "Users can manage own outlines" ON public.outlines
        FOR ALL USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = outlines.project_id 
          AND projects.user_id = auth.uid()
        ));

      -- Chapters policies
      CREATE POLICY "Users can view own chapters" ON public.chapters
        FOR SELECT USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = chapters.project_id 
          AND projects.user_id = auth.uid()
        ));

      CREATE POLICY "Users can manage own chapters" ON public.chapters
        FOR ALL USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = chapters.project_id 
          AND projects.user_id = auth.uid()
        ));

      -- Sources policies
      CREATE POLICY "Users can view own sources" ON public.sources
        FOR SELECT USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = sources.project_id 
          AND projects.user_id = auth.uid()
        ));

      CREATE POLICY "Users can manage own sources" ON public.sources
        FOR ALL USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = sources.project_id 
          AND projects.user_id = auth.uid()
        ));

      -- AI Events policies
      CREATE POLICY "Users can view own ai_events" ON public.ai_events
        FOR SELECT USING (user_id = auth.uid());

      CREATE POLICY "Users can create own ai_events" ON public.ai_events
        FOR INSERT WITH CHECK (user_id = auth.uid());

      -- Exports policies
      CREATE POLICY "Users can view own exports" ON public.exports
        FOR SELECT USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = exports.project_id 
          AND projects.user_id = auth.uid()
        ));

      CREATE POLICY "Users can manage own exports" ON public.exports
        FOR ALL USING (EXISTS (
          SELECT 1 FROM public.projects 
          WHERE projects.id = exports.project_id 
          AND projects.user_id = auth.uid()
        ));

      -- Functions
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ language 'plpgsql';

      -- Triggers
      CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

      CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON public.projects
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

      CREATE TRIGGER update_ledgers_updated_at BEFORE UPDATE ON public.ledgers
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

      CREATE TRIGGER update_chapters_updated_at BEFORE UPDATE ON public.chapters
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

      -- Function to create profile on user signup
      CREATE OR REPLACE FUNCTION public.handle_new_user()
      RETURNS trigger AS $$
      BEGIN
        INSERT INTO public.profiles (id, email)
        VALUES (new.id, new.email);
        RETURN new;
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;

      -- Trigger to create profile on auth.users insert
      CREATE TRIGGER on_auth_user_created
        AFTER INSERT ON auth.users
        FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
    `,
    down: `
      -- Drop triggers
      DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
      DROP TRIGGER IF EXISTS update_chapters_updated_at ON public.chapters;
      DROP TRIGGER IF EXISTS update_ledgers_updated_at ON public.ledgers;
      DROP TRIGGER IF EXISTS update_projects_updated_at ON public.projects;
      DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;

      -- Drop functions
      DROP FUNCTION IF EXISTS public.handle_new_user();
      DROP FUNCTION IF EXISTS update_updated_at_column();

      -- Drop tables in reverse order
      DROP TABLE IF EXISTS public.stripe_events;
      DROP TABLE IF EXISTS public.exports;
      DROP TABLE IF EXISTS public.ai_events;
      DROP TABLE IF EXISTS public.sources;
      DROP TABLE IF EXISTS public.chapters;
      DROP TABLE IF EXISTS public.outlines;
      DROP TABLE IF EXISTS public.ledgers;
      DROP TABLE IF EXISTS public.projects;
      DROP TABLE IF EXISTS public.profiles;
    `
  }
];