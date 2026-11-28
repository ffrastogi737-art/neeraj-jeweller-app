# Autonomous Jewellery AI Marketing Agency — Audit & Architecture Proposal

**Status:** Proposal for owner approval. No application code written, nothing installed, nothing purchased.
**Date:** 28 November 2026
**Scope:** Neeraj Jewellers (real gold / silver) and Radha Krishna Jewellers (artificial / imitation / gold-plated), Dehradun.

Legend used throughout:
- ✅ **Verified** — checked against current official docs (sources at the end).
- ⚠️ **Assumption / unconfirmed** — needs checking during the phase that uses it.
- Feasibility classes: **FA** fully achievable · **API** achievable with official API approval · **PAID** requires paid services · **WA** requires a workaround · **LIM** technically limited · **NF** not currently feasible.

---

## 1. Project understanding (in my own words)

You want one phone-friendly web app that behaves like a small marketing agency for two shops. You upload photos, videos or a one-line idea; the system decides what to post, when, and on which account, prepares the images, reels and captions, asks you only about the important things, publishes the rest on schedule to Instagram, Facebook and Google Business Profile, reads back the real numbers, and sends you a weekly report with what to do next.

The two shops must never mix: separate products, brand, accounts, calendars and reports. Only generic festive creatives (Diwali, Dhanteras, Holi…) may be shared, re-branded per shop.

Hard rules: no invented prices, no guessed gold purity, real product photos are enhanced — never redesigned, AI images are never passed off as real stock, no unofficial automation, no fabricated metrics, and nothing is reported as "done" until the platform confirms it. It must run in the cloud without your phone, and cost as close to ₹0 as is honestly possible.

## 2. What exists in the repo today

The repo holds one small Express app (`server.js`, `public/index.html`): a **customer review text generator** that writes a 55–90-word Google review (English / Hinglish / Hindi) using Gemini with a Groq fallback, then links to the Neeraj Jewellers Google listing.

Useful to carry forward: the Gemini→Groq fallback pattern, the output validation (word count, script check), the jewellery category list.

⚠️ **Policy risk to decide on:** Google's review policy treats content not written from the reviewer's own experience as fake engagement, and India's consumer-review standard (BIS IS 19000:2022) and the CCPA's dark-pattern guidelines target fake or ghost-written reviews. Customers posting AI-written reviews can get reviews removed or the listing flagged. Recommendation: either drop it, or turn it into a "help me phrase *my own* points" tool where the customer types their experience and edits the result. **This is your call** — it is not part of the new platform either way.

## 3. Missing requirements & contradictions

| # | Issue | Why it matters | Proposed default |
|---|---|---|---|
| 1 | **"₹0" vs "always-on + image generation + video"** | Free hosts sleep; Gemini image generation has no free tier in 2026 ✅ | Realistic budget **₹500–1,500 / month** in production (see §20). ₹0 is achievable for development. |
| 2 | **"Minimal involvement" vs "never publish wrong info"** | Fully autonomous publishing from day 1 is the riskiest part | First 4 weeks: *everything* goes to the Approval Centre. Then routine posts auto-publish per your rules. |
| 3 | **Gold purity claims** | In India, BIS hallmarking with a 6-digit **HUID** is mandatory for most gold jewellery | Store purity + HUID per product; purity may appear in copy only if the owner confirmed it. |
| 4 | Language of content | Existing app supports English / Hinglish / Hindi | Per-business setting, default Hinglish captions + English hashtags. |
| 5 | Users | Owner only, or staff too? | Owner = admin; optional "staff" role that can upload but not approve. |
| 6 | Account prerequisites | IG API needs an Instagram **Professional** account; Facebook Login path needs it linked to a Facebook Page ✅ | Owner checks this for both shops in Phase 0. |
| 7 | Competitor list | Research agent needs named handles | Owner gives 5–10 competitor IG handles per shop. |
| 8 | Brand assets | Logos, colours, fonts per shop | Owner uploads in Phase 2; AI can propose a palette if none exists. |
| 9 | Music on Reels | Instagram's licensed music library is **not available through the API** ⚠️ | Use royalty-free tracks you own/licence, or publish silent + trending audio added manually in the app. |
| 10 | DM automation | Optional | Deferred to the last phase. |

