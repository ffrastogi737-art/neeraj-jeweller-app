# Phase 1 Plan — Foundation (₹0)

**Status:** Plan for owner approval. Nothing built, installed or purchased.
**Date:** 28 November 2026
**Builds on:** [ARCHITECTURE_AUDIT.md](./ARCHITECTURE_AUDIT.md)

Legend: ✅ verified earlier · ⚠️ to confirm when the account is created.

---

## 1. Budget decision (owner, 28 Nov 2026)

| Rule | Value |
|---|---|
| Approach | Strict ₹0-first; free services wherever possible |
| Production ceiling | **₹500 / month** (initial) |
| Future ceiling | ₹1,500 / month, only after the system proves its value |
| Purchases / paid plans | **None without the owner's explicit approval** |
| Priority order | 1. Hosting · 2. Scheduled automation · 3. Core AI (text + vision) · 4. Image/video *generation* — limited, optional |
| Phase 1 spend | **₹0** |

### How the ₹500 is planned to be used (later phases, not Phase 1)

| Item | ₹0 tier (target) | Within ₹500 if needed |
|---|---|---|
| Always-on server | Oracle Cloud Always Free VM — ₹0 | Small paid VPS ≈ ₹450–550 ⚠️ (would use almost the whole budget, so only as fallback) |
| Database + login | Supabase Free — ₹0 | — |
| Media storage | Supabase Storage 1 GB free → Cloudflare R2 10 GB free | — |
| Text & vision AI | Gemini free tier + Groq free fallback — ₹0 | ₹0–200 if free quota runs out |
| AI image generation | **Off by default** | Capped at ~₹200 (≈ 50–60 images) only when owner enables it |
| AI video generation | **Not used.** Videos are edited from your own footage with FFmpeg (₹0) | — |
| Domain | Free `*.pages.dev` subdomain | ~₹70/month equivalent, optional |

**Upgrade path to ₹1,500:** every paid choice is a config switch, not a rewrite — same Docker image moves from Oracle to a paid VPS, the image-generation cap is a number in the settings table, and Supabase Pro is a plan change on the same database.

---

## 2. Phase 1 goal

> The owner opens a real web address on an Android phone, signs in, installs the app to the home screen, switches between **Neeraj Jewellers** and **Radha Krishna Jewellers**, and sees an (empty) dashboard for each — with business data isolation and the budget guard already enforced underneath.

### In scope
- Project skeleton (TypeScript), database schema + isolation rules, owner login, PWA shell with business switcher, health check, CI, free deployment, budget guard skeleton, audit log, secrets handling.

### Out of scope (later phases)
- Product catalogue, uploads, AI calls, social media connections, scheduler/queue, notifications, image/video processing.

### Existing review app
Left **untouched and working** at its current path until you decide on it (see audit §2). The new code lives in new folders; nothing in `server.js` or `public/` changes in Phase 1.

---

## 3. Free accounts needed (owner creates; ₹0)

| # | Service | Used for | Card needed? | Phase |
|---|---|---|---|---|
| 1 | GitHub (have) | Code, CI (free minutes) | No | 1 |
| 2 | **Supabase** Free | Database, login, isolation rules | No ⚠️ | 1 |
| 3 | **Cloudflare** Free | Host the phone app (Pages), DNS, later R2 & cron | No for Pages; **R2 asks for a card on file** ⚠️ | 1 (Pages), 3 (R2) |
| 4 | **Render** Free | Host the API in Phase 1 only (sleeps when idle — fine before we have a scheduler) | No ⚠️ | 1 |
| 5 | Oracle Cloud Always Free | Always-on server from Phase 4 | **Yes — card verification (temporary hold, no charge)** ⚠️ | 4 |
| 6 | Google AI Studio | Gemini key (already used by review app) | No | 3 |
| 7 | Meta developer app | Instagram / Facebook | No | 0 → 6 |
| 8 | Google Cloud project + GBP access form | Google Business Profile | No for the form | 0 → 6 |

Rule: **any service that asks for a card is paused until you approve.** Card verification is not a purchase, but you decide.

Why Render in Phase 1 rather than Oracle: Phase 1 has no scheduled jobs, so a sleeping free host costs nothing and needs no card. We move the API to the always-on server in Phase 4 (when the scheduler arrives) — same Docker image, no code change.

