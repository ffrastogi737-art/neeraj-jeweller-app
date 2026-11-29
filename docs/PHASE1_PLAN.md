# Phase 1 Plan — Foundation (₹0)

**Status:** Revision 4 approved by owner. Phase 1 built on the development branch — **not deployed, not merged**.
**Date:** 28 November 2026 (revision 4, updated to match the build)
**Builds on:** [ARCHITECTURE_AUDIT.md](./ARCHITECTURE_AUDIT.md)

Legend: ✅ verified in official docs · ⚠️ to confirm on screen when the account is created.

### Revision history
- **Rev 2:** removed backend server (Render may ask for card verification); root `package.json` left untouched; scope cut to login + business separation + dashboard foundation.
- **Rev 3:** exact owner-account creation steps with public sign-up disabled; Supabase default email limits (team members only, 2 emails/hour); corrected inactivity-pause policy and a ₹0 keep-alive; strict card stop rule; review-app guarantee restated.
- **Rev 4 (approved):** keep-alive moved from a GitHub scheduled workflow to a Cloudflare Worker cron (GitHub schedules run only on the default branch, and nothing is merged to main without approval); `keepalive()` hardened to Supabase's recommended pattern; keep-alive stated as best-effort.
- **Build update:** sections 3, 6, 7, 9, 10, 11, 13 and 14 updated to match the files actually built; differences listed in §17.
- **Post-audit corrections (approved F-1 + F-3):** §7 corrected — `config.jsonc` is local-only, the email template must be verified before the login flow can be relied on, the 60-second resend cooldown is frontend-only, OTP length is 6–10 digits per live settings; §13 documents the new browser security headers file (`apps/web/public/_headers`). No login code changed.
- **Magic-link login (approved Option B):** the live project uses Supabase's default Magic Link email template, which cannot be edited without a custom email sender, so login now uses the emailed **link** instead of a typed code. `Login.tsx` no longer has a code box and sends `emailRedirectTo` = the app's own address; `supabase.ts` pins `flowType: "implicit"` and shows a fixed message for expired or used links. Sections 2, 7, 9, 11, 12, 14, 15 and 16 updated. All security and rate-limit protections kept.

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

> The owner opens a free web address on an Android phone, signs in by tapping an emailed login link, installs the app to the home screen, switches between **Neeraj Jewellers**, **Radha Krishna Jewellers** and a **Combined** view, and sees an (empty) dashboard for each — with business data separation enforced by the database.

### In scope (only these)
1. **Authentication** — owner login by an emailed one-time **magic link**; public sign-up must be switched off **in the live Supabase dashboard** (§7.1, §7.5).
2. **Business separation** — two business records; every business table carries `business_id`; database rules let a user see only businesses they belong to; automated tests prove it.
3. **Master Dashboard foundation** — installable phone app (PWA) with login screen, business switcher, combined view and empty dashboard cards.
4. Supporting pieces needed to do the above safely: `.gitignore`, `.env.example`, automated tests on GitHub, free hosting of the phone app, a free, best-effort daily database keep-alive (§8).

### Out of scope (later phases)
Backend server, budget guard, audit log, settings screen, staff logins, custom email (SMTP), product catalogue, uploads, any AI call, social media connections, scheduler, notifications, image/video processing.

---

## 3. Existing review app — guaranteed untouched

- **Not modified:** `server.js`, the `public/` folder, the root `package.json` — not edited, moved, renamed, reformatted or deleted.
- **No new dependencies** are added to the root `package.json`; nothing is installed at the repository root.
- **No data affected:** the review app has no database; its environment variables (`GEMINI_API_KEY`, `GROQ_API_KEY`, `GOOGLE_REVIEW_URL`, `PORT`) are not changed.
- **Behaviour unchanged:** `server.js` serves only `public/`, so new folders (`apps/`, `supabase/`) are never served or loaded by it.
- **New files only in:** `apps/web/`, `supabase/`, `docs/`, `.github/workflows/`, plus a new root `.gitignore` and `.env.example` (neither is read by the review app).
- **Proof:** `git diff dcf4bf6 -- server.js public package.json` must be empty (`dcf4bf6` = last commit before Phase 1); this check runs in CI on every push.
- Work stays on a separate branch; nothing is merged to the main branch without the owner's approval.

