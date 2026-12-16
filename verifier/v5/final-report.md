# 玩芽 PLAYSEED V5 最终验收报告

验收完成时间：2026-12-15（Asia/Shanghai）。V1～V4 的标准、报告和失败日志均保留；V5 只追加验收，没有覆盖旧标准或以静态展示替代真实游戏。

## 结论

四款 GitHub 开源 HTML5 游戏已完整接入玩芽现有发行、沙箱运行与真实行为统计链路，四款原创作品继续可玩。来源、固定 commit、原作者、许可证、对应源码与适配说明均可回读；八款游戏均在隔离生产环境通过自身真实状态完成一次完赛和一次复玩。工程质量门、最终冷启动、产物哈希一致性、临时数据清理和服务停止均已通过，已满足保存新 dynamic 版本的全部前置条件。

## 开源发行清单

| 游戏 | 原作者 | 上游与固定 commit | 许可证 | 当前包资源 |
|---|---|---|---|---:|
| 2048 | Gabriele Cirulli | `gabrielecirulli/2048`／`478b6ec346e3787f589e4af751378d06ded4cbbc` | MIT | 62 |
| Hextris | Logan Engstrom、Garrett Finucane、Noah Moroze、Michael Yang | `Hextris/hextris`／`3f4847dc8fd7dab3d1c87e6324b9159d92fbd396` | GPL-3.0-or-later | 144 |
| Clumsy Bird | Ellison Leão 与 Clumsy Bird 贡献者 | `ellisonleao/clumsy-bird`／`fae3d487d5102af29fb3f78431cbd45e9b83aed3` | GPL-3.0 | 94 |
| Tower Game | BMQB, Inc. / iamkun 与 Tower Game 贡献者 | `iamkun/tower_game`／`c6fa84afe179b661fa71cf7cc8788d0c47ca2875` | MIT | 131 |

平台账号仅负责发行策展与运行适配，不作为原作者。每款包均可通过公开运行路径取得 `LICENSE.txt`、`ATTRIBUTION.txt`、`ADAPTATION.txt` 和对应源代码；GPL 包保留对应源码与修改说明。包检查记录见 `verifier/v5/package-report.json`，四款外部运行资源均为 0。

## V5-01～V5-06 验收矩阵

| 验收项 | 结果 | 关键证据 |
|---|---|---|
| V5-01 来源、许可证与原作归属 | 通过 | 四款不同玩法的真实游戏均有固定仓库、完整 commit、原作者和许可证；详情页明确“负责发行策展与运行适配，不是原作作者”。最终目录回读所有 attribution／legalSource 检查为 true。 |
| V5-02 安全、自包含运行包 | 通过 | 四款均经现有 ZIP 发布链路；iframe 为 `allow-scripts allow-pointer-lock`，不含 `allow-same-origin`；运行时返回 sandbox CSP、明确 MIME、CORS、CORP 与 nosniff。opaque origin 下的存储兼容已覆盖。 |
| V5-03 真实状态事件与经营数据 | 通过 | 八款最终生产会话均验证匿名、有效、完赛、时长至少 30 秒，前四个事件为 start→effective→complete→replay；complete／replay 各一次，心跳至少两次。匿名积分账户和流水均为 0。 |
| V5-04 内容接入与界面 | 通过 | 最终为 4 个用户、4 个创作者／策展档案、4 个系列、8 款游戏、11 个历史版本、8 篇开发日志、4 个 OPC 和 16 个里程碑；开源系列含 4 款，原创 IP 池中的开源项目为 0。 |
| V5-05 浏览器回归 | 通过 | 四款开源和四款原创均在真实 Chromium 中操作到原生结束并复玩；首页、发现、系列、详情、OPC、公开互动和经营保护接口继续可用。控制台错误、失败响应和失败请求均为 0。 |
| V5-06 工程、隔离生产与清理 | 通过 | TypeScript、ESLint、34 项单元测试、生产构建和依赖 0 漏洞通过；最终 109 个产物逐文件 SHA-256 一致，无 `node_modules` 启动成功；最终临时会话／事件为 0，旧版本与历史数据保留。 |

