# Phase 1 Plan — Foundation (₹0)

**Status:** Plan for owner approval. Nothing built, installed or purchased.
**Date:** 28 November 2026 (revision 2)
**Builds on:** [ARCHITECTURE_AUDIT.md](./ARCHITECTURE_AUDIT.md)

Legend: ✅ verified · ⚠️ to confirm when the account is created.

### Revision 2 changes (after owner's four conditions)
1. **No backend server in Phase 1.** Render was removed: some Render accounts are asked for card verification. The phone app talks directly to Supabase, and Supabase's database isolation rules (RLS) enforce business separation. A backend server is added in Phase 3, when AI calls need server-side secrets.
2. **Root `package.json` is not touched.** It belongs to the existing review app. The new app has its own `package.json` inside `apps/web/`.
3. **Scope reduced to login + business separation + dashboard foundation.** Budget guard, audit log and settings screen moved to the phases that first need them (Phase 3/4).

---

## 1. Budget decision (owner, 28 Nov 2026)

| Rule | Value |
|---|---|
| Approach | Strict ₹0-first; free services wherever possible |
| Production ceiling | **₹500 / month** (initial) |
| Future ceiling | ₹1,500 / month, only after the system proves its value |
| Purchases / paid plans / card entry | **None without the owner's explicit approval** |
| Priority order | 1. Hosting · 2. Scheduled automation · 3. Core AI (text + vision) · 4. Image/video *generation* — limited, optional |
| **Phase 1 spend** | **₹0** |

### Planned use of the ₹500 (later phases — not Phase 1)

| Item | ₹0 tier (target) | Within ₹500 if needed |
|---|---|---|
| Always-on server (Phase 4+) | Oracle Cloud Always Free VM — ₹0 (needs card *verification*; owner decides) | Small paid VPS ≈ ₹450–550 ⚠️ — fallback only |
| Database + login | Supabase Free — ₹0 | — |
| Media storage (Phase 3+) | Supabase Storage 1 GB free → Cloudflare R2 10 GB free (needs card on file ⚠️; owner decides) | — |
| Text & vision AI (Phase 3+) | Gemini free tier + Groq free fallback — ₹0 | ₹0–200 if free quota runs out |
| AI image generation | **Off by default** | Capped at ~₹200 only when owner enables it |
| AI video generation | **Not used** — videos edited from own footage with FFmpeg (₹0) | — |

**Upgrade path to ₹1,500:** paid choices are configuration, not rewrites — same container moves to a paid server, spend caps are numbers in a settings table, Supabase Pro is a plan change on the same database.

---

## 2. Phase 1 goal

> The owner opens a free web address on an Android phone, signs in with an email code, installs the app to the home screen, switches between **Neeraj Jewellers**, **Radha Krishna Jewellers** and a **Combined** view, and sees an (empty) dashboard for each — with business data separation enforced by the database.

### In scope (only these)
1. **Authentication** — owner login by email one-time code; public sign-up disabled.
2. **Business separation** — two business records; every business table carries `business_id`; database rules let a user see only businesses they belong to; automated tests prove it.
3. **Master Dashboard foundation** — installable phone app (PWA) with login screen, business switcher, combined view and empty dashboard cards.
4. Supporting pieces needed to do the above safely: `.gitignore`, `.env.example`, automated tests on GitHub, free hosting of the phone app.

### Out of scope (later phases)
Backend server, budget guard, audit log, settings screen, product catalogue, uploads, any AI call, social media connections, scheduler, notifications, image/video processing.

### Existing review app — not modified
`server.js`, `public/`, the root `package.json` and their behaviour stay exactly as they are. New files go only in: `apps/web/`, `supabase/`, `docs/`, `.github/workflows/`, plus a new root `.gitignore` and `.env.example`. The review app has no database, so there is no review-app data to change. Work happens on a separate branch; nothing is merged to your main branch without your approval.

---

## 3. Free accounts needed for Phase 1

