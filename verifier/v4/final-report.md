# 玩芽 PLAYSEED V4 最终验收报告

验收完成时间：2026-12-15（Asia/Shanghai）。V1／V2／V3 标准、报告和失败日志均保留；V4 采用追加验收，没有降低旧标准。

## 结论

V4 开发者分成规则与结算台账、非现金积分、订单交付状态机、开发者经营数据后台、真实 CSV、公开在线互动和参与者权限均已完整实现。四账号真实 API 闭环、开发环境完整浏览器闭环、隔离生产完整浏览器闭环、工程质量门、旧游戏与 PWA 回归、临时数据清理均通过，已满足保存新 dynamic 版本的全部前置条件。版本保存结果以交付版本卡片为准。

## 业务边界

- 玩家游戏试玩免费；订单是服务／定制／合作意向，不是页面内支付。
- 创作者依次确认需求与金额、开始交付、提交玩家验收；只有玩家能确认最终验收。
- 默认开发者 80%、平台 20%，使用基点整数计算；历史账单保存 `ruleId`、`developerBps` 和金额快照。
- 运营只登记已确认的外部真实回款、退款和外部付款凭证；平台不代收、不持有资金池、不宣称站内打款。
- 积分不可购买、充值、提现或兑换现金，与开发者分成完全独立。
- 话题与消息公开可读；只有发起玩家和对应创作者可以回复或解决，不伪造用户实时在线状态。

## V4-01～V4-15 验收矩阵

| 验收项 | 结果 | 关键证据 |
|---|---|---|
| V4-01 增量模型与旧数据保留 | 通过 | 7 张新表、13 个新索引，共 20 条新增语句；无 ALTER、DROP、TRUNCATE；迁移前后旧数据计数一致。 |
| V4-02 非现金积分与自我奖励拦截 | 通过 | 匿名试玩不入积分；自有内容下单、评价、刷话题被拒绝；双方积分页面明确非现金边界。 |
| V4-03 积分幂等、并发与流水一致 | 通过 | 6 个并发评价请求全部 HTTP 200，新增积分结果为 `0,0,0,0,0,8`，数据库仅一条评价奖励流水；唯一来源、事务、行锁与冲突重读有效。 |
| V4-04 真实意向下单与公开目标校验 | 通过 | 玩家在公开 OPC 页面真实下单并回读 `inquiry`；未公开目标、自有内容和越权读取均失败。 |
| V4-05 订单状态机与双方权限 | 通过 | 真实完成意向→确认→交付中→待验收→已完成；跨账号更新与跳过验收被拒绝。 |
| V4-06 整数分成与边界 | 通过 | 13 项经济纯函数测试覆盖基点、舍入、零值、极值和状态流转；生产浏览器验证 1001 回款、1 退款、1000 净回款、800 开发者、200 平台。 |
| V4-07 规则调整与历史快照 | 通过 | 规则调整后历史账单比例和金额不变；创作者与运营回读同一快照。 |
| V4-08 外部凭证、付款锁定与作废 | 通过 | 未验收订单、超额退款被拒绝；未付款账单可作废重登；已登记外部付款后不能改写、重复登记或作废。 |
| V4-09 公开互动与参与者隔离 | 通过 | 五条真实消息、玩家解决、创作者重开均回读；第三者公开只读且回复失败。 |
| V4-10 真实经营分析与导出 | 通过 | 点击、启动、有效试玩、完赛、订单、消息、净回款、分成和积分精确汇总；内容归属筛选、趋势、来源及两类 BOM CSV 均通过。 |
| V4-11 导航、状态与可访问性 | 通过 | 所有新入口可达；对话框初始焦点、Tab 焦点圈定、Escape 关闭通过；四个 375px 页面 document／body 宽度均为 375。 |
| V4-12 订单到分成跨账号闭环 | 通过 | 玩家、创作者、运营通过真实页面完成下单、交付、验收、结算和外部付款登记；双方台账与经营分析一致。 |
| V4-13 在线互动跨账号闭环 | 通过 | 公开页、玩家列表、创作者收件箱、消息数、待回复数、积分和经营分析同步回读。 |
| V4-14 工程质量与安全门 | 通过 | TypeScript、ESLint、31 项单元测试、生产构建、生产依赖 0 漏洞、浏览器产物凭据标识扫描全部通过。 |
| V4-15 隔离生产、PWA、旧功能与清理 | 通过 | 无 `node_modules` 隔离启动；应用与隔离 dist 各 108 文件且 SHA-256 完全一致；动态 chunk、NetworkOnly、真实 SW 更新、旧游戏、OPC 和公开互动页均通过；最终临时数据为 0。 |

## 真实闭环结果

### 四账号 API 验收

证据：`verifier/runs/20261214T112632Z-v4-economy-auth-flow-final.log`。

- 玩家积分 66，创作者积分 64。
- 两笔账单合计：净回款 3000、开发者分成 2300、平台分成 700、已登记外部付款 800、待外部付款 1500。
- 游戏分析：点击 1、启动 2、有效试玩 2、完赛 2、订单 1；匿名与登录试玩都计入真实经营行为，匿名部分不产生积分。
- OPC 分析：点击 1、订单 2、完成订单 2、互动消息 5、净回款 3000、开发者分成 2300。
- 结束后全部临时数据清理，旧数据保持 3 用户、4 游戏、4 OPC、16 里程碑、4 旧试玩会话。

### 开发环境完整浏览器闭环

Run：`mxngt1j9`。证据：`verifier/runs/20261214T160628Z-v4-browser-ui-flow-final.log`；清理证据：`verifier/runs/20261214T160907Z-v4-browser-fixture-cleanup-final.log`。

