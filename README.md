# LittleSteps

A child development and parent support web app for families of young children (0–6), including autistic children and children with speech or developmental delays. Parents can track milestones, communication, sensory needs, feeding, behavior (CalmSteps), routines, emotions, sleep, health and therapy. The app also includes an AAC board, parent education, PDF reports and an AI assistant that runs on the server.

> LittleSteps supports observation and learning. It does **not** diagnose, prescribe therapy, recommend medication doses, or replace pediatricians and therapists.

## Stack

- Next.js 15 (App Router, server actions) with React 19 and TypeScript
- Tailwind CSS v4, Lucide icons and Recharts
- Supabase for Postgres, Auth and Storage, with Row Level Security on every table
- Zod and React Hook Form for validation
- jsPDF and jspdf-autotable for PDF reports
- The Anthropic SDK for the AI assistant, called only on the server
- PWA support: a web manifest, a service worker and an offline page

## Getting started

1. **Create a Supabase project** at <https://supabase.com>.
2. **Apply the database.** Run the files in `supabase/migrations/` in order, then `supabase/seed.sql`. Use either of these:
   - the Supabase CLI: `supabase link --project-ref <ref>`, then `supabase db push`, then run `seed.sql` in the SQL editor;
   - or paste each file into the SQL editor, in order.
3. **Configure Auth.** In Authentication → URL Configuration:
   - set the Site URL to your app URL;
   - add `<your-url>/auth/callback` to the redirect URLs.
4. **Set environment variables.** Copy `.env.example` to `.env.local` and fill it in (see the table below).
5. **Run the app:**
   ```bash
   npm install
   npm run dev
   ```
   If the Supabase variables are missing, the app opens a `/setup` page that explains what to set.
6. **Make yourself an admin.** Sign up, then run this in the SQL editor:
   ```sql
   update public.users set app_role = 'admin' where email = 'you@example.com';
   ```
   The SQL editor runs as the database owner, so the role-protection trigger allows this change.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | Supabase anon key. It is safe to expose because RLS protects all data. |
| `NEXT_PUBLIC_SITE_URL` | server | Public app URL, used for auth email redirects and caregiver invitation links |
| `ANTHROPIC_API_KEY` | **server only** | Enables the AI assistant. If it is empty, the assistant shows "not configured" and returns 503, and no AI output is ever faked. |
| `ANTHROPIC_MODEL` | server only (optional) | Model override. The default is `claude-opus-5-5`. |

Never prefix secrets with `NEXT_PUBLIC_`. The app never uses the Supabase service-role key.