## 真实游戏浏览器证据

### 四款开源游戏

- 2048：`verifier/runs/20261214T200704Z-v5-production-open-2048-diagnostic-rerun.log`。
- Hextris：`verifier/runs/20261214T200749Z-v5-production-open-hextris.log`。
- Clumsy Bird：`verifier/runs/20261214T200937Z-v5-production-open-clumsy-bird.log`。
- Tower Game：`verifier/runs/20261214T201332Z-v5-production-open-tower-game-rerun.log`。

每款都真实启动、等待有效试玩、接收至少两个心跳、通过游戏自身胜利／失败状态发出 complete，再通过原生重开交互发出 replay。运行过程没有无关第三方请求。终局截图保留在 `verifier/runs/v5-production-open-*-terminal.png`。

### 四款原创作品

证据：`verifier/runs/20261214T200234Z-v5-production-original-games-after-replay-fix.log`。

《每周报逃离》《甲方分拣模拟器》《天台种菜日记》《情绪便利店》均实际操作到原生 complete 和 replay，沙箱无 `allow-same-origin`，控制台错误、失败响应和失败请求均为 0。天台种菜的原生复玩缺陷已修复并追加版本 `1.0.1-playseed.1`，旧版本仍保留。

### 事件回读与清理前证据

证据：`verifier/runs/20261214T201827Z-v5-final-cleanup-audit.log` 与 `verifier/runs/20261214T201831Z-v5-final-cleanup.log`。

清理前数据库逐款核对八条最终生产会话，确认事件顺序、会话时长、有效和完赛字段。验收脚本没有直接向游戏注入 complete／replay 消息；清理后这些临时会话不再出现在数据库属于预期结果。

## 工程质量门

- 最终 TypeScript：`verifier/runs/20261214T202517Z-v5-final-typecheck-after-cleanup-script.log`，退出码 0。
- 最终 ESLint：`verifier/runs/20261214T202556Z-v5-final-eslint-clean-tree.log`，退出码 0。
- 单元测试：`verifier/runs/20261214T201952Z-v5-final-unit-tests.log`，5 个测试文件、34 项测试全部通过。
- 标准生产构建：`verifier/runs/20261214T202024Z-v5-final-production-build.log`，退出码 0，2583 个模块完成转换，服务端 `dist/boot.js` 打包成功。
- 本地完整生产构建：`verifier/runs/20261214T202249Z-v5-local-filesystem-production-build.log`，使用同一 Vite 配置和同一 esbuild 参数，仅把输出目录改到本地文件系统，PWA 预缓存 98 项。
- 生产依赖审计：`verifier/runs/20261214T201952Z-v5-final-production-audit.log`，found 0 vulnerabilities。
- 目录与版本回读：`verifier/runs/20261214T201952Z-v5-final-catalog-readback.log`，8 款游戏、11 个历史版本和所有归属检查全部通过。

## 最终产物与隔离生产

- 完整产物持久化：`verifier/runs/20261214T202342Z-v5-dist-fsync-staged-sync-corrected.log`。109 个文件逐文件 fsync、节流写入、有限缺失修复、替换前后全量 SHA-256 回读均通过。
- 与上一轮完整游戏回归产物差异：`verifier/runs/20261214T202414Z-v5-final-vs-tested-dist-diff.log`。仅新增两个字体的 woff2 文件并更新 `public/sw.js`；`boot.js` 和其他 JavaScript 运行代码完全一致。
- 最终隔离同步：`verifier/runs/20261214T202422Z-v5-final-isolated-production-sync.log`。应用与隔离目录各 109 个文件，总计 5,469,993 字节，无独有文件、无哈希差异、无可执行产物，隔离目录无 `node_modules`。
- 隔离启动：`verifier/runs/20261214T202428Z-v5-final-isolated-production-start.log`，HTTP 就绪且 `node_modules_present=false`。
- 最终生产接口：`verifier/runs/20261214T202433Z-v5-final-isolated-production-smoke.log`。8 款游戏、4 款开源、4 个系列、4 个 OPC、7 条积分规则、公开互动、许可与源码、沙箱、动态 chunk 和两处 NetworkOnly 全部通过。
- 最终匿名冷启动：`verifier/runs/20261214T202438Z-v5-final-production-cold-browser.log`。Service Worker 已控制冷客户端，Discover／Series／GameDetail／OpcDiscover 动态 chunk 真实加载，375px document／body 均为 375；控制台错误、应用警告、失败响应和失败请求均为 0。
- 最终停止：`verifier/runs/20261214T202556Z-v5-final-isolated-production-stop.log`，进程停止且端口 3100 已关闭。

