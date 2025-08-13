# Technical Implementation Plan - Ebook Creation Tool

## Executive Summary
A Next.js application with Supabase backend for creating ebooks through a guided wizard interface. Features include AI-powered chapter generation with continuity management, tiered pricing with usage limits, and export capabilities.

## Architecture Overview

### Tech Stack
- **Frontend**: Next.js 14 (App Router) + TypeScript + Tailwind CSS + shadcn/ui
- **Editor**: TipTap rich text editor
- **Backend**: Supabase (PostgreSQL + Auth + Storage + Realtime)
- **AI**: Vercel AI SDK with OpenAI GPT-5
- **Payments**: Stripe (subscriptions + usage-based billing)
- **Deployment**: Vercel (frontend) + Supabase Cloud

### Key Design Decisions
1. **Streaming AI Responses**: Use Vercel AI SDK's streaming for real-time chapter generation
2. **Continuity Ledger**: JSON document stored in PostgreSQL with efficient updates
3. **Migration Management**: Supabase migrations with version control
4. **Usage Limits**: Free tier allows 1 chapter + outline, paid tiers unlock full books

## Database Schema

```sql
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

-- Similar policies for other tables...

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
```

## Migration Management

```typescript
// lib/database/migrations/index.ts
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
    up: /* SQL from above */,
    down: /* DROP statements */
  }
];

// scripts/migrate.ts
// Run with: npm run db:migrate
```

## Pricing & Usage Limits

### Tier Structure
1. **Free Tier**
   - 1 project
   - Outline generation + 1 chapter
   - 5,000 tokens/month
   - Watermarked exports

2. **Starter ($19/month)**
   - 3 projects
   - 50,000 tokens/month
   - All export formats
   - Basic support

3. **Pro ($49/month)**
   - Unlimited projects
   - 200,000 tokens/month
   - Priority generation
   - Advanced features (style checker, plagiarism hints)

4. **Unlimited ($99/month)**
   - Everything in Pro
   - Unlimited tokens
   - API access
   - White-label exports

### Token Calculation
- GPT-5: ~$0.03 per 1K tokens
- Average chapter: ~3,000 tokens generated + 1,500 context = 4,500 tokens
- Full book (10 chapters): ~45,000 tokens

## API Routes Structure

```typescript
// app/api/auth/callback/route.ts - Supabase auth callback
// app/api/auth/logout/route.ts - Logout handler

// app/api/projects/route.ts - GET (list), POST (create)
// app/api/projects/[id]/route.ts - GET, PATCH, DELETE

// app/api/projects/[id]/outline/propose/route.ts - AI outline generation
// app/api/projects/[id]/outline/route.ts - GET, PATCH (save edits)
// app/api/projects/[id]/outline/lock/route.ts - POST (lock outline)

// app/api/projects/[id]/chapters/[index]/generate/route.ts - Stream chapter
// app/api/projects/[id]/chapters/[index]/route.ts - GET, PATCH
// app/api/projects/[id]/chapters/[index]/recap/route.ts - Generate recap
// app/api/projects/[id]/chapters/[index]/rewrite/route.ts - Partial rewrites

// app/api/projects/[id]/ledger/route.ts - GET, PATCH
// app/api/projects/[id]/export/route.ts - POST (generate export)

// app/api/stripe/webhook/route.ts - Stripe webhook handler
// app/api/stripe/checkout/route.ts - Create checkout session
// app/api/stripe/portal/route.ts - Customer portal
```

## AI Integration Strategy

### Vercel AI SDK Implementation

```typescript
// lib/ai/prompts.ts
export const SYSTEM_PROMPTS = {
  ghostwriter: `You are an expert ghostwriter. Follow the Outline and Continuity Ledger precisely. 
    Keep voice/style consistent. Never invent facts outside the Ledger. 
    Ask for missing specifics before assuming.`,
  
  outliner: `You are an expert book editor. Create structured, logical outlines that 
    progress naturally. Return only valid JSON.`,
  
  recapper: `You are a meticulous editor. Extract key information concisely 
    while maintaining context. Return only valid JSON.`
};

// lib/ai/chapter-generator.ts
import { openai } from '@ai-sdk/openai';
import { streamText } from 'ai';

export async function generateChapter({
  ledger,
  chapterOutline,
  userNotes,
  previousRecaps
}: GenerateChapterParams) {
  const result = await streamText({
    model: openai('gpt-5'),
    system: SYSTEM_PROMPTS.ghostwriter,
    prompt: formatChapterPrompt({ ledger, chapterOutline, userNotes, previousRecaps }),
    temperature: 0.7,
    maxTokens: 4000,
  });

  return result.toTextStreamResponse();
}
```

