# Arkhe Coplay

Arkhe Coplay 是游戏与微应用的沉浸式试用试玩平台。首页采用全屏纵向发现流，用户可以像浏览短视频一样切换项目，在当前页启动沙箱作品、查看项目介绍，或进入完整作品档案。

## Phase 0 本地零依赖脱沙箱基线

- **本地 SQLite 零外部数据库进程**：默认落盘 `./data/coplay.sqlite`（可通过 `DATABASE_URL` 覆盖），基于 `better-sqlite3` + `drizzle-orm/better-sqlite3`，幂等建表与种子灌入。
- **`LOCAL_FS` + S3 可插拔双存储驱动**：默认启用本地磁盘 `LOCAL_FS`（落盘 `./data/storage/<key>`），由 Hono 服务端提供 HMAC 签名直传与安全静态读取路由；同时支持通过环境变量切换标准 S3 / Cloudflare R2 / 腾讯云 COS。
- **原生本地认证 + 三角色一键体验登录**：解耦云端私有 OAuth 强依赖，提供本地邮箱 + 密码注册与登录（JWT Session Cookie），并在开发态预置普通试玩玩家、独立创作者、平台管理员三角色一键体验与即时切换。
- **商业许可证首轮排雷**：已彻底移除 GPL-3.0 传染源，仅保留 **9 款无传染风险作品**（4 款原创游戏 + 2 款纯 MIT 开源游戏 + 3 款原创微应用），全部新增依赖严格限定 `MIT / Apache-2.0 / BSD / ISC / 0BSD`。
- **安全沙箱与包校验**：上传 ZIP 强制拦截路径穿越（`..` 与绝对路径）、符号链接与可执行脚本扩展名（`.php/.jsp/.sh/.exe/.dll` 等）；沙箱 iframe 不授予 `allow-same-origin`（opaque origin，不注入主站敏感凭证），静态资源按扩展名白名单返回 `Content-Type` 与 `X-Content-Type-Options: nosniff`。

## 内置 9 款干净种子清单

### 4 款原创游戏 + 3 款原创微应用

| Slug | 名称 | 类型 | 说明 |
|---|---|---|---|
| `weekly-escape` | 周报逃离计划 | 原创游戏 | 30 秒职场反应躲避挑战 |
| `client-sorter` | 甲方意见分拣所 | 原创游戏 | 职场意见分拣轻喜剧互动 |
| `rooftop-garden` | 天台种菜日记 | 原创游戏 | 六天天台番茄治愈养成 |
| `night-store` | 情绪便利店 | 原创游戏 | 深夜便利店多分支叙事对话 |
| `breathing-space` | 呼吸留白 | 原创应用 | 4-2-6 秒真实单调时钟呼吸练习 |
| `small-steps` | 小事清单 | 原创应用 | 本地规则目标拆解与步骤勾选 |
| `palette-lab` | 配色显微镜 | 原创应用 | WCAG 对比度实时计算与 SVG/CSS 导出 |

### 2 款纯 MIT 开源游戏

| Slug | 游戏 | 原作者与上游仓库 | 固定 commit | 许可证 |
|---|---|---|---|---|
| `open-2048` | 2048 | Gabriele Cirulli／[`gabrielecirulli/2048`](https://github.com/gabrielecirulli/2048) | `478b6ec346e3787f589e4af751378d06ded4cbbc` | MIT |
| `open-tower-game` | Tower Game | BMQB, Inc. / iamkun 与贡献者／[`iamkun/tower_game`](https://github.com/iamkun/tower_game) | `c6fa84afe179b661fa71cf7cc8788d0c47ca2875` | MIT |

## 开发态预置三角色账号

| 角色 | 邮箱 | 默认密码 | 权限与视角 |
|---|---|---|---|
| 普通试玩玩家 (`player`) | `player@arkhe.local` | `Coplay123!` | 试玩、收藏、评价、话题互动、非现金积分与订单意向 |
| 独立创作者 (`creator`) | `creator@arkhe.local` | `Coplay123!` | 创建作品、上传 HTML/ZIP 运行包与封面、管理系列、查看数据 |
| 平台管理员 (`admin`) | `admin@arkhe.local` | `Coplay123!` | 运营中枢 `/ops`：作品审核、投诉处置、IP 孵化、分成与结算登记 |

## 本地一键启动（默认端口 `3300`）

```bash
npm run local:up
# 等价于：./scripts/dev-up.sh
# 生产构建模式启动：./scripts/dev-up.sh --prod
```

服务默认监听 `http://127.0.0.1:3300`（支持 `PORT` 与 `HOST` 环境变量覆盖）。

## 质量门禁

```bash
npm run check
npm test
npm run build
```
