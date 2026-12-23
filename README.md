<p align="center">
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a>
</p>

<h1 align="center">ArkheCoplay · 源创</h1>

<p align="center">
  Self-hosted publishing, sandbox trials, referral sharing, crowdfunding, and basis-point revenue splits for web games and micro-apps.<br />
  Build &amp; upload → 30s sandbox trial &amp; monthly pass → shared traffic pool &amp; 5% QR referral share → playtest bounties, crowdfunding &amp; partner splits → series IP incubation → brand contests → one-click remixing
</p>

<p align="center">
  <a href="https://github.com/jiangweiken22-cmd/arkhe-coplay/actions/workflows/ci.yml"><img src="https://github.com/jiangweiken22-cmd/arkhe-coplay/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
  <a href="https://github.com/jiangweiken22-cmd/arkhe-coplay/releases/tag/v1.0.0"><img src="https://img.shields.io/badge/Release-v1.0.0-ea752e.svg" alt="Release v1.0.0" /></a>
  <a href="https://jiangweiken22-cmd.github.io/arkhe-coplay/"><img src="https://img.shields.io/badge/Video%20Showcase-EN%20%26%20%E4%B8%AD%E6%96%87%201080p-ea752e.svg" alt="Online Bilingual Video Walkthrough" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-1f8a5b.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Dependencies%20%26%20Samples-100%25%20Permissive%20(Zero%20GPL)-1f8a5b.svg" alt="Zero GPL" />
  <img src="https://img.shields.io/badge/Automated%20Tests-84%2F84%20Vitest%20Passing-1f8a5b.svg" alt="84/84 Tests Passing" />
  <img src="https://img.shields.io/badge/Deploy-Node%2022%20%7C%20Docker%20Compose-3178c6.svg" alt="Node & Docker" />
</p>

---

## Product walkthrough videos

