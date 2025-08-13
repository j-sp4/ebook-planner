# Quick Start Guide

## Initial Setup Commands

```bash
# 1. Create Next.js project
npx create-next-app@latest ebook-planner --typescript --tailwind --app --src-dir=false

# 2. Install dependencies
npm install @supabase/supabase-js @supabase/auth-helpers-nextjs
npm install @ai-sdk/openai ai
npm install stripe @stripe/stripe-js
npm install @tiptap/react @tiptap/starter-kit @tiptap/extension-placeholder
npm install react-hot-toast react-hook-form zod
npm install class-variance-authority clsx tailwind-merge
npm install lucide-react
npm install docx file-saver
npm install --save-dev @types/file-saver

# 3. Install shadcn/ui
npx shadcn-ui@latest init
npx shadcn-ui@latest add button card dialog form input label select textarea toast

# 4. Create Supabase project at https://app.supabase.com

# 5. Set up environment variables (copy .env.example to .env.local)

# 6. Run database migrations
npm run db:migrate

# 7. Start development server
npm run dev
```

## Project Structure to Create

```
ebook-planner/
├── app/
├── components/
├── lib/
│   ├── ai/
│   ├── database/
│   ├── stripe/
│   ├── supabase/
│   └── utils/
├── public/
├── scripts/
│   └── migrate.ts
├── types/
├── .env.example
├── .env.local
├── middleware.ts
└── package.json
```

## Next Steps

1. Set up Supabase project and get keys
2. Set up Stripe account and get keys
3. Get OpenAI API key with GPT-5 access
4. Follow the implementation phases in the technical plan