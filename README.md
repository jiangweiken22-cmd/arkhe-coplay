# Arkhe Coplay

Arkhe Coplay 是游戏与应用的真实试用试玩平台。首页采用全屏纵向发现流，用户可以像浏览短视频一样切换项目，在当前页启动作品、查看项目介绍，或进入完整作品档案。平台不包含下载安装、玩家充值、订阅、钱包或资金池。

## V6 产品形态

- **纵向发现流**：每个项目占一屏，支持触控滑动、鼠标滚轮、方向键、PageUp／PageDown、Home／End，以及可见的前后按钮。
- **游戏与应用筛选**：`?kind=game`、`?kind=application` 与 `?project=<slug>` 可组合为可刷新、可分享的深链接。
- **当前页真实体验**：游戏可直接开局，应用可完成真实任务；也能打开独立运行页和完整档案。
- **项目介绍**：对话框展示描述、操作、时长、屏幕方向、标签、开发日志，以及适用时的开源作者、许可证和固定 commit。
- **统一内容模型**：游戏与应用共用作品、创作者、系列、版本、审核、统计、收藏、评价、互动、订单与积分链路，`contentKind` 只区分 `game` 与 `application`。
- **运行生命周期**：只有当前活动项目可以挂载重资源 iframe；切换、打开介绍、结束或离开时停止计时并卸载，避免后台项目继续运行。

## 当前种子内容

种子包含 8 款游戏与 3 款原创应用。既有游戏包括 4 款原创作品和 4 款许可清晰、来源可查的开源作品。

### 三款原创应用

| 应用 | 真实任务 | 完成条件 |
|---|---|---|
| 呼吸留白 | 4 秒吸气、2 秒屏息、6 秒呼气，支持暂停、继续、重置与后台自动暂停 | 真实计时完成三轮后可复玩 |
| 小事清单 | 输入目标，按本地规则生成行动，可编辑、增删和逐项勾选 | 所有非空行动全部勾选并确认完成 |
| 配色显微镜 | 编辑三种颜色，计算 WCAG 对比度，生成真实 SVG 与 CSS | 按当前色值生成配色卡后可再做一张 |

应用不依赖外部生成服务，不用静态宣传页或自动播放进度冒充任务完成。小事清单明确使用本地规则，刷新后清空；配色计算与导出均在当前页面完成。

### 开源游戏来源

