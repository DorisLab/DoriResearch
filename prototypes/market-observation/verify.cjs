/* Exercise the packaged content in Edge, offline and inside an appearance host. */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createRequire } = require("node:module");
const { chromium } = createRequire(
  path.join(__dirname, "../../frontend/package.json"),
)("playwright");
const pinned =
  "7068c01fcb7a24c8c9bc309f415758457f00bed0bf4995d0b221473d35e14d5d";
const button = (page, name) => page.getByRole("button", { name, exact: true });

async function checkPool(page, snapshot, evidence) {
  const last = snapshot.flow.at(-1);
  const hero = page.locator(".mo-etf");
  const direction =
    last.net == null
      ? "当日数据待齐"
      : last.net > 0
        ? "整体净申购"
        : last.net < 0
          ? "整体净赎回"
          : "整体净申赎持平";
  assert.equal(await hero.locator(".mo-direction").innerText(), direction);
  if (snapshot.digest === pinned && snapshot.cutoff === "2026-11-20") {
    assert.equal(await hero.locator(".mo-number").textContent(), "863.49亿元");
    assert.match(await hero.locator(".mo-change").innerText(), /14\.02%/);
    assert.equal(last.valid, 8);
    assert.equal(snapshot.funds["510230.SH"].at(-1).holders.length, 1);
    assert.equal(snapshot.funds["510500.SH"].at(-1).holders.length, 3);
    assert.equal(snapshot.equity.pairs, 53);
    assert.equal(snapshot.industry.rows.length, 31);
    assert.equal(snapshot.quotes.length, 8);
  }
  assert.equal(
    await page.locator("header, nav, details, [role=combobox]").count(),
    0,
  );
  const initial = await hero.boundingBox();
  const trigger = button(page, "份额明细");
  await trigger.click();
  const dialog = page.getByRole("dialog");
  assert.equal(await dialog.locator("tbody tr").count(), 8);
  const day = snapshot.flow.at(-2).day;
  await dialog.getByRole("combobox", { name: "观察交易日" }).click();
  await page.getByRole("option", { name: day, exact: true }).click();
  const subtotal = await dialog.innerText();
  assert.match(subtotal, /7 只宽基/);
  await button(dialog, "金融 ETF").click();
  assert.equal(
    await dialog
      .getByRole("combobox", { name: "观察基金" })
      .innerText()
      .then((t) => t.includes("金融 ETF")),
    true,
  );
  assert.equal(await dialog.locator("tbody tr").count(), snapshot.flow.length);
  await button(dialog, "返回份额明细").click();
  assert.equal(
    await dialog.getByRole("combobox", { name: "观察交易日" }).innerText(),
    day,
  );
  await page.screenshot({ path: path.join(evidence, "daily-detail.png") });
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.waitForFunction(
    () => document.activeElement?.textContent === "份额明细",
    null,
    { timeout: 2000 },
  );
  assert.deepEqual(await hero.boundingBox(), initial);
  assert.equal(await hero.locator(".mo-direction").innerText(), direction);
  await button(page, "持仓披露").click();
  await button(dialog, "A 股股东").click();
  if (snapshot.equity.pairs)
    assert(
      (await dialog.innerText()).includes(snapshot.equity.stocks + " 只股票"),
    );
  await button(dialog, "关闭").click();
}
async function checkMarkets(page, s) {
  const dialog = page.getByRole("dialog");
  assert.equal(await page.locator(".mo-volbars i").count(), s.volume.length);
  const amount = s.volume.at(-1).amount.reduce((a, b) => a + b, 0);
  assert.equal(
    await page.locator(".mo-value").textContent(),
    amount.toLocaleString("zh-CN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + "亿元",
  );
  await button(page, "三市成交明细").click();
  await button(dialog, "成交量").click();
  assert.equal(await dialog.locator("tbody tr").count(), s.volume.length);
  await button(dialog, "关闭").click();
  assert.match(await page.locator(".mo-value").textContent(), /万手/);
  await button(page, "全部行业明细").click();
  await button(dialog, "5 日").click();
  assert.equal(
    await dialog.locator("tbody tr").count(),
    s.industry.rows.length,
  );
  await button(dialog, "引用领涨行业提问 ↗").click();
  assert.match(await page.locator(".mo-ref").innerText(), /5 日/);
  await button(page, "移除引用").click();
  const carousel = page.getByRole("region", { name: "市场概览" });
  assert.deepEqual(
    (await page.locator(".mo h2").allTextContents()).slice(0, 2),
    ["市场概览", "国家队观察"],
  );
  const seen = new Set();
  for (let i = 0; i < Math.ceil(s.quotes.length / 4); i++) {
    for (const item of await carousel
      .locator(".mo-quote-row time")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.parentElement.firstChild.textContent),
      ))
      seen.add(item);
    if (s.quotes.length > 4) await button(carousel, "下一组行情").click();
  }
  assert.deepEqual([...seen].sort(), s.quotes.map((q) => q.name).sort());
  assert.equal(await button(page, "全部行情").count(), 0);
  assert.equal(await dialog.count(), 0);
}
async function checkDraft(page, s) {
  await button(page, "追问这次变化").click();
  const input = page.getByRole("textbox", { name: "研究问题" });
  const text = (await input.inputValue()) + " 请比较上一交易日。";
  await input.fill(text);
  await button(page, "保存研究草稿").click();
  const draft = await page.evaluate(() =>
    JSON.parse(
      localStorage.getItem("dorislab.market-observation.prototype.draft.v1"),
    ),
  );
  assert.equal(draft.question, text);
  assert.equal(draft.reference.sha256, s.digest);
  assert.deepEqual(draft.reference.detail.当日, s.flow.at(-1));
  await page.reload();
  await button(page, "查看研究草稿").click();
  const dialog = page.getByRole("dialog");
  assert((await dialog.innerText()).includes(text));
  await button(dialog, "继续编辑").click();
  assert.equal(await input.inputValue(), text);
}
async function checkCarousel(browser, file) {
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  await page.clock.install();
  await page.goto(pathToFileURL(path.resolve(file)).href);
  const card = page.getByRole("region", { name: "市场概览" });
  await card.locator("time").first().waitFor();
  const first = await card.locator(".mo-quote-row").innerText();
  await page.clock.fastForward(8500);
  const second = await card.locator(".mo-quote-row").innerText();
  assert.notEqual(second, first);
  await card.hover();
  await page.clock.fastForward(8500);
  assert.equal(await card.locator(".mo-quote-row").innerText(), second);
  await button(card, "暂停轮播").click();
  await page.mouse.move(0, 0);
  await page.locator(":focus").evaluate((el) => el.blur());
  await page.clock.fastForward(8500);
  assert.equal(await card.locator(".mo-quote-row").innerText(), second);
  await button(card, "上一组行情").click();
  assert.equal(await card.locator(".mo-quote-row").innerText(), first);
  await page.close();
}
async function checkHost(browser, html) {
  const page = await browser.newPage({ colorScheme: "light" });
  const url = "http://preview.test";
  await page.route(url + "/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<iframe title="内容"></iframe>',
    }),
  );
  await page.goto(url);
  const embedded = html.replace(
    "<head>",
    '<head><script type="application/json" data-channel="preview" data-parent="' +
      url +
      '"></script>',
  );
  await page.evaluate((body) => {
    document.querySelector("iframe").srcdoc = body;
  }, embedded);
  const frame = page.frameLocator("iframe");
  await frame.getByRole("heading", { name: "国家队观察" }).waitFor();
  await page.evaluate(() =>
    document.querySelector("iframe").contentWindow.postMessage(
      {
        protocol: "dorislab.research.v1",
        channel: "preview",
        type: "appearance",
        payload: {
          appearance: {
            theme: "dark",
            reducedMotion: true,
            variables: { "--canvas": "#161719" },
          },
        },
      },
      location.origin,
    ),
  );
  await frame.locator("html[data-theme=dark][data-motion=reduce]").waitFor();
  assert.equal(
    await frame
      .locator(".mo-etf")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(22, 23, 25)",
  );
  await page.close();
}
async function checkStates(browser, html) {
  const page = await browser.newPage();
  for (const [net, pct, valid, label] of [
    [-1e8, -1, 8, "整体净赎回"],
    [0, 0, 8, "整体净申赎持平"],
    [null, null, 7, "当日数据待齐"],
  ]) {
    const changed = html.replace(
      /(<script id="snapshot" type="application\/json">)([\s\S]*?)(<\/script>)/,
      (_, open, json, close) => {
        const data = JSON.parse(json);
        Object.assign(data.flow.at(-1), { net, pct, valid });
        return open + JSON.stringify(data) + close;
      },
    );
    await page.goto("about:blank");
    await page.setContent(changed);
    await page.locator(".mo-direction").waitFor();
    assert.equal(await page.locator(".mo-direction").innerText(), label);
    if (net === null)
      assert.match(await page.locator(".mo-change").innerText(), /7 \/ 8/);
  }
  await page.close();
}
async function main() {
  const [file, evidence] = process.argv.slice(2);
  if (!file || !evidence)
    throw new Error("Usage: node verify.cjs <index.html> <evidence-dir>");
  await fs.mkdir(evidence, { recursive: true });
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1180, height: 850 },
      colorScheme: "light",
      locale: "zh-CN",
    });
    page.setDefaultTimeout(6000);
    const errors = [],
      network = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) network.push(r.url());
    });
    await page.goto(pathToFileURL(path.resolve(file)).href);
    await page.getByRole("heading", { name: "国家队观察" }).waitFor();
    const s = await page
      .locator("#snapshot")
      .evaluate((el) => JSON.parse(el.textContent));
    const hero = page.locator(".mo-etf");
    await page.screenshot({ path: path.join(evidence, "light.png") });
    const light = await hero.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    await page.emulateMedia({ colorScheme: "dark" });
    await page.locator("html[data-theme=dark]").waitFor();
    const dark = await hero.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    assert.notEqual(light, dark);
    await page.screenshot({ path: path.join(evidence, "dark.png") });
    await checkPool(page, s, evidence);
    await checkMarkets(page, s);
    await checkDraft(page, s);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.locator(".mo-number").waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: path.join(evidence, "narrow.png") });
    await button(page, "份额明细").click();
    assert(
      await page
        .getByRole("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
    const html = await fs.readFile(file, "utf8");
    await checkCarousel(browser, file);
    await checkHost(browser, html);
    await checkStates(browser, html);
    console.log(
      "Verified offline aggregate, investor disclosures, modal drill-downs, draft, embedded theme and narrow layout.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
