/* Exercise the standalone preview without connecting to market services or an Agent. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createRequire } = require('node:module');
const { chromium } = createRequire(path.join(__dirname, '../../frontend/package.json'))(
  'playwright',
);

async function main() {
  const [filename, evidence] = process.argv.slice(2);
  if (!filename || !evidence) throw new Error('Usage: node verify.cjs <index.html> <evidence-dir>');
  await fs.mkdir(evidence, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN' });
    const errors = [],
      network = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('request', (req) => {
      if (/^https?:/.test(req.url())) network.push(req.url());
    });
    await page.goto(pathToFileURL(path.resolve(filename)).href);
    await page.getByRole('heading', { name: '市场观察', exact: true }).waitFor();
    const data = await page.locator('#snapshot').evaluate((el) => JSON.parse(el.textContent));
    const defaultFund = await page.locator('#fund').inputValue();
    if (
      data.digest === '7068c01fcb7a24c8c9bc309f415758457f00bed0bf4995d0b221473d35e14d5d' &&
      data.cutoff === '2026-11-20'
    ) {
      assert.equal(await page.locator('#fund option').count(), 8);
      assert.equal(data.funds['510230.SH'].at(-1).holders.length, 1);
      assert.equal(data.funds['510500.SH'].at(-1).holders.length, 3);
      assert.equal(data.equity.pairs, 53);
      assert.equal(data.industry.rows.length, 31);
      assert.equal(data.quotes.length, 8);
    }
    const fund = data.funds[defaultFund].at(-1);
    assert((await page.locator('#lead').innerText()).includes(fund.ratio.toFixed(2) + '%'));
    assert.equal(
      await page.locator('#vol-num').innerText(),
      data.volume
        .at(-1)
        .amount.reduce((a, b) => a + b)
        .toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '亿元',
    );
    assert.equal(await page.locator('.vol-bar').count(), 21);
    await page.screenshot({ path: path.join(evidence, 'market-observation-desktop.png') });
    await page.locator('#ask-fund').click();
    const question = await page.locator('#question').inputValue();
    const altFund = Object.keys(data.funds).find((k) => k !== defaultFund);
    await page.locator('#fund').selectOption(altFund);
    assert((await page.locator('#context').innerText()).includes(fund.period));
    await page.locator('.disclose summary').click();
    assert(
      (await page.locator('#fund-details').innerText()).includes(data.funds[altFund].at(-1).ann),
    );
    await page.locator('#question').fill(question + ' 请比较这三期报告。');
    await page.getByRole('button', { name: '存为研究草稿' }).click();
    assert((await page.locator('dialog').innerText()).includes('请比较这三期报告。'));
    assert((await page.locator('dialog pre').textContent()).includes(defaultFund));
    await page.keyboard.press('Escape');
    await page.reload();
    await page.locator('#open-draft').click();
    assert((await page.locator('dialog').innerText()).includes('请比较这三期报告。'));
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '成交量', exact: true }).click();
    assert((await page.locator('#vol-num').innerText()).includes('万手'));
    await page.getByRole('button', { name: '5 日', exact: true }).click();
    await page.locator('#all-sectors').click();
    assert.equal(await page.locator('.rank-row').count(), data.industry.rows.length);
    await page.locator('#ask-sector').click();
    assert((await page.locator('#context').innerText()).includes('5 个交易日'));
    await page.getByRole('button', { name: '移除数据引用' }).click();
    assert.equal(await page.locator('#context').isVisible(), false);
    if (data.equity.pairs) {
      await page.locator('#equity-details').click();
      assert((await page.locator('dialog').innerText()).includes(data.equity.stocks + ' 只股票'));
      await page.getByRole('button', { name: /哪些股票在两期报告/ }).click();
      assert((await page.locator('#context').innerText()).includes('A 股国家队持股披露'));
    }
    await page.locator('#sources').click();
    assert((await page.locator('dialog').innerText()).includes(data.digest));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.quote').count(), data.quotes.length);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.evaluate(() => window.scrollTo(0, 0));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.screenshot({ path: path.join(evidence, 'market-observation-mobile.png') });
    await page.locator('#ask-fund').click();
    assert.equal(await page.locator('#question').inputValue(), question);
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
    console.log(
      'Desktop + mobile preview passed: pinned data, controls, frozen references, offline draft, no network requests.',
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