32 项检查全部为 `true`：真实下单、公开话题、键盘焦点、iframe sandbox、30 秒有效试玩、postMessage 完赛、评价、五条消息、第三者只读、订单交付与验收、规则与结算、外部付款锁定、双方台账、两类 CSV、经营汇总、双方积分、四个移动页面、零控制台错误和零失败响应。

经营汇总：点击 2、启动 1、有效试玩 1、完赛 1、订单 1、完成订单 1、互动消息 5、待回复 0、净回款 1000、开发者分成 800、本期创作者积分 34。玩家积分余额与累计均为 46，共 5 条流水；创作者积分余额与累计均为 34。

### 隔离生产完整浏览器闭环

Run：`mxnh0toh`。证据：`verifier/runs/20261214T161230Z-v4-isolated-production-full-browser.log`；清理证据：`verifier/runs/20261214T161338Z-v4-production-browser-fixture-cleanup.log`。

同一套 32 项检查再次全部为 `true`，精确金额、经营汇总、46／34 积分、CSV 和移动宽度与开发环境一致。该轮直接运行于冻结的隔离生产产物，证明 V4 动态页面、生产 API、跨账号 Cookie、上传后公开内容和真实下载不依赖开发态 Vite 注入。

## 工程质量与安全

- 最终 TypeScript：`verifier/runs/20261214T161512Z-v4-delivery-check.log`，退出码 0。
- 最终 ESLint：`verifier/runs/20261214T161531Z-v4-delivery-lint.log`，退出码 0。
- 最终单元测试：`verifier/runs/20261214T161542Z-v4-delivery-test.log`，4 个测试文件、31 项测试全部通过。
- 生产构建：`verifier/runs/20261214T161005Z-v4-final-production-build.log`，退出码 0；V4 页面均生成独立动态 chunk。
- 生产依赖审计：`verifier/runs/20261214T161024Z-v4-production-audit.json.log`，info／low／moderate／high／critical 均为 0。
- 浏览器产物扫描：`verifier/runs/20261214T161025Z-v4-browser-bundle-secret-scan.log`，74 个文本产物中未发现服务端凭据标识，未输出任何密钥值。
- 关键输入使用 Zod；管理接口仅 admin；上传仍要求归属校验，数据库只保存对象存储 key，临时 token 文件使用 0600 且已删除。

## 隔离生产、PWA 与旧游戏回归

- 冻结与复制：`verifier/runs/20261214T161151Z-v4-production-sync.log`，108 文件、5,462,854 字节，逐文件回读和 SHA-256 全部一致，隔离目录无 `node_modules`。
- 隔离启动：`verifier/runs/20261214T161158Z-v4-isolated-production-start.log`，HTTP 200。
- 生产 API：`verifier/runs/20261214T161202Z-v4-isolated-production-api.log` 与 `verifier/runs/20261214T161512Z-v4-post-cleanup-production-api.log`，公开规则返回默认 8000 基点和 7 条积分规则，受保护端点匿名均为 401，OPC／游戏／公开话题均为 200。
- 匿名冷启动：`verifier/runs/20261214T161210Z-v4-isolated-production-cold-browser.log`，Service Worker 已控制页面，`OpcDiscover`、`OpcDetail`、`Community` 动态 chunk 真实加载，375px 无横向溢出，控制台错误、警告和失败响应均为 0。
- Service Worker：两处 `NetworkOnly`，无 `navigateFallback`；运行时 CSP 包含 sandbox，不包含 `allow-same-origin`。
- 真实旧游戏：`verifier/runs/20261214T161407Z-v4-production-real-play-start-retry.log` 与 `verifier/runs/20261214T161442Z-v4-production-real-play-real-sw-update.log`，iframe 为 `allow-scripts allow-pointer-lock`，无 `allow-same-origin`；真实 SW 更新期间主页面导航为 0，有效试玩和复玩正常。
- 数据库事件回读：`verifier/runs/20261214T161451Z-v4-production-real-play-readback-cleanup.log`，事件顺序为 start(0s)→complete(4s)→effective(30s)→replay(35s)，会话有效且完赛，随后剩余临时会话为 0。
- 最终双向一致性：`verifier/runs/20261214T161600Z-v4-final-dist-bidirectional-consistency.log`，应用与隔离 dist 各 108 文件，无独有文件、无哈希差异。

## 失败与修正留痕

所有失败日志均保留，没有被成功结果覆盖。主要修正包括：tRPC 批量响应读取、订单创建后列表回读、CSV 解码保留 BOM、积分唯一冲突与锁竞争幂等处理、超额退款输入校验、真实游戏上传审核发布，以及生产 sandbox 断言精确化。

旧游戏首次生产 sandbox 检查把合法的 `allow-pointer-lock` 误判为失败；已改为必须包含 `allow-scripts` 且禁止 `allow-same-origin`，应用行为未改。首次 SW 更新检查因脚本字节未变化而没有新版本事件；随后仅在隔离目录追加一次性注释触发真实浏览器更新，验证后已恢复原 SW 并通过最终哈希一致性检查。相关失败与成功日志均位于 `verifier/runs/`。

## 最终清理

证据：`verifier/runs/20261214T161512Z-v4-final-data-cleanup-check.log`。

- 旧数据：用户 3、游戏 4、OPC 项目 4、OPC 里程碑 16、试玩会话 4。
- V4 临时数据：订单 0、话题 0、消息 0、结算 0、规则 0、积分账户 0、积分流水 0、临时用户 0。
- 浏览器验收会话已关闭，隔离生产服务已停止，临时认证脚本已删除。
