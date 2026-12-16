async page => {
  const errors = [];
  const warnings = [];
  const badResponses = [];
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
    if (message.type() === "warning") warnings.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`); });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("http://localhost:3100/play/client-sorter", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "开始游戏", exact: true }).click();
  const frame = page.locator("iframe").contentFrame();
  await frame.locator("#ok").waitFor();
  const sandbox = await page.locator("iframe").getAttribute("sandbox");
  const controlled = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise(resolve => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
    }
    return Boolean(navigator.serviceWorker.controller);
  });
  for (let index = 0; index < 8; index++) {
    await frame.locator("#ok").click();
    await page.waitForTimeout(520);
  }
  await page.getByText("本局完赛，成绩已记入试玩数据").waitFor();
  const sandboxTokens = (sandbox ?? "").split(/\s+/).filter(Boolean);
  const sandboxIsolated = sandboxTokens.includes("allow-scripts") && !sandboxTokens.includes("allow-same-origin");
  const passed = controlled && sandboxIsolated && !errors.length && !badResponses.length;
  if (!passed) throw new Error(JSON.stringify({ controlled, sandbox, errors, badResponses }));
  return { started: true, completed: true, controlled, sandbox, errors, warnings, badResponses, allPassed: true };
}
