# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start dev server on http://localhost:3000
npm run build     # Production build
npm run lint      # ESLint
```

Before running, copy `.env.local.example` → `.env.local` and fill in Supabase credentials.

## Architecture

**HeatGuard** is a real-time heat-safety SaaS. Three user roles drive two separate UIs:

| Role | Interface | Path |
|------|-----------|------|
| `manager` | Web dashboard (desktop-first) | `/dashboard` |
| `worker` | Mobile PWA (iPhone-style) | `/app` |
| `nurse` | Mobile PWA (same shell as worker) | `/app` |
| any Supabase user (optional allow-list) | **Heatguard Weather Monitoring** command center | `/wm` · `wm.heatguard.ae` |

Middleware at [middleware.ts](middleware.ts) handles auth gating and role-based redirects. Unauthenticated users go to `/login`. After OAuth callback (`/auth/callback`) users are redirected to their role's area.

## Key Directories

```
app/
  (app)/          # Route group: worker + nurse PWA (mobile-first)
  dashboard/      # Manager dashboard (desktop-first)
  api/            # All backend API routes
  auth/callback/  # Supabase auth redirect handler
lib/
  supabase/
    client.ts     # Browser client (Client Components)
    server.ts     # Server client + service-role client (Server Components / Route Handlers)
  types/
    database.ts   # All DB row types, enums, and enriched join types
  utils.ts        # cn(), calculateHeatIndex(), heatIndexSeverity(), apiSuccess(), apiError()
supabase/
  migrations/
    001_initial_schema.sql  # Complete schema: tables, enums, RLS, triggers, realtime
```

## Supabase Setup

1. Create a project at supabase.com
2. Run `supabase/migrations/001_initial_schema.sql` in the SQL editor
3. Copy your project URL + anon key + service role key into `.env.local`

**Tables:** `sites`, `profiles`, `worker_status`, `heat_readings`, `symptoms`, `breaks`, `alerts`, `messages`, `video_calls`

**Realtime** is enabled on all operational tables. The dashboard subscribes to `worker_status`, `alerts`, and `heat_readings` channels.

**RLS** is enabled on all tables. Key rules:
- Workers can only read/write their own rows
- Managers and nurses can read all rows on their site
- Only managers can create custom alerts and broadcast messages
- Service-role client (in `createServiceClient()`) bypasses RLS — use only in trusted server contexts

## API Routes

All routes under `app/api/` follow the same pattern:
1. Authenticate with `createClient()` from `lib/supabase/server.ts`
2. Get `user` via `supabase.auth.getUser()`
3. Return `apiSuccess(data)` or `apiError(message, status)` from `lib/utils.ts`

| Route | Methods | Purpose |
|-------|---------|---------|
| `/api/heat-readings` | GET, POST | Log readings; auto-creates alert if heat index is high/critical |
| `/api/symptoms` | GET, POST | Log symptoms; auto-creates alert + sets status to `alert` for severity ≥ 4 |
| `/api/breaks` | GET, POST, PATCH | Start break (POST), end current break (PATCH) — also updates `worker_status` |
| `/api/alerts` | GET, POST | List alerts (filtered); manager creates custom alerts |
| `/api/alerts/[id]/acknowledge` | PATCH, POST | PATCH = acknowledge; POST = acknowledge + resolve (manager only) |
| `/api/messages` | GET, POST | Direct messages or site broadcasts (broadcast = manager only) |
| `/api/worker-status` | GET, PUT | GET site-wide statuses (manager view); PUT = worker heartbeat + GPS update |
| `/api/video-calls` | GET, POST | Initiate call, list calls |
| `/api/video-calls/[id]` | PATCH | Update call status (`ringing` → `active` → `ended`/`missed`/`declined`) |

## Heat Index Logic

`calculateHeatIndex(tempC, humidity)` in `lib/utils.ts` uses the Rothfusz equation and returns `°C`.

`heatIndexSeverity(heatIndex)` thresholds:
- `< 32°C` → `low`
- `32–41°C` → `medium`
- `41–54°C` → `high`
- `≥ 54°C` → `critical`

POST to `/api/heat-readings` automatically creates an alert and updates `worker_status.current_heat_index` when severity is `high` or `critical`.

## Styling Conventions

- `cn()` from `lib/utils.ts` for conditional Tailwind classes (clsx + tailwind-merge)
- Brand color: `brand` / `heat` scales defined in `tailwind.config.ts`
- PWA safe-area spacing: `pt-safe-top`, `pb-safe-bottom` (iPhone notch/home indicator)
- Dashboard: standard desktop breakpoints (`lg:`, `xl:`)
- App (worker/nurse): max-w-md container, no horizontal breakpoints

## Realtime Subscriptions (pattern)

```ts
const channel = supabase
  .channel('worker-status')
  .on('postgres_changes', {
    event: '*',
    schema: 'public',
    table: 'worker_status',
    filter: `worker.site_id=eq.${siteId}`,
  }, (payload) => handleChange(payload))
  .subscribe()

