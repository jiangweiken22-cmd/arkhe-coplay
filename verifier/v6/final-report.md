# Arkhe Coplay V6 最终验收报告

验收日期：2026-12-15（Asia/Shanghai）  
当前状态：V6-01—V6-30 全部通过；dynamic 版本已提交，目标可以完成。  
历史原则：V1—V5 的验收标准、脚本、报告、失败日志和版本证据均未覆盖或删除；本报告只追加 V6 结论。

## 结论

Arkhe Coplay 已从旧产品形态收敛为游戏与应用的真实试用试玩平台。首页是独立全屏纵向发现流，支持触控、滚轮、完整键盘导航、前后按钮、类型筛选、项目深链接和项目介绍；当前项目可以真实启动，切换、结束和离开时卸载运行资源。运行产品不再提供旧品类入口，当前可见品牌统一为 Arkhe Coplay。

目录中共有 11 个已发布、可运行作品：8 款游戏和 3 款原创应用。四款原创游戏、四款开源游戏及三款应用均在隔离生产中执行过真实启动、有效体验、完成和复玩链路；三款应用另有结束事件。最终工程质量门、首页故障恢复、94 文件双向哈希、无依赖隔离生产、冷启动和精确数据清理均已通过。

## 统一目录与应用发布

- 数据发布：`verifier/runs/20261215T113758Z-v6-seed-applications.log`，5 位创作者／策展人、5 个系列、11 个可运行作品。
- 幂等与版本保留：`verifier/runs/20261215T113834Z-v6-seed-idempotence.log` 和 `verifier/runs/20261215T121337Z-v6-current-devlog-brand-cleanup.log`，重复执行不重复上传运行包，当前日志品牌更新前后版本快照不变。
- 最终目录回读：`verifier/runs/20261215T123416Z-v6-final-catalog-compare.log`。11 个作品均有 currentVersion、运行 manifest 和已发布日志；数据库只保存对象存储 key；8 款旧游戏仍为 game，所有历史版本 ID 与 package key 未改变。

| 类型 | 数量 | 真实内容 |
|---|---:|---|
| 原创游戏 | 4 | 周报逃离计划、甲方意见分拣所、天台种菜日记、情绪便利店 |
| 开源游戏 | 4 | 2048、Hextris、Clumsy Bird、Tower Game；原作者、许可、固定 commit 和对应源码可回读 |
| 原创应用 | 3 | 呼吸留白、小事清单、配色显微镜 |

## 三款应用的真实任务

- **呼吸留白**：4 秒吸气、2 秒屏息、6 秒呼气，真实完成三轮；暂停期间倒计时不前进，支持继续、重置、后台暂停和复玩。
- **小事清单**：本地规则生成下一步行动，实际验证生成、编辑、增删、勾选、确认完成和重置；没有伪装成 AI 生成。
- **配色显微镜**：实际验证 WCAG 对比度、黑白 21.00:1、交换与随机颜色、当前色值 CSS 和真实 SVG 导出。

独立任务回归见 `verifier/runs/20261215T084720Z-v6-offline-application-browser.log`。最终平台内 iframe 回归见 `verifier/runs/20261215T123124Z-v6-browser-applications-final.log`：三款均有 start、15／30 秒心跳、30 秒 effective、complete、replay、end；呼吸留白还有 45／60 秒心跳，并在 65 秒真实完成后复玩。375px iframe 内外均无横向溢出，控制台错误、失败响应和非主动取消失败请求均为 0。

## 真实游戏回归

- 四款原创：`verifier/runs/20261215T120934Z-v6-production-original-games.log`。
- 2048：`verifier/runs/20261215T121229Z-v6-open-2048.log`。
- Hextris：`verifier/runs/20261215T121344Z-v6-open-hextris.log`。
- Clumsy Bird：`verifier/runs/20261215T121529Z-v6-open-clumsy-bird.log`。
- Tower Game：`verifier/runs/20261215T121611Z-v6-open-tower-game.log`。

八款均通过真实输入达到游戏自身完成状态，再执行原生复玩；每款 start 一次、30 秒 effective、complete／replay 各一次，至少两次心跳。Hextris 持续真实游玩约 90 秒并继续心跳。2048 的 JS／CSS 与 Tower Game 的字体／图片资源验证了 MIME、CORS、CORP；无关第三方请求为 0。

## 发现流、生命周期与故障恢复

- 完整发现流：`verifier/runs/20261215T123104Z-v6-browser-discovery-final.log`。覆盖 11／8／3 筛选、深链接、触控、滚轮、方向键、PageUp／PageDown、Home／End、前后按钮、项目介绍、异步日志、分享、单活动 iframe、卸载、375px、44px 触控目标和减少动态效果。sandbox 精确为 `allow-scripts allow-pointer-lock`，错误及非主动取消失败请求为 0。
- 真实延迟竞态：`verifier/runs/20261215T122302Z-v6-browser-launch-race.log`。首次 tracking.start 被实际延迟 1800ms；切走后旧项目 iframe 为 0，返回不自动恢复，第二次明确启动才运行；`delayedStart=true`，两个结束响应均确认。
- 首页状态：`verifier/runs/20261215T124058Z-v6-browser-home-states.log`。加载、空分类、500 后的重新加载、运行资源 20 秒 watchdog 和重新加载均通过。四条 500 是明确注入的故障，沙箱 SW 提示来自该用例专用禁用 SW 的测试上下文，均单列；其他错误与失败请求为 0。
- 清理后冷启动：`verifier/runs/20261215T123533Z-v6-post-cleanup-cold-browser.log`。Service Worker 控制新客户端，Discover／Series／GameDetail 动态 chunk 真实加载，11 个作品、3 个应用、4 款开源游戏和旧路由 404 均正确。