### Streaming Implementation
1. Use Server-Sent Events for real-time generation
2. Show token usage in real-time
3. Allow interruption/regeneration
4. Cache partial results in case of connection issues

## Component Architecture

```
app/
├── (auth)/
│   ├── login/
│   └── register/
├── (dashboard)/
│   ├── layout.tsx (with sidebar)
│   ├── projects/
│   │   ├── page.tsx (project list)
│   │   └── new/
│   └── settings/
├── projects/[id]/
│   ├── layout.tsx (project nav)
│   ├── page.tsx (redirect to setup or workbench)
│   ├── setup/
│   │   └── page.tsx (wizard)
│   ├── outline/
│   │   └── page.tsx (outline builder)
│   ├── workbench/
│   │   └── [chapter]/
│   │       └── page.tsx (editor)
│   ├── review/
│   │   └── page.tsx (final review)
│   └── export/
│       └── page.tsx (export options)
├── api/ (routes listed above)
└── page.tsx (landing)

components/
├── editor/
│   ├── TipTapEditor.tsx
│   ├── EditorToolbar.tsx
│   └── SelectionMenu.tsx
├── ledger/
│   ├── LedgerSidebar.tsx
│   └── LedgerEditor.tsx
├── generation/
│   ├── GenerationPanel.tsx
│   ├── StreamingOutput.tsx
│   └── TokenCounter.tsx
├── billing/
│   ├── UsageBar.tsx
│   └── UpgradePrompt.tsx
└── ui/ (shadcn components)

lib/
├── ai/
├── database/
├── stripe/
├── supabase/
└── utils/
```

## Security Considerations

1. **API Rate Limiting**: 
   - Implement per-user rate limits
   - Queue system for generation requests

2. **Token Usage Tracking**:
   - Real-time deduction from user quotas
   - Prevent overage with pre-flight checks

3. **Content Validation**:
   - Sanitize markdown before storage
   - Validate AI outputs for inappropriate content

4. **Data Privacy**:
   - Encrypt sensitive project data
   - GDPR compliance for exports/deletion

## Development Phases

### Phase 1: Foundation (Days 1-3)
- [ ] Initialize Next.js project with TypeScript
- [ ] Set up Supabase project and migrations
- [ ] Implement authentication flow
- [ ] Create basic project CRUD

### Phase 2: Project Setup Wizard (Days 4-5)
- [ ] Build multi-step wizard UI
- [ ] Implement project configuration storage
- [ ] Create source upload functionality

### Phase 3: Outline Builder (Days 6-7)
- [ ] AI outline generation with streaming
- [ ] Drag-and-drop outline editor
- [ ] Outline locking mechanism

### Phase 4: Chapter Workbench (Days 8-10)
- [ ] TipTap editor integration
- [ ] AI chapter generation
- [ ] Selection-based rewrites
- [ ] Continuity ledger sidebar

### Phase 5: Ledger & Continuity (Days 11-12)
- [ ] Automatic recap generation
- [ ] Ledger update system
- [ ] Continuity validation

### Phase 6: Export & Billing (Days 13-14)
- [ ] Markdown/DOCX export
- [ ] Stripe integration
- [ ] Usage tracking and limits

### Phase 7: Polish & Deploy (Days 15-16)
- [ ] Error handling and loading states
- [ ] Onboarding flow
- [ ] Performance optimization
- [ ] Deployment to Vercel

## Environment Variables

```env
# .env.local
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

OPENAI_API_KEY=

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=

NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## Testing Strategy

1. **Unit Tests**: Core business logic (ledger updates, token counting)
2. **Integration Tests**: API routes with mocked Supabase
3. **E2E Tests**: Critical user flows (create project, generate chapter, export)
4. **AI Output Tests**: Validate prompt consistency and output formats

## Monitoring & Analytics

1. **Vercel Analytics**: Page views, performance metrics
2. **Supabase Logs**: Database queries, auth events
3. **Custom Events**: AI usage, export stats, user journey
4. **Error Tracking**: Sentry integration for production

## Launch Checklist

- [ ] Domain and SSL setup
- [ ] Stripe production keys
- [ ] OpenAI production approval
- [ ] Supabase production project
- [ ] Terms of Service & Privacy Policy
- [ ] User documentation
- [ ] Support email setup
- [ ] Monitoring alerts configured