Click either cover below to open the [online video player](https://jiangweiken22-cmd.github.io/arkhe-coplay/) with HTTP Range streaming and chapter timestamps, or download the `1920×1080` MP4 files from [GitHub Release `v1.0.0`](https://github.com/jiangweiken22-cmd/arkhe-coplay/releases/tag/v1.0.0).

<table>
  <tr>
    <th width="50%" align="center">English walkthrough (<code>09:28</code> · 1080p)</th>
    <th width="50%" align="center">中文实机演示 (<code>07:52</code> · 1080p 有声)</th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=en">
        <img src="./docs/media/video-cover-en.jpg" alt="Watch ArkheCoplay English walkthrough (09:28)" width="100%" />
      </a>
      <p align="center">
        <a href="https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=en"><strong>Watch online (streaming + chapters)</strong></a>
        &nbsp;·&nbsp;
        <a href="https://github.com/jiangweiken22-cmd/arkhe-coplay/releases/download/v1.0.0/ArkheCoplay-Overview-EN.mp4"><strong>Download 1080p MP4 (94 MB)</strong></a>
      </p>
      <p>
        <strong>Chapters (<code>09:28</code>):</strong>
        <code>00:00</code> Fragmented post-launch tooling ·
        <code>01:05</code> End-to-end workflow &amp; Arkhe projects ·
        <code>02:18</code> 1.8s vertical feed &amp; isolated sandbox ·
        <code>03:17</code> 30s trial, monthly pass &amp; 4-role split ·
        <code>04:07</code> Browser 9:16 QR clips &amp; 5% referral share ·
        <code>05:04</code> 60s bug playtesting, crowdfunding &amp; partner shares ·
        <code>06:10</code> Series IP ranking &amp; brand contests ·
        <code>06:48</code> Studio tickets &amp; one-click fork/remix ·
        <code>07:29</code> Operations console &amp; known limitations ·
        <code>08:21</code> Paid human &amp; AI mentor team
      </p>
    </td>
    <td width="50%" valign="top">
      <a href="https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=zh">
        <img src="./docs/media/video-cover-zh.jpg" alt="在线观看源创 ArkheCoplay 中文实机演示 (07:52)" width="100%" />
      </a>
      <p align="center">
        <a href="https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=zh"><strong>在线流式观看（含章节跳转）</strong></a>
        &nbsp;·&nbsp;
        <a href="https://github.com/jiangweiken22-cmd/arkhe-coplay/releases/download/v1.0.0/ArkheCoplay-Overview-ZH.mp4"><strong>下载 1080p MP4 (76 MB)</strong></a>
      </p>
      <p>
        <strong>章节时间点 (<code>07:52</code>)：</strong>
        <code>00:00</code> 独立作品上线后的分发与变现断层 ·
        <code>00:54</code> 完整业务流程概览 ·
        <code>01:13</code> 竖屏信息流 1.8s 启动与隔离沙箱 ·
        <code>01:55</code> 30s 试玩、月度通行证与四角色分账 ·
        <code>02:38</code> 浏览器 9:16 二维码录屏与 5% 推广分成 ·
        <code>03:30</code> 60s 试玩官截帧标注、阶段众筹与协作契约 ·
        <code>04:43</code> 系列 IP 排行与品牌命题赞助 ·
        <code>05:15</code> 创作者工单流转与作品派生改编 ·
        <code>05:56</code> 运营对账后台与当前限制 ·
        <code>06:40</code> Arkhe 系列项目与付费导师团队
      </p>
    </td>
  </tr>
</table>

---

## Interface screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/media/shot-01.jpg" alt="Vertical playable feed and 1.8s isolated iframe sandbox" width="100%" />
      <p><strong>1. Vertical playable feed and 1.8s sandbox (<code>/</code>)</strong><br />Filter by All, Games, or Micro-Apps at the top. Pausing 1.8 seconds on a card boots the HTML5 build inside an opaque-origin iframe with scroll lock and right-rail controls.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/media/shot-02.jpg" alt="Browser 9:16 clip recorder and referral QR end-card" width="100%" />
      <p><strong>2. Browser 9:16 clip recorder and referral QR end-card</strong><br />Records <code>540×960</code> gameplay clips directly in the browser without FFmpeg, appends a scannable ISO/IEC 18004 referral QR code in the last 1.8 seconds for 30-day 5% referral attribution, and prepares social copy templates.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/media/shot-03.jpg" alt="Coplay hub with 60s playtesting, crowdfunding, partner contracts, and 10000-bps split ledger" width="100%" />
      <p><strong>3. Coplay hub: playtesting, crowdfunding, partners, and split ledger (<code>/coplay</code>)</strong><br />Combines 60-second server-timed visual bug bounties, milestone crowdfunding, basis-point collaborator contracts, series IP rankings, and the shared traffic pool on one <code>10000-bps</code> integer ledger.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/media/shot-04.jpg" alt="Creator Studio package uploads and playtest-to-ticket tracking" width="100%" />
      <p><strong>4. Creator Studio: package inspection and release-linked tickets (<code>/studio</code>)</strong><br />Validates uploaded <code>.ZIP</code> and <code>.HTML</code> archives, tracks release versions, converts annotated playtest reports into iteration tickets in one click, and closes each ticket against the release that fixed it.</p>
    </td>
  </tr>
</table>

---

## Visual overview cards

| Self-Hosted Playable Platform | 30s Sandboxed Feed & 9:16 QR Clips | Crowdfunding, Bounties & 10k-bps Splits |
| :---: | :---: | :---: |
| ![ArkheCoplay Flagship Preview](./docs/media/social-preview-main.png) | ![ArkheCoplay Sandbox Preview](./docs/media/social-preview-sandbox.png) | ![ArkheCoplay Splits Preview](./docs/media/social-preview-splits.png) |

---

## Overview

Shipping a small web game or utility app is straightforward, but the work after coding is usually split across unrelated platforms:

- Static directories list download or play links with little organic feed discovery; on large stores like Steam, over 20,000 titles ship per year while more than 80% stay under 10 concurrent players.
- Commercial web game portals typically take 40% to 50% of revenue and require proprietary SDKs tied to ad-only monetization.
- Crowdfunding and patronage sites sit detached from the runnable build, with no built-in milestone tracking tied to playable releases or player referrals.
- Players who record short gameplay videos earn nothing when their clips bring in paying users, while crypto revenue-split tools add wallet and gas friction that everyday players avoid.

ArkheCoplay runs the post-build workflow in a single self-hosted TypeScript and SQLite application (41 tables in one local database file, zero external database daemons, and 100% permissive dependencies with zero GPL packages). Every transaction settles on the same integer basis-point ledger:

```text
Build & upload ─► Playable feed ─► 30s sandbox trial & monthly pass ─► Shared traffic pool & 5% QR referral share
       ▲                                                                                       │
       │                                                                                       ▼
One-click remix & new creators ◄─ Brand-sponsored contests ◄─ Series IP incubation ◄─ Playtesting, crowdfunding & 4-role splits
```

---

## How it fits into Arkhe

ArkheCoplay is the publishing, distribution, and revenue-splitting layer of the three open-source Arkhe repositories. It directly accepts `.HTML` and `.ZIP` micro-apps or web games built during coursework and studio sprints in [ArkheCamp](https://github.com/jiangweiken22-cmd/arkhe-camp) (1,060+ courses, 9 zero-API browser AI labs, and offline Build Bench) and reviewed for unit economics and legal risk in [ArkheOS](https://github.com/jiangweiken22-cmd/arkhe-os):

1. **Build & Learn in ArkheCamp**: Learners and OPC builders draft a 5-line micro-spec, complete browser AI labs, and export a working single-file HTML5 game or AI micro-app.
2. **Stress-Test in ArkheOS**: Founders verify compliance vetoes, pricing, and 5-currency cashflow stop-loss caps before spending launch budget.
3. **Launch & Share Revenue in ArkheCoplay**: Upload the `.ZIP`/`.HTML` build for 1.8s sandboxed trials, 30s sign-up-free play, browser 9:16 QR referral clips (500 bps), 60s timed bug bounties, milestone crowdfunding, and 10,000-bps integer revenue splits.

```text
[1] ArkheOS (源策)      ──►  Evaluate business plans before spending: 9 advisor seats,
                             5 code-enforced vetoes, live collaboration rooms, and 12 financial calculators
        │
        ▼
[2] ArkheCamp (源点少年) ──►  1,060+ bilingual courses (7 pillars x 12 departments), 9 zero-API browser AI labs,
                             DeepTutor dual-loop, OpenMAIC 6-scene classroom, offline Build Bench exports,
                             and a PhD-level human mentor team for Arkhe Youth camps and remote adults
        │
        ▼
[3] ArkheCoplay (源创)   ──►  Publish playable web builds, run 30s trials and monthly passes,
                             attribute 5% QR referral shares, crowdfund by milestone, split revenue
                             with collaborators, incubate series IP, run brand contests, and remix
```

ArkheOS and ArkheCamp also support remote adult learners and founders for remote AI teaching and hands-on practice, international AI education programs, one-person company (OPC) business coaching, and cross-border business consulting.

> **Paid human business and AI mentor team**
>
> The software is MIT-licensed and self-hostable. Behind the Arkhe platforms is a paid team of human business mentors and AI mentors available on request via direct questions, async notes, voice calls, or scheduled meetings to advise on positioning, pricing, revenue-split structure, IP planning, and distribution.

---

## Core modules

### Vertical playable feed and runtime sandbox

- **Vertical feed (`/`)**: Filter at the top by All, Games, or Micro-Apps (`全部 / 游戏 / 应用`), navigate by swipe or arrow keys, and use the right-hand rail to mute audio, bookmark titles, start the `9:16` clip recorder, or open the co-creation drawer.
- **1.8-second inline boot**: Pausing on a card for 1.8 seconds starts the HTML5 game or micro-app directly inside the card without opening a new tab. Scroll lock prevents accidental swipes while playing, and a single tap exits play mode.
- **Mobile virtual controller**: An on-screen touch overlay translates taps through `postMessage` into standard synthetic `KeyboardEvent`s inside the sandbox so desktop keyboard games work on mobile browsers without code changes.
- **Upload package checks (`api/services/package-service.ts`)**: Accepts `.ZIP` and `.HTML` packages up to 1,500 files, 500 MB uncompressed, and 100 MB per file. Rejects zip bombs (compression ratio above 250x for payloads over 1 MB), Unix symlinks, path traversal, duplicate paths, unapproved file extensions, and server or executable scripts (`.php`, `.jsp`, `.asp`, `.sh`, `.bat`, `.exe`, `.dll`, `.py`, `.rb`, `.jar`).
- **Opaque-origin iframe isolation (`api/routes/runtime.ts`)**: Serves hosted builds under a strict Content-Security-Policy with `sandbox="allow-scripts allow-pointer-lock allow-forms allow-modals"` (never `allow-same-origin`), isolating third-party code from host cookies and `localStorage`. A lightweight injected bridge handles touch events and `<canvas>` frame capture, setting `preserveDrawingBuffer: true` on WebGL contexts to prevent blank captures.

### 30-second trial and monthly pass

- **30-second trial without sign-up**: Visitors can play any paid title for 30 seconds right away. When the timer expires, the runtime pauses cleanly with progress intact and opens the checkout dialog.
- **Single-title purchase or Coplay Pass (`¥29 / 30 days`)**: Players can buy permanent access to one title (starting at the default `¥3` tier, configurable per work) or subscribe to the 30-day Coplay Pass (`¥29`) covering pass-eligible works plus a `1.2x` playtester point multiplier (`25` to `30` points).
- **Pre-payment 4-role split preview**: Before checkout completes, the dialog shows the exact payment breakdown across creator, co-dev partners, promoter (5% referral share), and platform (capped at 20%).

### Browser 9:16 clip recorder, QR attribution, and shared traffic pool

- **In-browser `9:16` recorder (`src/lib/promo-recorder.ts`)**: Captures `540×960` vertical clips in the browser via `HTMLCanvasElement`, `captureStream`, and `MediaRecorder` (preferring `.mp4` and falling back to `.webm`), requiring no FFmpeg installation, no GPL codecs, and no server render workers. Generates post copy templates for Douyin, Xiaohongshu, and Bilibili.
- **Scannable referral QR end-card (`src/lib/qr-matrix.ts`)**: A zero-dependency TypeScript ISO/IEC 18004 encoder (Model 2, Versions 1 to 6, ECC-L, Reed-Solomon GF(256)) draws a scannable QR code carrying the sharer's referral code (`cp<userId><salt>`) into the final 1.8-second end-card.
- **30-day attribution and 5% referral share**: When a viewer visits through that QR code or referral link and buys a title, subscribes to Coplay Pass, or pledges to a crowdfunding goal within 30 days, the ledger credits 5% (`500 bps`) to the promoter in real time, with self-referral blocking enforced.
- **Shared traffic cross-promotion pool (`/coplay`)**: Ranks titles and promoters by verified referral conversions so works that bring active players receive higher internal feed exposure.

### Playtest bug bounties, milestone crowdfunding, and 10000-bps split ledger

- **60-second server-timed playtest reports**: Submitting a certified playtest report requires 60 elapsed seconds verified by the server clock (`clampReportedSeconds` with a 2-second drift tolerance; submissions below 60 seconds return `HTTP 403`). Testers capture a live frame, draw up to 20 annotation boxes on the screenshot, score 4 dimensions (fun, clarity, difficulty, stability), and earn 25 non-cash points (30 points with Coplay Pass). Points redeem for +10 trial minutes (`60 pts`), a 24-hour Coplay Pass (`180 pts`), or a single-title redemption voucher (`300 pts`).
- **Milestone crowdfunding**: Creators set multi-tier funding targets with percentage milestones (such as 30%, 60%, and 100%). Backers get immediate access to the build, and creators post delivery notes as each milestone ships.
- **Code-enforced collaborator contracts**: Creators recruit artists, programmers, audio designers, or game designers with explicit basis-point shares. Backend validation enforces three invariants: platform share fixed at `20%` (`2000 bps`), collaborators plus promoter combined at most `70%` (`7000 bps`), and lead creator retaining at least `10%` (`1000 bps`). Accepted contracts apply automatically to subsequent orders and contest payouts.
- **Four-role integer split engine (`contracts/coplay.ts`)**: Single purchases, monthly passes, crowdfunding pledges, and brand contest sponsorships all clear through a Largest Remainder Method basis-point engine (`10000 bps` total) across creator, co-dev partners, promoter, and platform, accurate to `¥0.01` with zero floating-point rounding drift.

### Series IP incubation and brand-sponsored contests

- **IP ranking and Series Universes (`/coplay`, `/series`)**: Ranks the 9 built-in sample works using trial starts, play conversion, playtest ratings, and crowdfunding activity. Creators can group related works into Series Universe pages with shared characters and world notes.
- **Brand briefs and self-serve contests (`/brand`)**: Brands submit partnership briefs or open themed contests directly and add prize-pool sponsorships with idempotent order keys. Sponsorship funds clear through the same `10000-bps` ledger (`20%` platform, `80%` distributed across participating creators and their contracted collaborators).

### Creator Studio, one-click remixing, and operations console

- **Creator Studio (`/studio/*`)**: Upload `.ZIP` and `.HTML` archives, manage release versions and devlogs, convert annotated playtest reports from the inbox into iteration tickets in one click, and close tickets bound to the release version containing the fix. Includes funnel metrics, split ledgers, recorded promo clips, collaborator contracts, and player discussions.
- **One-click fork and remix (`/game/:slug`)**: Any signed-in player can fork a playable title in one click. The server copies the runnable package manifest, records parent lineage (`parentGameId`, `remixNote`, and upstream open-source credits), initializes a Creator Studio profile for first-time builders, and grants a one-time `+50` point first-work bonus.
- **Operations console (`/ops`)**: Seven admin views covering content moderation, external payout reconciliation (`pending → reconciled → paid`), 7-stage IP incubation records (`observed → review → signing → artwork → rights → ready → licensed`), brand project milestones, complaints, promotional clip review, and audit logs.

---

## Known limitations

| Area | Current behavior | Limitation |
| :--- | :--- | :--- |
| **Interface language** | All 22 web routes run end to end, accompanied by English documentation and an English walkthrough video. | The web application UI is currently in Simplified Chinese only; an in-app i18n switcher is not wired yet. |
| **Payment clearing** | Idempotent orders, 4-role `10000-bps` integer ledger (`coplay_ledger_entries`), and admin payout tracking (`pending → reconciled → paid` with audit logs). Provider schemas for `wechat_split`, `alipay_royalty`, and `stripe_connect` exist in contracts. | Checkout defaults to local `mock_instant` simulation plus manual external payout reconciliation. Live merchant accounts and automated bank clearing require integrating a licensed payment processor. |
| **60-second playtest check** | Server wall-clock clamping (`clampReportedSeconds`, 2-second tolerance) blocks forged API duration payloads (`HTTP 403` under 60 seconds). | Does not yet inspect keyboard, mouse, or touch events inside the iframe, so an idle open tab lasting 60 seconds is not filtered out. |
| **Fork lineage and royalties** | `forkGame` copies the runnable build, preserves `parentGameId` and upstream credits, creates a Creator Studio profile, and grants the `+50` first-work bonus. | Revenue from a forked work does not automatically cascade royalties to upstream `parentGameId` authors. |
| **External traffic and database scale** | Browser `9:16` QR clips and 30-day 5% referral shares attribute external referrals; storage switches between `LOCAL_FS` and S3, R2, or COS. | Self-hosted deployments do not bundle an existing audience pool. Default single-file SQLite (41 tables) targets single-node hosts; multi-instance deployments require migrating to PostgreSQL or MySQL. |
| **Verification coverage** | `npm run lint` (0 errors, 0 warnings), `npm run check` (`tsc -b`), `npm test` (`84/84` Vitest), and `npm run build` pass in CI. | Vitest covers API contracts, archive validation, runtime routing, QR encoding, and split math; browser UI walkthrough checks run separately via Playwright. |

---

## Tech stack

- **Frontend**: React 19, TypeScript 5.9, Vite 7 with `vite-plugin-pwa`, React Router 7, Tailwind CSS 3, Radix UI primitives, TanStack React Query, Recharts, browser `Canvas` and `MediaRecorder`, and a zero-dependency TypeScript QR encoder.
- **Backend**: Hono 4 (`@hono/node-server`), tRPC 11 (13 routers) plus 5 REST route groups (`/api/auth`, `/api/storage`, `/api/uploads`, `/api/runtime`, `/api/coplay`), `adm-zip` archive validator, and `jose` JWT cookies.
- **Database and storage**: SQLite (`better-sqlite3` with Drizzle ORM, 41 tables in `./data/coplay.sqlite`), dual storage driver (`LOCAL_FS` by default, or S3, Cloudflare R2, and Tencent COS via `@aws-sdk/client-s3`).
- **Containers and CI**: `node:22-bookworm-slim` production `Dockerfile` and `docker-compose.yml` with `./data:/app/data` persistence and `/api/auth/me` health check, GitHub Actions Ubuntu CI, and GitHub Pages video player deployment.
- **Licensing**: All npm dependencies and all 9 built-in sample works use permissive licenses (`MIT`, `Apache-2.0`, `BSD`, `ISC`, `0BSD`) with zero GPL packages.

---

## Quick start

### Option A: Docker Compose (port `3300`)

Docker runs the full stack without installing Node.js on the host:

```bash
# Builds the image (node:22-bookworm-slim), creates 41 SQLite tables,
# seeds 9 permissive sample works into ./data, and listens on port 3300
docker compose up -d --build

# Check container status and healthcheck (/api/auth/me)
docker compose ps
```

Or build and run with the `docker` CLI directly:

```bash
docker build -t arkhe-coplay .
docker run -d --name arkhe-coplay \
  -p 3300:3300 \
  -v "$(pwd)/data:/app/data" \
  arkhe-coplay
```

Open `http://127.0.0.1:3300`. SQLite data (`coplay.sqlite`), uploaded archives (`storage/`), and server logs (`logs/`) persist under `./data`.

### Option B: Local Node.js (`>= 20`)

```bash
# Development mode: installs dependencies if missing, creates 41 SQLite tables,
# seeds 9 sample works and 3 demo accounts, and starts the server
npm run local:up
# Equivalent: ./scripts/dev-up.sh

# Production bundle mode (builds dist/ if missing, serves on port 3300)
./scripts/dev-up.sh --prod

# Initialize SQLite schema and idempotent seed data without starting the server
./scripts/dev-up.sh --seed-only
```

Open `http://127.0.0.1:3300`.

### Environment variables (`.env.example`)

Copy `.env.example` to `.env` to override bind host, port, session secrets, or object storage:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `HOST` / `PORT` | `127.0.0.1` (`0.0.0.0` in Docker) / `3300` | HTTP bind address and port |
| `APP_ID` / `APP_SECRET` | `arkhe-coplay-local` / local placeholder | Session signing key (**replace `APP_SECRET` in production**) |
| `DATABASE_URL` | `./data/coplay.sqlite` | SQLite database file path |
| `ALLOW_DEV_QUICK_LOGIN` | `true` | Enables local demo login buttons (**set `false` in production**) |
| `STORAGE_DRIVER` | `LOCAL_FS` | `LOCAL_FS` (`STORAGE_LOCAL_DIR=./data/storage`) or `s3` (S3, Cloudflare R2, or Tencent COS via `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`) |
| `LOG_DIR` | `./data/logs` | Server log directory |

### Local demo accounts (`ALLOW_DEV_QUICK_LOGIN=true`)

| Role | Email | Password | Scope |
| :--- | :--- | :--- | :--- |
| **Player (`player`)** | `player@arkhe.local` | `Coplay123!` | Vertical playable feed, 30s trial and simulated checkout, `9:16` QR clip recorder, 60s playtest reports, point redemption, crowdfunding pledges, one-click fork/remix |
| **Creator (`creator`)** | `creator@arkhe.local` | `Coplay123!` | Creator Studio (`/studio`): upload `.ZIP`/`.HTML` builds, manage releases, convert playtest reports into version-bound tickets, run crowdfunding, sign collaborator contracts, inspect split ledger |
| **Admin (`admin`)** | `admin@arkhe.local` | `Coplay123!` | Operations console (`/ops`): moderate submissions, reconcile external payouts, manage 7-stage IP incubation, review brand milestones, handle complaints, inspect audit logs |

### Built-in sample works (`db/seed.ts`)

- **4 original micro-games**: `weekly-escape` (Weekly Report Escape), `client-sorter` (Client Feedback Sorter), `rooftop-garden` (Rooftop Tomato Diary), `night-store` (Late-Night Listening Store)
- **3 original micro-apps**: `breathing-space` (36s Guided Breathing Timer), `small-steps` (Local Task Breakdown List), `palette-lab` (WCAG Contrast Ratio Checker and SVG/CSS Exporter)
- **2 MIT open-source games**: `open-2048` (`gabrielecirulli/2048`, pinned commit `478b6ec...`, MIT) and `open-tower-game` (`iamkun/tower_game`, pinned commit `c6fa84a...`, MIT)

### Verification commands

```bash
npm run lint    # ESLint static and React 19 hooks check (0 errors, 0 warnings)
npm run check   # TypeScript project-reference check (tsc -b)
npm test        # Vitest test suite (11 files, 84/84 passing)
npm run build   # Vite client bundle, PWA assets, and Node server bundle (dist/boot.js)
```

---

## Project structure

| Path | Contents |
| :--- | :--- |
| `api/` | Hono and tRPC server (`boot.ts`, `router.ts`), 13 tRPC routers, 5 REST route groups (`/api/coplay`, `/api/runtime`, `/api/auth`, `/api/storage`, `/api/uploads`), archive validator (`services/package-service.ts`), co-creation and split service (`services/coplay-service.ts`), and opaque-origin sandbox runtime (`routes/runtime.ts`). |
| `contracts/` | Shared Zod schemas, domain constants, error codes, and the 4-role `10000-bps` integer split engine (`coplay.ts`, `economy.ts`). |
| `db/` | 41-table SQLite schema (`schema.ts`), schema bootstrapper (`bootstrap.ts`), idempotent seeder (`seed.ts`), and sample build packages (`seed-content/`). |
| `src/` | React 19 frontend covering 22 named routes (`/` feed, `/discover`, `/coplay`, `/series`, `/brand`, `/game/:slug`, `/play/:slug`, `/library`, `/rewards`, `/interactions`, `/community/*`, `/studio/*`, `/ops`, `/login`), screenshot bug annotator, mobile touch controller, browser `9:16` recorder (`lib/promo-recorder.ts`), and QR matrix encoder (`lib/qr-matrix.ts`). |
| `scripts/` | Local and container startup script (`dev-up.sh`). |
| `docs/showcase/` | Static bilingual GitHub Pages video player (`index.html`, `?lang=en` and `?lang=zh`). |
| `docs/media/` | Video cover images, 4 product interface screenshots, and repository social preview card. |
| `Dockerfile` & `docker-compose.yml` | Production Node 22 Bookworm container image with `./data:/app/data` volume persistence and `/api/auth/me` health check. |

---

## Related Arkhe projects

| Repository | Function | Primary users | License |
| :--- | :--- | :--- | :--- |
| **[ArkheOS · 源策](https://github.com/jiangweiken22-cmd/arkhe-os)** | Multi-advisor business plan evaluation, hard veto rules, live whiteboard/voice/screen rooms, blind voting, and multi-currency financial calculators | Founders, solo OPC builders, small teams, remote adult business consulting | MIT |
| **[ArkheCamp · 源点少年](https://github.com/jiangweiken22-cmd/arkhe-camp)** | 1,060+ bilingual courses (7 pillars x 12 departments), 9 zero-API browser AI labs, DeepTutor dual-loop, OpenMAIC 6-scene classroom, offline Build Bench exports, and a PhD-level human mentor desk | Hybrid Arkhe Youth incubation camp (ages 9 to 18), remote adult AI teaching and practice, international AI education, OPC coaching, and cross-border consulting | MIT + CC-BY-4.0 |
| **[ArkheCoplay · 源创](https://github.com/jiangweiken22-cmd/arkhe-coplay)** *(this repo)* | Publishing, 30s sandbox trials, monthly passes, shared referral traffic, 60s playtest bounties, milestone crowdfunding, `10000-bps` 4-role splits, series IP incubation, brand contests, and one-click remixing | Indie game and micro-app developers, playtesters, collaborators, brand sponsors | MIT |

---

## Frequently Asked Questions

### What is ArkheCoplay, and how does it compare to itch.io or commercial HTML5 game portals?

ArkheCoplay is a self-hosted open-source publishing platform for HTML5 web games and browser micro-apps built with TypeScript, React 19, Hono, tRPC, and single-file SQLite. Unlike static download directories or commercial web portals that take 40% to 50% of revenue and mandate proprietary ad SDKs, ArkheCoplay bundles post-launch discovery, monetization, testing, and revenue sharing in one deployable server. Visitors browse a vertical playable feed that boots builds in 1.8 seconds inside an isolated iframe, try paid titles for 30 seconds without signing up, buy single works or a monthly pass, and settle every payout on one transparent integer basis-point ledger.

### How does ArkheCoplay isolate uploaded HTML5 builds and prevent malicious archives?

Every uploaded `.ZIP` or `.HTML` package passes through `api/services/package-service.ts`, which enforces limits of 1,500 files, 500 MB uncompressed, and 100 MB per file. The validator blocks zip bombs exceeding a 250x compression ratio above 1 MB, Unix symlinks, path traversal, duplicate entries, unapproved extensions, and executable or server scripts such as `.php`, `.sh`, `.py`, and `.exe`. Approved builds run inside an opaque-origin iframe (`sandbox="allow-scripts allow-pointer-lock allow-forms allow-modals"`, strictly without `allow-same-origin`) under a tight Content-Security-Policy so third-party code cannot read host cookies or localStorage. A lightweight bridge also translates mobile touch input into standard keyboard events.

### How do browser 9:16 QR share clips, 60-second playtesting, and 10000-bps splits work?

Players record `540x960` vertical clips directly inside the browser using Canvas and MediaRecorder with zero FFmpeg or server workers. A zero-dependency TypeScript ISO/IEC 18004 QR encoder appends a scannable referral end-card in the final 1.8 seconds, crediting 5% (`500 bps`) to the sharer on purchases, monthly passes, or pledges within 30 days while blocking self-referrals. Certified playtesters must pass 60 server-timed seconds (`HTTP 403` under 60s) before annotating screenshots for points and studio tickets. All orders, crowdfunding pledges, collaborator contracts, and brand contests clear via Largest Remainder integer math totaling `10000 bps` across creator, partners, promoter, and a 20% platform cap.

### What is required to self-host ArkheCoplay locally or in Docker?

You can start ArkheCoplay with Docker Compose (`docker compose up -d --build`) without installing Node.js on the host, or run locally on Node.js 20 or newer via `npm run local:up`. Both methods initialize all 41 SQLite tables in `./data/coplay.sqlite`, seed 9 permissive-licensed sample works (4 original micro-games, 3 micro-apps, and 2 MIT games) plus 3 demo accounts (`player`, `creator`, `admin`), and listen on port `3300`. Storage defaults to local disk (`LOCAL_FS`) and switches cleanly to S3, Cloudflare R2, or Tencent COS via environment variables. All npm dependencies and sample builds use permissive licenses with zero GPL packages.

### What are the current limitations for payments, interface language, and scale?

ArkheCoplay ships 22 working routes, 84 passing Vitest checks, idempotent order records, and an operations console for external payout reconciliation (`pending` to `reconciled` to `paid`). Payment processor schemas for `wechat_split`, `alipay_royalty`, and `stripe_connect` exist in contracts, while checkout defaults to local `mock_instant` simulation until you wire a licensed merchant processor. The web interface is currently in Simplified Chinese with English docs and an English walkthrough video. Default single-file SQLite fits single-node hosts; multi-instance scale requires migrating to PostgreSQL or MySQL. Optional paid human business and AI mentor advisory is available separately from the MIT software.

---

## Contributing, security, and license

- **Contributing**: See [CONTRIBUTING.md](./CONTRIBUTING.md) for local setup, zero-GPL dependency rules, sandbox invariants, and pre-PR checks.
- **Security**: See [SECURITY.md](./SECURITY.md) for upload and iframe isolation boundaries, production deployment checklist, and private vulnerability reporting.
- **License**: Released under the [MIT License](./LICENSE) (`Copyright (c) 2026 ArkheCoplay Contributors & OriginLab`). All third-party packages and built-in sample works use permissive licenses (`MIT`, `Apache-2.0`, `BSD`, `ISC`, `0BSD`).