## Testing

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # unit tests (validation, aggregation, AI safety helpers)
npm run test:db     # applies all migrations + seed to a throwaway local PostgreSQL and runs RLS tests
npm run build       # production build
```

`test:db` needs PostgreSQL 14+ binaries (`initdb`, `pg_ctl`, `psql`). It uses stubs for Supabase's `auth` and `storage` schemas (`supabase/tests/stubs.sql`). It checks the following:

- families are isolated from each other;
- caregivers only see the areas they were granted;
- revoked or expired access is denied;
- plan limits are enforced;
- users cannot upgrade their own plan or role;
- the audit log is written and stays private;
- AI usage is metered;
- reviewers cannot be faked.

### Manual test checklist

1. Sign up, then confirm your email if confirmation is enabled.
2. Add a child, or go to **My Children → Add demo child** to load clearly labelled sample data.
3. Add records in each module and check that the charts and dashboard update.
4. Go to **Profile → Sharing**, invite a second account and open the invite link while signed in as that account. Then check:
   - that account only sees the areas it was granted;
   - after the owner revokes access, the second account can no longer see the child.
5. Go to **Reports**, pick a type and date range, then download the PDF.
6. Set `ANTHROPIC_API_KEY` and ask the **AI Assistant** a question. Then check:
   - answers show an "AI-generated response" label;
   - library sources appear as [S1], [S2] and so on;
   - a message that mentions choking or a seizure brings up the emergency notice.
7. As an admin, open `/admin`:
   - change a user's plan;
   - record a professional review, then check that the reviewer's name appears on the article;
   - look at the audit log and the error list.
8. On a phone, use **Add to Home Screen** and check that the app installs as a PWA.

## Deploying (Vercel)

1. Import the repository into Vercel.
2. Add the environment variables above for the Production and Preview environments.
3. Deploy, then set `NEXT_PUBLIC_SITE_URL` and the Supabase Auth redirect URLs to the production domain.

The AI route sets `maxDuration = 120` seconds. On the Hobby plan the function limit is lower. If responses are cut off there, lower `max_tokens` in `src/app/api/ai/route.ts`.

## Security model

- **RLS on every table.**
  - Child data is reachable only by the owner or by an active, unexpired caregiver grant (`has_child_access(child, area, edit)`).
  - Grants can be limited to specific areas and to view-only access.
- **Private storage.**
  - The `child-media` bucket is private, and files are shown only through signed URLs that expire after one hour.
  - Paths are prefixed with the child's id, and storage policies reuse the same access check.
- **Protected fields.**
  - Triggers stop non-admins from changing role, plan, disabled status, AI usage, child ownership or review status.
  - Plan limits are enforced in the database: Free 1 child, Premium 5, Family 10. Demo children are excluded.
- **Audit log.**
  - The audit log records changes to child profiles, sharing, users, content, activities and reviews.
  - It also records admin page views and report exports.
  - Only admins can read the log, and nobody can edit or delete it from the app.
- **AI.**
  - The API key exists only on the server.
  - The child context is built from data the signed-in user is allowed to read, because RLS applies.
  - Usage is metered per plan in the database (`consume_ai_message`).
  - Conversations are stored per user.

## Content and safety rules

- Seeded articles, CalmSteps guides and activities are marked as **"LittleSteps content team (draft)" and "not yet professionally reviewed"**, and they cite real public sources (CDC, AAP, ASHA, NAS UK, Raising Children Network).
- An item shows a reviewer only after a staff member records a review in `/admin` with:
  - the reviewer's real name and credentials;
  - a confirmation that this person reviewed that version.
- Editing approved content creates a new version and returns it to "unreviewed".
- CalmSteps guidance is non-punitive. It never recommends restraint, punishment, forced compliance or stopping harmless stimming.
- Behavior records include an **Uncertain** flag. "Possible triggers" are always shown as the parent's observations, never as causes.
- When a milestone status moves backwards, the dashboard, AI context and reports flag a possible regression and recommend a professional assessment.
- Medication records store the instructions exactly as written on the prescription. The app never calculates doses.
- The AI assistant's system prompt does not allow it to:
  - diagnose;
  - name causes for behavior;
  - recommend doses or restrictive diets;
  - recommend punitive strategies.
  Messages that mention a possible emergency get a "call 911 / local emergency number" notice before any other text.
- The AI request turns on the API's server-side fallback (`fallbacks: "default"`). If the primary model declines a request, the API can retry it on a fallback model. If the response still ends in a refusal, the parent gets a neutral message that suggests their pediatrician or therapist.

## Subscription tiers

| Tier | Children | AI messages / month |
|---|---|---|
| Free | 1 | 20 |
| Premium | 5 | 300 |
| Family | 10 | 600 |

No payments are collected yet. Admins change plans manually in `/admin → Users & plans`.

## Project layout

```
src/app/(auth)        login, signup, password reset, caregiver invitations
src/app/(app)         dashboard and all modules (milestones, communication, calmsteps, …), admin
src/app/api/ai        server-side AI assistant endpoint
src/lib/modules.ts    declarative config for record forms/lists across modules
src/lib/actions       server actions (all validated with Zod, all subject to RLS)
src/lib/ai            assistant safety prompt, emergency detection, context building
src/lib/reports.ts    report builders (data only from saved records)
supabase/migrations   schema, security (RLS, triggers, RPCs), storage, demo-data function
supabase/seed.sql     AAC tiles, activity library, CalmSteps guides, articles (all marked draft/unreviewed)
supabase/tests        RLS test suite (run with npm run test:db)
```
