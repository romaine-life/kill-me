# kill-me — Workout Tracker

Personal workout tracker built around a custom 17-day training cycle called **Synergy 17**.

The repo name comes from a Tom Platz video where he screams "KILL ME" during an
agonizing set of leg extensions under hypnotherapy coaching.

## Container Build Verification

nelsonpc has no Docker. Do not report missing local Docker as a blocker. While CI is off
(kb `ci-off-while-bootstrapping-anvil`) no suite builds the image: the release by hand below
builds it in a pod of the home cluster and runs its `--self-test`.

## Done means live

This is one of Nelson's personal repos: finishing a change here means it is running on
workout.romaine.life, not that it is committed. Never ask whether to commit, push, merge or
release (kb `personal-repo-work-includes-merge-release`, `merged-to-main-is-released-2`).
While CI is off, there are no PRs and no release runs: the session lands and releases the
change itself, by hand. Once the change works:

1. Run the backend's and frontend's tests and lint (Development, below); fix any failure.
2. Land it straight on main: rebase on origin/main, `git push origin HEAD:main`.
3. Release it by hand as nelsong6/home-cluster's README says, "A web image by hand", for an
   app on AKS: `image/make.sh romaine-life/kill-me main vX.Y.Z aks` (one past the newest tag)
   builds and self-tests the image, then waits for Nelson to press Connect on a Tailscale link
   so AKS can fetch it. Then pin the image, version and release date in `k8s/values.yaml`, push
   that to main, and tag the built commit. For v1.5.23, the first release from Linux, Nelson had
   the session push the built image to romainecr with this PC's `az` sign-in instead of the
   Tailscale handover. That was for that release: ask before using that sign-in again.
4. Check the release you made is what `/api/version` shows, and the change itself live.

## The 17-Day Synergy System

The cycle is Nelson's own design, optimized for **consistent daily activity** rather
than traditional rest-heavy programming. Four guiding principles:

1. **Daily activity over rest** — the cycle alternates intensity so every day has
   something to do. Grip, calves, neck, and mobility days are deliberately low-impact,
   keeping the habit of daily training without taxing recovery.
2. **Wellness over hypertrophy** — the goal is muscle-mind connection and joint health,
   not progressive overload. Nelson's muscles grow readily; the priority is controlled
   movement and avoiding excessive bulk.
3. **CNS-aware sequencing** — only three days (1, 6, 12) are systemically taxing compound
   lifts. Day 15 is a short, one-exercise vertical press rather than a fourth systemic
   session. Isolation and recovery work keep the major compound days from stacking.
4. **Coverage over optimization** — the cycle exists to prevent atrophy, not to optimize
   any one adaptation. Its job is making sure nothing gets left out. Traditional splits
   drop the peripheral work (ankles, neck, hip rotation, grip) because a four-day week
   has no room for it; giving each its own slot is the whole point of a long cycle.

### Short days are the design, not an oversight

Nelson works ~12-hour days. Logged sessions run 1-3 exercises regardless of how many the
day lists, so **every day is a fixed, fully specified list of 1-4 exercises requiring zero
decisions** — open the app, do what today says. Two consequences worth preserving:

- **More days means shorter days, not more work.** The same coverage distributed into
  smaller pieces is what makes it survivable. Adding a day is cheap; lengthening one is not.
- **Nothing rides along as an optional add-on.** Work bolted onto other days gets cut when
  he's tired, so ankles, neck, and stretching are scheduled days rather than warmup riders.
  This is also why stretching stays its own day: it is long, home-based, and the first
  thing dropped when combined with anything else.

### Recovery sequencing in the cycle order

The day ordering is not arbitrary — each placement accounts for what came before:

- **Day 1 (Legs/Squat)** → **Day 5 (Knee)**: tendon-focused knee work is safe here because
  Day 1's squat volume has cleared. Day 5 is defined by *intent* (slow eccentrics,
  isometric holds, controlled range), not by its exercise list — otherwise it is just a
  second leg day
- **Day 9 (Back)** carries the only loaded spinal extension, placed 8 days clear of Day 1
  to spare the lower back for squats when the cycle wraps
- **Day 11 (Pecs Mobility)** primes the shoulder capsule for Day 12's heavy pressing —
  light flys, holds, and stretches only
