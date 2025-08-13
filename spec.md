# **Product in one line**

A guided “book studio” that helps anyone outline → draft → revise an ebook, chapter-by-chapter, while carrying forward key facts, style, and goals.

---

# **MVP pillars (keep it shippable)**

1. **Wizard, not chat.** A short setup flow that captures audience, goals, tone, structure.
2. **Locked outline.** Approve an outline first; chapters are generated against it.
3. **Continuity Ledger.** A tiny always-on context bundle (facts, style, characters, glossary, do/don’t) carried to every prompt.
4. **Chapter workbench.** Generate → accept → edit → summarize → update ledger → next.
5. **Lightweight exports.** Markdown & DOCX on day one; add EPUB later.
6. **Pay-as-you-go.** Stripe metered credits to cover model costs.

---

# **UX flow**

**1) Create Project**

- Book type: nonfiction guide / how-to / fiction (choose one).
- Audience & goal: “New managers; outcome: ship a practical 60-page handbook.”
- Voice & constraints: tone (friendly/authoritative), reading level, region (US/UK), taboo list (“avoid medical claims”).
- Sources (optional): paste notes/links; we’ll summarize into the Ledger.
- Characters/Entities (fiction) or Concepts/Sections (nonfiction).
- Length target: # chapters (e.g., 8–12), typical chapter length.

**2) Outline Builder**

- One click “Propose outline” (JSON list of chapters + 2–4 bullets each).
- Inline edit: add/move/rename chapters; lock when ready.
- Auto-generate **Title + Subtitle + Back-of-book blurb** (optional).

**3) Workbench (per chapter)**

- Left: **Continuity Ledger** (pinned), Outline, Prior chapter summaries.
- Center: rich editor (TipTap) with headings, callouts, references.
- Right: “Generate draft” with options:
    - Chapter goal (one-liner)
    - Include/avoid points
    - Detail level (brief / normal / deep)
- Actions: **Regenerate**, **Rewrite selection**, **Expand section**, **Shorten**, **Add examples**.
- After acceptance: “Create recap” → a 150–300 token summary & Ledger updates.

**4) Review & Polish**

- Auto **style consistency pass** (rewrite to match voice/reading level).
- “Continuity check” that flags contradictions against the Ledger.
- Global find/replace glossary (e.g., product names, terms).

**5) Export**

- Markdown + cover image + metadata (title, author, description).
- DOCX (simple, clean styles). EPUB in v2.

---

# **Continuity Ledger (the secret sauce)**

A compact JSON object persisted and passed to every generation:

```
{
  "book_brief": "What this book is about, audience, goals.",
  "voice_style": ["friendly", "no buzzwords", "explain with examples"],
  "must_haves": ["include checklists", "US English"],
  "must_nots": ["no medical advice"],
  "outline": [{ "ch": 1, "title": "..." }, ...],
  "entities": {
    "characters": [{ "id": "emma", "bio": "…", "goals": "…" }],
    "concepts": [{ "id": "okr", "definition": "…", "rules": "…" }]
  },
  "facts": [
    "Company is remote-first.",
    "Target reader has 2–5 years experience."
  ],
  "glossary": { "OKR": "Objectives and Key Results", "NPS": "…" },
  "recaps": { "1": "150–300 token recap of Chapter 1", "2": "…" }
}
```

- Keep it **small** (<1.5k tokens).
- After each chapter: run a quick extractor to update facts, entities, and add a new recap.
- For the next chapter prompt, include: book_brief, voice_style, must_haves/must_nots, current chapter outline item, last 2–3 recaps (never full text), and any relevant entities/facts.

---

# **Prompting strategy (MVP-friendly)**

**System prompt (constant):**

“You are an expert ghostwriter. Follow the Outline and Continuity Ledger precisely. Keep voice/style consistent. Never invent facts outside the Ledger. Ask for missing specifics before assuming.”

**Outline generation prompt:**

- Inputs: book_brief, audience, goals, preferred chapter count, constraints.
- Output schema: JSON with chapters:[{number,title,bullets}].

**Chapter generation prompt:**

- Inputs: Ledger subset + chapter item + chapter goal + user notes.
- Output schema: JSON with { title, key_points[], body_markdown, footnotes[], continuity_notes[] }.
- Post-process: write body_markdown to editor; merge continuity_notes into Ledger.

**Recap/extractor prompt (short):**

- Inputs: accepted chapter markdown.
- Output: { recap_200t, new_facts[], entity_updates[] }.

---

# **Data model (Supabase/Postgres)**

- users(id, email, plan, credits)
- projects(id, user_id, type, title, subtitle, brief, voice_style jsonb, status)
- outline(project_id, idx, title, bullets jsonb)
- chapters(id, project_id, idx, title, markdown, status, tokens_used, recap, continuity_notes jsonb, updated_at)
- ledger(project_id, jsonb) ← single row per project
- sources(id, project_id, kind, content, summary) ← optional notes/web text
- events(id, project_id, type, payload, created_at) ← audits & analytics
- exports(id, project_id, format, file_path, created_at)

---

# **Tech stack (fast to build)**

