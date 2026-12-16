async page => {
  const base = "http://localhost:3000";
  const shots = "/mnt/agents/output/app/verifier/runs";
  const errors = [];
  const failedResponses = [];
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`); });
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const checks = {};

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/discover`, { waitUntil: "networkidle" });
  await page.getByPlaceholder("搜索游戏、创作者或标签……").fill("图形验收");
  await page.getByText("2 款可玩作品", { exact: true }).waitFor();
  const cards = page.locator("article").filter({ hasText: "图形验收" });
  assert(await cards.count() === 2, `expected 2 graphics fixtures, got ${await cards.count()}`);
  const targets = [];
  for (const [title, label] of [["图形验收 WebGPU", "WebGPU"], ["图形验收 WebGL2", "WebGL2"]]) {
    const card = cards.filter({ hasText: title });
    assert(await card.count() === 1, `${title} card missing`);
    assert(await card.getByText(label, { exact: true }).count() === 1, `${label} badge missing on public card`);
    const href = await card.getByRole("link").getAttribute("href");
    assert(href?.startsWith("/game/verify-"), `${label} fixture href invalid: ${href}`);
    targets.push({ title, label, requirement: label.toLowerCase(), href });
  }
  checks.publicBadges = true;
  await page.screenshot({ path: `${shots}/v3-graphics-public-badges.png`, fullPage: true });

  for (const target of targets) {
    await page.goto(`${base}${target.href}`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: new RegExp(target.title) }).waitFor();
    const capability = page.locator('[aria-live="polite"]').filter({ hasText: `${target.label} CAPABILITY` });
    await capability.getByText(/当前环境(?:已|未)满足/).waitFor();
    const actual = await page.evaluate(async requirement => {
      let webgl2 = false;
      try { webgl2 = Boolean(document.createElement("canvas").getContext("webgl2")); } catch { webgl2 = false; }
      let webgpu = false;
      try { webgpu = navigator.gpu ? Boolean(await navigator.gpu.requestAdapter()) : false; } catch { webgpu = false; }
      return requirement === "webgpu" ? webgpu : webgl2;
    }, target.requirement);
    const text = await capability.innerText();
    const expected = actual ? "当前环境已满足" : "当前环境未满足";
    assert(text.includes(expected), `${target.label} capability mismatch; actual=${actual}; text=${text}`);
    if (target.requirement === "webgpu" && !actual) assert(!text.includes("当前环境已满足"), "unsupported WebGPU was falsely reported as supported");
    target.actualCapability = actual;
    target.feedback = expected;
    await page.screenshot({ path: `${shots}/v3-${target.requirement}-capability.png`, fullPage: true });
  }
  checks.capabilityFeedback = true;

  await page.goto(`${base}/opc`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /一个人，\s*也能闭环。/ }).waitFor();
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  let focused = null;
  for (let index = 0; index < 70; index++) {
    await page.keyboard.press("Tab");
    focused = await page.evaluate(() => {
      const element = document.activeElement;
      if (!(element instanceof HTMLAnchorElement)) return null;
      const path = new URL(element.href).pathname;
      if (!/^\/opc\/[^/]+$/.test(path)) return null;
      const style = getComputedStyle(element);
      return { href: element.getAttribute("href"), text: element.innerText.slice(0, 100), boxShadow: style.boxShadow, outlineStyle: style.outlineStyle, matchesFocusVisible: element.matches(":focus-visible") };
    });
    if (focused) break;
  }
  assert(focused, "keyboard Tab never reached an OPC project card");
  assert(focused.matchesFocusVisible, "OPC card did not match :focus-visible after keyboard navigation");
  assert(focused.boxShadow !== "none" || focused.outlineStyle !== "none", "OPC card has no visible keyboard focus indicator");
  checks.keyboardFocus = focused;
  await page.screenshot({ path: `${shots}/v3-opc-keyboard-focus.png`, fullPage: true });
  await page.keyboard.press("Enter");
  await page.waitForURL(url => /^\/opc\/[^/]+$/.test(new URL(url).pathname));
  await page.locator("h1").waitFor();
  checks.keyboardEnterOpened = new URL(page.url()).pathname === focused.href;
  assert(checks.keyboardEnterOpened, `Enter opened ${page.url()} instead of ${focused.href}`);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}/opc`, { waitUntil: "networkidle" });
  const motion = await page.evaluate(() => {
    const visual = document.querySelector(".opc-card .opc-visual");
    const arrow = document.querySelector(".opc-card .transition-transform");
    const seconds = value => value.split(",").map(part => part.trim().endsWith("ms") ? parseFloat(part) / 1000 : parseFloat(part));
    return {
      mediaMatches: matchMedia("(prefers-reduced-motion: reduce)").matches,
      visualTransition: visual ? seconds(getComputedStyle(visual).transitionDuration) : [],
      arrowTransition: arrow ? seconds(getComputedStyle(arrow).transitionDuration) : [],
    };
  });
  assert(motion.mediaMatches, "reduced-motion media query not active");
  assert(motion.visualTransition.length > 0 && motion.visualTransition.every(value => value <= 0.00001), `visual transition not reduced: ${motion.visualTransition}`);
  assert(motion.arrowTransition.length > 0 && motion.arrowTransition.every(value => value <= 0.00001), `arrow transition not reduced: ${motion.arrowTransition}`);
  checks.reducedMotion = motion;
  checks.consoleErrors = errors;
  checks.failedResponses = failedResponses;
  assert(errors.length === 0, `browser errors: ${errors.join(" | ")}`);
  assert(failedResponses.length === 0, `failed responses: ${failedResponses.join(" | ")}`);
  return { checks, targets, allPassed: true };
}