- **Day 12 (Compound Push)** is where dips and heavy pressing belong — never on Day 11
- **Day 14 (Deltoid + Shoulder Prep)** primes the shoulder for Day 15 — light rear/side
  delt and rotator-cuff work only, always well short of failure
- **Day 15 (Shoulder Press)** is one focused vertical-push exercise. It uses challenging
  working sets, not 1RM tests or grinding, and still requires same-session ramp-up sets
- **Day 16 (Grip)** sits well clear of Day 6 (Pulls) and Day 7 (Bicep) so forearm
  loading never stacks on consecutive days
- **Day 17 (Hips)** primes the hips the day before Day 1 squats, mirroring how Day 11
  primes Day 12

### Day 11 shoulder safety

Nelson has historical shoulder injuries (both shoulders, 15-20 years ago). They healed
well but have underlying limitations. Day 11's strict "no heavy pressing" rule protects
the shoulder joint by keeping pec work light and mobility-focused before compound push
day. Dips are fine on Day 12 (assisted machine at -90 lbs), but never on Day 11.

### Day 14-15 shoulder sequencing

Day 14 is preparation, not a second hard shoulder workout. Its reverse fly, lateral
raise, and rotator-cuff movements stay light and controlled so they improve readiness
for Day 15 rather than creating fatigue. Day 15 contains only the Dumbbell + Cable
Shoulder Press. Dumbbell and cable loads are logged separately, and working sets stop
before the press path or torso position breaks down. The complete rationale and rejected
alternatives are recorded in `docs/decisions/0002-add-dedicated-vertical-press-day.md`.

## Decision records

Consequential program and architecture decisions live in `docs/decisions/`. They are
append-only historical records: `CLAUDE.md` describes the current state, migrations
implement it, and decision records preserve why it exists and when it should be revisited.

### Known gap: no hip hinge

The cycle contains no deadlift, RDL, or good morning. Squats are knee-dominant, leg curl
is isolated knee flexion, and the Day 9 back extension is spinal extension with the hips
fixed — none of them train the hinge pattern. This is a deliberate deferral, not an
oversight: a hinge day is the most demanding thing that could be added and would be the
first session skipped on a 12-hour workday. Revisit only if capacity changes.

## Architecture

```text
frontend/          React 19 SPA (Vite + Tailwind CSS 4)
  ├── Left sidebar tab navigation (inline styles, collapsible, lucide-react icons)
  ├── Client-side URL routing via History API (pushState/popstate, no library)
  ├── Centralized color palette (src/colors.js)
  ├── Sign-in delegated to auth.romaine.life (no MSAL in-app)
  ├── Public viewing, admin-only editing
  ├── All reads use the same-origin public API
  └── Built into the application image and served by Express on AKS

backend/routes/    Express router factories (workouts, soreness, cardio, massage)
  ├── Public GET routes read Cosmos DB for every visitor
  ├── Authenticated admin routes perform writes
  └── Imported locally by backend/server.js — no longer published to GitHub Packages

backend/migrations/  Forward-only database migrations
  ├── runner.js — finds NNN-*.js, skips applied, runs the rest at pod startup
  ├── dry-run.js — `npm run migrate:dry-run`, previews against real data, writes nothing
  └── apply.js — `npm run migrate`, applies deliberately from a workstation

tofu/              OpenTofu infrastructure-as-code
  └── App-specific resources on top of shared infra (no backend — decommissioned)
```

### Auth model

"Everyone can view, only admins can edit." Public reads go directly through the
same-origin Express API on the always-running AKS pod. Logging workouts, changing
the current day, and admin actions require signing in via auth.romaine.life — the
central identity service that owns the user table and the role claim
(`admin`/`user`/`pending`). Admins are promoted manually via
<https://auth.romaine.life/admin>.

### Data flow

1. Every visitor reads public workout data from `/api/*` on the same AKS pod that
   serves the frontend. Cosmos DB is the only application data source.
2. Authentication bootstraps in parallel and never blocks public rendering.
3. To edit, the user clicks Sign in → redirects to
   `auth.romaine.life/sign-in/microsoft?callbackURL=...`.