## 失败、修复与保留证据

所有失败日志均保留，没有用成功日志覆盖。主要修正如下：

1. Clumsy Bird 在 GAME_OVER 后键盘事件不可达，改为真实 canvas 点击回到 MENU，再点击进入 PLAY。
2. Hextris 缺少布局节点且 opaque origin 下 Cookie 访问异常，保留必要节点并加入内存兼容，追加 `1.0.0-playseed.3`；历史版本保留。
3. Tower Game 的 canvas 点击被内容层拦截，验收操作改为点击真实事件冒泡层；一次有效试玩文本在冷启动边界超时，后续日志与截图确认已生效，等待上限调整为 60 秒后完整通过。
4. 天台种菜结算渲染重新禁用了复玩按钮，已修复真实 HTML 状态渲染并追加版本，没有修改验收来绕过缺陷。
5. 2048 首轮出现脚本未定义与资源 ORB 诊断，随后回读确认 JS／CSS MIME、CORS、CORP、nosniff 与正文正确，扩充诊断后完整通过。
6. 网络挂载上的 Rollup 写入曾出现 ENOENT；配置已限制并行写入。最终复查又发现构建日志已列出但目录回读缺失的动态 chunk，以及 PWA 预缓存只有 71 项。没有沿用该不完整目录，而是在本地文件系统用相同构建步骤重新生成完整 109 文件，再以 fsync、节流和全量哈希验证安装，恢复 98 项预缓存。
7. 一次 ESLint 失败来自代理生成的失败 staging 目录，已按精确目录名删除；最终 ESLint 在洁净树中通过。

唯一保留的环境警告是 Chromium 自身在应用代码运行前输出的 `Failed to create WebGPU Context Provider`。脚本保留原始警告，同时单独要求应用警告为 0；没有忽略任何控制台错误或失败请求。

## 最终数据清理

- 首轮精确清理：删除 15 条 V5 临时会话和 63 条事件，证据为 `verifier/runs/20261214T201831Z-v5-final-cleanup.log`。
- 最终冷启动新增 1 条匿名 2048 详情曝光，事件 ID 6120087；验证其匿名、无对应试玩会话且归属明确后单独删除，证据为 `verifier/runs/20261214T202508Z-v5-final-cold-impression-cleanup.log`。
- 最终复查：`verifier/runs/20261214T202517Z-v5-final-clean-state-verify.log`。剩余恰好 4 条历史会话和 10 条历史事件，V5 前缀会话／事件为 0，积分账户和流水均为 0。
- 浏览器会话已关闭，隔离生产服务已停止，失败 staging 目录已清理。公开游戏、来源、许可证、对应源码、系列、OPC 和全部历史版本均保留。

## 版本保存

全部前置验收通过后，V5 dynamic 版本已保存成功，状态为 `STATUS_COMMITTED`。

- Dynamic Version ID：`792c762f1114`
- App Version ID：`1a277a05-84e2-842e-8000-000094e3036b`
- 版本标题：`V5 开源真游戏集成`

版本保存证据已追加到 `verifier/runs/`。旧 V3／V4 版本均未覆盖，当前目标可以标记完成。