---

## 4. Strict account-verification rule

Applies to Supabase, Cloudflare, GitHub and every later service:

1. If any signup, project-creation or deploy screen **asks for card details, billing details, a payment method, a trial or an upgrade — stop immediately.**
2. **No card details are entered.** No paid plan, add-on, trial or "spend cap off" setting is activated.
3. The owner is told exactly which screen asked and why; the owner decides the next step.
4. Card-free alternatives are proposed only after stopping, and nothing is switched without the owner's approval.

---

## 5. Free accounts needed for Phase 1

| # | Service | Used for | Card needed? | Cost |
|---|---|---|---|---|
| 1 | GitHub (already have) | Code, automated tests (on push — runs on any branch) | No | ₹0 (private repos: 2,000 free Actions minutes/month ⚠️) |
| 2 | **Supabase** Free | Database, login, separation rules | Not expected (most sources say no; one directory site disagrees ⚠️) | ₹0 |
| 3 | **Cloudflare** Free (Pages only) | Host the phone app at `*.pages.dev` | No — Cloudflare states "no credit card required" for Pages ✅ | ₹0 |
| 3a | Cloudflare **Workers** Free (same account) | Daily keep-alive cron (§8.2) | Not expected — Workers Free is the default plan ⚠️; **stop rule §4** applies | ₹0 |

The **owner creates the Supabase account with the owner email** — this matters for login emails (§7). Supabase Free allows 2 active projects; Phase 1 uses 1.

---

## 6. Project structure (new files only)

```
neeraj-jeweller-app/
├─ server.js, public/, package.json   ← existing review app — NOT modified
├─ apps/web/                          ← new phone app (own package.json)
│  ├─ package.json
│  ├─ package-lock.json
│  ├─ index.html, tsconfig.json
│  ├─ vite.config.ts                  ← also generates the PWA manifest
│  ├─ public/icons/icon-192.png, icon-512.png   ← placeholders until Phase 2
│  ├─ public/_headers                 ← Cloudflare Pages security headers (§13)
│  └─ src/
│     ├─ main.tsx, App.tsx, index.css
│     ├─ supabase.ts                  ← Supabase client (public anon key only)
│     ├─ lib.ts, lib.test.ts          ← selection/resend/error helpers + unit tests
│     ├─ pages/Login.tsx
│     ├─ pages/Dashboard.tsx
│     └─ components/BusinessSwitcher.tsx
├─ supabase/
│  ├─ config.jsonc                    ← LOCAL Supabase dev/test config only; not applied to the live project (§7.1)
│  ├─ migrations/20261128000000_foundation.sql  ← tables + separation rules + seed + keep-alive
│  ├─ owner_link.sql                  ← one-time owner link (§7.2 step 5), run by owner; not a migration
│  └─ tests/
│     ├─ separation.test.sql          ← 23 plain-SQL assertions, run with psql
│     └─ local_supabase_stub.sql      ← test-only stand-in for Supabase auth/roles on plain Postgres
├─ docs/
├─ .github/workflows/
│  └─ ci.yml                          ← tests + review-app-untouched check
├─ workers/keepalive/
│  └─ index.js                        ← ~15-line Cloudflare Worker, daily cron (§8.2); reviewed in Git, pasted into the Cloudflare dashboard
├─ .gitignore                         ← new (repo has none today; .env could be committed by mistake)
└─ .env.example                       ← names of settings only, no values
```

---

## 7. Authentication — how the first owner account is created

