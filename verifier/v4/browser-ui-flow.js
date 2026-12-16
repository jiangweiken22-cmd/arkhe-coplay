async page => {
  const fixture = __PLAYSEED_V4_FIXTURE__;
  const base = "http://localhost:3000";
  const output = "/mnt/agents/output/app/verifier/runs";
  const checks = {};
  const evidence = { screenshots: [], downloads: [], mobile: {}, totals: null, playerPoints: null, creatorPoints: null };
  const consoleErrors = [];
  const failedResponses = [];
  const extraContexts = [];
  let failure = null;
  let orderId = 0;
  let threadId = 0;
  let settlementId = 0;

  const assert = (condition, message, detail) => {
    if (!condition) throw new Error(`${message}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
  };
  const check = (name, condition, detail) => {
    checks[name] = Boolean(condition);
    assert(condition, name, detail);
  };
  const watch = (target, role) => {
    target.on("console", message => { if (message.type() === "error") consoleErrors.push(`${role}: ${message.text()}`); });
    target.on("pageerror", error => consoleErrors.push(`${role}: ${error.message}`));
    target.on("response", response => {
      if (response.status() >= 400) failedResponses.push(`${role}: ${response.status()} ${response.url()}`);
    });
  };
  const login = async (context, token) => {
    await context.addCookies([{ name: "kimi_sid", value: token, url: base, httpOnly: true, sameSite: "Lax" }]);
  };
  const makePage = async (browser, role, token) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
    extraContexts.push(context);
    await login(context, token);
    const created = await context.newPage();
    watch(created, role);
    return created;
  };
  const get = async (target, path, input) => target.evaluate(async ({ path, input }) => {
    const suffix = input === undefined ? "" : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
    const response = await fetch(`/api/trpc/${path}${suffix}`);
    const body = await response.json();
    if (!response.ok) throw new Error(`${path} returned ${response.status}: ${JSON.stringify(body)}`);
    return body?.result?.data?.json;
  }, { path, input });
  const mutation = async (target, path, action) => {
    const pending = target.waitForResponse(response => response.url().includes(`/api/trpc/${path}`) && response.request().method() === "POST", { timeout: 20000 });
    await action();
    const response = await pending;
    const body = await response.json();
    assert(response.status() === 200, `${path} mutation failed`, { status: response.status(), body });
    const payload = Array.isArray(body) ? body[0] : body;
    return payload?.result?.data?.json;
  };
  const shot = async (target, name) => {
    const path = `${output}/${fixture.run}-${name}.png`;
    await target.screenshot({ path, fullPage: true });
    evidence.screenshots.push(path);
  };
  const metricText = async (target, label) => {
    const metric = target.getByText(label, { exact: true }).first();
    await metric.waitFor();
    return metric.locator("..").innerText();
  };
  const saveCsv = async (target, buttonName, name) => {
    const pending = target.waitForEvent("download");
    await target.getByRole("button", { name: buttonName, exact: true }).click();
    const download = await pending;
    const path = `${output}/${fixture.run}-${name}.csv`;
    await download.saveAs(path);
    const stream = await download.createReadStream();
    const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
    let text = "";
    for await (const chunk of stream) text += decoder.decode(chunk, { stream: true });
    text += decoder.decode();
    evidence.downloads.push({ path, fileName: download.suggestedFilename(), bytes: text.length });
    return text;
  };
  const noOverflow = async (target, name) => {
    const dimensions = await target.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    evidence.mobile[name] = dimensions;
    check(`${name}NoHorizontalOverflow`, dimensions.document <= dimensions.viewport + 1 && dimensions.body <= dimensions.viewport + 1, dimensions);
  };

  watch(page, "player");
  await page.context().addCookies([{ name: "kimi_sid", value: fixture.tokens.player, url: base, httpOnly: true, sameSite: "Lax" }]);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const player = page;
  const browser = player.context().browser();
  assert(browser, "browser instance unavailable");
  const creator = await makePage(browser, "creator", fixture.tokens.creator);
  const admin = await makePage(browser, "admin", fixture.tokens.admin);
  const other = await makePage(browser, "other", fixture.tokens.other);
  const receiptRef = `V4UI-RCPT-${fixture.run}`;
  const payoutRef = `V4UI-PAYOUT-${fixture.run}`;
  const requirement = "需要一份可以逐项核对的服务样本、验收清单和交付记录，并通过公开页面确认每一步真实进展。";
  const firstQuestion = "请问交付样本会包含哪些可逐项核对的内容，以及后续如何补充验收记录？";
  const creatorFirstReply = "会包含样本文件、逐项验收清单和交付记录，请按清单逐项核对。";
  const creatorSecondReply = "如有缺项，请直接指出对应条目；重复回复不会重复奖励积分。";
  const playerFollowup = "我会按样本、清单和记录三个部分逐项验收。";
  const reopenReply = "补充说明：验收记录会保留具体版本和确认时间，便于后续复核。";

  try {
    await player.goto(`${base}/opc/${fixture.opcSlug}`, { waitUntil: "networkidle" });
    await player.getByRole("heading", { name: `V4UI-公开交付项目-${fixture.run}`, exact: true }).waitFor();
    await player.getByRole("button", { name: "服务／合作意向", exact: true }).click();
    let dialog = player.getByRole("dialog");
    await dialog.waitFor();
    check("orderDialogInitialFocus", await dialog.evaluate(element => element.contains(document.activeElement)));
    for (let index = 0; index < 6; index++) await player.keyboard.press("Tab");
    check("orderDialogKeyboardFocusTrap", await dialog.evaluate(element => element.contains(document.activeElement)));
    await shot(player, "v4-order-dialog-desktop");
    await player.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    check("orderDialogEscapeCloses", true);

    await player.getByRole("button", { name: "服务／合作意向", exact: true }).click();
    await player.locator(`#order-title-${fixture.ids.opc}`).fill(fixture.orderTitle);
    await player.locator(`#order-requirement-${fixture.ids.opc}`).fill(requirement);
    await player.locator(`#order-budget-${fixture.ids.opc}`).fill("1001");
    const createdOrder = await mutation(player, "economy.createOrder", () => player.getByRole("button", { name: "提交意向订单", exact: true }).click());
    orderId = createdOrder?.id ?? 0;
    const playerOrdersAfterCreate = await get(player, "economy.myOrders");
    const createdOrderReadback = playerOrdersAfterCreate.find(order => order.id === orderId);
    check("playerCreatedOrderThroughUi", orderId > 0 && Boolean(createdOrder?.orderNo) && createdOrderReadback?.status === "inquiry", createdOrderReadback);
    await player.getByRole("dialog").waitFor({ state: "hidden" });

    await player.getByRole("button", { name: "发起新话题", exact: true }).click();
    await player.locator(`#thread-title-${fixture.ids.opc}`).fill(fixture.threadTitle);
    await player.locator(`#thread-body-${fixture.ids.opc}`).fill(firstQuestion);
    const createdThread = await mutation(player, "interaction.create", () => player.getByRole("button", { name: "公开话题并通知创作者", exact: true }).click());
    threadId = createdThread?.id ?? 0;
    check("playerCreatedThreadThroughUi", threadId > 0, createdThread);
    await player.waitForURL(`**/community/opc/${fixture.ids.opc}?thread=${threadId}`);
    await player.getByText(firstQuestion, { exact: true }).waitFor();

    await player.goto(`${base}/game/${fixture.gameSlug}`, { waitUntil: "networkidle" });
    await player.getByRole("heading", { name: `V4UI-Game-${fixture.run}`, exact: true }).waitFor();
    await player.getByRole("link", { name: "立即免费试玩", exact: true }).click();
    await player.getByRole("button", { name: "开始游戏", exact: true }).waitFor();
    await mutation(player, "tracking.start", () => player.getByRole("button", { name: "开始游戏", exact: true }).click());
    const frame = player.locator("iframe").contentFrame();
    await frame.locator("#complete").waitFor();
    check("gameIframeSandboxPresent", await player.locator("iframe").evaluate(element => element.getAttribute("sandbox") === "allow-scripts allow-pointer-lock"));
    const effectivePending = player.waitForResponse(response => response.url().includes("/api/trpc/tracking.event") && response.request().postData()?.includes('"effective"'), { timeout: 45000 });
    await player.getByText("已计为有效试玩", { exact: true }).waitFor({ timeout: 45000 });
    check("realThirtySecondEffectivePlay", (await effectivePending).status() === 200);
    await mutation(player, "tracking.event", () => frame.locator("#complete").click());
    await player.getByText("本局完赛，成绩已记入试玩数据").first().waitFor();
    check("realGameCompletionThroughPostMessage", true);
    await shot(player, "v4-real-effective-play");

    await player.goto(`${base}/game/${fixture.gameSlug}`, { waitUntil: "networkidle" });
    await player.getByPlaceholder(/哪里有趣/).fill("真实浏览器试玩流程清晰，有效时长和完赛状态都能被正确记录。");
    await mutation(player, "player.review", () => player.getByRole("button", { name: "发布评价", exact: true }).click());
    await player.getByText(/评价已发布，非现金积分/).waitFor();
    check("playerPublishedReviewThroughUi", true);

    await creator.goto(`${base}/studio/interactions?thread=${threadId}`, { waitUntil: "networkidle" });
    await creator.getByTestId("interactions-studio").waitFor();
    await creator.locator(`#reply-${threadId}`).fill(creatorFirstReply);
    await mutation(creator, "interaction.reply", () => creator.getByRole("button", { name: "发送回复", exact: true }).click());
    await creator.locator(`#reply-${threadId}`).fill(creatorSecondReply);
    await mutation(creator, "interaction.reply", () => creator.getByRole("button", { name: "发送回复", exact: true }).click());
    check("creatorRepliedTwiceWithSingleRewardFlow", true);
    await shot(creator, "v4-creator-interactions-desktop");

    await player.goto(`${base}/interactions?thread=${threadId}`, { waitUntil: "networkidle" });
    await player.locator(`#reply-${threadId}`).fill(playerFollowup);
    await mutation(player, "interaction.reply", () => player.getByRole("button", { name: "发送回复", exact: true }).click());
    await mutation(player, "interaction.resolve", () => player.getByRole("button", { name: "标记为已解决", exact: true }).click());
    await player.getByText("已解决", { exact: true }).first().waitFor();
    check("playerFollowupAndResolveThroughUi", true);

    await creator.reload({ waitUntil: "networkidle" });
    await creator.locator(`#reply-${threadId}`).fill(reopenReply);
    await mutation(creator, "interaction.reply", () => creator.getByRole("button", { name: "发送回复", exact: true }).click());
    const creatorConversation = await get(creator, "interaction.detail", { id: threadId });
    check("resolvedThreadReopenedWithFiveMessages", creatorConversation.thread.status === "answered" && creatorConversation.messages.length === 5, creatorConversation.thread);

    await other.goto(`${base}/community/opc/${fixture.ids.opc}?thread=${threadId}`, { waitUntil: "networkidle" });
    await other.getByText(reopenReply, { exact: true }).waitFor();
    await other.getByText("你可以阅读这条公开对话；只有发起玩家和对应创作者可以回复。", { exact: true }).waitFor();
    check("thirdPartyPublicReadOnly", await other.locator(`#reply-${threadId}`).count() === 0);
    await shot(other, "v4-public-readonly-conversation");

    await creator.goto(`${base}/studio/revenue`, { waitUntil: "networkidle" });
    await creator.getByTestId("revenue-studio").waitFor();
    let orderCard = creator.locator(`[data-order-id="${orderId}"]`);
    await orderCard.waitFor();
    await orderCard.getByRole("button", { name: "确认需求与金额", exact: true }).click();
    await creator.locator("#agreed-amount").fill("1001");
    await mutation(creator, "economy.updateOrder", () => creator.getByRole("button", { name: "确认需求，开始协作", exact: true }).click());
    orderCard = creator.locator(`[data-order-id="${orderId}"]`);
    await mutation(creator, "economy.updateOrder", () => orderCard.getByRole("button", { name: "开始交付", exact: true }).click());
    orderCard = creator.locator(`[data-order-id="${orderId}"]`);
    await mutation(creator, "economy.updateOrder", () => orderCard.getByRole("button", { name: "提交玩家验收", exact: true }).click());
    await creator.locator(`[data-order-id="${orderId}"]`).getByText("待玩家验收", { exact: true }).waitFor();
    check("creatorAdvancedCompleteDeliveryFlow", true);

    await player.goto(`${base}/interactions?tab=orders`, { waitUntil: "networkidle" });
    let playerOrder = player.locator("article").filter({ hasText: fixture.orderTitle });
    await playerOrder.getByRole("button", { name: "确认验收", exact: true }).waitFor();
    await mutation(player, "economy.updateMyOrder", () => playerOrder.getByRole("button", { name: "确认验收", exact: true }).click());
    playerOrder = player.locator("article").filter({ hasText: fixture.orderTitle });
    await playerOrder.getByText("已完成", { exact: true }).waitFor();
    check("playerAcceptedDeliveredOrderThroughUi", true);
    await shot(player, "v4-player-completed-order");

    await admin.goto(`${base}/ops`, { waitUntil: "networkidle" });
    await admin.getByRole("button", { name: "订单与分成", exact: true }).click();
    await admin.getByTestId("revenue-manager").waitFor();
    await admin.getByRole("combobox").first().click();
    await admin.getByRole("option").filter({ hasText: fixture.creatorName }).click();
    await admin.locator("#developer-percent").fill("80");
    await admin.locator("#rule-note").fill("V4 浏览器验收创作者 80% 分成规则，历史账单保留快照");
    await mutation(admin, "adminEconomy.setShareRule", () => admin.getByRole("button", { name: "保存新规则", exact: true }).click());
    check("adminSavedCreatorRuleThroughUi", true);

    const adminOrder = admin.locator("tr").filter({ hasText: fixture.orderTitle }).first();
    await adminOrder.getByRole("button", { name: "登记回款", exact: true }).click();
    await admin.locator("#gross-receipt").fill("1001");
    await admin.locator("#refund-amount").fill("1");
    await admin.locator("#receipt-ref").fill(receiptRef);
    await admin.locator("#settlement-period").fill("2026-12");
    await admin.locator("#settlement-note").fill("V4 浏览器真实界面回款与退款凭证登记");
    dialog = admin.getByRole("dialog");
    const previewText = await dialog.innerText();
    check("settlementPreviewIntegerMath", previewText.includes("¥1,000") && previewText.includes("¥800") && previewText.includes("¥200"), previewText);
    const settlement = await mutation(admin, "adminEconomy.recordSettlement", () => admin.getByRole("button", { name: "确认凭证并生成分成账单", exact: true }).click());
    settlementId = settlement?.id ?? 0;
    check("adminRecordedSettlementThroughUi", settlementId > 0 && settlement.share.netReceipt === 1000 && settlement.share.developerAmount === 800 && settlement.share.platformAmount === 200, settlement);

    let settlementRow = admin.locator("tr").filter({ hasText: receiptRef });
    await settlementRow.getByRole("button", { name: "登记外部付款", exact: true }).click();
    await admin.locator("#payout-ref").fill(payoutRef);
    await mutation(admin, "adminEconomy.markPaid", () => admin.getByRole("button", { name: "登记付款，锁定账单改写", exact: true }).click());
    settlementRow = admin.locator("tr").filter({ hasText: receiptRef });
    await settlementRow.getByText("外部付款已登记", { exact: true }).waitFor();
    await settlementRow.getByText("凭证链完整", { exact: true }).waitFor();
    check("adminRegisteredExternalPayoutAndLocked", true);
    await shot(admin, "v4-admin-settlement-desktop");

    await creator.goto(`${base}/studio/revenue`, { waitUntil: "networkidle" });
    const creatorSettlement = creator.locator("tr").filter({ hasText: receiptRef });
    await creatorSettlement.waitFor();
    check("creatorSettlementMatchesAdmin", (await creatorSettlement.innerText()).includes(payoutRef) && (await creatorSettlement.innerText()).includes("¥800"));
    check("creatorPaidMetrics", (await metricText(creator, "已登记外部付款")).includes("¥800") && (await metricText(creator, "待外部付款")).includes("¥0"));
    const revenueCsv = await saveCsv(creator, "导出分成台账", "v4-revenue-ledger");
    check("realRevenueCsvExport", revenueCsv.charCodeAt(0) === 0xfeff && revenueCsv.includes(receiptRef) && revenueCsv.includes(payoutRef) && revenueCsv.includes("1000") && revenueCsv.includes("800"), revenueCsv.slice(0, 500));
    await shot(creator, "v4-creator-revenue-desktop");

    await creator.goto(`${base}/studio/business`, { waitUntil: "networkidle" });
    await creator.getByTestId("business-dashboard").waitFor();
    await creator.getByText("每一个内容，都能追溯到行动与结果。", { exact: true }).waitFor();
    const analytics = await get(creator, "economy.analytics", { days: 30, targetType: "all" });
    evidence.totals = analytics.totals;
    check("businessAnalyticsExactTotals", analytics.totals.clicks === 2 && analytics.totals.starts === 1 && analytics.totals.effective === 1 && analytics.totals.completions === 1 && analytics.totals.orders === 1 && analytics.totals.completedOrders === 1 && analytics.totals.interactions === 5 && analytics.totals.netReceipt === 1000 && analytics.totals.developerAmount === 800 && analytics.totals.pointsEarned === 34 && analytics.byContent.length === 2, analytics.totals);
    const businessCsv = await saveCsv(creator, "导出当前数据", "v4-business-analytics");
    check("realBusinessCsvExport", businessCsv.charCodeAt(0) === 0xfeff && businessCsv.includes(`V4UI-Game-${fixture.run}`) && businessCsv.includes(`V4UI-公开交付项目-${fixture.run}`) && businessCsv.includes("800"), businessCsv.slice(0, 500));
    await shot(creator, "v4-business-dashboard-desktop");

    await creator.goto(`${base}/rewards`, { waitUntil: "networkidle" });
    const creatorPoints = await get(creator, "economy.myPoints");
    evidence.creatorPoints = creatorPoints.account;
    check("creatorPointsExactAndNonCash", creatorPoints.account.balance === 34 && creatorPoints.account.lifetimeEarned === 34 && (await metricText(creator, "当前积分")).includes("34") && (await creator.locator("body").innerText()).includes("不能购买、充值、提现或兑换现金"), creatorPoints.account);
    await shot(creator, "v4-creator-rewards");

    await player.goto(`${base}/rewards`, { waitUntil: "networkidle" });
    const playerPoints = await get(player, "economy.myPoints");
    evidence.playerPoints = playerPoints.account;
    check("playerPointsExactAndLedger", playerPoints.account.balance === 46 && playerPoints.account.lifetimeEarned === 46 && playerPoints.ledger.length === 5 && (await metricText(player, "当前积分")).includes("46"), playerPoints.account);
    await shot(player, "v4-player-rewards");

    await creator.goto(`${base}/studio/business`, { waitUntil: "networkidle" });
    await creator.setViewportSize({ width: 375, height: 812 });
    await creator.getByTestId("business-dashboard").waitFor();
    await noOverflow(creator, "creatorBusiness375");
    await shot(creator, "v4-business-dashboard-375");
    await creator.goto(`${base}/studio/interactions?thread=${threadId}`, { waitUntil: "networkidle" });
    await noOverflow(creator, "creatorInteractions375");
    await shot(creator, "v4-creator-interactions-375");

    await player.goto(`${base}/interactions?tab=orders`, { waitUntil: "networkidle" });
    await player.setViewportSize({ width: 375, height: 812 });
    await player.locator("article").filter({ hasText: fixture.orderTitle }).waitFor();
    await noOverflow(player, "playerOrders375");
    await shot(player, "v4-player-orders-375");
    await player.goto(`${base}/rewards`, { waitUntil: "networkidle" });
    await noOverflow(player, "playerRewards375");

    check("zeroConsoleErrors", consoleErrors.length === 0, consoleErrors);
    check("zeroFailedResponses", failedResponses.length === 0, failedResponses);
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  } finally {
    for (const context of extraContexts) await context.close().catch(() => undefined);
    await player.context().clearCookies().catch(() => undefined);
  }

  const result = {
    run: fixture.run,
    orderId,
    threadId,
    settlementId,
    checks,
    evidence,
    consoleErrors,
    failedResponses,
    failure,
    allPassed: !failure && Object.values(checks).every(Boolean),
  };
  if (!result.allPassed) throw new Error(JSON.stringify(result));
  return result;
}