---

## 4. Project structure

```
neeraj-jeweller-app/
├─ server.js, public/          ← existing review app, unchanged
├─ apps/
│  ├─ api/                     ← Fastify + TypeScript backend
│  │  ├─ src/server.ts         ← /health, /me, /businesses, /settings/budget
│  │  ├─ src/auth.ts           ← verifies Supabase login token
│  │  ├─ src/budget.ts         ← budget guard (reads caps, records usage)
│  │  └─ test/
│  └─ web/                     ← React + Vite PWA
│     ├─ src/pages/Login.tsx
│     ├─ src/pages/Dashboard.tsx
│     ├─ src/components/BusinessSwitcher.tsx
│     └─ public/manifest.webmanifest
├─ supabase/migrations/        ← SQL schema + isolation rules, versioned
├─ docs/
├─ .env.example                ← names of secrets only, no values
├─ .gitignore                  ← new (repo has none today: .env would be committable)
└─ .github/workflows/ci.yml
```

One `package.json` with npm workspaces (`apps/*`). No shared-package layer until something is actually shared.

---

## 5. Dependencies to install (needs your approval — all free, open-source)

| Package | Where | Why |
|---|---|---|
| typescript, tsx | both | Type safety; run TS without a build step in dev |
| fastify, @fastify/cors | api | HTTP server |
| @supabase/supabase-js | api, web | Login + database client |
| zod | api | Validate every request (and later every AI output) |
| react, react-dom, vite, @vitejs/plugin-react | web | Phone app |
| vite-plugin-pwa | web | Install-to-home-screen, offline shell |
| tailwindcss | web | Mobile-first styling |
| vitest | both | Tests |
| supabase CLI (dev only) | local | Run migrations |

Not added: Redis, ORMs, state-management libraries, UI kits, OpenAI SDK (the unused `openai` package stays only because the review app's `package.json` lists it; removal is the owner's call with the review app).

---

## 6. Database (Phase 1 tables only)

```sql
create table businesses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,            -- 'neeraj' | 'radha-krishna'
  name text not null,
  type text not null check (type in ('gold_silver','artificial')),
  brand_kit jsonb not null default '{}',
  languages text[] not null default '{Hinglish,English}',
  paused boolean not null default false, -- "stop all publishing" switch, used from Phase 6
  created_at timestamptz default now()
);

create table user_business (
  user_id uuid references auth.users on delete cascade,
  business_id uuid references businesses on delete cascade,
  role text not null check (role in ('owner','staff')),
  primary key (user_id, business_id)
);

create table budget_settings (          -- one row; caps are config, not code
  id int primary key default 1 check (id = 1),
  monthly_cap_inr int not null default 500,
  image_gen_enabled boolean not null default false,
  image_gen_cap_inr int not null default 0
);

create table usage_events (
  id bigserial primary key,
  business_id uuid references businesses,
  provider text not null, units numeric not null, cost_inr numeric not null default 0,
  at timestamptz default now()
);

create table audit_log (
  id bigserial primary key,
  business_id uuid references businesses,
  actor text not null,                  -- 'user:<id>' | 'agent:<name>' | 'system'
  action text not null, detail jsonb, at timestamptz default now()
);
```

**Isolation rules (Row-Level Security) — enabled on every table with `business_id`:**

```sql
alter table businesses enable row level security;
create policy member_reads_business on businesses for select
  using (id in (select business_id from user_business where user_id = auth.uid()));
-- same pattern for usage_events, audit_log and every future business table
```

The API also checks membership itself (defence in depth): a request for a business the user doesn't belong to returns 403 even if a policy were wrong.

**Seed:** the two businesses; owner linked to both as `owner`.

---

## 7. Login & security

- Supabase **email one-time code** login (no password to remember or leak).
- **Sign-ups disabled**; only the owner's email (and later invited staff) can log in.
- API verifies the Supabase token on every request; service-role key exists **only** on the server.
- Secrets in host environment variables only; `.env.example` lists names; new `.gitignore` blocks `.env`.
- HTTPS everywhere (Cloudflare Pages and Render provide it free).
- Every login, business switch and settings change → `audit_log`.

---

## 8. Budget guard (skeleton now, enforced from Phase 3)