| # | Service | Used for | Card needed? | Cost |
|---|---|---|---|---|
| 1 | GitHub (already have) | Code + automated tests | No | ₹0 (private repos: 2,000 free CI minutes/month ⚠️) |
| 2 | **Supabase** Free | Database, login, separation rules | No — most sources incl. pricing page; one directory site disagrees ⚠️ | ₹0 |
| 3 | **Cloudflare** Free (Pages only) | Host the phone app at `*.pages.dev` | No — Cloudflare states "no credit card required" for Pages ✅ | ₹0 |

**Stop rule:** if any signup screen asks for a card, we stop and you decide. Fallback for hosting the phone app without a card: Supabase or Netlify free static hosting ⚠️ — checked only if needed.

Accounts for later phases (Oracle, R2, Meta app, Google Cloud/GBP form, Gemini key) are **not** created in Phase 1, except the GBP access form, which you may submit early because Google takes ~14 days — it costs nothing and needs no card.

---

## 4. Project structure (new files only)

```
neeraj-jeweller-app/
├─ server.js, public/, package.json   ← existing review app — NOT modified
├─ apps/web/                          ← new phone app (own package.json)
│  ├─ package.json
│  ├─ index.html, vite.config.ts
│  ├─ public/manifest.webmanifest, icons
│  └─ src/
│     ├─ supabase.ts                  ← Supabase client (public anon key only)
│     ├─ pages/Login.tsx
│     ├─ pages/Dashboard.tsx
│     └─ components/BusinessSwitcher.tsx
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/0001_foundation.sql  ← tables + separation rules + seed
│  └─ tests/separation.test.sql       ← database tests (pgTAP, built into Supabase CLI)
├─ docs/
├─ .github/workflows/ci.yml
├─ .gitignore                         ← new (repo has none today; .env could be committed by mistake)
└─ .env.example                       ← names of settings only, no values
```

---

## 5. Packages and dependencies (needs your approval)

All free and open-source. Installed **only inside `apps/web/`**, never into the review app. Nothing installed until you approve.

### Runtime packages (shipped in the phone app)

| Package | Licence | Purpose |
|---|---|---|
| `react` | MIT | Builds the screens (login, dashboard, switcher) |
| `react-dom` | MIT | Renders React screens in the browser |
| `@supabase/supabase-js` | MIT | Email-code login and reading business data from Supabase; database rules decide what it may see |

### Development-only packages (used to build/test; not shipped)

| Package | Licence | Purpose |
|---|---|---|
| `typescript` | Apache-2.0 | Catches mistakes before the app runs |
| `vite` | MIT | Builds the app into small static files for free hosting |
| `@vitejs/plugin-react` | MIT | Lets Vite build React screens |
| `vite-plugin-pwa` | MIT | Makes it installable on Android ("Add to Home screen") and loads fast |
| `tailwindcss` + `@tailwindcss/vite` | MIT | Mobile-first styling without writing a lot of CSS |
| `vitest` | MIT | Runs the app's automated tests |

### Tools (not npm packages in the app)

