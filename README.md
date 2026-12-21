<p align="center">
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a>
</p>

<h1 align="center">ArkheCoplay · 源创</h1>

<p align="center">
  <strong>The Launch, Playable Discovery, Co-Creation, Crowdfunding &amp; Monetization Hub for Indie Games and Micro-Apps</strong><br />
  Build → Publish → Monthly Subscription Try-Before-You-Buy → Shared Traffic Pool &amp; Traffic Dividends → Co-Creation, Crowdfunding &amp; Co-Pay → IP Building → Cross-Brand Collaboration Monetization → Iteration, Viral Fission &amp; New Developers
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-1f8a5b.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Dependencies%20%26%20Samples-100%25%20Permissive%20(Zero%20GPL)-1f8a5b.svg" alt="Zero GPL" />
  <img src="https://img.shields.io/badge/Stack-React%2019%20%2B%20Hono%20%2B%20tRPC%20%2B%20SQLite-3178c6.svg" alt="Tech Stack" />
  <img src="https://img.shields.io/badge/Automated%20Tests-84%2F84%20Vitest%20Passing-1f8a5b.svg" alt="84/84 Tests Passing" />
  <img src="https://img.shields.io/badge/Runtime%20Safety-Isolated%20Sandbox%20%2B%20ZIP%20Guard-16161a.svg" alt="Isolated Sandbox" />
</p>

---

## Why ArkheCoplay Exists

AI tools and modern web engines have made it faster than ever for indie developers, solo one-person company (OPC) founders, and learners to build a fun web game or handy micro-app. Yet once the build is ready, everything after coding is still fragmented across disconnected platforms:

- **Static directories stall on day one**: Post a game on itch.io and organic discovery is close to zero; on Steam, more than 20,000 games launch every year while over 80% never pass 10 concurrent players.
- **Commercial portals take a steep cut**: Major web game portals routinely take 40–50% of revenue and lock creators into private SDKs and ad-only monetization.
- **Crowdfunding and sponsorships sit detached from gameplay**: Over half of Kickstarter campaigns fail to fund, funded projects often stall without milestone delivery tracking, and Patreon or GitHub Sponsors are disconnected from live play and player referrals.
- **Fans who spread the word earn nothing**: Players who record clips and bring in paying users get zero credit and zero share—while crypto split tools drive everyday players away with wallets and gas fees.

**ArkheCoplay (源创)** connects the entire journey into one self-hostable, commercial-friendly platform running on a single local SQLite file (zero external database setup, zero GPL dependencies). All **8 connected rings** run on the same transparent integer ledger:

```text
Build ─► Publish ─► Monthly Subscription & 30s Lossless Trial ─► Shared Traffic Pool & 5% Referral Dividends
  ▲                                                                                                │
  │                                                                                                ▼
Iteration, Viral Fission & New Developers ◄─ Cross-Brand Monetization ◄─ IP Building ◄─ Co-Create, Crowdfund & Co-Pay
```

---

## Position in the Arkhe Ecosystem Trilogy

ArkheCoplay is the launch, monetization, and growth hub of the **Arkhe Ecosystem Trilogy**:

```text
[1] ArkheOS (源策)      ──►  Think clearly & calculate before spending: multi-advisor stress-testing,
                             red-line vetoes, live collaboration, and financial calculators
        │
        ▼
[2] ArkheCamp (源点少年) ──►  Learn AI & practical business fundamentals hands-on and use AI to shape
                             your own business project idea — online studio + PhD-level real human
                             mentor team, serving the hybrid Arkhe Youth incubation camp
        │
        ▼
[3] ArkheCoplay (源创)   ──►  Ship, grow & monetize: publish playable web builds, run 30s trials and
                             monthly passes, share traffic dividends, crowdfund with milestones,
                             co-create with fair splits, incubate IP, partner with brands, and fork/remix
```

Both **ArkheOS** and **ArkheCamp** can also be used **remotely by adults** for **hands-on remote AI teaching and practice, global AI education expansion, one-person company (OPC) business coaching, and cross-border business consulting**.