```
canSpend(businessId, estimateInr) →
  monthTotal = sum(usage_events.cost_inr this calendar month, all businesses)
  if monthTotal + estimateInr > budget_settings.monthly_cap_inr → refuse + audit + (later) notify
recordUsage(...) → insert usage_events
```

Free-tier calls are recorded with `cost_inr = 0` so we can see how close we are to free limits. Image generation additionally requires `image_gen_enabled = true`, which defaults to **off**.

Phase 1 test: with cap ₹500 and ₹499 recorded, a ₹2 estimate is refused.

---

## 9. Phone app (PWA) screens

1. **Login** — email → 6-digit code.
2. **Dashboard** — top bar with business switcher (Neeraj / Radha Krishna / Combined), empty cards for "Products", "Upcoming posts", "Awaiting approval", "This month's AI spend: ₹0 of ₹500".
3. **Settings** — budget cap and image-generation toggle (owner only).

Installable from Chrome on Android ("Add to Home screen"), works on a 360 px wide screen, large tap targets, Hindi/English UI labels where useful.

---

## 10. CI & deployment (₹0)

- **GitHub Actions:** on every push → install, type-check, run tests. ⚠️ Free minutes apply to private repos (public repos unlimited).
- **Web:** Cloudflare Pages builds `apps/web` → `https://<name>.pages.dev`.
- **API:** Render free web service from a Dockerfile in `apps/api`. Cold start after idle ≈ under a minute ⚠️ — acceptable for Phase 1 only.
- **Database migrations:** applied with the Supabase CLI from the developer machine/CI; never edited by hand in the dashboard.

---

## 11. Task breakdown (order of work)

| # | Task | Output | Test / check |
|---|---|---|---|
| 1 | Add `.gitignore`, `.env.example`, workspace `package.json` | Safe repo | `.env` not trackable |
| 2 | Supabase migration: tables + RLS + seed | `supabase/migrations/0001_foundation.sql` | SQL test: user of A cannot select B |
| 3 | API skeleton: `/health`, auth middleware, `/me`, `/businesses` | `apps/api` | Unauthenticated → 401; wrong business → 403 |
| 4 | Budget guard + `/settings/budget` | `budget.ts` | ₹499 + ₹2 refused; image gen off refuses |
| 5 | Audit log writes | in API | Login/switch rows appear |
| 6 | PWA: login, switcher, dashboard, settings | `apps/web` | Works at 360 px; installable (Lighthouse PWA check) |
| 7 | CI workflow | `.github/workflows/ci.yml` | Green on push |
| 8 | Deploy web (Pages) + API (Render) | Live URLs | Owner logs in on own phone |
| 9 | Verify review app still works | — | Existing `/api/generate-review` unchanged |

---

## 12. Completion criteria (Phase 1 is done when…)

- [ ] Owner signs in on an Android phone at the live URL and installs the app.
- [ ] Switching business changes the dashboard header and data source.
- [ ] Automated tests prove: no cross-business reads, 401/403 behaviour, budget refusal.
- [ ] No secret in the repository; `.env` ignored.
- [ ] CI green.
- [ ] Monthly cost shown in dashboard: **₹0**, and actual bills: ₹0.
- [ ] Existing review app unaffected.

---

## 13. Risks in Phase 1

| Risk | Mitigation |
|---|---|
| Supabase free project pauses after 7 days idle ✅ | Owner uses the app; from Phase 4 the scheduler touches the DB daily. A free GitHub Actions daily ping as backup. |
| Render free sleeps | Accepted in Phase 1; replaced by always-on server in Phase 4. |
| A free service changes its terms | All hosts are swappable (Docker image, standard Postgres). |
| Oracle needs card verification | Not needed until Phase 4; decision deferred to you. |

---

## 14. Owner actions before build starts (Phase 0, all ₹0)

1. Approve this Phase 1 plan and the dependency list (§5).
2. Create Supabase and Cloudflare accounts (no card) — or allow me to guide you step by step.
3. Confirm both Instagram accounts are **Professional** and linked to each shop's Facebook Page.
4. Submit Google Business Profile "Application for Basic API Access" (slowest item, ~14 days).
5. Decide on the existing review app (keep as is / change to "own words" / remove) — not blocking Phase 1.
