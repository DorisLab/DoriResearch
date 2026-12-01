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
const poolTitle = "国家队观察（汇金披露相关 ETF）";
const button = (page, name) => page.getByRole("button", { name, exact: true });

async function checkPool(page, snapshot, evidence) {
  const last = snapshot.flow.at(-1);
  const hero = page.locator(".mo-etf");
  const plotText = hero.locator(".mo-flow-chart svg text");
  await plotText.first().waitFor();
  assert.equal(
    await plotText.filter({ hasText: /^(估算净申赎|上证指数)$/ }).count(),
    0,
  );
  const direction =
    last.net == null
      ? "当日数据待齐"
      : last.net > 0
        ? "整体净申购"
        : last.net < 0
          ? "整体净赎回"
          : "整体净申赎持平";
  assert.equal(await hero.locator(".mo-direction").innerText(), direction);
  assert.equal(await hero.locator(".mo-readout time").innerText(), last.day);
  if (snapshot.digest === pinned && snapshot.cutoff === "2026-11-20") {
    assert.equal(await hero.locator(".mo-number").textContent(), "863.49亿元");
    assert.match(await hero.locator(".mo-change").innerText(), /14\.02%/);
    assert.equal(last.valid, 8);
    assert.equal(snapshot.funds["510230.SH"].at(-1).holders.length, 1);
    assert.equal(snapshot.funds["510500.SH"].at(-1).holders.length, 3);
    assert.equal(snapshot.industry.rows.length, 31);
    assert.equal(snapshot.quotes.length, 15);
  }
  assert.equal(
    await page
      .locator("header:not(.reading-header), nav, details, [role=combobox]")
      .count(),
    0,
  );
  const initial = await hero.boundingBox();
  const trigger = button(hero.locator(".mo-heading"), "查看明细");
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "国家队观察明细" });
  assert.ok(Math.abs((await dialog.boundingBox()).width - initial.width) <= 1);
  assert.equal(await dialog.locator("tbody tr").count(), 8);
  const datePicker = button(dialog, "观察交易日");
  const actions = button(dialog, "每日份额明细操作");
  const center = ({ y, height }) => y + height / 2;
  assert.ok(
    Math.abs(
      center(await datePicker.boundingBox()) -
        center(await actions.boundingBox()),
    ) <= 1,
  );
  const day = snapshot.flow.at(-2).day;
  await datePicker.click();
  const calendar = page.getByRole("dialog", { name: "交易日日历" });
  assert.equal(
    await button(calendar, last.day).getAttribute("aria-pressed"),
    "true",
  );
  if (last.day === "2026-11-20") {
    assert.equal(await button(calendar, "2026-11-21").isDisabled(), true);
  }
  await page.screenshot({
    path: path.join(evidence, "trading-day-calendar.png"),
  });
  if (day.slice(0, 7) === last.day.slice(0, 7)) {
    await button(calendar, last.day).press("ArrowLeft");
    assert.ok(
      await button(calendar, day).evaluate(
        (el) => el === document.activeElement,
      ),
    );
  }
  await page.keyboard.press("Escape");
  await calendar.waitFor({ state: "hidden" });
  assert.ok(await dialog.isVisible());
  await datePicker.click();
  if (day.slice(0, 7) !== last.day.slice(0, 7))
    await button(calendar, "上一个有数据的月份").click();
  await button(calendar, day).click();
  await calendar.waitFor({ state: "hidden" });
  assert.equal(await datePicker.innerText(), day);
  const subtotal = await dialog.innerText();
  assert.match(subtotal, /7 只宽基/);
  await dialog
    .getByRole("link", { name: "金融 ETF", exact: true })
    .press("Enter");
  const history = page.getByRole("dialog", { name: "单只 ETF 份额" });
  assert.equal(
    await history
      .getByRole("combobox", { name: "观察基金" })
      .innerText()
      .then((t) => t.includes("金融 ETF")),
    true,
  );
  assert.equal(await history.locator("tbody tr").count(), snapshot.flow.length);
  const chart = history.getByRole("button", {
    name: "每日基金份额变化及同期上证指数",
  });
  const highlighted = history.locator("tbody tr[aria-current=true]");
  await chart.press("ArrowLeft");
  await chart.press("Enter");
  assert.equal(await highlighted.locator("td").first().innerText(), day);
  if (snapshot.digest === pinned) {
    const color = await chart.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--success")
        .trim(),
    );
    await chart.locator(`svg path[fill="${color}"]`).last().click();
    assert.equal(await highlighted.locator("td").first().innerText(), last.day);
  }
  await page.screenshot({
    path: path.join(evidence, "fund-history-selection.png"),
  });
  await button(history, "返回份额明细").click();
  assert.equal(await datePicker.innerText(), day);
  await page.screenshot({ path: path.join(evidence, "daily-detail.png") });
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.waitForFunction(
    () => document.activeElement?.textContent === "查看明细",
    null,
    { timeout: 2000 },
  );
  assert.deepEqual(await hero.boundingBox(), initial);
  assert.equal(await hero.locator(".mo-direction").innerText(), direction);
  await trigger.click();
  const shares = dialog.getByRole("tab", { name: "每日份额" });
  const holdings = dialog.getByRole("tab", { name: "持仓披露" });
  assert.equal(await shares.getAttribute("aria-selected"), "true");
  const tabShape = (tab) =>
    tab.evaluate((el) => {
      const css = getComputedStyle(el);
      return [
        parseFloat(css.paddingInlineStart),
        parseFloat(css.paddingInlineEnd),
        parseFloat(css.borderStartStartRadius),
      ];
    });
  assert.ok((await tabShape(shares)).every((size) => size >= 8));
  await holdings.hover();
  assert.deepEqual(await tabShape(holdings), await tabShape(shares));
  await shares.press("ArrowRight");
  assert.equal(await holdings.getAttribute("aria-selected"), "true");
  assert.equal(
    await holdings.evaluate((tab) => tab === document.activeElement),
    true,
  );
  assert.ok(
    await dialog.getByRole("tabpanel", { name: "持仓披露" }).isVisible(),
  );
  const fundPicker = dialog.getByRole("combobox", { name: "披露基金" });
  const reportActions = button(dialog, "持仓披露操作");
  assert.ok(
    Math.abs(
      center(await fundPicker.boundingBox()) -
        center(await reportActions.boundingBox()),
    ) <= 1,
  );
  await fundPicker.click();
  await page.getByRole("option", { name: /^上证 50 ETF/ }).click();
  assert.match(await fundPicker.innerText(), /上证 50 ETF/);
  await reportActions.click();
  assert.ok(await page.getByRole("menuitem", { name: "复制数据" }).isVisible());
  await page.keyboard.press("Escape");
  const notes = dialog.getByRole("list");
  assert.equal(await notes.getByRole("listitem").count(), 2);
  assert.match(await notes.innerText(), /各报告期末上市份额/);
  assert.equal(
    await dialog.getByText("A 股股东披露", { exact: true }).count(),
    0,
  );
  const close = button(dialog, "关闭");
  const headerTop = (await close.boundingBox()).y;
  const tabsTop = (await holdings.boundingBox()).y;
  await notes.scrollIntoViewIfNeeded();
  assert.equal((await close.boundingBox()).y, headerTop);
  assert.equal((await holdings.boundingBox()).y, tabsTop);
  await page.screenshot({ path: path.join(evidence, "holdings-detail.png") });
  await reportActions.click();
  await page.getByRole("menuitem", { name: "引用到对话" }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.match(
    await page.locator(".mo-ref").innerText(),
    /上证 50 ETF.*持仓披露/,
  );
  await button(page, "移除引用").click();
}
async function checkMarkets(page, s, evidence) {
  const dialog = page.getByRole("dialog");
  const carousel = page.getByRole("region", { name: "市场概览" });
  await button(carousel, "第 1 组行情").click();
  const turnover = button(carousel, "沪深北成交明细");
  const amount = s.volume.at(-1).amount.reduce((a, b) => a + b, 0);
  assert.equal(
    await turnover.locator("strong").textContent(),
    (amount >= 10_000 ? amount / 10_000 : amount).toLocaleString("zh-CN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + (amount >= 10_000 ? "万亿元" : "亿元"),
  );
  await turnover.hover();
  const comparison = page.getByRole("tooltip", {
    name: /亿元，较前 5 个交易日均值/,
  });
  await comparison.waitFor();
  await turnover.click();
  const plot = dialog.getByRole("img", { name: "沪深北分市场堆叠（亿元）" });
  await plot
    .locator("svg text")
    .filter({ hasText: /^京市$/ })
    .waitFor();
  const chartLabels = await plot.locator("svg text").allTextContents();
  assert.deepEqual(
    chartLabels.filter((label) => /^(沪|深|京)市$/.test(label)),
    ["沪市", "深市", "京市"],
  );
  await dialog.screenshot({ path: path.join(evidence, "turnover-stack.png") });
  const bounds = await plot.boundingBox();
  await plot.hover({ position: { x: bounds.width / 2, y: bounds.height / 2 } });
  await plot.locator(".mo-quote-tooltip").waitFor();
  const tip = plot.locator(".mo-quote-tooltip");
  const labels = await tip.locator("dt").allTextContents();
  assert.deepEqual(labels.slice(1), ["三市合计", "沪市", "深市", "京市"]);
  const daily = s.volume.find((row) => row.day === labels[0]).amount;
  assert.deepEqual(
    (await tip.locator("dd").allTextContents()).slice(1),
    [daily.reduce((a, b) => a + b, 0), ...daily].map((v) =>
      v.toLocaleString("zh-CN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    ),
  );
  assert.equal(await plot.locator("[title]").count(), 0);
  await button(dialog, "成交量").click();
  await dialog.getByRole("img", { name: "沪深北分市场堆叠（万手）" }).waitFor();
  assert.equal(await dialog.locator("tbody tr").count(), s.volume.length);
  await button(dialog, "关闭").click();
  assert.match(await turnover.innerText(), /亿元/);
  assert.equal(
    await page
      .getByRole("heading", { name: "沪深北成交", exact: true })
      .count(),
    0,
  );
  const panels = page.locator(".mo-sector-panel:visible");
  assert.equal(await panels.count(), 3);
  for (const [i, n] of [1, 5, 20].entries()) {
    const actual = [...s.industry.rows].sort(
      (a, b) => b.actual[n] - a.actual[n] || a.code.localeCompare(b.code),
    );
    const names = await panels
      .nth(i)
      .locator(".mo-ranks > div:not(.mo-rank-scale) > span:first-child")
      .allTextContents();
    const shown = [...actual.slice(0, 6), ...actual.slice(-3)];
    assert.deepEqual(
      names,
      shown.map((row) => row.name),
    );
    assert.equal(
      await panels.nth(i).locator(".mo-sector-heading > span").innerText(),
      `${s.industry.start[n].slice(5)} 至 ${s.industry.end.slice(5)}`,
    );
    const colors = await panels
      .nth(i)
      .locator(".mo-rank-value")
      .evaluateAll((cells) =>
        cells.map((cell) => {
          const style = getComputedStyle(cell);
          const direction = cell.dataset.direction;
          return [
            direction,
            style.color,
            style
              .getPropertyValue(
                { up: "--danger", down: "--success", flat: "--muted" }[
                  direction
                ],
              )
              .trim(),
          ];
        }),
      );
    assert.deepEqual(
      colors.map(([direction]) => direction),
      shown.map((row) =>
        row.actual[n] > 0 ? "up" : row.actual[n] < 0 ? "down" : "flat",
      ),
    );
    for (const [, actual, expected] of colors) {
      assert.equal(
        actual,
        await page.evaluate((color) => {
          const span = document.createElement("span");
          span.style.color = color;
          document.body.append(span);
          const result = getComputedStyle(span).color;
          span.remove();
          return result;
        }, expected),
      );
    }
  }
  await page
    .locator(".mo-sector-panels")
    .screenshot({ path: path.join(evidence, "sector-ranking.png") });
  await button(page.locator(".mo-heading"), "完整排名").click();
  await button(dialog, "按 5 日排序").click();
  assert.match(
    await dialog.locator("th[aria-sort=descending]").innerText(),
    /5 日/,
  );
  assert.equal(await dialog.locator("th").count(), 4);
  assert.equal(
    await dialog.locator("tbody tr").count(),
    s.industry.rows.length,
  );
  await button(dialog, "相对沪深 300").click();
  assert.match(await dialog.locator("th").nth(1).innerText(), /百分点/);
  await button(dialog, "行业明细操作").click();
  await page.getByRole("menuitem", { name: "引用到对话" }).click();
  assert.match(await page.locator(".mo-ref").innerText(), /相对沪深 300/);
  await button(page, "移除引用").click();
  assert.deepEqual(
    (await page.locator(".mo h2").allTextContents()).slice(0, 2),
    ["市场概览", poolTitle],
  );
  await checkQuoteGroups(carousel, s);
  assert.equal(await button(page, "全部行情").count(), 0);
  assert.equal(await dialog.count(), 0);
}
async function checkQuoteGroups(carousel, s) {
  const groups = [
    ["沪深北成交", "上证指数", "中证全指", "科创 50"],
    ["创业板指", "恒生指数", "恒生科技", "日经 225"],
    ["韩国 KOSPI", "标普 500", "纳斯达克综合", "费城半导体"],
    ["人民币汇率", "黄金期货", "WTI 原油期货", "10 年期美债"],
  ];
  const fullNames = {
    人民币汇率: "美元兑人民币 23:00 参考价",
    "10 年期美债": "美国 10 年期国债收益率",
  };
  const heights = [];
  for (const [i, names] of groups.entries()) {
    await button(carousel, "第 " + (i + 1) + " 组行情").click();
    heights.push((await carousel.boundingBox()).height);
    assert.deepEqual(
      await carousel.locator(".mo-quote-label > span").allTextContents(),
      names,
    );
    for (const tile of await carousel.locator(".mo-quote").all()) {
      const name = await tile.locator(".mo-quote-label > span").innerText();
      if (
        name === "沪深北成交" ||
        s.quotes.some((q) => q.name === (fullNames[name] ?? name))
      ) {
        assert.ok(
          await tile.locator(".mo-quote-value").evaluate((line) => {
            const price = line.querySelector("strong").getBoundingClientRect();
            const change = line
              .querySelector(".mo-quote-change")
              .getBoundingClientRect();
            return (
              price.left < change.left &&
              Math.abs(price.bottom - change.bottom) < 4
            );
          }),
        );
      } else {
        assert.match(await tile.innerText(), /暂无行情/);
      }
    }
  }
  assert.ok(
    Math.max(...heights) - Math.min(...heights) < 1,
    `轮播高度应保持一致，实际 ${heights}`,
  );
}
async function checkDraft(page, s) {
  await button(page, "国家队观察操作").click();
  await page.getByRole("menuitem", { name: "引用到对话" }).click();
  const input = page.getByRole("textbox", { name: "研究问题" });
  assert.equal(await input.inputValue(), "");
  const text = "请比较上一交易日。";
  await input.fill(text);
  await button(page, "保存研究草稿").click();
  const draft = await page.evaluate(() =>
    JSON.parse(
      localStorage.getItem("dorislab.market-observation.prototype.draft.v1"),
    ),
  );
  assert.equal(draft.question, text);
  assert.equal(draft.reference.sha256, s.digest);
  assert.equal(draft.reference.detail.rows.at(-1)[0], s.flow.at(-1).day);
  assert.equal(draft.reference.detail.rows.length, s.flow.length);
  await page.reload();
  await button(page, "查看研究草稿").click();
  const dialog = page.getByRole("dialog");
  assert((await dialog.innerText()).includes(text));
  await button(dialog, "继续编辑").click();
  assert.equal(await input.inputValue(), text);
}
async function checkTrendLayout(dialog) {
  const plot = dialog.locator(".mo-trend-line");
  await plot.locator("svg text").first().waitFor();
  const toolbar = dialog.locator(".mo-trend-tools");
  const row = await toolbar.boundingBox();
  const selector = await toolbar
    .getByRole("group", { name: "走势区间" })
    .boundingBox();
  const menu = await toolbar
    .getByRole("button", { name: /操作$/ })
    .boundingBox();
  assert.ok(Math.abs(selector.x - row.x) <= 1);
  assert.ok(Math.abs(menu.x + menu.width - row.x - row.width) <= 1);
  const rightMargin = await plot.evaluate((el) => {
    const frame = el.getBoundingClientRect();
    const lines = [...el.querySelectorAll("svg path")]
      .map((p) => p.getBoundingClientRect())
      .filter((box) => box.height <= 1 && box.width > frame.width / 2);
    return frame.right - Math.max(...lines.map((line) => line.right));
  });
  assert.ok(rightMargin >= 0 && rightMargin < 32, "绘图区右缘只留坐标轴边距");
  assert.deepEqual(
    await dialog
      .locator(".mo-trend-tools")
      .getByRole("button")
      .allTextContents(),
    ["5 日", "20 日", ""],
  );
  assert.equal(await dialog.locator("p").count(), 0);
}
async function checkQuoteHover(dialog, quote, fields) {
  const plot = dialog.locator(".mo-trend-line");
  const bounds = await plot.boundingBox();
  await plot.hover({
    position: {
      x: Math.round(bounds.width / 2),
      y: Math.round(bounds.height / 2),
    },
  });
  const panel = plot.locator(".mo-quote-tooltip");
  await panel.waitFor();
  const labels = await panel.locator("dt").allTextContents();
  const point = quote.history.find((p) => p.date === labels[0]);
  assert.ok(point);
  assert.deepEqual(
    labels.slice(1),
    fields.map(([label]) => label),
  );
  const digits = quote.unit === "元/美元" ? 4 : 2;
  assert.deepEqual(await panel.locator("dd").allTextContents(), [
    quote.unit === "点" ? "" : quote.unit,
    ...fields.map(([, key]) =>
      point[key].toLocaleString("zh-CN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
    ),
  ]);
  const edges = await panel.locator("dd").evaluateAll((cells) =>
    cells
      .filter((el) => el.textContent)
      .map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().right;
      }),
  );
  assert.ok(Math.max(...edges) - Math.min(...edges) < 1);
}
const ohlc = [
  ["开盘", "open"],
  ["最高", "high"],
  ["最低", "low"],
  ["收盘", "close"],
];
async function checkQuoteSpacing(row, columns, minimumGap) {
  const items = await row.locator(".mo-quote").evaluateAll((tiles) =>
    tiles.map((tile) => {
      const price = tile.querySelector("strong").getBoundingClientRect();
      const change = tile
        .querySelector(".mo-quote-change")
        .getBoundingClientRect();
      return {
        left: price.left,
        right: change.right,
        top: tile.getBoundingClientRect().top,
      };
    }),
  );
  assert.equal(
    items.filter((item) => item.top === items[0].top).length,
    columns,
  );
  for (let i = 1; i < items.length; i++) {
    if (items[i].top === items[i - 1].top) {
      assert.ok(items[i].left - items[i - 1].right >= minimumGap - 1);
    }
  }
}
async function checkCarousel(browser, file, evidence, s) {
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  page.setDefaultTimeout(6000);
  await page.clock.install({ time: new Date(s.cutoff + "T14:00:00+08:00") });
  await page.goto(pathToFileURL(path.resolve(file)).href);
  const card = page.getByRole("region", { name: "市场概览" });
  const row = card.locator(".mo-quote-row");
  await row.waitFor();
  const heading = await card.locator("h2").boundingBox();
  const first = await row.innerText();
  for (const q of s.quotes.filter((q) => first.includes(q.name))) {
    const tile = button(card, q.name + "走势"),
      stamp = tile.locator("time");
    assert.equal(
      await tile.locator(".mo-quote-value").getAttribute("data-direction"),
      q.change > 0 ? "up" : q.change < 0 ? "down" : "flat",
    );
    assert.ok(
      await tile
        .locator(".mo-quote-change")
        .evaluate(
          (el) =>
            Math.abs(
              el.getBoundingClientRect().right -
                el.parentElement.getBoundingClientRect().right,
            ) <= 1 &&
            parseFloat(getComputedStyle(el).fontSize) >=
              parseFloat(getComputedStyle(el.parentElement).fontSize),
        ),
    );
    assert.equal(await stamp.count(), Number(q.date !== s.cutoff));
    if (q.date !== s.cutoff) {
      assert.equal(await stamp.innerText(), q.date.slice(5));
      const right = (el) => el.getBoundingClientRect().right;
      assert.ok(
        Math.abs(
          (await stamp.evaluate(right)) -
            (await tile.locator(".mo-quote-label").evaluate(right)),
        ) <= 1,
      );
    }
  }
  // Record real browser-created animations after each React page change.
  await row.evaluate((el) => {
    window.quoteTransitions = [];
    new MutationObserver(() => {
      for (const a of el.getAnimations()) {
        window.quoteTransitions.push({
          frames: a.effect.getKeyframes().map((f) => f.opacity),
          duration: a.effect.getTiming().duration,
        });
      }
    }).observe(el, { childList: true, subtree: true, characterData: true });
  });
  await page.clock.fastForward(8500);
  const second = await row.innerText();
  assert.notEqual(first, second);
  assert.ok(
    await page.evaluate(() =>
      window.quoteTransitions.some(
        (a) => a.duration === 240 && a.frames[0] < a.frames[1],
      ),
    ),
  );
  await row.locator(".mo-quote").first().hover();
  await page.clock.fastForward(8500);
  assert.equal(await row.innerText(), second);
  await checkQuoteSpacing(row, 4, 36);
  await card.locator("h2").hover();
  await page.clock.fastForward(8500);
  assert.equal(
    await button(card, "第 3 组行情").getAttribute("aria-current"),
    "page",
  );
  const dot = button(card, "第 2 组行情");
  await page.evaluate(() => {
    window.quoteTransitions = [];
  });
  await dot.click();
  assert.equal(await row.innerText(), second);
  assert.equal(await dot.getAttribute("aria-current"), "page");
  assert.ok(await page.evaluate(() => window.quoteTransitions.length > 0));
  assert.deepEqual(await card.locator("h2").boundingBox(), heading);
  await card.screenshot({ path: path.join(evidence, "quote-spacing.png") });
  await page.clock.fastForward(8500);
  assert.equal(
    await button(card, "第 3 组行情").getAttribute("aria-current"),
    "page",
  );
  await page.clock.fastForward(8500);
  assert.equal(
    await button(card, "第 4 组行情").getAttribute("aria-current"),
    "page",
  );
  await page.clock.fastForward(8500);
  assert.equal(await row.innerText(), first);
  const trigger = button(card, "上证指数走势");
  await trigger.click();
  const trend = page.getByRole("dialog", { name: "上证指数走势" });
  await trend
    .getByRole("img", { name: "上证指数日 K 线", exact: true })
    .waitFor();
  await trend
    .getByRole("img", { name: /日 K 线/ })
    .locator("svg text")
    .first()
    .waitFor();
  assert.equal(
    await button(trend, "20 日").getAttribute("aria-pressed"),
    "true",
  );
  await page.clock.fastForward(18000);
  assert.equal(await page.locator(".mo-quote-row").innerText(), first);
  const shanghai = s.quotes.find((q) => q.name === "上证指数");
  await checkTrendLayout(trend);
  await checkQuoteHover(trend, shanghai, ohlc);
  await page.screenshot({ path: path.join(evidence, "quote-trend.png") });
  await button(trend, "5 日").click();
  await checkTrendLayout(trend);
  await trend.screenshot({
    path: path.join(evidence, "shanghai-five-days.png"),
  });
  await button(trend, "上证指数 · 近 5 日走势操作").click();
  await page.getByRole("menuitem", { name: "查看数据" }).click();
  const data = page.getByRole("dialog", { name: /走势 · 数据/ });
  const dates = await data.locator("tbody tr td:first-child").allTextContents();
  assert.deepEqual(await data.getByRole("columnheader").allTextContents(), [
    "交易日",
    "开盘（点）",
    "最高（点）",
    "最低（点）",
    "收盘（点）",
  ]);
  const bar = s.quotes.find((q) => q.name === "上证指数").history.at(-1);
  assert.deepEqual(
    await data.locator("tbody tr").last().locator("td").allTextContents(),
    [
      bar.date,
      ...[bar.open, bar.high, bar.low, bar.close].map((v) =>
        v.toLocaleString("zh-CN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
      ),
    ],
  );
  assert.deepEqual(
    dates,
    s.quotes
      .find((q) => q.name === "上证指数")
      .history.slice(-5)
      .map((p) => p.date),
  );
  await button(data, "关闭").click();
  await button(trend, "关闭").click();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "上证指数走势",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button(card, "第 4 组行情").click();
  await button(card, "美国 10 年期国债收益率走势").click();
  const yieldChart = page.getByRole("dialog", {
    name: "美国 10 年期国债收益率走势",
  });
  await yieldChart
    .getByRole("img", { name: "美国 10 年期国债收益率走势（%）" })
    .waitFor();
  await checkTrendLayout(yieldChart);
  await checkQuoteHover(
    yieldChart,
    s.quotes.find((q) => q.code === "us10y"),
    [["收益率", "close"]],
  );
  await button(yieldChart, "关闭").click();
  await page.evaluate(() => {
    window.quoteTransitions = [];
  });
  await dot.click();
  assert.equal(await row.innerText(), second);
  assert.equal(await page.evaluate(() => window.quoteTransitions.length), 0);
  await page.clock.fastForward(8500);
  assert.equal(await row.innerText(), second);
  await button(card, "第 3 组行情").click();
  await button(card, "纳斯达克综合走势").click();
  await page.getByRole("img", { name: /纳斯达克综合收盘走势/ }).waitFor();
  await checkTrendLayout(page.getByRole("dialog"));
  await button(page.getByRole("dialog"), "关闭").click();
  await button(card, "第 4 组行情").click();
  const cny = s.quotes.find((q) => q.code === "usd_cny_cfets_2300");
  const fx = button(card, "美元兑人民币 23:00 参考价走势");
  assert.equal(await fx.locator("strong").textContent(), cny.price.toFixed(4));
  await fx.click();
  const fxDialog = page.getByRole("dialog", {
    name: "美元兑人民币 23:00 参考价走势",
  });
  await checkTrendLayout(fxDialog);
  await checkQuoteHover(fxDialog, cny, [["参考价", "close"]]);
  await button(fxDialog, "关闭").click();
  await button(card, "第 4 组行情").click();
  await button(card, "WTI 原油期货走势").click();
  const oil = page.getByRole("dialog", { name: "WTI 原油期货走势" });
  const wti = s.quotes.find((q) => q.code === "wti_oil");
  await checkTrendLayout(oil);
  await checkQuoteHover(oil, wti, ohlc);
  await oil.screenshot({ path: path.join(evidence, "wti-trend.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--ui-font-size", "18px"),
  );
  await button(oil, "5 日").click();
  await checkTrendLayout(oil);
  await checkQuoteHover(oil, wti, ohlc);
  await button(oil, "关闭").click();
  await checkQuoteSpacing(row, 2, 20);
  await checkQuoteGroups(card, s);
  await card.screenshot({
    path: path.join(evidence, "quote-fourth-narrow.png"),
  });
  await page.close();
}
async function checkHost(browser, html) {
  const page = await browser.newPage({ colorScheme: "light" });
  const url = "http://preview.test";
  await page.route(url + "/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<iframe title="内容" style="width:100%;height:90vh;border:0"></iframe>',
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
  await frame.getByRole("heading", { name: poolTitle, exact: true }).waitFor();
  const applyFonts = (ui, content) =>
    page.evaluate(
      ([ui, content]) =>
        document.querySelector("iframe").contentWindow.postMessage(
          {
            protocol: "dorislab.research.v1",
            channel: "preview",
            type: "appearance",
            payload: {
              appearance: {
                theme: "dark",
                reducedMotion: true,
                variables: {
                  "--canvas": "#161719",
                  "--ui-font-size": ui + "px",
                  "--content-font-size": content + "px",
                  "--font-ui": "Arial, sans-serif",
                  "--font-ui-style": "italic",
                  "--font-content": "Georgia, serif",
                  "--font-content-weight": "700",
                },
              },
            },
          },
          location.origin,
        ),
      [ui, content],
    );
  await applyFonts(12, 20);
  await frame.locator("html[data-theme=dark][data-motion=reduce]").waitFor();
  assert.equal(
    await frame
      .locator(".mo-etf")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(22, 23, 25)",
  );
  const face = (locator) =>
    locator.first().evaluate((el) => {
      const style = getComputedStyle(el);
      return [
        style.fontFamily,
        style.fontSize,
        style.fontStyle,
        style.fontWeight,
      ];
    });
  async function assertFonts(ui, content) {
    const uiFace = ["Arial, sans-serif", ui + "px", "italic", "400"];
    const contentFace = ["Georgia, serif", content + "px", "normal", "700"];
    for (const selector of [
      ".mo-etf time",
      ".mo-legend",
      ".mo-flow-chart svg text",
      ".mo-sector-heading span",
    ])
      assert.deepEqual(await face(frame.locator(selector)), uiFace, selector);
    for (const selector of [".mo-quote-change", ".mo-input-row input"])
      assert.deepEqual(
        await face(frame.locator(selector)),
        contentFace,
        selector,
      );
  }
  await assertFonts(12, 20);
  await button(frame, "上证指数走势").click();
  const trend = frame.getByRole("dialog", { name: "上证指数走势" });
  await button(trend, "5 日").click();
  await applyFonts(18, 12);
  await frame.locator('html[style*="--ui-font-size: 18px"]').waitFor();
  await assertFonts(18, 12);
  assert.equal(
    await button(trend, "5 日").getAttribute("aria-pressed"),
    "true",
  );
  assert.deepEqual(await face(trend.locator("svg text")), [
    "Arial, sans-serif",
    "18px",
    "italic",
    "400",
  ]);
  await button(trend, "上证指数 · 近 5 日走势操作").click();
  assert.deepEqual(await face(frame.getByRole("menuitem")), [
    "Arial, sans-serif",
    "18px",
    "italic",
    "400",
  ]);
  await frame.getByRole("menuitem", { name: "查看数据" }).click();
  assert.deepEqual(await face(frame.locator(".data-preview td")), [
    "Georgia, serif",
    "12px",
    "normal",
    "700",
  ]);
  await page.close();
}
async function checkStates(browser, html) {
  const page = await browser.newPage();
  for (const [net, pct, valid, label] of [
    [1e8, 1, 8, "整体净申购"],
    [-1e8, -1, 8, "整体净赎回"],
    [0, 0, 8, "整体净申赎持平"],
    [null, null, 7, "当日数据待齐"],
  ]) {
    const changed = html.replace(
      /(<script id="snapshot" type="application\/json">)([\s\S]*?)(<\/script>)/,
      (_, open, json, close) => {
        const data = JSON.parse(json);
        Object.assign(data.flow.at(-1), { net, pct, valid });
        data.quotes.find((q) => q.code === "000001.SH").change = pct ?? 0;
        return open + JSON.stringify(data) + close;
      },
    );
    await page.goto("about:blank");
    await page.setContent(changed);
    await page.locator(".mo-direction").waitFor();
    assert.equal(await page.locator(".mo-direction").innerText(), label);
    const delta = button(page, "上证指数走势").locator(".mo-quote-change");
    for (const theme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: theme });
      await page.locator("html[data-theme=" + theme + "]").waitFor();
      const readout = page.locator(".mo-readout");
      const expected = await delta.evaluate((el) => getComputedStyle(el).color);
      for (const key of [".mo-direction", ".mo-number"]) {
        assert.equal(
          await readout
            .locator(key)
            .evaluate((el) => getComputedStyle(el).color),
          expected,
        );
      }
    }
    assert.ok(
      await delta.evaluate(
        (el, token) => {
          const probe = document.createElement("span");
          probe.style.color = "var(" + token + ")";
          el.append(probe);
          const color = getComputedStyle(probe).color;
          probe.remove();
          return (
            getComputedStyle(el).color === color &&
            getComputedStyle(el.previousElementSibling).color === color
          );
        },
        pct > 0 ? "--danger" : pct < 0 ? "--success" : "--muted",
      ),
    );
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
    await page.getByRole("heading", { name: poolTitle, exact: true }).waitFor();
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
    await checkMarkets(page, s, evidence);
    await checkDraft(page, s);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.locator(".mo-number").waitFor();
    const periods = page.getByRole("group", { name: "行业比较区间" });
    await button(periods, "20 日").click();
    assert.equal(await page.locator(".mo-sector-panel:visible").count(), 1);
    assert.equal(
      await page.locator(".mo-sector-panel:visible").getAttribute("aria-label"),
      "20 日行业排名",
    );
    assert.equal(
      await page.locator(".mo-sector-panel:visible .mo-rank-value").count(),
      9,
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: path.join(evidence, "narrow.png") });
    const carousel = page.getByRole("region", { name: "市场概览" });
    await button(carousel, "第 1 组行情").click();
    await button(carousel, "沪深北成交明细").click();
    const turnover = page.getByRole("dialog", { name: "沪深北成交明细" });
    await turnover
      .locator(".mo-turnover-chart svg text")
      .filter({ hasText: /^京市$/ })
      .waitFor();
    assert.ok(
      await turnover.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await turnover.screenshot({
      path: path.join(evidence, "turnover-narrow.png"),
    });
    await button(turnover, "关闭").click();
    await button(page, "查看明细").click();
    assert(
      await page
        .getByRole("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.getByRole("tab", { name: "持仓披露" }).click();
    const holdings = page.getByRole("tabpanel", { name: "持仓披露" });
    assert.ok(
      await holdings
        .locator(".data-block")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.screenshot({ path: path.join(evidence, "holdings-narrow.png") });
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
    const html = await fs.readFile(file, "utf8");
    await checkCarousel(browser, file, evidence, s);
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