## V6-01—V6-30 证据矩阵

| 验收项 | 结果 | 关键证据 |
|---|---|---|
| V6-01 当前品牌统一 | 通过 | 页面、PWA、HTML 和主／懒加载包检查；`20261215T124225Z-v6-current-surface-brand-audit.log` 旧品牌匹配为 0。 |
| V6-02 旧品类入口移除 | 通过 | `/opc` 当前 404，`opc.list` API 404；当前路由、导航、创作者与运营源码无旧入口。 |
| V6-03 当前业务符号与文案收敛 | 通过 | 当前 src／api／contracts／schema／seed／public／dist 精确扫描为 0；仅保留小写 playseed 消息、会话和既有版本兼容标识。 |
| V6-04 统一内容模型与历史保留 | 通过 | `contentKind=game/application`；11 个作品、历史版本、来源、许可和统计回读通过。 |
| V6-05 非破坏迁移 | 通过 | 先执行关联数据审计，再新增字段；旧物理表、迁移和历史证据未 DROP。 |
| V6-06 全屏纵向发现流 | 通过 | 独立 100dvh feed、CSS scroll-snap、移动端全屏封面和桌面分栏均经真实浏览器验证。 |
| V6-07 筛选、深链接与位置 | 通过 | 全部 11、游戏 8、应用 3；`kind` 与 `project` 可组合刷新，当前位置／总数一致。 |
| V6-08 全部导航方式 | 通过 | 触控、滚轮、四类键盘键和前后按钮均定位到目标项目。 |
| V6-09 项目档案信息 | 通过 | 类型、标题、创作者、简介、标签和真实统计均来自目录 API。 |
| V6-10 项目介绍对话框 | 通过 | Escape 关闭、焦点受控、可滚动；完整描述、操作、时长、日志、许可和详情入口可见。 |
| V6-11 移动与无障碍 | 通过 | 375px 无横向溢出；可见主要触控目标不小于 44px；减少动态效果为 auto／none。 |
| V6-12 加载、空态、错误与重试 | 通过 | `browser-home-states` 覆盖四类真实 UI 状态与可执行恢复，无死按钮。 |
| V6-13 活动 iframe 生命周期 | 通过 | 普通切换、手动结束和慢请求晚到均不会留下或隐式恢复旧 iframe。 |
| V6-14 沙箱与消息来源 | 通过 | 首页和独立运行页均不授予 allow-same-origin，只接受当前 iframe 的兼容完成／复玩消息。 |
| V6-15 真实事件链 | 通过 | 启动、有效时长、心跳、完成、复玩、分享、结束均通过既有 tRPC 和 Drizzle 数据链路回读。 |
| V6-16 三款原创可运行应用 | 通过 | 三个独立 HTML 运行包完成不同真实任务，不是介绍页或旧文案换皮。 |
| V6-17 应用任务正确性 | 通过 | 三轮呼吸、清单编辑勾选、WCAG 与 SVG／CSS 导出均实际操作验证。 |
| V6-18 应用 iframe 移动回归 | 通过 | 最终三款 complete／replay／end 齐全，375px、控制台与网络检查通过。 |
| V6-19 八款游戏关键回归 | 通过 | 四原创、四开源均有效体验并完成／复玩，来源许可仍可回读。 |
| V6-20 创作者统一发布与统计 | 通过 | 游戏／应用共用上传、版本、日志、审核和分析链路；12 项包安全测试通过。 |
| V6-21 互动、订单、积分与权限 | 通过 | 统一关联当前作品；公开互动可读，受保护接口匿名 401；13 项经济测试和既有权限约束未回退。 |
| V6-22 运营端当前品类 | 通过 | 当前运营源码与构建产物无旧品类入口，admin 匿名保护有效。 |
| V6-23 工程质量门 | 通过 | `20261215T123622Z-v6-final-quality-gate.log`：29 项 Vitest＋3 项存储测试，依赖 0 漏洞；`20261215T124237Z-v6-final-static-quality.log` 类型与 lint 通过。 |
| V6-24 完整构建与 PWA | 通过 | `20261215T124225Z-v6-final-artifact-readback.log`：94 文件、83 项预缓存、动态 chunk、双向 SHA-256 零差异。 |
| V6-25 无依赖隔离生产 | 通过 | 隔离目录无 node_modules；最终 smoke 的前端、API、存储运行时、MIME／CORS／CORP／nosniff 全部通过。 |
| V6-26 最终生产浏览器回归 | 通过 | 发现流、竞态、应用、八款游戏、首页状态和冷启动证据均对应最终隔离生产构建。 |
| V6-27 精确清理与冷启动 | 通过 | 仅删除匿名且明确归属的 V6 临时数据；最终只剩 4 个历史会话和 10 条历史事件，积分账户与流水为 0。 |
| V6-28 文档与证据索引 | 通过 | README、验收索引、acceptance 和本报告按实际命令、证据、清理及边界更新。 |
| V6-29 dynamic 版本保存 | 通过 | `STATUS_COMMITTED`；Dynamic Version ID `18767da8b980`，App Version ID `1a279bbb-f982-8cf7-8000-0000092757c4`。 |
| V6-30 目标完成 | 通过 | 全部前置项、最终数据状态、文档和真实 Version ID 已回读，允许将当前目标标记完成。 |