> **Paid Real Human Business & AI Mentor Team Behind the Platform**
>
> The platform codebase is transparent and easy to self-host. Behind the Arkhe ecosystem stands a **paid team of real human business mentors and AI mentors** that creators, founders, and teams can reach anytime—via quick questions, async notes, live calls, or dedicated strategy meetings—for product positioning, pricing, revenue-split design, IP direction, and growth troubleshooting. Software stays clear and self-hostable; real human mentoring is transparently offered as **paid services**.

---

## All 8 Rings in Detail (Verified Against the Codebase)

### Rings 1 & 2: Build & Publish — Scroll-to-Play Vertical Feed & Hardened Sandbox
- **Full-Screen Vertical Discovery Stream (`/`)**: Filter at the top by **All**, **Games**, or **Micro-Apps** (`全部 / 游戏 / 应用`), swipe or tap arrow keys to browse, and use the right-hand rail to mute, like/bookmark, launch the vertical clip recorder, or open the co-creation drawer.
- **1.8-Second In-Place Auto-Launch**: Pause on a card for **1.8 seconds** and the live HTML5 game or micro-app boots directly inside the feed—no downloads, no pop-up tabs. Scroll-lock prevents accidental swipes during active play, and one tap exits play mode to keep scrolling.
- **Built-In Mobile Touch Controls for PC Keyboard Games**: An on-screen virtual controller bridges taps via `postMessage` into standard synthetic `KeyboardEvent`s inside the sandbox so classic PC keyboard web games play smoothly on phones without rewriting game code.
- **Two-Layer Upload & Runtime Security**:
  - **Upload Package Guard (`api/services/package-service.ts`)**: Accepts `.ZIP` and `.HTML` packages (up to 1,500 files, 500 MB uncompressed, 100 MB per file). Automatically rejects Zip Bombs (compression ratio > 250× above 1 MB), Unix symlinks, path traversal, duplicate paths, non-allowlisted extensions, and dangerous server/executable scripts (`.php`, `.jsp`, `.asp`, `.sh`, `.bat`, `.exe`, `.dll`, `.py`, `.rb`, `.jar`, etc.).
  - **Opaque-Origin Runtime Sandbox (`api/routes/runtime.ts`)**: Serves live works with strict CSP and iframe `sandbox="allow-scripts allow-pointer-lock allow-forms allow-modals"` (**never `allow-same-origin`**), isolating third-party builds from host cookies and storage. An injected runtime bridge handles touch input and live `<canvas>` frame capture (automatically enabling `preserveDrawingBuffer: true` for WebGL canvases to avoid blank frames).

### Ring 3: Monthly Subscription Try-Before-You-Buy (30-Second Lossless Trial)
- **30 Seconds Free With Zero Progress Lost**: Visitors try any paid title live for **30 seconds** without forced upfront registration. When time is up, the session pauses cleanly with state preserved and opens a clear checkout dialog.
- **Single-Title Unlock or Coplay Pass (`¥29 / 30 days`)**: Unlock an individual title permanently (starting from the default `¥3` tier, configurable per work) or subscribe to the **30-day Coplay Pass (`¥29`)** for unlimited access to pass-included works plus a **1.2× playtester point multiplier** (`25 → 30 pts`).
- **Upfront 4-Role Split Preview**: Before paying, the checkout view displays the exact breakdown across the **Creator**, **Co-Dev Partners**, **Promoter (5% traffic dividend)**, and **Platform (capped at 20%)**.

