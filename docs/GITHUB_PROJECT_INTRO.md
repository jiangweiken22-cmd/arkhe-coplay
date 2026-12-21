# ArkheCoplay (源创) · GitHub Repository & Release Copy

> **Scope**: Reference metadata, repository descriptions, release notes, and launch posts for ArkheCoplay (`README.md`, `README.zh-CN.md`, MIT `LICENSE`, Node/Docker deployment, and the bilingual video walkthrough).
>
> **Canonical links**:
> - **GitHub repository**: https://github.com/jiangweiken22-cmd/arkhe-coplay
> - **Online bilingual video player**: https://jiangweiken22-cmd.github.io/arkhe-coplay/
>   - English walkthrough (`09:28`, `1080p`): https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=en
>   - Chinese walkthrough (`07:52`, `1080p`): https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=zh
> - **Release `v1.0.0`**: https://github.com/jiangweiken22-cmd/arkhe-coplay/releases/tag/v1.0.0
>   - English 1080p MP4 (`09:28`, `94 MB`): https://github.com/jiangweiken22-cmd/arkhe-coplay/releases/download/v1.0.0/ArkheCoplay-Overview-EN.mp4
>   - 中文 1080p MP4 (`07:52`, `76 MB`): https://github.com/jiangweiken22-cmd/arkhe-coplay/releases/download/v1.0.0/ArkheCoplay-Overview-ZH.mp4
>
> **Related Arkhe repositories (MIT licensed)**:
> - **ArkheCoplay (源创)**: https://github.com/jiangweiken22-cmd/arkhe-coplay
> - **ArkheOS (源策)**: https://github.com/jiangweiken22-cmd/arkhe-os
> - **ArkheCamp (源点少年)**: https://github.com/jiangweiken22-cmd/arkhe-camp

---

## 1. GitHub repository About description

### English one-line About (`188 chars`, `< 200 chars`)
```text
Self-hosted web game and micro-app platform on SQLite: isolated iframe feed, 30s trials, monthly pass, browser 9:16 QR referral clips, 60s bug bounties, crowdfunding, and 10000-bps splits.
```

### 简体中文简介 (`114 chars`)
```text
基于单文件 SQLite 的独立网页游戏与微应用自托管平台：非同源沙箱信息流、30s 试玩与月度通行证、浏览器 9:16 二维码推广分成、60s 试玩截帧悬赏、阶段众筹、品牌命题赛、作品派生改编与 10000 基点四角色分账。
```

**Website URL (for GitHub repository sidebar):**
```text
https://jiangweiken22-cmd.github.io/arkhe-coplay/
```

---

## 2. GitHub topics (20 tags)

```text
indie-games, micro-apps, html5-games, iframe-sandbox, revenue-sharing, crowdfunding, remix, qr-code, mediarecorder, playtesting, creator-economy, sqlite, docker, hono, trpc, react, typescript, self-hosted, zero-gpl, arkhe-ecosystem
```

---

## 3. Social preview card copy (`1280×640` OG image: `docs/media/social-preview.png`)

### English
- **Eyebrow**: `ARKHE · MIT LICENSE · ZERO GPL`
- **Headline**: `Publish playable web games and micro-apps with built-in QR referrals and 10000-bps splits`
- **Subhead**: `Opaque-origin HTML5 sandbox · 30s trials & monthly pass · Browser 9:16 QR recorder & 5% referral shares · 60s bug playtesting · Milestone crowdfunding · Brand contests · One-click remix`
- **Footer**: `ArkheCoplay · Node & Docker SQLite deployment + paid human business & AI mentor team`

### 简体中文
- **眉标**：`ARKHE 系列项目 · MIT 开源协议 · 零 GPL 依赖`
- **主标题**：`网页游戏与微应用自托管发布、9:16 二维码推广分成与四角色基点分账平台`
- **副标题**：`非同源隔离沙箱 · 30s 试玩与月度通行证 · 5% 推广分成与互推流量池 · 60s 试玩截帧转工单 · 阶段众筹 · 品牌命题赛 · 作品派生改编`
- **底部**：`源创 ArkheCoplay · Node 与 Docker 单命令启动 + 平台背后付费真人商业与 AI 导师团队`

---

## 4. Community launch drafts

### 4.1 Show HN (Hacker News)
**Title:** `Show HN: ArkheCoplay - Self-hosted web game and micro-app platform with browser 9:16 QR referral clips and 10000-bps splits`