4. After Microsoft completes, auth.romaine.life sets a `.romaine.life` session
   cookie and bounces back here. The browser attaches that cookie to
   `workout.romaine.life` because it is scoped to the parent domain.
5. Frontend's `bootstrapAuth()` ([frontend/src/auth/index.js](frontend/src/auth/index.js))
   asks the backend `GET /api/auth/me`; the backend forwards the cookie to
   `auth.romaine.life/api/auth/get-session` and returns the user record (or null).
   Both sides bound this probe with a timeout, and the SPA stores no token.
6. On every protected request, `requireAuth` ([backend/auth.js](backend/auth.js))
   performs the same cookie-forward (with a 60s in-process cache) and gates on
   `role ∈ {admin, user}`; `pending` returns 403.
7. `requireAdmin` gates admin-only routes on `role === 'admin'`.
8. Backend queries/writes Cosmos DB, partitioned by userId (`req.user.sub`).

No per-app HS256 signing, no Key Vault read, no Bearer-token handling on the frontend. auth.romaine.life is the single source of truth for sessions; this app just consults it.

### Shared infrastructure

This repo builds on shared resources provisioned by **infra-bootstrap**:

- Cosmos DB account (`infra-cosmos-serverless`) — pay-per-request, no throughput floor,
  continuous backup enabled at the shared account level
- AKS cluster (`infra-aks`) — hosts the `kill-me` namespace pod
- Azure Container Registry (`romainecr`) — AcrPush granted per-app
- Azure App Configuration (`infra-appconfig`)
- DNS zone (`romaine.life`) — ExternalDNS manages records from HTTPRoute

App-specific resources created by this repo: the Cosmos DB database and container.
Microsoft sign-in is delegated to **auth.romaine.life** — kill-me holds no Entra
app registration of its own, and no per-app signing secret either (the cookie
forward to auth.romaine.life is the only auth pathway). The frontend + backend run as a single Node+Express
pod in the `kill-me` namespace, served from `workout.romaine.life` via HTTPRoute
on the shared Envoy Gateway. The prior shared-API-at-`api.romaine.life/workout`
mount was retired when the api repo was archived and deleted on 2026-04-20.

See also: **pipeline-templates** for Forgejo Actions workflows, and
**shell-config** for the global Claude config chain and DevOps tooling.

## Data Model (Cosmos DB)

Single container (`workouts`) partitioned by `/userId`. Document types
distinguished by a `type` field:

| Type | Purpose | Key fields |
| ---- | ------- | ---------- |
| `workout-model` | One generation of the cycle. Exactly one is `active`; retired ones stay so old logs still resolve | `version`, `name`, `active`, `days[]` (`{slug, number, name, focus, description, muscleGroups, safetyNotes}`) |
| `exercise` | Exercise library entries per day | `daySlug`, `dayNumber`, `name`, `equipment`, `tags[]`, `variations[]` (`{name, default, targetWeight/Reps/Sets, weightFields[]?, targetInclineDegrees?, cableSetting?}`), `removedAt?`. One-arm or one-leg work is a variation (`Single Arm`, `Single Leg`), not a separate exercise. `cableSetting` is the cable machine's notches as text, `12V/2H`. An exercise removed from its day keeps its document, with `removedAt`, so it can be put back |
| `logged-workout` | A completed workout session | `userId`, `daySlug`, `dayNumber`, `dayName`, `modelVersion`, `date`, `time` (HH:MM, nullable), `mode` (quick/detailed), `exercises[]` (`{name, variation, weight, weights[]?, inclineDegrees?, cableSetting?, reps, sets}`; multi-load movements use labelled `{key, label, value}` weight entries) |
| `schema-migration` | Record that a migration ran. Its existence is what stops it running again | `version`, `name`, `appliedAt`, `durationMs` |
| `cardio-session` | A completed cardio session | `userId`, `date`, `time` (HH:MM, nullable), `activity` (treadmill/bike), `durationMinutes`, `treadmill{}`, `bike{}`. A steady walk is a treadmill session with a single `walk` interval — not its own activity |
| `cardio-template` | Shared treadmill template (library) | `userId` (`shared`), `templateId`, `name`, `description`, `activity`, `intervals[]` (`{type, speedMph, durationMinutes}`), `sortOrder`, `steady`. A `steady` template (the walk) has its pace entered per session, and the document holds the default — logging with "this is the new default" writes the entered values back to it, exactly as an exercise definition holds a strength default |
| `massage-session` | A massage. Recovery work, not cardio, so its own type; it can cause soreness | `userId`, `date`, `time` (HH:MM, nullable), `durationMinutes`, `style`, `areas[]` (muscle-taxonomy group names), `notes` |
| `soreness-entry` | Soreness record linked to an optional originating workout or massage | `userId`, `date`, required `level` (1–10), optional `muscles[]` (`{group, muscle, level}`), optional source fields: `sourceKind` (`workout`/`massage`; absent on older records, which are workouts), `sourceWorkoutId`, `sourceWorkoutDate`, and for a workout `sourceWorkoutDaySlug`/`sourceWorkoutDay`. The `sourceWorkout*` names are kept for a massage source too rather than migrating every record |
| `settings` | Per-user settings (current day) | `userId`, `currentDaySlug` |
| `account` | Microsoft auth account record | `userId`, `provider`, `name`, `email`, `role` |