### Ring 4: Shared Traffic Pool & Traffic Dividends (Browser 9:16 Video + Real QR)
- **Zero-FFmpeg Browser 9:16 Promo Recorder (`src/lib/promo-recorder.ts`)**: Runs purely in the browser via `HTMLCanvasElement`, `captureStream`, and `MediaRecorder`—no external video editors, no FFmpeg, no GPL, no cloud render farm. Captures live sandbox gameplay into a `540×960` vertical highlight clip (`.mp4` when supported, falling back to `.webm`) and generates ready-to-post copy packs for Douyin, Xiaohongshu, and Bilibili.
- **Real Scannable Referral QR in the Final 1.8 Seconds (`src/lib/qr-matrix.ts`)**: A dependency-free TypeScript ISO/IEC 18004 QR encoder (Model 2, Versions 1–6 ECC-L, Reed-Solomon GF(256)) burns a real scannable QR code carrying the sharer's personal `ref` code (`cp<userId><salt>`) into the last `1.8s` co-branded end-card.
- **30-Day Referral Attribution & 5% Real-Time Dividend**: When a viewer scans or opens your referral link and purchases a title, a Coplay Pass, or a crowdfunding pledge within **30 days**, the ledger credits you a **5% (`500 bps`)** traffic dividend in real time (with built-in self-referral blocking).
- **Shared Traffic Cross-Promotion Pool (`/coplay`)**: Ranks titles and referral performance across the site so works and promoters that bring in real players earn more organic internal exposure.

### Ring 5: Co-Creation, Crowdfunding & Co-Pay on One Exact Integer Ledger
- **60-Second Server-Clock-Verified Playtesters & Visual Bug Pinning**: To stop drive-by spam reviews, submitting a Certified Playtest Report requires **60 real seconds** of play verified by the server clock (`clampReportedSeconds` with 2-second drift tolerance; under 60s returns `HTTP 403`). Qualified playtesters capture a live frame, draw annotated boxes directly on the screenshot (up to 20 regions), rate 4 dimensions (fun, clarity, difficulty, stability), and earn **25 non-cash points** (**30 points** with Coplay Pass). Points redeem right in the hub for **+10 extra trial minutes (`60 pts`)**, a **24-hour Coplay Pass day card (`180 pts`)**, or a **single-title unlock voucher (`300 pts`)**.
- **Milestone Crowdfunding**: Creators launch multi-tier crowdfunding goals with percentage milestones (e.g., 30% / 60% / 100%). Backers unlock the work immediately, and creators publicly mark each milestone delivered with release notes.
- **Code-Enforced Co-Dev Partner Contracts**: Solo builders recruit artists, programmers, audio designers, or game designers with explicit basis-point shares. Smart contract rules in backend code enforce hard bounds: **Platform stays at `20%` (`2000 bps`)**, **Co-Dev Partners + Promoter combined cannot exceed `70%` (`7000 bps`)**, and the **Lead Creator always keeps at least a `10%` (`1000 bps`) floor**. Accepted contracts automatically join every future split.
- **Exact 4-Role Integer Split Ledger (`contracts/coplay.ts`)**: Single unlocks, monthly passes, crowdfunding pledges, and brand contest sponsorships all settle through a **Largest Remainder Method integer basis-point engine (`10000 bps` total)** across **Creator, Co-Dev Partners, Promoter, and Platform**—exact to the penny (`¥0.01`) with zero floating-point rounding loss.

### Rings 6 & 7: IP Building & Cross-Brand Collaboration Monetization
- **Live IP Racing Leaderboard & Series Universes (`/coplay`, `/series`)**: Tracks real trial starts, effective play conversion, playtest reviews, and crowdfunding support to rank the 9 built-in commercial-safe titles live; creators link sequential works into shared **Series Universe** profiles with recurring characters and worldbuilding.
- **Brand Collaboration Briefs & Self-Serve Theme Contests (`/brand`)**: Brands submit partnership briefs, launch themed creator contests directly, and add prize-pool sponsorships anytime (with idempotent order keys). Sponsorship funds flow through the exact same `10000-bps` ledger (`20%` platform, `80%` distributed transparently across participating creators and their contracted partners).