return () => supabase.removeChannel(channel)
```

## Current Project State: HeatGuard Dashboard
- **Framework:** Next.js (App Router)
- **Database/Auth:** Supabase
- **Key Logic:** [Briefly list 2-3 main features, e.g., Real-time heat monitoring, User alerts]
- **API Entry Points:** All backend logic is located in `/app/api` or via Supabase client calls in `/lib`.

## Android Integration Goals
- Connect the Android app to the existing Supabase instance.
- Mirror the dashboard logic for [Feature X].

## Heatguard Weather Monitoring (`/wm`, wm.heatguard.ae)

A separate product on the same codebase: a weather, dust, visibility and heat-stress command centre for a desert gas plant in Al Dhafra, Abu Dhabi. **Full details, credentials and working rules are in the local, git-ignored `WM_HANDOFF.md`. Read it first.**

- **Routing/auth:** `middleware.ts` has `wmGuard()`.
  - `wm.*` hosts are rewritten to `/wm/*`.
  - `/api/wm/*` needs the signed `wm_session` cookie (`lib/wm/session.ts`). Login is in `lib/actions/wm-auth.ts`.
- **Code:** `app/wm/`, `app/api/wm/` (chat, speak, transcribe, translate), `components/wm/` and `lib/wm/` (config, context, snapshot, storm, physics, weather, page-info).
- **Editions:** `/wm` (and wm.heatguard.ae) is the proposed scope from ADNOC's Q&A; `/wm/full` (wm.heatguard.ae/full) shows every module. Flags per edition are in `EDITION_FEATURES` (`lib/wm/config.ts`); read them with `useWm().features` and build links with `useWm().href('/wm/...')`. `/wm/full/*` pages re-export the `(app)` pages. Optional items O-1…O-4 are in `OPTIONS`; the "i" popup (`lib/wm/page-info.ts`) tags each component required / optional / additional.
- **State:** `useWm()` covers mode (live/storm/heat), `hour` over a 7-day horizon (168 h), snapshot, strip and settings.
- **Automatic actions:** off by default. Each cause-and-effect row (`CAUSE_EFFECT` in `lib/wm/config.ts`) can be set to automatic in Settings once the HSE-approved C&E reference is entered; `actionModeFor()` in `lib/wm/context.tsx` decides approval vs automatic. Operators can cancel or release any automatic action; all are in the audit trail.
- **NCM warnings:** heavy rain and high wind. Raised from the site forecast in NCM format (`ncmFromForecast` in `lib/wm/snapshot.ts`) until the NCM feed is connected, or entered by the operator on Alerts & PAGA.
- **Field beacons:** one TWL beacon per station on the Heat Stress page; colour follows the zone.
- **3D:** `components/wm/plant-scene.tsx` (three + @react-three/fiber/drei). **Maps:** `components/wm/region-map.tsx` (MapLibre + OpenFreeMap, no Google).
- **Rules:**
  - Branding: the ADNOC logo replaces the HeatGuard mark in the WM sidebar and login (`components/wm/adnoc-logo.tsx`, user decision). Keep the "HeatGuard / Weather Monitoring" text. No other client names in the UI or the AI.
  - No "simulation/demo" wording in the UI or the AI.
  - Location is Abu Dhabi.
  - Push to `main` only when the user says "push".
- **Before pushing:** `npx tsc --noEmit -p .`, `npx eslint components/wm app/wm app/api/wm lib/wm`, then `npm run build`.