## 4. Feature & module breakdown with feasibility

| Module | Class | Notes |
|---|---|---|
| Master Dashboard (PWA, Android-first), business switching, combined overview | **FA** | Installable web app; no Play Store needed. |
| Auth, roles, per-business isolation | **FA** | Supabase Auth + Postgres Row-Level Security. |
| Product catalogue + persistent memory | **FA** | Postgres + object storage. |
| AI product identification (category, visible features) | **FA** | Vision LLM. Material/purity = *suggestion only*, owner confirms. |
| Photo enhancement (light, colour, shadow, sharpen) | **FA** | Deterministic image ops (`sharp`) — cannot alter design. |
| Background removal | **FA** | Open-source model (rembg / BiRefNet) on our server, ₹0. |
| Background replacement **with design preservation** | **FA** | Cut-out + composite: original jewellery pixels are pasted unchanged onto a new background. See §13. |
| Generative "re-imagining" of a real product | **LIM** | Generative models subtly change stones/patterns. Not used on real products. |
| AI model shots, posters, festive creatives | **PAID** | ~US$0.03–0.04 per image via Gemini image models ✅; labelled "AI-generated" internally. |
| Video: scene detection, trimming, assembly, text overlays, transitions, export 9:16 | **FA** | FFmpeg + LLM picks segments. |
| Video understanding (which clips are good) | **FA / PAID at scale** | Gemini Flash accepts video; free tier fine for low volume ⚠️. |
| Licensed music | **WA** | Royalty-free library only (see §3 #9). |
| Captions, hashtags, scripts, hooks, festival messages | **FA** | Shared text LLM. |
| Marketing calendar (auto + owner ideas) | **FA** | Our own scheduler. |
| Instagram publish: image, carousel, Reels, Stories | **API** | Content Publishing API ✅; 100 API posts / 24 h per account ✅. For your own accounts, a development-mode app with you as tester appears to work without App Review ⚠️ (confirm in Phase 0). |
| Instagram native scheduling | **WA** | API has no "schedule for later"; our scheduler publishes at the planned time. |
| Facebook Page posts, photos, videos, Reels, scheduled posts | **API** | Pages API; Facebook supports `scheduled_publish_time`. |
| Google Business Profile posts (standard, event, offer), photos | **API** | `localPosts.create` exists ✅. **Needs Google's "Basic API Access" approval; quota is 0 until approved, reviews take ~14 days and some stall** ✅. Product posts not available via API ⚠️. |
| GBP performance data | **API** | Business Profile Performance API (v4 insights retired) ✅. |
| IG / FB insights (reach, views, likes, comments, saves, shares, followers) | **API** | Available per media & account; some metrics deprecated over time — we store "unavailable" rather than guess. |
| Competitor intelligence | **LIM** | Official: IG **Business Discovery** returns public follower count + recent posts with like/comment counts of other business accounts ⚠️. No reach/saves of competitors. No scraping. |
| Trend research | **LIM** | Web search + Business Discovery + festival calendar. No official "trending audio/hashtag" API. |
| Weekly reports (per business + combined) | **FA** | Numbers computed in code; LLM only writes commentary. |
| Notifications to phone | **FA** | Web Push (works for installed PWAs on Android). |
| Customer DM assistant (IG / Messenger) | **API** (deferred) | Messaging APIs are free but have a 24-hour reply window and webhook needs; deferred. |
| Uninterrupted operation on free hosting | **NF** | See §14. |

## 5. Multi-agent architecture — the key decision

**12 agents is the right *team design*, but only some of them should be LLM calls.** Making all 12 free-running LLM agents that talk to each other is what causes loops, duplicate posts and runaway costs. So:

- The **Master Agent** is a **deterministic workflow engine** (code: a state machine over a job queue) plus **one LLM "planner" call** that turns your instruction or the calendar into a structured task plan. The LLM proposes; the code decides what runs.
- Specialists are **roles**: one shared model provider, each role with its own system prompt, tool allow-list, context slice (only its business) and output JSON schema.
- Agents never call each other directly. Everything goes **through the queue and the database**.

```mermaid
flowchart TB
  Owner[Owner — Android PWA] -->|instructions, uploads, approvals| API[Backend API]
  API --> ORCH

  subgraph ORCH[Master Agent = Orchestrator]
    PLAN[LLM Planner<br/>instruction → task plan JSON]
    WF[Workflow engine<br/>state machine · budgets · idempotency]
    VAL[Validator<br/>schema + business rules]
    PLAN --> WF --> VAL
  end

  WF <--> Q[(Job queue<br/>pg-boss on Postgres)]

  subgraph LLM[LLM roles — one shared provider]
    STRAT[2 Strategist]
    RES[3 Research & Competitor]
    CAT[4 Catalogue — vision tagging]
    COPY[8 Copywriter]
    CAMP[9 Campaign planner]
    REP[12 Reporting — commentary]
  end

  subgraph SVC[Plain backend services — no LLM]
    IMG[5 Image editing<br/>sharp + rembg]
    GEN[6 Image generation<br/>external API wrapper]
    VID[7 Video production<br/>FFmpeg]
    SOC[10 Social publisher<br/>IG · FB · GBP]
    ANA[11 Analytics collector]
  end

  Q --> LLM
  Q --> SVC
  LLM --> DB[(Postgres + RLS<br/>per-business data)]
  SVC --> DB
  SVC --> R2[(Object storage<br/>media)]
  VAL --> APPR[Approval Centre]
  APPR --> Owner
  SOC --> Meta[Meta Graph API]
  SOC --> GBP[Google Business Profile API]
  ANA --> Meta
  ANA --> GBP
```

## 6. Agent responsibility matrix

| # | Agent | Type | Reads | Writes | Tools allowed | Needs approval for |
|---|---|---|---|---|---|---|
| 1 | Master / CEO | Code + 1 LLM planner call | Everything for the active business | Tasks, workflow state, audit log | Enqueue jobs, request approval | — (it *is* the gate) |
| 2 | Strategist | LLM | Catalogue, analytics summaries, research notes | Strategy doc, monthly objectives | None external | Positioning changes |
| 3 | Research & Competitor | LLM + tools | Competitor handles, festival calendar | Research notes | Web search, IG Business Discovery | — |
| 4 | Product Catalogue | LLM (vision) + CRUD service | Uploaded media | Product *draft* fields with confidence | Vision model | Material, purity, HUID always owner-confirmed |
| 5 | Image Editing | **Service** | Product media | Edited variants | sharp, rembg, compositor | — |
| 6 | Image Generation | **Service** (prompt from LLM role) | Brand kit, brief | AI creatives (flagged `ai_generated`) | Image API | Counted against budget |
| 7 | Video Production | **Service** + LLM clip picker | Raw footage | Rendered reels | FFmpeg, video-understanding model | — |
| 8 | Copywriter | LLM | Product (verified fields only), brand voice, brief | Captions, hashtags, scripts | None external | Offers / prices |
| 9 | Campaign Manager | LLM + service | Calendar, catalogue, strategy | Campaigns, calendar slots | Enqueue jobs | Festival & offer campaigns |
| 10 | Social Media Manager | **Service** | Approved posts, tokens (encrypted) | Publish status, platform IDs | Meta / Google APIs only | Anything not yet approved never reaches it |
| 11 | Analytics & Optimisation | **Service** + LLM summary | Platform insights | Metrics rows (with `available/unavailable/derived` flag) | Meta / Google insights | — |
| 12 | Reporting | LLM (commentary only) | Computed metrics | Weekly report | None external | — |

Result: **6 roles use an LLM, 5 are ordinary services, the Master is code with one LLM call.** All LLM roles share one provider and one API key; nothing needs its own subscription.

## 7. Agent communication workflow

Every unit of work is a **task row** in Postgres with: `business_id`, `type`, `input` (JSON), `status`, `idempotency_key`, `parent_task_id`, `attempt`, `cost_estimate`.

1. **Trigger** — owner instruction, upload, calendar tick (cron), or analytics event.
2. **Resolve business** — taken from the logged-in context / the upload's business, never inferred by the LLM. Missing → task refused.
3. **Plan** — LLM planner returns a JSON plan validated against a fixed list of allowed steps (e.g. `edit_photo → write_caption → schedule_post`). Unknown steps are rejected.
4. **Enqueue** — each step becomes a child task; dependencies tracked by the workflow engine.
5. **Execute** — workers pick tasks; each specialist gets only its business's data.
6. **Validate** — JSON schema + rules (no price unless from catalogue, no purity unless confirmed, brand = task's business, no reuse of a creative posted in the last N days).
7. **Approve** — if the rule set marks it high-impact, status → `awaiting_approval`, push notification to owner.
8. **Act** — publisher runs; status becomes `published` **only** after the platform returns a media ID, then re-checked via GET.
9. **Log** — audit log row for every state change.
10. **Feed back** — analytics collector schedules metric pulls at +1 h, +24 h, +7 d.

**Safeguards**

| Risk | Control |
|---|---|
| Infinite loops | Max depth 3, max 20 steps per workflow, max 3 retries with backoff; agents cannot enqueue the planner. |
| Duplicate content | Content hash + "last used" per product/creative; planner sees recent posts. |
| Duplicate publishing | Unique DB constraint on `(post_id, platform, account_id)` + idempotency key; publisher checks existing platform ID before retry. |
| Conflicting instructions | Owner instruction > approved strategy > AI suggestion; conflicts go to Approval Centre. |
| Cross-business leakage | `business_id` on every row, Postgres RLS, tokens stored per account, publisher asserts `post.business_id == account.business_id`. Automated tests for this. |
| Unnecessary API calls | Cache LLM outputs by input hash; batch metric pulls. |
| Uncontrolled spending | Per-business daily & monthly budget in ₹; every paid call checks budget first; hard stop + notification at 100%. |

## 8. Shared infrastructure

| Need | Choice | Why | Free? |
|---|---|---|---|
| Orchestration & task queue | **pg-boss** (queue inside Postgres) | No Redis to host; transactional with our data | ✅ OSS |
| Background workers | Same Node process (worker mode) on the VM | One deployable | ✅ |
| Scheduling | pg-boss cron + calendar table | Survives restarts (state in DB) | ✅ |
| Persistent memory | Postgres tables (+ `pgvector` later for "find similar products") | One source of truth | ✅ |
| Media storage | **Cloudflare R2** | 10 GB free, no egress fees ⚠️; IG/FB need a public URL to fetch media — R2 presigned URLs work | ✅ to 10 GB |
| Approval engine | Status field + rule table + Approval Centre UI | Simple, auditable | ✅ |
| Notifications | Web Push (VAPID) | Free, works on Android PWA | ✅ |
| Integration layer | One adapter per platform with a common `publish / getStatus / getInsights` interface | Add YouTube/WhatsApp later | ✅ |
| Logs, errors, retries | Audit table + Sentry free tier | | ✅ free tier |
| Usage & cost monitoring | `usage_events` table (tokens, images, ₹ estimate) | Budget guard reads it | ✅ |

## 9. Technology stack comparison

| Layer | Recommended | Alternatives considered | Reason |
|---|---|---|---|
| Language | **TypeScript (Node 20+)** | Python | Repo is already Node; one language front + back; Meta/Google SDKs fine. Python only if a heavy ML step needs it (rembg runs as a small sidecar). |
| Backend framework | **Fastify** (or keep Express 5) | NestJS | Small, fast, schema validation built in. Express is acceptable if you prefer continuity. |
| Frontend | **React + Vite PWA**, Tailwind | Flutter / native Android | One codebase, installable on Android, no Play Store review, free. Native only if offline camera features become critical. |
| Database | **Supabase Postgres** (free) | Neon, self-hosted Postgres | Includes Auth + RLS. Free projects pause after 7 days without activity ✅ — our daily scheduler keeps it active. 500 MB DB limit is plenty for metadata. |
| Auth | **Supabase Auth** | Clerk, Auth0 | Free, same database, RLS integration. |
| Storage | **Cloudflare R2** | Supabase Storage (1 GB free), Backblaze B2 | Video needs more than 1 GB; zero egress. |
| Validation | zod | — | Every LLM output parsed against a schema. |
| Image ops | sharp, rembg/BiRefNet | remove.bg (paid), Photoroom (paid) | ₹0, deterministic. |
| Video | FFmpeg (+ PySceneDetect) | Shotstack, Creatomate (paid) | ₹0, full control. |

## 10. AI model & API comparison

Prices and free quotas change often; numbers below are indicative and must be re-checked in AI Studio / provider consoles before Phase 5.

| Provider | Use | Free tier | Notes |
|---|---|---|---|
| **Google Gemini Flash** (text + vision + video input) | Primary for all 6 LLM roles | ✅ free tier exists for text models | Already integrated. Free-tier data may be used to improve Google products — avoid sending sensitive customer data on the free tier. |
| **Gemini image models** | AI creatives | ❌ no free tier in 2026 ✅ | ≈ US$0.03–0.04 / image. Good at product + text posters. |
| **Groq** (open models) | Fallback for text | ✅ free tier | Already integrated; no vision for some models. |
| Anthropic Claude (Haiku / Sonnet) | Optional higher-quality copy & planning | ❌ paid only | Stronger reasoning for the planner if free models prove unreliable; adds a bill. |
| OpenAI | Alternative | ❌ paid | Package is in `package.json` but unused — can be removed. |
| Open-source on our VM (rembg, BiRefNet) | Background removal | ✅ | CPU is enough for a few dozen images/day. |

**Recommendation:** one shared Gemini key for all LLM roles, Groq as fallback (keeps today's pattern), Gemini image model on pay-as-you-go with a hard monthly cap. Model name lives in config so it can change without code edits.

## 11. Social media API feasibility

| Action | Instagram | Facebook Page | Google Business Profile |
|---|---|---|---|
| Image post | ✅ API | ✅ API | ✅ `localPosts` (STANDARD) |
| Carousel | ✅ (counts as 1 post) | ✅ multi-photo | ❌ single media per post ⚠️ |
| Reels / video | ✅ `REELS` | ✅ Reels endpoint | ⚠️ video in posts limited; photos/videos via media upload |
| Stories | ✅ (business accounts) ⚠️ | ⚠️ | — |
| Offers / events | — | — | ✅ OFFER, EVENT post types ✅ |
| Native scheduling | ❌ → our scheduler | ✅ `scheduled_publish_time` | ❌ → our scheduler |
| Insights | ✅ media + account | ✅ page + post | ✅ Performance API |
| Rate limit | 100 published posts / 24 h, 400 containers / 24 h ✅ | Platform rate limits | 300 QPM once approved ✅ |
| Access | Professional account; dev-mode app + tester for own accounts ⚠️ | Page admin; same Meta app | **Approval form, ~14 days, can stall** ✅ |
| Music | ❌ no IG library via API | ❌ | — |
| Tokens | Long-lived (60 days) — auto-refresh job | Page tokens | OAuth refresh token |

**Action for you now (Phase 0, no code):** submit the GBP "Application for Basic API Access" early because it is the slowest dependency.

## 12. Database & product memory design (core tables)

```
businesses(id, name, type[gold_silver|artificial], brand_kit jsonb, voice, languages)
users(id, role)            user_business(user_id, business_id, role)
products(id, business_id, name, category, material[gold|silver|artificial|plated|unknown],
         purity_karat, huid, plating_info, description, features jsonb,
         verified_fields text[], ai_suggestions jsonb, status, created_at, updated_at)
media(id, business_id, product_id?, kind[photo|video|edited|generated], storage_key,
      source[upload|edit|ai], parent_media_id, ai_generated bool, width, height, duration)
creatives(id, business_id | null for generic, template_id, reusable bool, media_id, caption, hashtags)
campaigns(id, business_id, name, type, starts, ends, status, needs_approval)
posts(id, business_id, campaign_id?, creative_id, platform, account_id, scheduled_at,
      status[draft|awaiting_approval|approved|publishing|published|failed|cancelled],
      platform_media_id, idempotency_key UNIQUE, published_at)
accounts(id, business_id, platform, external_id, token_encrypted, token_expires_at)
metrics(id, post_id | account_id, metric, value, availability[available|unavailable|derived|estimated], fetched_at)
tasks(id, business_id, type, input, output, status, parent_id, attempt, cost_inr)
approvals(id, business_id, task_id, summary, decided_by, decision, decided_at)
audit_log(id, business_id, actor[agent|user], action, detail, at)
usage_events(id, business_id, provider, units, cost_inr, at)
```

- **Verified vs suggested:** AI writes to `ai_suggestions`; only the owner moves a field into `verified_fields`. Copywriter can only read verified fields. Price is **not a column the AI can read for copy** unless the owner ticks "show price publicly".
- **Generic creatives:** `business_id = null`, `reusable = true`; rendered per shop with that shop's brand kit at publish time.
- **Promotion memory:** "last promoted" is derived from `posts` per product — planner uses it to rotate products.

## 13. Media processing architecture

**Real product photos (preservation guaranteed by design):**
1. Original stored untouched forever.
2. Deterministic enhancement (exposure, white balance, contrast, sharpen) — global ops, no shape change.
3. Segmentation mask of the jewellery (rembg/BiRefNet).
4. New background: a studio colour/gradient, a brand template, or an AI-generated *empty* scene (no jewellery in it).
5. **Composite** original jewellery pixels over the background + soft shadow.
6. Automated check: pixel difference inside the mask vs. the enhanced original must be ~0; otherwise reject.

**AI creatives:** generated from a brief + brand kit; stored with `ai_generated = true`; never attached to a product as "photo of this product".

**Video:** upload → FFmpeg proxy → scene detection → LLM picks segments using frame thumbnails/transcript → FFmpeg assembles 9:16 cuts, overlays (brand font, logo), transitions, loudness-normalised royalty-free audio → H.264/AAC export per Meta's Reels specs → stored in R2.

Heavy jobs run in the worker with a concurrency of 1 so the small VM isn't overloaded.

## 14. Cloud infrastructure design

| Option | Always-on? | Cost | Verdict |
|---|---|---|---|
| Render / Koyeb / Railway free | ❌ sleep or credit-limited | ₹0 | Fine for demos, **not** for a scheduler that must post at 7 pm. |
| **Oracle Cloud Always Free ARM VM** | ✅ | ₹0 | Best ₹0 option. Risks: sign-up needs card verification, capacity sometimes unavailable, idle instances can be reclaimed ⚠️. |
| **Small paid VPS** (e.g. Hetzner CX22-class) | ✅ | ≈ ₹450–550 / month ⚠️ | Most reliable low-cost choice. |

**Proposal:** one VM running the API + worker (Docker Compose), Supabase for DB/auth, R2 for media, Cloudflare for DNS/HTTPS. Start on Oracle Always Free; move to a paid VPS if it proves flaky — the setup is identical.

Recovery: all state in Postgres → on restart the worker resumes `pending` tasks; tasks stuck in `publishing` are reconciled by asking the platform whether the media exists before retrying. A free uptime monitor pings `/health`.

## 15. Security architecture

- Supabase Auth (email OTP or Google sign-in) + optional TOTP 2FA for the owner.
- Roles: `owner`, `staff` (upload/edit drafts), per business.
- Postgres RLS on every table by `business_id`.
- Platform tokens encrypted at rest (AES-256-GCM, key in server env only); never sent to the browser, never in logs or reports.
- No passwords for Instagram/Facebook/Google are ever requested — only OAuth.
- Secrets only in environment variables; `.env` git-ignored; secret scanning on the repo.
- Audit log of every approval and publish.
- Nightly `pg_dump` to R2 (Supabase free tier has no point-in-time backups ⚠️).
- Rate-limit handling with backoff; idempotent publish (see §7).

## 16. Automation & approval workflow

| Activity | Default mode |
|---|---|
| Research, analytics collection, reports, calendar upkeep | Automatic |
| Routine product posts using verified data, no offer | Auto-publish **after** 4-week trial period; approval before that |
| Re-branded generic festive greetings | Auto, with 24 h preview notification |
| Festival / major campaigns, any offer or discount, any price, positioning change, first post on a new account | **Approval required** |
| Paid image generation above monthly cap | Blocked until owner raises cap |

Owner can pause everything with one "Stop all publishing" switch per business.

## 17. Development roadmap

Reordered from the brief: platform approvals start first (slowest), deployment is continuous rather than Phase 11, and the orchestrator comes before the AI studio so every AI feature is born inside the safety rails.

| Phase | Objectives | Deliverables | Depends on | Done when |
|---|---|---|---|---|
| **0. Owner setup** (no code, parallel) | Unblock APIs | IG Professional accounts linked to FB Pages for both shops; Meta developer app; GBP access form submitted; Gemini key; hosting account | — | Accounts confirmed; GBP request ID |
| **1. Foundation** | Skeleton everyone builds on | TS project, DB schema + RLS, Auth, CI, deploy to VM, PWA shell, `/health` | 0 | Owner can log in on phone at a real URL |
| **2. Businesses & dashboard** | Isolation + switching | Business profiles, brand kits, business switcher, combined overview (empty) | 1 | Cross-business access tests pass |
| **3. Catalogue & memory** | Products in, never re-entered | Upload, media storage, vision suggestions, confirm/correct UI, search | 2 | 20 real products catalogued per shop |
| **4. Orchestrator & Approval Centre** | Safety rails | Task queue, workflow engine, planner, budget guard, approvals, audit log, push notifications | 2 | Dummy workflow runs end-to-end with approval; loop & budget limits proven by tests |
| **5. Content studio I** | First useful output | Copywriter, photo enhancement, background composite | 3, 4 | Owner approves 10 drafts without manual fixes |
| **6. Publishing** | Real posts | IG + FB publisher (GBP when approved), connected accounts, token refresh, manual calendar | 4, 5, Phase 0 approvals | Scheduled post publishes at set time; duplicate-publish test passes |
| **7. Autonomous planning** | The "agency" part | Strategist, campaign manager, auto calendar, festival calendar, generic creatives | 6 | One week planned by AI, approved by owner |
| **8. Video studio** | Reels | Footage analysis, auto-edit, overlays, export | 4 | 3 reels from raw footage accepted |
| **9. AI image generation** | Extra creatives | Generator with budget cap and AI flag | 4 | Festival poster set for both shops |
| **10. Analytics, research, reports** | Close the loop | Metrics collector, competitor (Business Discovery), weekly reports | 6 | First weekly report with only real numbers |
| **11. Hardening** | Production-ready | Backups, monitoring, load of 30 days' posts, security review; optional DM assistant | all | 2 weeks unattended operation without incidents |

Each phase ends with a demo to you and your sign-off before the next starts.

## 18. Testing strategy

- **Unit tests** for rules: no price/purity leakage into copy, brand matches business, budget guard.
- **Isolation tests:** user/agent of business A attempts to read/publish B → must fail (DB and service level).
- **Idempotency tests:** publisher crash mid-publish, retry → exactly one post.
- **LLM output tests:** every role's output parsed by zod; a fixed set of "golden" inputs checked on prompt changes.
- **Preservation test:** masked pixel diff on edited real photos.
- **Integration tests** against mocked Meta/Google APIs; then a **private test Instagram account** before touching the real shop accounts.
- **Phone testing** on a real Android device each phase.

## 19. Deployment strategy

- Git branch → CI (lint, tests) → Docker image → deploy to VM via SSH/Compose.
- Staging = same VM, separate DB schema and test social accounts.
- Database migrations versioned; nightly backups; one-command rollback to previous image.

## 20. Estimated operating costs (INR, indicative)

| Item | Development | Production / month | Notes |
|---|---|---|---|
| Hosting VM | ₹0 | ₹0 (Oracle) or ~₹500 (VPS) | |
| Supabase | ₹0 | ₹0 (≈ ₹2,200 if Pro needed later) | |
| Cloudflare R2 | ₹0 | ₹0 up to 10 GB, then ~₹1.3 / GB ⚠️ | |
| Text LLM (Gemini/Groq) | ₹0 | ₹0–300 | Free tier first; small paid use if limits hit |
| AI image generation | ~₹100 testing | ~₹200–600 (60–150 images) | Hard cap you set |
| Video processing | ₹0 | ₹0 | FFmpeg on VM |
| Meta & Google APIs | ₹0 | ₹0 | |
| Domain (optional) | — | ~₹70 (₹800/yr) | |
| **Total** | **≈ ₹0–100** | **≈ ₹300–1,500** | |

Not realistic at ₹0: reliable always-on hosting with zero risk, AI image generation, and premium model quality for planning.

---

## Owner decision (28 Nov 2026)

Production budget **≈ ₹500 / month**, strict ₹0-first, no purchases or paid plans without explicit approval, image/video generation limited and optional, architecture upgradeable to ₹1,500 / month. Applied in [PHASE1_PLAN.md](./PHASE1_PLAN.md).

## Original question

Please reply with **approve / change** on this proposal. Before Phase 1 starts I need one answer:

> **What is the maximum monthly amount you are comfortable spending in production — ₹0, ~₹500, or ~₹1,500?**
> (It decides Oracle-free vs paid VPS and how many AI images per month.)

---

### Sources

- Meta — Content Publishing (100 posts/24 h, carousels count as one): https://developers.facebook.com/docs/instagram-platform/content-publishing/
- Meta — IG User content_publishing_limit: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit
- Meta — IG User media (400 containers/24 h): https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media
- Meta — App Review for Instagram API: https://developers.facebook.com/docs/instagram-platform/app-review
- Meta — Instagram Platform overview: https://developers.facebook.com/documentation/instagram-platform/overview
- Google — localPosts.create: https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts/create
- Google — Create Posts on Google: https://developers.google.com/my-business/content/posts-data
- Google — GBP API prerequisites / access: https://developers.google.com/my-business/content/prereqs
- Google — GBP usage limits: https://developers.google.com/my-business/content/limits
- Google — Gemini API pricing: https://ai.google.dev/gemini-api/docs/pricing
- Google — Gemini API rate limits: https://ai.google.dev/gemini-api/docs/rate-limits
- Supabase — Project pausing: https://supabase.com/docs/guides/platform/project-pausing
- Supabase — Free project pausing FAQ: https://supabase.com/kb/faqs/platform/free-project-pausing