### Ring 8: Iteration, Viral Fission & New Developers (+ Creator Studio & Ops Hub)
- **Creator Studio (`/studio/*`)**: Upload `.ZIP / .HTML` packages, manage release versions and devlogs, convert annotated playtester reports from the inbox into **iteration tickets with one click**, and close tickets bound to the exact fixed build version. Includes analytics funnels, revenue ledgers, content clip libraries, collaborations, and player discussions.
- **One-Click Fork / Remix → Turning Players Into New Developers (`/game/:slug`)**: Any player can fork a live playable title with one click. ArkheCoplay copies the runnable package manifest, preserves parent lineage (`parentGameId`, `remixNote`, and upstream open-source attribution), automatically initializes a Creator Studio profile for first-time builders, and grants a one-time **`+50` point First-Work Bonus**.
- **Operations Hub (`/ops`)**: Seven operational tabs—content moderation, external compliance settlement reconciliation (`pending → reconciled → paid`), **7-stage IP incubation dossiers** (`observed → review → signing → artwork → rights → ready → licensed`), brand project milestones, complaint handling, promotional content review, and full audit logs.

---

## Honest Current Scope & Engineering Boundaries

We state every current boundary clearly so teams know exactly what works today and what requires production integration:

| Area | Available Today | Honest Boundary / Next Step |
| :--- | :--- | :--- |
| **Interface Language** | Full web application works end-to-end across all routes; complete English documentation and English walkthrough video are provided. | **The live web UI is currently in Simplified Chinese only** (no multi-language i18n toggle wired yet). |
| **Checkout & Payment Clearing** | Idempotent order handling, exact 4-role `10000-bps` integer ledger (`coplay_ledger_entries`), and admin reconciliation workflow (`pending → reconciled → paid` with audit logs). Provider types for `wechat_split`, `alipay_royalty`, and `stripe_connect` are pre-modeled in contracts. | **Defaults to local `mock_instant` checkout simulation plus external compliance payout tracking.** Licensed payment gateway merchant accounts and automated live bank clearing are not yet wired—production monetization requires connecting a licensed payment processor compliant with local law. |
| **60-Second Playtester Anti-Cheat** | Server wall-clock clamping (`clampReportedSeconds`, 2-second drift tolerance) blocks forged API duration requests (`HTTP 403` below 60 seconds). | **Does not yet measure keyboard, mouse, or touch input activity inside the sandbox**, so it cannot completely block a user leaving a tab idle for 60 seconds. |
| **Fork / Remix Lineage & Royalties** | One-click `forkGame` copies the runnable build, preserves `parentGameId` and upstream open-source credits, initializes a Creator profile, and awards the `+50` First-Work Bonus. | **Does not automatically cascade revenue royalties back to upstream `parentGameId` authors** (keeps MIT/open remixing clean; opt-in commercial IP royalty chaining is planned separately). |
| **Cold-Start Traffic & Database Scale** | Built-in 9:16 QR clip recorder and referral pools amplify external sharing; object storage switches cleanly between `LOCAL_FS` and S3 / R2 / COS. | Self-hosted software **does not include a pre-built external audience pool**—cold start relies on creators and fans distributing clips externally. Default single-file SQLite (41 tables) is great for single-node self-hosting; multi-instance high-concurrency deployments should migrate to managed PostgreSQL/MySQL. |
| **Code Quality Checks** | `npm run lint` (`0` errors, `0` warnings), `npm run check` (`tsc -b`), `npm test` (`84/84` Vitest), and `npm run build` all pass cleanly. | Automated Vitest suites verify API contracts, package security, runtime routing, QR encoding, and split math; full browser visual audits run separately via Playwright against a live local server. |

---

## Tech Stack

- **Frontend**: React 19, TypeScript 5.9, Vite 7 + `vite-plugin-pwa`, React Router 7, Tailwind CSS 3 + Radix UI components, TanStack React Query, Recharts, browser-native `Canvas` + `MediaRecorder` + zero-dependency TypeScript QR encoder.
- **Backend**: Hono 4 (`@hono/node-server`), tRPC 11 (13 routers) + 5 REST route groups (`/api/auth`, `/api/storage`, `/api/uploads`, `/api/runtime`, `/api/coplay`), `adm-zip` package inspector, `jose` JWT cookies.
- **Database & Storage**: SQLite (`better-sqlite3` + Drizzle ORM, **41 tables**, single local file `./data/coplay.sqlite`), dual storage driver (`LOCAL_FS` default, optional S3 / Cloudflare R2 / Tencent COS via `@aws-sdk/client-s3`).
- **Zero-GPL Cleanliness**: All third-party dependencies and all 9 built-in sample works use commercial-friendly permissive licenses (`MIT`, `Apache-2.0`, `BSD`, `ISC`, `0BSD`).

