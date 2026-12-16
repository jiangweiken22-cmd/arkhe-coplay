async page => {
  const errors = [];
  const warnings = [];
  const badResponses = [];
  let mainNavigations = 0;
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
    if (message.type() === "warning") warnings.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`); });
  page.on("framenavigated", frame => { if (frame === page.mainFrame()) mainNavigations++; });
  const originalUrl = page.url();
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) throw new Error("missing service worker registration");
    await registration.update();
  });
  await page.getByText("新版本已就绪，本次试玩不会中断，下次打开时自动使用").waitFor({ timeout: 15000 });
  const deferredUpdate = true;
  await page.getByText("已计为有效试玩", { exact: true }).waitFor({ timeout: 40000 });
  const frame = page.locator("iframe").contentFrame();
  await frame.locator("#again").waitFor();
  await frame.locator("#again").click();
  await frame.locator("#ok").waitFor();
  await page.waitForTimeout(1500);
  const state = await page.evaluate(() => ({
    path: location.pathname,
    iframeCount: document.querySelectorAll("iframe").length,
    effective: document.body.innerText.includes("已计为有效试玩"),
    controlled: Boolean(navigator.serviceWorker.controller),
  }));
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v4-production-play-effective.png", fullPage: false });
  const passed = page.url() === originalUrl && mainNavigations === 0 && state.iframeCount === 1 && state.effective && state.controlled && !errors.length && !warnings.length && !badResponses.length;
  if (!passed) throw new Error(JSON.stringify({ state, mainNavigations, errors, warnings, badResponses }));
  return { ...state, replayed: true, deferredUpdate, mainNavigations, errors, warnings, badResponses, allPassed: true };
}