| Tool | Licence | Purpose |
|---|---|---|
| Supabase CLI (run via `npx supabase`) | MIT | Applies database migrations; runs the separation tests |
| Docker (only inside GitHub's CI machine) | — | Runs a temporary local Supabase so tests never touch real data |
| Node.js 20+ (already required by review app) | — | Runs the build tools |

### Deliberately not added
Backend framework (Fastify/Express for new code), Redis, ORMs, state-management libraries, UI component kits, analytics/tracking scripts, any AI SDK, any paid SDK.

**Total: 3 runtime packages, 7 development packages, 1 CLI.**

---

## 6. Database (Phase 1 tables only)

```sql
create table businesses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,          -- 'neeraj' | 'radha-krishna'
  name text not null,
  type text not null check (type in ('gold_silver','artificial')),
  created_at timestamptz not null default now()
);

create table user_business (
  user_id uuid not null references auth.users on delete cascade,
  business_id uuid not null references businesses on delete cascade,
  role text not null check (role in ('owner','staff')),
  primary key (user_id, business_id)
);

alter table businesses   enable row level security;
alter table user_business enable row level security;

create policy member_reads_business on businesses for select
  using (id in (select business_id from user_business where user_id = auth.uid()));

create policy user_reads_own_links on user_business for select
  using (user_id = auth.uid());
-- No insert/update/delete policies: the phone app cannot change these tables.
-- Every future business table gets the same business_id + policy pattern.
```

**Seed:** the two businesses. After your first login, your user is linked to both as `owner` with one SQL statement run once from the Supabase dashboard.

**Separation tests (`supabase/tests/separation.test.sql`):**
- A user linked only to Neeraj sees 1 business, never Radha Krishna.
- A logged-out request sees 0 businesses.
- A logged-in user cannot insert, update or delete businesses or links.

---

## 7. Login & security

- Supabase **email one-time code** — no password to remember or leak.
- **Public sign-up disabled** in Supabase settings; only invited emails can log in.
- The phone app holds only Supabase's *public* (anon) key, which is safe to ship because the database rules above restrict everything. The secret service key is **never** in the app or the repository.
- New `.gitignore` blocks `.env`, `node_modules`, build output.
- HTTPS provided free by Cloudflare Pages and Supabase.
- Note: Supabase's built-in email sender is rate-limited on the free plan (a few emails per hour ⚠️) — fine for one owner; no paid email service needed.

---

## 8. Phone app screens

1. **Login** — enter email → enter 6-digit code.
2. **Dashboard** — top bar with switcher: *Neeraj Jewellers / Radha Krishna Jewellers / Combined*. Empty cards: "Products", "Upcoming posts", "Awaiting approval", each saying "Coming in Phase X".
3. Selected business is remembered on the phone between visits.

Design targets: works on a 360 px wide screen, large tap targets, readable on Chrome for Android, installable.

---

## 9. Automated checks & hosting (₹0)

- **GitHub Actions** on every push: type-check, app tests, database separation tests (temporary local Supabase in Docker). Runs only on GitHub's free minutes.
- **Cloudflare Pages** builds `apps/web` → `https://<name>.pages.dev`.
- **Database changes** applied only through migration files, so every change is reviewable in Git.

---

## 10. Task breakdown

| # | Task | Output | Check |
|---|---|---|---|
| 1 | Add `.gitignore`, `.env.example` | Safe repo | `.env` can't be committed |
| 2 | Migration: two tables, rules, seed | `supabase/migrations/0001_foundation.sql` | Separation tests pass |
| 3 | Phone app scaffold + PWA manifest | `apps/web` | Builds; installable |
| 4 | Login screen (email code) | `Login.tsx` | Wrong code rejected; sign-up blocked |
| 5 | Business switcher + combined view + empty dashboard | `Dashboard.tsx`, `BusinessSwitcher.tsx` | Shows only linked businesses |
| 6 | CI workflow | `.github/workflows/ci.yml` | Green on push |
| 7 | Create free Supabase project, apply migration, disable sign-up | Live database | Owner linked to both businesses |
| 8 | Deploy to Cloudflare Pages | Live URL | Owner logs in on own phone |
| 9 | Confirm review app unchanged | `git diff` shows no changes to `server.js`, `public/`, root `package.json` | Empty diff |

Steps 7–8 need you to create the two free accounts (or share access); I will walk you through each screen.

---

## 11. Completion criteria

- [ ] Owner signs in on an Android phone at the live URL and installs the app.
- [ ] Switcher shows both businesses + Combined; each view shows only its own business.
- [ ] Separation tests pass in CI (cross-business read blocked, logged-out read blocked, writes blocked).
- [ ] No secret in the repository.
- [ ] Review app files unchanged (empty diff).
- [ ] Bills: ₹0. No card entered anywhere.

---

## 12. Risks

| Risk | Mitigation |
|---|---|
| A signup asks for a card | Stop and ask owner; use a card-free fallback host. |
| Supabase free project pauses after 7 days without activity ✅ | Owner opens the app weekly; resume is one click in the dashboard; from Phase 4 the scheduler keeps it active. |
| Free-plan email limits | One owner only; enough for Phase 1. |
| Free service changes terms | Standard Postgres + static files — portable to other hosts. |