---

## Quick Start

### Prerequisites

- **Node.js `>= 20`** and **`npm`** (no external database installation required).

### 1. Start Locally in One Command (Port `3300`)

```bash
# Development mode: installs dependencies if needed, creates 41 SQLite tables,
# seeds 9 commercial-safe sample works + 3 demo accounts, and starts the server
npm run local:up
# Equivalent: ./scripts/dev-up.sh

# Production bundle mode (builds dist/ if missing, serves via Node on port 3300)
./scripts/dev-up.sh --prod

# Initialize SQLite schema and idempotent sample data only
./scripts/dev-up.sh --seed-only
```

Open `http://127.0.0.1:3300`.

### 2. Environment Configuration (`.env.example`)

Copy `.env.example` to `.env` if you want to customize host, port, auth settings, or object storage:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `HOST` / `PORT` | `127.0.0.1` / `3300` | Server bind address and port |
| `APP_ID` / `APP_SECRET` | `arkhe-coplay-local` / local placeholder | Session signing identity (**replace `APP_SECRET` in production**) |
| `DATABASE_URL` | `./data/coplay.sqlite` | SQLite database file path |
| `ALLOW_DEV_QUICK_LOGIN` | `true` | Enables preset local demo logins (**set `false` in production**) |
| `STORAGE_DRIVER` | `LOCAL_FS` | `LOCAL_FS` (uses `STORAGE_LOCAL_DIR=./data/storage`) or `s3` (S3 / Cloudflare R2 / Tencent COS via `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`) |
| `LOG_DIR` | `./data/logs` | Server log directory |

### 3. Built-In Local Demo Accounts (`ALLOW_DEV_QUICK_LOGIN=true`)

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Player (`player`)** | `player@arkhe.local` | `Coplay123!` | Vertical scroll-to-play feed, 30s trial & checkout simulation, 9:16 QR clip recording, 60s verified playtesting, point redemption, crowdfunding, one-click Fork/Remix |
| **Creator (`creator`)** | `creator@arkhe.local` | `Coplay123!` | Creator Studio (`/studio`): upload `.ZIP/.HTML` packages, manage releases, turn playtest reports into iteration tickets, launch crowdfunding, recruit partners, view split earnings |
| **Admin (`admin`)** | `admin@arkhe.local` | `Coplay123!` | Ops Hub (`/ops`): moderate works, reconcile/mark external payouts, manage 7-stage IP incubation, brand projects, complaints, and audit logs |

### 4. Built-In 9 Commercial-Safe Sample Works (`db/seed.ts`)

- **4 Original Micro-Games**: `weekly-escape` (Weekly Report Escape), `client-sorter` (Client Feedback Sorter), `rooftop-garden` (Rooftop Tomato Diary), `night-store` (Late-Night Listening Store)
- **3 Original Micro-Apps**: `breathing-space` (36s Guided Breathing Timer), `small-steps` (Local Task Breakdown List), `palette-lab` (WCAG Contrast Ratio Checker & SVG/CSS Exporter)
- **2 Pure MIT Open-Source Games**: `open-2048` (`gabrielecirulli/2048`, pinned commit `478b6ec...`, MIT) and `open-tower-game` (`iamkun/tower_game`, pinned commit `c6fa84a...`, MIT)

### 5. Verification Commands

```bash
npm run lint    # ESLint static & React 19 hooks check (0 errors, 0 warnings) — PASS
npm run check   # TypeScript type-check (tsc -b) — PASS
npm test        # Vitest test suite (11 files, 84/84 passing) — PASS
npm run build   # Vite client bundle + PWA + Node server bundle (dist/boot.js) — PASS
```

---

## Project Layout