| 游戏 | 原作者与上游仓库 | 固定 commit | 许可证 |
|---|---|---|---|
| 2048 | Gabriele Cirulli／[`gabrielecirulli/2048`](https://github.com/gabrielecirulli/2048) | `478b6ec346e3787f589e4af751378d06ded4cbbc` | MIT |
| Hextris | Logan Engstrom、Garrett Finucane、Noah Moroze、Michael Yang／[`Hextris/hextris`](https://github.com/Hextris/hextris) | `3f4847dc8fd7dab3d1c87e6324b9159d92fbd396` | GPL-3.0-or-later |
| Clumsy Bird | Ellison Leão 与贡献者／[`ellisonleao/clumsy-bird`](https://github.com/ellisonleao/clumsy-bird) | `fae3d487d5102af29fb3f78431cbd45e9b83aed3` | GPL-3.0 |
| Tower Game | BMQB, Inc. / iamkun 与贡献者／[`iamkun/tower_game`](https://github.com/iamkun/tower_game) | `c6fa84afe179b661fa71cf7cc8788d0c47ca2875` | MIT |

每个开源运行包保留 `LICENSE.txt`、`ATTRIBUTION.txt`、`ADAPTATION.txt` 和对应源代码。平台账号只负责发行策展与沙箱适配，不冒充原作者；广告、Analytics 和第三方分数回传等非必要请求已移除。

## 业务边界

- 用户体验免费，不包含玩家收费、充值、钱包、平台资金池或收益承诺。
- “下单”是服务、定制或合作意向，不代表站内支付；双方按意向、确认、交付、验收和完成推进。
- 默认开发者分成 80%、平台 20%，使用整数基点计算；历史账单保存规则快照，分成只依据已确认或已登记的外部真实回款。
- 积分是非现金参与记录，不可购买、充值、提现或兑换现金，与开发者分成完全独立；同一用户、行为来源和对象只入账一次。
- 公开互动只有发起用户和对应创作者可以回复或解决；自动刷新周期明确展示，不伪造实时在线状态。
- 内容发行保存人工填写的真实链接与传播数据；没有外部平台授权时，不宣称已经自动发布。
- AI 内容辅助只在服务端调用，调用前明示计费；失败时保留手工编辑，不生成虚假成功内容。

## 技术结构

- 前端：React 19、TypeScript、Vite、React Router、Tailwind CSS、Radix UI、TanStack Query、Recharts。
- 服务端：Hono、tRPC、Zod、JWT Session、Kimi OAuth。
- 数据：Drizzle ORM、MySQL／TiDB 兼容层；业务查询使用 Drizzle，数据库只保存对象存储 key。
- 文件：平台对象存储；读取时生成短期签名 URL，版本以 `manifest[path] = storageKey` 保存相对资源映射。
- 运行隔离：iframe 使用 `allow-scripts allow-pointer-lock`，不授予 `allow-same-origin`；非 HTML 资源由同源 API 代理并返回明确 MIME、CORS、CORP 和 `nosniff`。
- 真实事件：启动、30 秒有效体验、15 秒心跳、完成、复玩、分享与结束；会话级事件去重，只接受当前 iframe 的兼容完成／复玩消息。
- PWA：Manifest、独立图标和自动更新 Service Worker；导航与 API 使用 NetworkOnly，活跃体验中延后整页刷新。

## 本地运行

环境变量由部署环境提供，不要提交或输出真实 `.env`。服务端凭据不得进入浏览器代码。

```bash
npm install
npm run db:push
npx tsx -r dotenv/config db/seed.ts
npm run dev
```

开发服务默认监听 `http://localhost:3000`。种子可重复执行：已有可运行作品只更新必要文案与类型元数据，不重复创建或上传版本；缺失作品才执行封面与运行包发布。

## 生产构建

```bash
npm run lint
npm run check
npm run test
npm audit --omit=dev
npm run build
npm start
```

前端输出到 `dist/public`，服务端打包到 `dist/boot.js`。生产服务不依赖开发态 Vite 注入，并须在不含 `node_modules` 的隔离目录复验。网络挂载上必须回读全部产物；构建退出码为 0 但文件缺失时不得交付。

## 上传与权限

- 支持单个 HTML 或 ZIP 运行包；ZIP 必须包含 `index.html`，并检查路径穿越、危险扩展名、资源数量和异常压缩规模。
- 上传要求登录并校验作品／系列归属；删除要求所有者或管理员，且阻止删除仍被业务引用的文件。
- 非公开版本只允许作者或管理员预览；上架后才开放公共运行路径。
- 游戏与应用均可上传封面、版本和开发日志，并进入同一审核与经营数据后台。

## 验收

V6 验收标准位于 `verifier/v6/acceptance.md`，最终证据矩阵见 `verifier/v6/final-report.md`。逐次命令、时间戳、退出码、结果、浏览器截图和数据回读均追加到 `verifier/runs/`；V1—V5 的标准、脚本、失败记录与报告原样保留，不用新标准覆盖历史证据。

```bash
# 工程质量门：29 项 Vitest + 3 项对象存储恢复测试
npm run check
npm run lint
npm test
npx tsx --test verifier/v6/storage-retry.test.ts
npm audit --omit=dev

# 数据库、统一目录和历史版本只读回读
npx tsx verifier/v6/legacy-data-audit.ts
npx tsx verifier/v6/catalog-audit.ts --compare
npx tsx verifier/v6/final-cleanup.ts --verify

# 隔离生产接口、PWA、运行时安全头与动态 chunk
npx tsx verifier/v6/production-smoke.ts

# 真实 Chromium：发现流、延迟启动竞态、三款应用与清理后冷启动
node verifier/v6/run-browser-flow.mjs verifier/v6/browser-discovery.js
node verifier/v6/run-browser-flow.mjs verifier/v6/browser-launch-race.js
node verifier/v6/run-browser-flow.mjs verifier/v6/browser-applications.js
node verifier/v6/run-browser-flow.mjs verifier/v6/production-cold-browser.js

# 首页加载、空态、接口失败和资源失败重试；仅该故障注入用例禁用 SW
ARKHE_V6_BLOCK_SW=1 node verifier/v6/run-browser-flow.mjs verifier/v6/browser-home-states.js
```

三款应用还可通过 `verifier/v6/browser-app-logic.js` 做独立任务回归，但这不替代平台内 iframe 验收。浏览器回归会产生带 `v6` 前缀的匿名测试数据，不应直接对含真实用户流量的数据库运行；完成后必须经 `final-cleanup.ts` 的匿名、归属和历史保留检查精确清理。

V6 交付以完整数据库发布、8 款游戏与 3 款应用的平台内真实回归、全量产物哈希、无依赖隔离生产、精确临时数据清理和 dynamic 版本保存为准。实际 Version ID、清理数量和已知边界以最终报告为准，不能用单个退出码 0 或静态卡片代替完整验收。

## 内容与复用说明

四款原创游戏、三款原创应用、平台封面与文案为本项目种子内容；开源游戏属于各自原作者与贡献者，按上表许可证和固定 commit 发行。第三方依赖、字体与图标遵循其原有许可，复用时必须保留相应许可信息。平台记录不替代法律确权，真实运营仍应审核权属声明与补充材料。

产品研究曾参考 [`yusufkaraaslan/play-more`](https://github.com/yusufkaraaslan/play-more) 的商店、合集、成就与开发者分析能力；当前实现保持 React／tRPC／Drizzle 架构和 Arkhe Coplay 的独立产品与视觉设计。