- **Frontend:** Next.js (App Router) + Tailwind + shadcn/ui + TipTap editor.
- **Auth:** Supabase Auth or Clerk (email/password + OAuth).
- **DB/Storage:** Supabase (Postgres + Storage for exports/covers).
- **AI:** OpenAI GPT-4.1 or 4o-mini for drafting; 4o-mini/high for extract/recap to save cost.
- **Embeddings (optional v2):** pgvector in Supabase if you later want semantic search across chapters; skip for MVP.
- **Jobs/Streaming:** Next.js Route Handlers with Server-Sent Events; use an Edge Runtime if you want snappy token streaming.
- **Payments:** Stripe (credits: e.g., “book tokens”).
- **Docx/EPUB:** docx npm for DOCX; add epub-gen later.

---

# **API surface (minimal)**

- POST /api/outline/propose → outline JSON
- POST /api/outline/update → save edits, lock
- POST /api/chapter/generate?idx=N → stream markdown
- POST /api/chapter/recap?idx=N → recap + ledger update
- POST /api/chapter/rewrite → targeted edits (selection + instruction)
- POST /api/export → compile & store file; return download URL

---

# **Editor UX details**

- Blocks: H1/H2/H3, callout, checklist, quote, code (for tech books), footnotes.
- **Selection actions:** Rewrite / Expand / Simplify / Tone shift. Runs a small prompt on just the selection + Ledger.
- **Status chips:** “Drafted”, “Edited”, “Recapped”, “Locked”.
- **Diff-on-regenerate:** Show changes before applying (accept/reject).

---

# **Implementation plan (10–14 days)**

**Day 1–2:** Project scaffolding

- Next.js + auth + shadcn; Supabase schema; basic Project create page.

**Day 3–4:** Wizard & Outline

- Capture brief/voice; propose outline; inline edits; lock.

**Day 5–7:** Chapter workbench

- TipTap editor; Generate + Regenerate + Accept; token streaming; autosave.

**Day 8:** Ledger engine

- Persist Ledger; recap/extractor function; auto-merge updates.

**Day 9:** Rewrite tools

- Selection-based prompts; diff preview.

**Day 10:** Export + billing

- Markdown/DOCX exports; Stripe credits; token metering.

**Day 11–12:** QA & guardrails

- Hallucination checks (see below), rate limiting, error states.

**Day 13–14:** Polish

- Empty states, shortcuts, tour, simple landing page.

---

# **Guardrails & quality**

- **No-guess rule:** If a chapter needs specifics (e.g., “Include 3 real case studies”), model returns TODO stubs that the user must fill; add a “Fill TODOs” button later.
- **Continuity checker:** Small post-pass that asks the model: “List any contradictions with Ledger.” Surface as warnings.
- **Originality guidance:** A pre-publish checklist (“Did you copy from sources?”). (Full plagiarism scan is a later add-on.)
- **Token discipline:** Always pass summaries & bullets, not entire previous chapters.

---

# **Pricing (simple)**

- Free project with 1 export watermark.
- Paid: $9 starter (up to X tokens), $29 pro (higher cap), or metered add-on credits. Show live “estimated cost” per chapter.

---

# **Stretch (after launch)**

- **EPUB + simple cover designer** (title, subtitle, author, colors, stock art).
- **Templates:** “30-day email course”, “Lead magnet”, “Fiction novella”.
- **Collaboration:** Commenting + share links (view/comment).
- **RAG sources:** Upload PDFs/notes; summarize into Ledger + cite.
- **Continuity graph (v2):** For fiction—characters, relationships, timeline, locations—small knowledge graph to aid prompts.
- **Audio export:** TTS audiobook draft.

---

# **Sample prompts (ready to paste)**

**Outline**

```
System: You are an expert book editor. Return only valid JSON.

User: Create a concise chapter outline.

BookBrief: {{brief}}
Audience: {{audience}}
Goals: {{goals}}
Constraints: {{constraints}}
ChaptersWanted: {{n}}

Output JSON schema:
{ "chapters": [ { "number": 1, "title": "", "bullets": ["", ""] } ] }
```

**Chapter Draft**

```
System: You are an expert ghostwriter. Follow the Outline and Continuity Ledger exactly.
Do not contradict facts. Keep the specified voice.

User:
Write Chapter {{idx}} as structured JSON.

ContinuityLedger (excerpt):
{{ledger_subset}}

CurrentChapter:
{ "title": "{{title}}", "bullets": {{bullets}}, "goal": "{{goal}}" }

UserNotes: {{notes}}

Output:
{
 "title": "",
 "key_points": ["", ""],
 "body_markdown": "…",
 "footnotes": [],
 "continuity_notes": ["new facts, entities, glossary additions or none"]
}
```

**Recap/Extractor**

```
System: You are a meticulous editor. Summarize and extract updates.

User:
Chapter text (markdown):
{{chapter_markdown}}

Output:
{ "recap_200t": "…", "new_facts": ["…"], "entity_updates": [{ "id":"emma", "add":"new detail" }] }
```

---

# **Why this will ship fast**

- No heavy vector plumbing on day one; summaries + a small Ledger keep prompts short and coherent.
- Single-page workbench and a tiny API surface.
- TipTap + shadcn gives you a polished editor quickly.
- Supabase = auth + DB + storage in one place.

If you want, I can turn this into a starter backlog (tickets by day) or spin up a minimal Next.js file structure for you.