**Body:**
> Hi HN,
>
> Shipping a small HTML5 game or web utility usually leaves distribution, bug collection, collaborator revenue sharing, and crowdfunding split across half a dozen separate sites.
>
> We built [ArkheCoplay (源创)](https://github.com/jiangweiken22-cmd/arkhe-coplay) ([9-minute English walkthrough](https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=en)), an MIT-licensed TypeScript and SQLite application (`npm run local:up` or `docker compose up -d --build`, zero GPL dependencies). It pairs with [ArkheOS](https://github.com/jiangweiken22-cmd/arkhe-os) for business plan stress-testing and [ArkheCamp](https://github.com/jiangweiken22-cmd/arkhe-camp) for hands-on AI and business training backed by a PhD-level human mentor team (both also used remotely by adults for AI teaching, OPC coaching, and cross-border business consulting).
>
> What is in the repo:
> - **Vertical playable feed and isolated sandbox**: Auto-boots `.ZIP` and `.HTML` builds after a 1.8s pause inside an opaque-origin iframe (never `allow-same-origin`), validates archives against zip bombs, symlinks, and server scripts, and bridges mobile touch input to synthetic `KeyboardEvent`s.
> - **30s trial and monthly pass (`¥29 / 30 days`)**: Visitors play for 30 seconds without losing session state, then buy single-title access or subscribe to Coplay Pass (`1.2x` playtester points) with a pre-payment 4-role split preview.
> - **In-browser 9:16 clip recorder with QR attribution**: Captures `540×960` clips in the browser via `Canvas` and `MediaRecorder` (no FFmpeg) and stamps a zero-dependency ISO/IEC 18004 QR code into the final 1.8s end-card for 30-day 5% (`500 bps`) referral attribution and internal cross-promotion ranking.
> - **60s server-timed playtesting, milestone crowdfunding, and collaborator contracts**: Testers play 60 server-verified seconds before submitting annotated bug screenshots that convert into release-bound Creator Studio tickets. Collaborator contracts enforce platform `20%`, partners plus promoter `<= 70%`, and lead creator `>= 10%` on a Largest Remainder `10000-bps` integer ledger.
> - **Series IP ranking, brand contests, and one-click remix**: Includes 9 permissive sample works, idempotent brand prize-pool sponsorships on the same split ledger, and one-click `forkGame` preserving `parentGameId` lineage with a `+50` point first-work bonus.
>
> **Known limitations**: The web UI is currently Simplified Chinese only; checkout defaults to local `mock_instant` simulation plus an admin payout reconciliation table (`pending -> reconciled -> paid`, with `wechat_split`, `alipay_royalty`, and `stripe_connect` modeled in contracts); the 60s check measures wall-clock time without iframe input-event tracking yet; forks preserve lineage without automatic upstream royalty cascades; and self-hosted deployments do not bundle an external audience pool. `npm run lint`, `tsc -b`, `84/84` Vitest tests, and production builds pass in CI. Feedback welcome: https://github.com/jiangweiken22-cmd/arkhe-coplay

### 4.2 Reddit (`r/gamedev`, `r/indiedev`, `r/selfhosted`, `r/webdev`)
**Title:** `ArkheCoplay: Self-hosted HTML5 game & micro-app platform on SQLite with browser 9:16 QR clips, 60s bug playtesting, and 10000-bps revenue splits (MIT)`

**Body:**
> We open-sourced **ArkheCoplay** ([walkthrough video](https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=en)) to run web game and micro-app publishing, playtesting, referral sharing, and collaborator splits in one self-hosted SQLite app:
> 1. **1.8s vertical playable feed** with non-same-origin iframe isolation, zip bomb/symlink/script upload checks, and mobile touch controls for keyboard games.
> 2. **Browser 9:16 clip recorder (no FFmpeg, zero GPL)** that stamps a scannable ISO/IEC 18004 referral QR code into the last 1.8s end-card for 30-day 5% referral shares and a shared cross-promotion pool.
> 3. **30s trial and ¥29 monthly pass**, plus **60s server-timed playtesters** who draw annotation boxes on live screenshots that convert directly into version-linked tickets in Creator Studio.
> 4. **Milestone crowdfunding, basis-point collaborator contracts, brand contests, and one-click fork/remix** settling on one `10000-bps` integer ledger.
>
> **Known limitations**: Web UI is currently Simplified Chinese only; checkout uses local `mock_instant` simulation plus an external payout reconciliation workflow today (payment gateway schemas are modeled in contracts, not wired to live bank clearing yet); 60s playtesting checks server wall-clock duration without input-activity tracking; forks keep `parentGameId` credits without forcing upstream royalties. MIT-licensed (`LICENSE`), runs via `npm run local:up` or `docker compose up -d --build` (41 SQLite tables, 9 permissive sample works, `84/84` Vitest tests passing): https://github.com/jiangweiken22-cmd/arkhe-coplay

### 4.3 Product Hunt
- **Tagline (`59 chars`)**: `Self-hosted web games & micro-apps with 10000-bps splits.`
- **Maker comment**:
  > Hi Product Hunt! **ArkheCoplay (源创)** ([watch the walkthrough](https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=en)) is an MIT-licensed, self-hostable TypeScript and SQLite platform for web games and micro-apps. It combines a 1.8s isolated iframe feed, 30s trials and monthly passes, browser-recorded `9:16` clips with scannable referral QR codes, 60s bug playtesting, milestone crowdfunding, basis-point collaborator splits, brand contests, and one-click remixing. Alongside the open-source codebase, a paid team of human business mentors and AI mentors is available whenever creators want hands-on help with positioning, pricing, or growth.

### 4.4 掘金 / V2EX 发布帖草稿
**标题：** `开源一套基于单文件 SQLite 的独立网页游戏与微应用自托管平台：源创 ArkheCoplay（沙箱试玩 / 浏览器 9:16 二维码录屏分成 / 60s 试玩工单 / 万分比分账）`

**正文要点：**
- **在线实机演示视频**：https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=zh （7 分 52 秒 1080p 有声演示，支持章节跳转）
- **解决的具体问题**：HTML5 小游戏和微工具做好之后，静态目录缺少页内试玩流、商业门户抽成 40%–50%、众筹与版本交付脱节、玩家录视频带来转化却分不到收益。我们将这些环节整合进同一套单文件 SQLite（41 张表）、零 GPL 依赖的自托管服务。
- **核心模块**：
  1. **发布与沙箱隔离**：竖屏信息流停留 1.8 秒页内加载；上传端拦截压缩包炸弹、符号链接与服务端可执行脚本；运行端采用非同源 iframe 隔离主站 Cookie；内置手机虚拟按键兼容桌面键盘游戏。
  2. **30 秒试玩与月度通行证**：免登录试玩 30 秒且保留运行状态，支持单作买断或 `¥29 / 30 天` Coplay Pass 通行证（试玩官享 `1.2` 倍积分），支付前展示四角色分账比例。
  3. **浏览器 9:16 录屏与 5% 推广分成**：无需 FFmpeg，浏览器直接录制 `540×960` 短片并在片尾 1.8 秒绘制 ISO/IEC 18004 推广二维码，30 天归因记入 `5%` 推广分成（含防自推自买）并联动互推流量池。
  4. **60 秒试玩反馈、阶段众筹与四角色基点分账**：服务端挂钟校验满 60 秒可截帧画框提单并转为创作者版本工单；支持阶段众筹与协作者契约（协作者加推广人 `<= 70%`、平台 `20%`、主创 `>= 10%`），通过 `10000-bps` 最大余数法按整数分清分。
  5. **系列 IP、品牌命题赛与派生改编**：内置 9 款宽松许可示例作品与 7 阶段 IP 孵化记录，支持品牌自助发起命题赛追加奖金，支持一键 Fork 记录 `parentGameId` 谱系并发放 `+50` 积分首作激励。
- **当前限制**：Web 界面目前为简体中文；默认采用本地 `mock_instant` 模拟结算配合管理员外部对账打款台账（契约层已定义支付通道结构，未直连生产银行清分）；60 秒校验基于服务端挂钟时间，暂未检测沙箱键鼠活跃度；Fork 保留谱系署名但不强制向上游级联抽成；平台背后另提供可选的付费真人商业导师与 AI 导师团队咨询服务。
- **本地启动**：`npm run local:up` 或 `docker compose up -d --build`（MIT 协议，`npm run lint` / `npm run check` / `npm test` 84/84 / `npm run build` 全部通过）。仓库地址：https://github.com/jiangweiken22-cmd/arkhe-coplay （配套仓库：[ArkheOS](https://github.com/jiangweiken22-cmd/arkhe-os) · [ArkheCamp](https://github.com/jiangweiken22-cmd/arkhe-camp)）

### 4.5 技术公众号文章结构大纲
- **备选标题**：
  1. 《单文件 SQLite 跑通 HTML5 小游戏与微应用分发、二维码录屏归因与万分比分账：源创 ArkheCoplay 架构拆解》
  2. 《从非同源 iframe 沙箱到纯浏览器 9:16 二维码合成：我们如何构建独立作品发布与协作分账系统》
- **章节大纲**：
  1. 背景：独立网页游戏与微工具上线后在试玩分发、问题反馈、推广归因与多人分账上的工具割裂现状。
  2. 核心工程实现：上传包安全校验与非同源 iframe 沙箱、30 秒保留状态试玩与通行证、纯前端 `Canvas + MediaRecorder` 竖屏录屏与零依赖二维码编码、60 秒服务端计时截帧标注工单、`10000-bps` 最大余数法四角色分账、一键派生谱系记录。
  3. 当前已知限制：简体中文前端界面、本地模拟结算与外部对账流程、服务端挂钟计时边界、单机 SQLite 适用规模。
  4. Arkhe 三个开源项目的协作关系（源策 ArkheOS 方案推演、源点少年 ArkheCamp 在线教学加博士团队真人导师辅导与 Arkhe Youth 孵化营、源创 ArkheCoplay 发布运营），以及远程成人教学咨询场景和后台付费商业/AI 导师服务。

---

## 5. GitHub Release notes (`v1.0.0`)

```markdown
## ArkheCoplay (源创) v1.0.0

### Bilingual walkthrough videos (1080p stream or MP4 download)
- **Online video player with chapter timestamps**: https://jiangweiken22-cmd.github.io/arkhe-coplay/
  - English walkthrough (`09:28`): https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=en
  - 中文实机演示 (`07:52`): https://jiangweiken22-cmd.github.io/arkhe-coplay/?lang=zh
- **1080p MP4 release assets**:
  - English MP4 (`09:28`, `94 MB`): https://github.com/jiangweiken22-cmd/arkhe-coplay/releases/download/v1.0.0/ArkheCoplay-Overview-EN.mp4
  - 中文 MP4 (`07:52`, `76 MB`): https://github.com/jiangweiken22-cmd/arkhe-coplay/releases/download/v1.0.0/ArkheCoplay-Overview-ZH.mp4

### Included modules
- **Vertical playable feed and runtime sandbox**: 1.8s inline boot across All, Games, and Micro-Apps, archive checks against zip bombs/symlinks/server scripts, non-same-origin iframe isolation, and mobile virtual keyboard controls.
- **30s trial and monthly pass**: 30-second trial preserving runtime state, single-title purchase or `¥29 / 30-day` Coplay Pass (`1.2x` playtester points), and pre-payment 4-role split breakdown.
- **Browser 9:16 recorder and referral QR attribution**: Pure-browser `540×960` gameplay clip recording without FFmpeg, zero-dependency ISO/IEC 18004 QR end-card carrying a 30-day `ref` code, 5% (`500 bps`) referral credit, cross-promotion traffic pool, and non-cash point redemption (`60 / 180 / 300 pts`).
- **Playtesting, crowdfunding, brand contests, and remixing**: 60s server-timed visual bug reports linked to Creator Studio release tickets, milestone crowdfunding, collaborator contracts (`>= 10%` creator floor, `20%` platform, `<= 70%` partners + promoter), Largest Remainder `10000-bps` integer ledger, 9 permissive sample works, self-serve brand contests, 7-stage IP incubation records, and one-click fork/remix (`parentGameId` lineage + `+50` first-work bonus).
- **Node and Docker deployment**: Single-command local startup (`npm run local:up`) or Docker Compose deployment (`docker compose up -d --build`) with `./data:/app/data` persistence on port `3300`.

### Known limitations
- Web UI is currently Simplified Chinese only (English documentation and English walkthrough video are provided).
- Checkout defaults to local `mock_instant` simulation plus an admin payout reconciliation workflow (`pending -> reconciled -> paid`); payment provider schemas (`wechat_split`, `alipay_royalty`, `stripe_connect`) are defined in contracts, not wired to live bank clearing.
- 60s playtester check validates server wall-clock elapsed time without iframe input-event tracking yet.
- Fork preserves `parentGameId` lineage and upstream credits without automatically cascading royalties to upstream authors.

### Verification and license
- Released under the **MIT License** with 100% permissive dependencies and sample works (zero GPL).
- `npm run lint` (0 errors, 0 warnings) · `npm run check` (`tsc -b`) · `npm test` (`11 files, 84/84 Vitest`) · `npm run build`
- Related Arkhe repositories: [ArkheCoplay](https://github.com/jiangweiken22-cmd/arkhe-coplay) · [ArkheOS](https://github.com/jiangweiken22-cmd/arkhe-os) · [ArkheCamp](https://github.com/jiangweiken22-cmd/arkhe-camp)
```