All document types share the same container and partition key. The `type` field is
used in queries to distinguish them.

### Days are identified by slug, never by number

A day's `slug` (`compound-legs`, `transverse`, `pecs-mobility`) is permanent. Its
`number` is only its position in one version of the model, so reordering the cycle
changes numbers and nothing else — no exercise or log is rebound.

This is what makes a cycle change safe, and it is worth not undoing. Before it, the
cycle was addressed positionally in three places at once (a bundled `DAY_CONFIG`, a
bundled `DAY_DESIGN`, and the database), and moving a day silently repointed every
historical record at whichever day moved into its slot.

Two rules follow:

- **A logged workout is a faithful record.** It stores `daySlug`, `dayNumber`,
  `dayName` and `modelVersion` as they were on the day it happened. Nothing later may
  edit it — not a rename, not a reorder, not a new model.
- **Retired days are retired, not deleted.** `torso` no longer appears in the active
  model but its record survives, and `dayDesign.js` keeps its color forever, so a 2025
  Torso workout still renders as Torso.

The program is *not* versioned per-day with valid-from/valid-to dates. That was
considered and cut: history lives in the logs, and a day's exercise list is a default
for pre-filling the log form rather than a specification of what was done.

### Schema and data changes are migrations

There is no seed step and no admin "initialize database" button; both were removed
along with `seed-data.js`. A change to the cycle is a numbered file in
`backend/migrations/`, it ships inside the same image as the code that expects it, and
it runs at pod startup before any route is mounted. A failure exits the process and
fails the rollout, because a half-migrated database serving traffic is worse than a
deploy that stops.

Cosmos has no cross-document transaction, so a migration can die partway and be retried
from the top. **Every migration must be safe to re-run**, and `npm run migrate:dry-run`
checks exactly that by replaying against the already-migrated result.

Migrations auto-apply only in the cluster, gated on `RUN_MIGRATIONS_ON_BOOT=true` in
`k8s/templates/deployment.yaml`. Local development points at the *live* database, so
`npm run dev` deliberately reports what is pending instead of applying it — otherwise
starting a dev server on a branch would push a half-written migration to production.

## CI/CD

Application images are rebuilt only when application or infrastructure source changes.
Database writes and backups never trigger an application deployment.

CI comes from pipeline-templates' suites (its `fleet.json` entry); each check runs on a PR
only when the files it reads changed.