### 7.1 Facts this design accounts for
- **Default email sender only delivers to members of the Supabase organisation's team.** Any other address gets "Email address not authorized." ✅
- **Default email sender rate limit: 2 emails per hour, for the whole project** (Supabase's rate-limits page; the SMTP page has shown a different figure, so we plan for the stricter 2/hour). Over the limit, login returns error `over_email_send_rate_limit` (HTTP 429). ✅
- With public sign-up disabled, a login request for an unknown email does **not** create an account. ✅
- **`supabase/config.jsonc` is local-only.** It configures the Supabase CLI's local copy used for development and CI tests. It is **not** applied to the live project (that would need an explicit `supabase config push`, which this plan does not use). Live sign-up and authentication settings exist only in the Supabase dashboard and must be set and checked there. Committing a setting to Git does **not** protect the live project.
- **Login uses the emailed magic link (decided 29 Nov 2026).** The live project sends Supabase's default *Magic Link* template, which contains only a link (`{{ .ConfirmationURL }}`), and the template cannot be edited without a custom email sender. So the app does not ask for a typed code: the owner taps the link in the email, Supabase checks it, and returns the browser to the app address already signed in. No custom SMTP or paid service is needed.
- **How the app handles the link:** `signInWithOtp` is called with `shouldCreateUser: false` and `emailRedirectTo` = the app's own address (`window.location.origin`). The Supabase client is pinned to `flowType: "implicit"` with `detectSessionInUrl: true`, so it reads the login from the returning address and removes it from the address bar. The implicit flow is used because the stricter PKCE flow only works if the link opens in the same browser that requested it, which Android email apps do not guarantee.
- **Redirect address must be allowed:** Supabase only returns to the **Site URL** or an address on the **Redirect URLs** list (Authentication → URL Configuration). The Site URL must be set to the live `https://<name>.pages.dev` address, otherwise the link points to the default `localhost`.
- **Expired or already-used links:** Supabase reports them in the returning address. The app shows a fixed message ("This login link has expired or was already used. Request a new link.") and never displays text taken from the address, because anyone can craft a link with their own wording.
- **Limits:** tap the link on the same phone that will use the app (the login is saved in that phone's Chrome, which the installed app shares). Email security scanners that open links automatically can use up a one-time link; Gmail normally does not. With the implicit flow the login token is briefly in the address (never sent to a server; the client removes it at once).

### 7.2 Step by step
1. **Owner creates the Supabase account using the owner email.** That makes the owner email the organisation owner — a team member — so Supabase's free default sender is allowed to deliver login links to it. No paid or custom SMTP needed.
2. Owner creates one Free project (region: Mumbai `ap-south-1` ⚠️ if offered on Free).
3. In **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up"; keep Email enabled. (`supabase/config.jsonc` has the same setting but it only affects the local test copy — it does **not** change the live project. This dashboard switch is the only live control; check on screen that it is off after saving.)
3a. In **Authentication → URL Configuration**, set **Site URL** to the live `https://<name>.pages.dev` address once it exists (add it under Redirect URLs too if Supabase rejects the return). The default Magic Link template is used unchanged.
4. In **Authentication → Users → Add user → Create new user**: enter the owner email and tick **Auto Confirm User**. This creates the account directly from the dashboard, **sends no email**, and works while sign-up is disabled. No password is needed for link login; if the form requires one, use a long random one and do not store it anywhere.
5. In **SQL Editor**, run `supabase/owner_link.sql` (owner replaces `OWNER_EMAIL_HERE` with their email) to link that user to both businesses as `owner`.
6. On the phone: open the app → enter owner email → **Send login link** → Supabase emails a one-time link (counts as **1 of 2 emails/hour**) → open the email **on the same phone** and tap the link → the app opens signed in.
7. The app calls login with `shouldCreateUser: false`, so even a mistake in settings cannot create new accounts from the login screen.

### 7.3 Staying inside 2 emails per hour
- A successful login keeps you signed in on that phone (Supabase refreshes the session automatically); **you do not need a new link every time** you open the app — only on a new device, after signing out, or if the session is revoked.
- The login screen has a **60-second resend cooldown that is enforced only in the frontend** (`apps/web/src/lib.ts`, `Login.tsx`). It is a usability measure, **not** server-side security or rate limiting: anyone holding the public key can call Supabase's auth endpoint directly and bypass it. The real limits are Supabase's (including the 2-emails-per-hour project cap) and **must be read from the live dashboard** (Authentication → Rate Limits). When Supabase returns a 429 the app shows: *"Too many login link requests. Please wait up to an hour and try again."*
- Normal use (one phone, occasional new login) needs **far fewer than 2 emails/hour**.
- CI never contacts the live project, so it uses none of its email quota.

### 7.4 Known limits (accepted for Phase 1)
- **Only the owner can log in in Phase 1.** Staff emails would also have to be Supabase organisation team members to receive login links, which would give them access to the Supabase dashboard (the whole database). We will **not** do that.
- When staff logins are needed (Phase 2+), the option is a free custom SMTP sender. Examples to evaluate then: Brevo free plan, or a Gmail account's SMTP with an app password ⚠️. **Not set up without the owner's approval**, and only if it is free and needs no card.
- If you are ever locked out by the 2/hour limit, waiting an hour fixes it; the Supabase dashboard (logged in with the owner's own Supabase account) remains available throughout.

### 7.5 Live Supabase settings to verify before deployment — all NOT VERIFIED today
No live project exists yet, so none of the following has been checked. Each must be read on screen in the dashboard and recorded at deployment time; this plan does not assume any value.
- "Allow new users to sign up" is **off**.
- Anonymous sign-ins are **off**.
- The Site URL (and Redirect URLs, if needed) point to the live app address.
- The login link expiry actually configured.
- The live rate limits (Authentication → Rate Limits), including the email cap.
- The default email sender delivers to the owner's address.

---

## 8. Supabase inactivity — corrected

**Correction to rev 2:** "Opening the app once a week" is **not** a reliable way to prevent pausing and has been removed.

### 8.1 Actual policy (Supabase docs, as of Nov 2026)
- A **Free** project is paused when it has **too little database activity over a 7-day period.** ✅ Supabase does not publish the exact threshold; staff have said it counts real database activity (queries/transactions), not just connections ⚠️.
- Supabase emails a warning before pausing and a notice when it pauses ✅ (to the Supabase account email, i.e. the owner).
- **While paused:** the phone app cannot log in or load data; the review app is unaffected (it does not use Supabase).
- **Data is kept.** A paused project can be **resumed from the dashboard (select project → Resume) for up to 1 year after pausing**, returning with its data and settings ✅. Resume takes a few minutes.
- After that period it can no longer be resumed from the dashboard ⚠️ — another reason for the keep-alive and, from Phase 4, regular backups.
- Paid plans are never paused — **not used; would need owner approval.**

### 8.2 ₹0 keep-alive — **best-effort, not a guarantee**

**Why not GitHub Actions:** GitHub runs `schedule:` workflows **only from the repository's default branch** ✅. Our work stays on a separate branch and nothing is merged into `main` or the default branch changed without the owner's approval, so a scheduled workflow on our branch would **never run**. It has been removed from the plan.

**Chosen approach: Cloudflare Worker with a Cron Trigger (free).**
- A tiny Worker (`workers/keepalive/index.js`, ~15 lines, no npm packages) runs **once a day** (cron `17 3 * * *` UTC ≈ 08:47 IST) and sends one HTTPS request to Supabase: `POST /rest/v1/rpc/keepalive` with the project's **public** anon/publishable key.
- It lives in the **same free Cloudflare account** already used for Pages. It runs independently of Git branches, so **nothing is merged into `main`**, and the default branch is not changed.
- The code is committed on our branch for review, then the **owner pastes it into the Cloudflare dashboard** (Workers → Create → paste → add Cron Trigger → add the key as an encrypted variable). No CLI install. Deployment happens **only after the owner approves**.
- Free-plan fit: 5 cron triggers per account, 100,000 requests/day, 10 ms CPU per run ✅ — this uses 1 trigger and 1 request/day.
- `keepalive()` performs a real write (updates one timestamp) — database activity, not just a connection.

**Limitations, stated plainly:**
1. **Best-effort only.** Supabase does not publish what activity level prevents pausing and may change its policy. A daily write is very likely to be enough but is **not guaranteed**.
2. Cloudflare cron runs are not guaranteed to the minute and could occasionally be missed ⚠️; once a day leaves ~6 days of margin.
3. Failures are **not emailed automatically** on the free plan ⚠️ — they appear only in the Worker's logs. Supabase's own pause-warning email (to the owner) is the backstop.
4. It is one more thing deployed outside the repo: if the Worker code changes in Git, the owner must paste it again.
5. If Cloudflare Workers asks for a card at any point → **stop rule §4**; we then fall back to option C below.

**Alternatives considered (not chosen):**

| Option | How | Limitation |
|---|---|---|
| A. GitHub scheduled workflow on our branch | — | **Does not work**: schedules run only on the default branch. |
| B. Merge only `keepalive.yml` into `main` | A one-file PR you review and merge | Touches `main`; needs your explicit approval; GitHub also disables schedules after 60 days of no repo activity (public repos) ⚠️. Available if you prefer it — **not done unless you ask**. |
| C. No automated keep-alive in Phase 1 | Rely on Supabase's warning email; resume from dashboard if paused | App may be down until resumed (data kept, resumable up to 1 year ✅). Acceptable while only the owner uses it. |
| D. `pg_cron` inside Supabase | Database schedules its own write | Unclear whether internal activity counts toward Supabase's check ⚠️ — not relied on. |

- From Phase 4, the always-on server's scheduler adds daily database activity as well.

---

## 9. Packages and dependencies (needs your approval)

All free and open-source. Installed **only inside `apps/web/`**, never at the repository root or into the review app. Nothing installed until you approve.

### Runtime packages (shipped in the phone app)

| Package | Licence | Purpose |
|---|---|---|
| `react` | MIT | Builds the screens (login, dashboard, switcher) |
| `react-dom` | MIT | Renders React screens in the browser |
| `@supabase/supabase-js` | MIT | Magic-link login and reading business data from Supabase; database rules decide what it may see |

### Development-only packages (used to build/test; not shipped)

| Package | Licence | Purpose |
|---|---|---|
| `typescript` | Apache-2.0 | Catches mistakes before the app runs |
| `vite` | MIT | Builds the app into small static files for free hosting |
| `@vitejs/plugin-react` | MIT | Lets Vite build React screens |
| `vite-plugin-pwa` | MIT | Makes it installable on Android ("Add to Home screen") and loads fast |
| `tailwindcss` + `@tailwindcss/vite` | MIT | Mobile-first styling without writing a lot of CSS |
| `vitest` | MIT | Runs the app's automated tests |
| `@types/react`, `@types/react-dom` | MIT | Type definitions TypeScript needs for React (added during build, see §17) |

### Tools (not npm packages in the app)

| Tool | Licence | Purpose |
|---|---|---|
| Supabase CLI 3.4.0 (CI only, via `supabase/setup-cli`) | MIT | Starts a temporary local Supabase database with the migration applied, for the tests |
| Docker (only inside GitHub's CI machine) | — | Runs a temporary local Supabase so tests never touch real data or the live email quota |
| Node.js 20+ (already required by review app) | — | Runs the build tools |

The keep-alive Worker uses the built-in `fetch` in Cloudflare Workers — no npm package and no CLI (`wrangler` is **not** installed; code is pasted in the dashboard).

### Deliberately not added
Backend framework, Redis, ORMs, state-management libraries, UI component kits, analytics/tracking scripts, any AI SDK, any paid SDK, any SMTP/email service.

**Total: 3 runtime packages, 9 development packages, 1 CLI.**

---

## 10. Database (Phase 1 objects only)

Exact contents of `supabase/migrations/20261128000000_foundation.sql`:

```sql
-- Phase 1 foundation: businesses, membership, separation rules, keep-alive.
-- Apply to the live project only after owner approval.

-- ---------------------------------------------------------------
-- Businesses and membership
-- ---------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  type text not null check (type in ('gold_silver', 'artificial')),
  created_at timestamptz not null default now()
);

create table public.user_business (
  user_id uuid not null references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  primary key (user_id, business_id)
);

alter table public.businesses enable row level security;
alter table public.user_business enable row level security;

-- Supabase grants all table privileges to anon/authenticated by default.
-- Phase 1: logged-out users get nothing; logged-in users may only read.
revoke all on table public.businesses, public.user_business from public, anon, authenticated;
grant select on table public.businesses, public.user_business to authenticated;

create policy member_reads_business on public.businesses
  for select to authenticated
  using (id in (select ub.business_id from public.user_business ub where ub.user_id = auth.uid()));

create policy user_reads_own_links on public.user_business
  for select to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete policies or grants: the app cannot change these tables.

insert into public.businesses (slug, name, type) values
  ('neeraj', 'Neeraj Jewellers', 'gold_silver'),
  ('radha-krishna', 'Radha Krishna Jewellers', 'artificial');

-- ---------------------------------------------------------------
-- Keep-alive (best-effort protection against free-plan pausing)
-- ---------------------------------------------------------------
create table public.heartbeat (
  id int primary key check (id = 1),
  at timestamptz not null
);
insert into public.heartbeat values (1, now());
alter table public.heartbeat enable row level security;  -- no policies
revoke all on table public.heartbeat from public, anon, authenticated;

create function public.keepalive()
  returns void
  language sql
  volatile
  security definer
  set search_path = ''
as $$
  update public.heartbeat set at = now() where id = 1;
$$;

-- Supabase grants EXECUTE on new public functions to anon/authenticated by default,
-- so revoking from PUBLIC alone is not enough.
revoke execute on function public.keepalive() from public, anon, authenticated;
grant execute on function public.keepalive() to anon;
```

**Seed:** the two businesses. The owner link (§7.2 step 5) is run once after the owner user exists.

**Separation tests (`supabase/tests/separation.test.sql`):**
- A user linked only to Neeraj sees 1 business (Neeraj) and only their own membership; a user linked only to Radha Krishna sees only Radha Krishna.
- The owner (linked to both) sees 2 businesses — the Combined view; a user with no links sees 0.
- A logged-out request is **refused** (permission denied) for businesses and memberships.
- A logged-in user cannot insert, update or delete businesses, or add or delete memberships.
- `anon` can call `public.keepalive()`; `authenticated` cannot (permission denied).
- `anon` and `authenticated` cannot select, insert, update or delete `public.heartbeat` directly.
- `public.keepalive()` takes **zero arguments** (checked in the catalogue: `pronargs = 0`) and has `search_path=""` in its settings (`proconfig`).
- After calling `keepalive()`, every business table is unchanged (row count and contents compared before/after).

**What `keepalive()` can and cannot do — confirmed by design and by the tests above:**
- **No parameters:** declared `keepalive()` with no arguments, so a caller cannot pass any input.
- **One operation only:** its body is a single fixed `UPDATE public.heartbeat SET at = now() WHERE id = 1` — no dynamic SQL, no `EXECUTE`, no other statements, returns nothing.
- **No business data:** it does not reference `businesses`, `user_business` or any other table; with `search_path = ''` no unqualified name can be redirected to another object.
- **Who can call it:** only `anon` (plus the database owner/service roles that Supabase always has). Worst case if someone else obtains the public anon key: they can refresh one timestamp — they gain no data and change nothing else.
- Supabase's security advisor will list it as "anon can execute a security definer function" (lint 0028) — **expected and intentional**, recorded here.

---

## 11. Security summary

- Emailed one-time magic-link login (implicit flow; link errors shown as fixed text only). Public sign-up must be switched off **in the live Supabase dashboard** — that is the real control (`config.jsonc` only affects the local test copy). `shouldCreateUser: false` only stops this app's own login screen from creating accounts; it does not stop someone calling Supabase directly if sign-up were on.
- Browser security headers (CSP, `nosniff`, referrer, frame and permissions policies) via `apps/web/public/_headers` (§13).
- Phone app holds only the public anon key; the database rules restrict everything. The secret service key is **never** in the app, the repository or GitHub secrets.
- New `.gitignore` blocks `.env`, `node_modules`, build output.
- HTTPS provided free by Cloudflare Pages and Supabase.
- No staff are added to the Supabase organisation.

---

## 12. Phone app screens

1. **Login** — email → **Send login link** → "open the email on this phone and tap the link"; 60 s resend cooldown (frontend only — a usability measure, not rate limiting); clear messages for the email limit and for expired or used links.
2. **Dashboard** — top bar with switcher: *Neeraj Jewellers / Radha Krishna Jewellers / Combined*. Empty cards: "Products", "Upcoming posts", "Awaiting approval", each saying "Coming in Phase X".
3. Selected business is remembered on the phone between visits.

Design targets: works on a 360 px wide screen, large tap targets, readable on Chrome for Android, installable.

---

## 13. Automated checks & hosting (₹0)

- **`ci.yml`** on every push, four jobs:
  - `review-app-untouched` — §3 check;
  - `web` — type-check, unit tests, build;
  - `db-postgres` — migration + database tests on plain Postgres 16 with the test stub;
  - `db-supabase` — migration + database tests on a temporary local Supabase database (Docker).
- **Cloudflare Worker cron** once a day (§8.2) — independent of Git branches; nothing merged to `main`.
- **Cloudflare Pages** builds `apps/web` → `https://<name>.pages.dev`.
- **Database changes** applied only through migration files, so every change is reviewable in Git.

### Browser security headers (`apps/web/public/_headers`)
- Vite copies the file into `dist/`; Cloudflare Pages applies it to every response. It has no effect on other hosts or on `vite preview`.
- Headers set: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and a `Permissions-Policy` that disables camera, microphone, geolocation, payment, USB, serial, HID, MIDI, motion sensors and screen capture.
- CSP: everything is `'self'` (scripts, styles, fonts, manifest, service worker) except `connect-src`, which adds exactly one Supabase host; `img-src` also allows `data:` and `blob:`; `object-src 'none'`, `frame-ancestors 'none'`, `base-uri` and `form-action` are `'self'`. No `unsafe-inline`, no `unsafe-eval`, no wildcards.
- **Placeholder, must be replaced before deployment:** no live Supabase project exists, so `connect-src` contains the placeholder host `https://replace-with-project-ref.invalid` (a reserved name that can never resolve). Until it is replaced with the real `https://<project-ref>.supabase.co`, the app can reach nothing but itself and login fails closed. Replacing it is a one-line edit of `_headers` and needs the owner's approval at deployment time.
- Realtime (`wss://`) is not used in Phase 1; add it only when a feature needs it. Revisit `camera=()` in Phase 3 if the app ever opens the camera directly (a normal file picker does not need it).
- Limits: this reduces the damage of script injection (login tokens are kept in browser local storage by Supabase's client) but does not replace safe coding. The headers served by the live URL must be checked after deployment.

---

## 14. Task breakdown

| # | Task | Output | Check |
|---|---|---|---|
| 1 | Add `.gitignore`, `.env.example` | Safe repo | `.env` can't be committed |
| 2 | Migration: tables, rules, seed, keep-alive | `supabase/migrations/20261128000000_foundation.sql` | Separation tests pass |
| 3 | Phone app scaffold + PWA manifest | `apps/web` | Builds; installable |
| 4 | Login screen (magic link, frontend-only resend cooldown, 429 and expired-link messages) | `Login.tsx`, `supabase.ts` | Link returns signed in; expired link shows a fixed message; unknown email gets no account |
| 5 | Business switcher + combined view + empty dashboard | `Dashboard.tsx`, `BusinessSwitcher.tsx` | Shows only linked businesses |
| 6 | CI workflow incl. review-app-untouched check | `ci.yml` | Green on push |
| 7 | Owner creates Supabase account + project (§7.2 steps 1–5), applies migration | Live database | **Stop rule §4** if card asked; owner linked to both businesses |
| 8 | Keep-alive Worker: code committed for review; owner pastes into Cloudflare + adds cron and key (after approval) | `workers/keepalive/index.js` | **Stop rule §4** if card asked; first run updates `heartbeat.at` |
| 9 | Owner creates Cloudflare account; replace the placeholder host in `_headers` with the real Supabase address; deploy to Pages | Live URL | **Stop rule §4** if card asked; owner logs in on own phone |
| 10 | Confirm review app unchanged | empty `git diff` | §3 |

Steps 7 and 9 are done by the owner with step-by-step guidance; I never enter details on the owner's accounts.

---

## 15. Completion criteria

- [ ] Site URL in Supabase is set to the live app address (§7.2 step 3a).
- [ ] The `_headers` placeholder is replaced with the real Supabase address, and the live response headers are checked.
- [ ] Owner signs in on an Android phone at the live URL by tapping the emailed login link and installs the app.
- [ ] Switcher shows both businesses + Combined; each view shows only its own business.
- [ ] Separation tests pass in CI.
- [ ] Unknown email on the login screen does not create an account.
- [ ] Keep-alive Worker has run successfully at least once (best-effort; not a guarantee against pausing).
- [ ] Nothing merged into `main`; default branch unchanged.
- [ ] No secret in the repository.
- [ ] Review app files unchanged (empty diff).
- [ ] Bills: ₹0. No card entered anywhere. No paid service activated.

---

## 16. Risks

| Risk | Mitigation |
|---|---|
| A signup asks for a card | Stop rule §4. |
| 2 emails/hour limit hit | Sessions persist; the resend cooldown is frontend-only and does not stop the limit; wait an hour. |
| Login link points to `localhost` or the wrong address | Set Site URL (and Redirect URLs) to the live app address (§7.2 step 3a). |
| Login link opened on a different device or used up by an email scanner | Request a new link on the phone that uses the app; the app shows a fixed message for expired or used links. |
| Placeholder host left in `_headers` | App cannot reach Supabase and login fails closed; caught by the completion criteria. |
| Owner email not receiving login links | Must be the Supabase account email (team member); check spam folder. |
| Project pauses despite keep-alive | Resume from dashboard (data kept, up to 1 year); investigate why keep-alive failed. |
| Keep-alive Worker misses runs or fails silently | Best-effort only; Supabase's pause-warning email is the backstop; resume from dashboard. |
| Free service changes terms | Standard Postgres + static files — portable to other hosts. |

---

### Sources
- Supabase — Custom SMTP / default sender restrictions: https://supabase.com/docs/guides/auth/auth-smtp
- Supabase — Auth rate limits: https://supabase.com/docs/guides/auth/rate-limits
- Supabase — Changes to default email provider: https://github.com/orgs/supabase/discussions/29370
- Supabase — Passwordless email sign-in (`shouldCreateUser`): https://supabase.com/docs/guides/auth/auth-email-passwordless
- Supabase — Project pausing: https://supabase.com/docs/guides/platform/project-pausing
- Supabase — Free project pausing FAQ: https://supabase.com/kb/faqs/platform/free-project-pausing
- Supabase staff on what counts as activity: https://github.com/orgs/supabase/discussions/13121
- Supabase — Database functions (security definer, search_path, revoking execute): https://supabase.com/docs/guides/database/functions
- Cloudflare — Cron Triggers: https://developers.cloudflare.com/workers/configuration/cron-triggers/
- Cloudflare — Workers limits (5 cron triggers/account on Free): https://developers.cloudflare.com/workers/platform/limits
- GitHub — schedule event runs on the default branch: https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#schedule
- Cloudflare Pages ("no credit card required"): https://www.cloudflare.com/developer-platform/pages/

---

## 17. Implementation notes (Phase 1 build, 28 Nov 2026)

Differences between the original rev 4 text and the build (the sections above now describe the build), none changing scope or cost:

| Plan said | Built as | Why |
|---|---|---|
| `supabase/config.toml` | `supabase/config.jsonc` | Supabase CLI 3.x generates `config.jsonc`. It is a **local development/test** config only and is not applied to the live project (§7.1). |
| `migrations/0001_foundation.sql` | `migrations/20261128000000_foundation.sql` | Supabase CLI requires a timestamp prefix. |
| pgTAP tests | Plain SQL assertions run with `psql` | Same checks, no extension needed; runs on plain Postgres and on Supabase. |
| `public/manifest.webmanifest` file | Manifest generated by `vite-plugin-pwa` from `vite.config.ts` | One place for the manifest; output identical. |
| 7 dev packages | + `@types/react`, `@types/react-dom` (MIT, dev-only) | Type definitions TypeScript needs for React. |
| — | `apps/web/public/_headers` | Browser security headers added after the security audit (finding F-3); see §13. |
| — | `supabase/owner_link.sql` | The one-time owner link from §7.2 step 5, kept as a reviewable file (not a migration). |
| — | `supabase/tests/local_supabase_stub.sql` | Test-only stand-in for Supabase's auth schema/roles on plain Postgres. Never applied to the live project. |

App icons are placeholders until brand assets arrive in Phase 2.