| Path | Description |
| :--- | :--- |
| `api/` | Hono + tRPC server (`boot.ts`, `router.ts`), 13 tRPC routers, REST routes (`/api/coplay`, `/api/runtime`, `/api/auth`, `/api/storage`, `/api/uploads`), ZIP/HTML security validator (`services/package-service.ts`), co-creation & split engine (`services/coplay-service.ts`), and opaque-origin sandbox runtime (`routes/runtime.ts`). |
| `contracts/` | Shared Zod schemas, domain labels, error codes, and the 4-role `10000-bps` integer split engine (`coplay.ts`, `economy.ts`). |
| `db/` | 41-table SQLite schema (`schema.ts`), bootstrapper (`bootstrap.ts`), idempotent clean seeder (`seed.ts`), and clean sample assets (`seed-content/`). |
| `src/` | React 19 + Vite frontend spanning 22 named routes (`/` feed, `/discover`, `/coplay`, `/series`, `/brand`, `/game/:slug`, `/play/:slug`, `/library`, `/rewards`, `/interactions`, `/community/*`, `/studio/*`, `/ops`, `/login`), live playtest annotator, mobile touch overlay, browser 9:16 recorder (`lib/promo-recorder.ts`), and dependency-free QR encoder (`lib/qr-matrix.ts`). |
| `scripts/` | Single-command local startup script (`dev-up.sh`). |
| `docs/` | Project launch & introduction kit (`GITHUB_PROJECT_INTRO.md`). |

---

## Walkthrough Videos

| Language | Details |
| :--- | :--- |
| **English Overview** | `ArkheCoplay_Project_Overview_EN.mp4` (`1920×1080`, `09:28`) — full live walkthrough across all 8 rings ([GitHub Releases](https://github.com/jiangweiken22-cmd/arkhe-coplay/releases)) |
| **Simplified Chinese Overview (中文完整介绍)** | `ArkheCoplay_项目详细介绍.mp4` (`1920×1080`, `07:52`) — live local walkthrough covering all 8 rings, real 9:16 QR recording, and ecosystem trilogy ([GitHub Releases](https://github.com/jiangweiken22-cmd/arkhe-coplay/releases)) |

---

## Arkhe Ecosystem Trilogy Overview

| Project | Core Function | Who It Serves | License |
| :--- | :--- | :--- | :--- |
| **[ArkheOS · 源策](https://github.com/jiangweiken22-cmd/arkhe-os)** | Multi-advisor business stress-testing, red-line vetoes, live whiteboard/voice/screen collaboration, blind voting, and multi-currency financial calculators | Founders, solo OPC builders, small teams, cross-border advisors, remote adult business consulting | MIT |
| **[ArkheCamp · 源点少年](https://github.com/jiangweiken22-cmd/arkhe-camp)** | Learn AI and core business fundamentals hands-on to build and refine your own business project idea — online studio + PhD-level real human mentor team | Hybrid Arkhe Youth incubation camp (ages 9–15), plus remote adult AI teaching, global AI education, OPC coaching & cross-border consulting | MIT |
| **[ArkheCoplay · 源创](https://github.com/jiangweiken22-cmd/arkhe-coplay)** *(This repo)* | End-to-end indie game & micro-app flywheel: Build → Publish → Monthly Subscription & 30s Trial → Shared Traffic Pool & Referral Dividends → Co-Create/Crowdfund/Co-Pay → IP Building → Brand Sponsorship → Fork/Remix & New Developers | Indie game & micro-app builders, playtesters, co-dev partners, cross-brand sponsors | MIT |

---

## License & Clean-Room Status

- **MIT License**: ArkheCoplay is open-source software licensed under the [MIT License](./LICENSE) (`Copyright (c) 2026 ArkheCoplay Contributors & OriginLab`).
- **100% Zero-GPL Dependencies & Built-In Samples**: Every npm dependency and all 9 built-in sample works strictly use commercial-friendly permissive licenses (`MIT`, `Apache-2.0`, `BSD`, `ISC`, `0BSD`).