| Suite / workflow | On a PR | On a merge to main |
| ---------------- | ------- | ------------------ |
| `web-app` | Backend and frontend tests and lint (the backend's lint is the removed-MSAL guard); the image built and run with `--self-test` | The next release, `v1.5.N`: the image pushed to romainecr and a pin PR that records the image, version and release time in `k8s/values.yaml` |
| `cluster-service` | The chart in `k8s/` rendered and checked against the Kubernetes schemas, its images named by digest | Nothing |
| `tofu` | Format, validate and plan | Apply |
| `checks.yaml` (this repo) | File-name and trailing-newline conventions, on every PR | Nothing |

## Development

### Prerequisites

- Node 20+
- Azure CLI (`az login` for local Cosmos DB access)
- Backend `.env` with `AZURE_APP_CONFIG_ENDPOINT`

### Running locally

```bash
dev                  # Shell function — installs deps if needed, starts both servers
cd backend && npm run dev   # Backend only (Express :3000)
cd frontend && npm run dev  # Frontend only (Vite :5173)
```

The frontend uses same-origin `/api/*` routes. Microsoft sign-in is delegated to
auth.romaine.life; no frontend environment file is required.

Admin mode is available only on localhost in dev mode when signed in as admin. It
holds the day-override control; database initialization and the hand-run data
migrations that used to live there are gone (see **Schema and data changes are
migrations**).

### Visual verification (screenshots)

"Take a screenshot" here means **render the running app to a PNG with headless
Chromium and read the file** — not the in-app/agent preview browser, whose
capture action hangs (30s timeout) in this environment regardless of page or
viewport. Its DOM/measurement tools (`read_page`, JS `getBoundingClientRect`)
still work, but geometry alone misses real bugs: e.g. content that clips off the
right edge is invisible to a `scrollWidth` check because page overflow is hidden
(the page doesn't scroll, it just cuts). Only an actual rendered image catches
those. So screenshots are required for any layout/mobile verification, not
optional.

Working method (dev server started via `devctl`, see the dev-servers skill —
`devctl up kill-me-frontend -Cwd <worktree>\frontend -Name <session>`):

```bash
chrome --headless=new --disable-gpu --hide-scrollbars \
  --user-data-dir="<temp>/chrome-prof" \
  --window-size=390,844 \          # 390w = mobile; app's isMobile triggers <760px
  --virtual-time-budget=9000 \     # let async API data settle
  --screenshot="<temp>/shot.png" \
  "http://127.0.0.1:<vite-port>/<route>"
```

Then read the PNG. Notes: address the server as `127.0.0.1`, never `localhost` —
the dev server binds IPv4 loopback (devctl probes and routes over it), and
`localhost` resolves to `::1` alone on Windows, which headless Chrome does not
fall back from: you get a silent failure and no PNG at all. Use an isolated
`--user-data-dir` so it can't disturb a real Chrome profile; bump
`--virtual-time-budget` for data-heavy routes (the History calendar needs
~20000); routes are `/`, `/today`, `/history`,
`/exercises`, `/cycle`, `/soreness`, `/log` (admin-gated). On Windows the binary
is typically `C:\Program Files\Google\Chrome\Application\chrome.exe` or Edge's
`msedge.exe`.

### Logs: what a visitor did

"It didn't work" is answered from the log, never by asking which box or filter was used.
Every request is one `request` line. Every click, keystroke (once typing settles) and
picker change on every screen is one `ui` line, named by what the visitor saw (button
text, label, placeholder) and the row it sits in (`context`, such as the exercise), plus
failed API calls (`api-error`, including timeouts the server never saw) and page errors
(`page-error`). Screens with a search or filter also log what it returned: a result count
and the names that matched (`filter`, `add-existing-search`, `muscle-search`,
`list-filter`). `installActionLog` in `frontend/src/api/events.js` covers every screen,
new ones included; the server side is `POST /api/events` in `backend/events.js`.

Read them with `kubectl --context infra-aks -n kill-me logs deploy/kill-me --since=2h`.
They are not in `search logs` yet: the AKS cluster ships no logs (IB-1). A new search or
filter adds a `logEvent` call with its result count.

### Application releases and deployed version

Each merge that changes the application releases the next `v1.5.N`, numbered like every
home release (decision record 0005). The release's pin PR records the image (by tag and
digest), the version and the release time in `k8s/values.yaml`.

The public `/api/version` endpoint returns that runtime metadata with `no-store`
caching. The frontend shows the semantic version and deployment time at the bottom
of the shared sidebar (also used by the mobile drawer). It polls the endpoint and
compares the running image's release tag with the build identity compiled into the
bundle; an old browser tab gets an explicit reload action after a new deployment.
Git SHAs remain CI/debugging metadata and are not presented as application versions.

The `version` fields in the private frontend/backend npm packages are deliberately
`0.0.0-private`; the Helm `version` is the chart packaging version. Neither is an
application release number.