## 工程与隔离生产

- 最终完整构建与安装：`verifier/runs/20261215T121857Z-v6-scroll-snap-control-build.log`。
- 最终只读哈希复核：`verifier/runs/20261215T124225Z-v6-final-artifact-readback.log`。
- 文件数：应用 dist 94，隔离 dist 94；总字节数 5,359,196；PWA 预缓存 83 项；missing／extra／hash mismatch 均为 0。
- 隔离目录无 `node_modules`；Discover、Series、GameDetail、Play、BusinessDashboard 动态 chunk 引用存在。
- 最终生产接口：`verifier/runs/20261215T123545Z-v6-post-cleanup-production-smoke.log`，所有检查为 true。
- 对象存储只读文件链路有最多三次退避恢复，永久 404 不重试，上传、删除和业务写入不自动重放；三项专项测试通过。

## 数据处置

1. 清理前审计：`verifier/runs/20261215T123521Z-v6-final-cleanup-audit.log`，45 个候选会话和 171 条事件全部匿名且归属明确，11 款作品真实证据齐全。
2. 首轮清理：`verifier/runs/20261215T123528Z-v6-final-cleanup-execute.log`，删除 45 个会话和 171 条事件。
3. 冷启动产生 1 条匿名 2048 impression，按事件 ID、会话 ID、类型和匿名四重条件单独删除：`verifier/runs/20261215T123601Z-v6-post-cold-impression-cleanup.log`。
4. 首页故障注入后续产生 3 个匿名会话和 9 条事件，重复清理仍执行全部安全门槛：`verifier/runs/20261215T124144Z-v6-home-states-cleanup.log`。
5. 最终状态：`verifier/runs/20261215T124237Z-v6-final-clean-state.log`，候选会话／事件均为 0，剩余恰好 4 个历史会话、10 条历史事件、0 个积分账户、0 条积分流水。

合计清理 48 个匿名 V6 临时会话和 181 条匿名 V6 临时事件。验收会话的数据库记录按需求清理，对应浏览器响应、事件顺序和时长证据保留在不可覆盖的运行日志中。

## 主要失败与修复记录

- 修复了启动信号导致返回项目时隐式恢复的问题，改为一次性、按 slug 定向的明确启动请求。
- slide 使用稳定 key，活动状态变化时重置会话，避免整个操作区在滚动跨越中点时卸载。
- 程序化滚动使用目标锁并在滚动期间暂时关闭吸附；验收等待目标几何位置停稳，避免自动化工具的 scrollIntoView 与滚动动画互相抢控制。
- 对象存储运行资源读取增加有界退避，并保留临时网络失败、临时 500 和永久 404 三类测试。
- 修复浏览器流程未真正执行、错误运行器、FrameLocator 误用和隐藏移动端按钮点击等验收工具问题；失败日志全部保留。
- 当前公开开发日志的旧品牌文本通过幂等 seed 更新，未创建或改写历史运行版本。
- 清理审计先阻止未知数据，再将三个已核实匿名随机会话按完整 ID 精确纳入；没有使用不受限随机 ID 删除规则。

## 当前边界

- 外部内容传播仍保存人工填写的真实链接与数据，不伪造外部平台自动发布。
- 下单表示服务、定制或合作意向，不是站内支付；没有玩家充值、订阅、钱包或资金池。
- 积分为非现金参与记录，不能购买、提现或兑换现金；开发者分成只依据已确认或登记的外部真实回款。
- 小写 `playseed` 仅作为内部消息、会话 key 和既有版本兼容标识，不是当前可见品牌。
- 历史迁移、旧验收报告及旧失败日志可能包含旧品牌和旧品类文字，它们是不可篡改的历史证据，不是当前产品入口。

## 版本保存

全部前置验收通过后，V6 dynamic 版本已保存成功，返回状态为 `STATUS_COMMITTED`。

- Dynamic Version ID：`18767da8b980`
- App Version ID：`1a279bbb-f982-8cf7-8000-0000092757c4`
- 版本标题：`V6 Arkhe Coplay 纵向发现流与真实应用`
- 保存证据：`verifier/runs/20261215T124520Z-v6-dynamic-version.log`

V3、V4、V5 的既有 dynamic 版本均未覆盖。真实 Version ID 已回读到本报告和验收索引，V6-30 可以完成。
