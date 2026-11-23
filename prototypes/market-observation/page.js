'use strict';
const data = JSON.parse(document.getElementById('snapshot').textContent);
const $ = (id) => document.getElementById(id);
const create = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const set = (id, value) => {
  $(id).textContent = value;
};
const fmt = (n, digits = 2) =>
  Number(n).toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const signed = (n, digits = 2) => (n > 0 ? '+' : '') + fmt(n, digits);
const total = (ns) => ns.reduce((a, b) => a + b, 0);
const dateLabel = (d) => d.slice(5).replace('-', '/');
const pct = (v) => fmt(v) + '%';
const periods = (s) =>
  s.slice(0, 4) +
  (s.endsWith('12-31') ? ' 年报' : s.endsWith('06-30') ? ' 中报' : ' · ' + dateLabel(s));
const names = {
  '159915.SZ': '创业板 ETF',
  '159919.SZ': '嘉实沪深 300 ETF',
  '510050.SH': '上证 50 ETF',
  '510230.SH': '金融 ETF',
  '510300.SH': '华泰柏瑞沪深 300 ETF',
  '510500.SH': '中证 500 ETF',
  '512100.SH': '中证 1000 ETF',
  '588080.SH': '易方达科创板 50 ETF',
};
const markets = ['沪市', '深市', '京市'];
const colors = ['var(--market1)', 'var(--market2)', 'var(--market3)'];
const holdingsId = 'curated/state_team/etf_disclosed_holding_snapshot';
const barsId = 'raw/market/bars_1d_equity';
const swId = 'raw/market/sw_index_daily';
const idxId = 'raw/market/index_daily';
const key = 'dorislab.market-observation.prototype.draft.v1';
let reference = null;
let latestDraft = null;
let storageAvailable = true;
try {
  latestDraft = JSON.parse(localStorage.getItem(key));
} catch {
  storageAvailable = false;
}
let metric = 'amount',
  windowSize = 20,
  expanded = false;
const refs = {};
function segments(id, options, current, callback) {
  const group = $(id);
  group.replaceChildren(
    ...options.map(([value, label]) => {
      const button = create('button', label);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(value === current));
      button.onclick = () => {
        callback(value);
        group.querySelector('[aria-pressed="true"]').focus();
      };
      return button;
    }),
  );
}
function makeRef(title, detail, ids) {
  return {
    title,
    detail,
    edition: data.edition,
    sha256: data.digest,
    manifests: Object.fromEntries(ids.map((id) => [id, data.manifests[id]])),
  };
}
function choose(question, ref) {
  reference = structuredClone(ref);
  $('question').value = question;
  const clear = create('button', '×');
  clear.type = 'button';
  clear.setAttribute('aria-label', '移除数据引用');
  clear.onclick = () => {
    reference = null;
    $('context').hidden = true;
    $('question').focus();
  };
  $('context').replaceChildren(document.createTextNode('引用 · ' + ref.title + ' '), clear);
  $('context').hidden = false;
  $('question').focus({ preventScroll: true });
}
function trigger(id, question, ref) {
  const arrow = create('b', '↗');
  arrow.setAttribute('aria-hidden', 'true');
  $(id).replaceChildren(document.createTextNode(question + ' '), arrow);
  $(id).onclick = () => choose(question, ref);
}
function renderFund() {
  const code = $('fund').value,
    fund = names[code] || code,
    rows = data.funds[code];
  const last = rows.at(-1),
    prev = rows.at(-2);
  const delta = last.ratio - prev.ratio,
    shareDelta = last.shares - prev.shares;
  const same = last.holders.map((h) => h.id).join() === prev.holders.map((h) => h.id).join();
  const subject =
    last.holders.length === 1
      ? '中央汇金投资'
      : last.holders.length === 2
        ? '两家汇金主体'
        : '汇金及具名资管计划';
  const combined = last.holders.length === 1 ? '持有' : '合计持有';
  set('fund-chart-title', subject + '的持有比例');
  set('report-label', periods(last.period) + '  ·  公告于 ' + last.ann);
  const trend = !same ? '为 ' : delta > 0 ? '升至 ' : delta < 0 ? '降至 ' : '维持在 ';
  set(
    'lead',
    fund +
      '，' +
      (last.holders.length === 1 ? subject : '汇金') +
      combined +
      '比例' +
      trend +
      pct(last.ratio),
  );
  const movement = !same
    ? '两期的具名主体不同。'
    : shareDelta === 0
      ? '与上期相同。'
      : '较上期' +
        (shareDelta > 0 ? '增加 ' : '减少 ') +
        fmt(Math.abs(shareDelta) / 1e8) +
        ' 亿份。';
  set(
    'lead-detail',
    '上期占比 ' +
      pct(prev.ratio) +
      '。' +
      subject +
      combined +
      ' ' +
      fmt(last.shares / 1e8) +
      ' 亿份，' +
      movement,
  );
  const chart = create('div', null, 'fund-rows');
  for (const row of rows) {
    const line = create('div', null, 'fund-row'),
      track = create('div', null, 'fund-track'),
      fill = create('div', null, 'fund-fill');
    fill.style.width = row.ratio + '%';
    track.append(fill);
    line.append(create('time', periods(row.period)), track, create('strong', pct(row.ratio)));
    chart.append(line);
  }
  $('fund-chart').replaceChildren(chart);
  const table = create('table'),
    head = table.createTHead().insertRow();
  for (const label of ['报告期', '披露主体', '持有份额（亿份）', '占比', '公告日'])
    head.append(create('th', label));
  const body = table.createTBody();
  for (const r of rows)
    for (const h of r.holders) {
      const tr = body.insertRow();
      for (const value of [r.period, h.name, fmt(h.shares / 1e8), pct(h.ratio), h.ann])
        tr.append(create('td', value));
    }
  $('fund-details').replaceChildren(
    table,
    create(
      'p',
      '按同一基金报告中具名的汇金主体及资管计划，分别加总持有份额与占比。各期披露名单见表。未披露期间的持仓变化未知。',
    ),
  );
  refs.fund = makeRef(
    fund + ' · ' + last.period,
    {
      基金代码: code,
      口径: '同一基金前十大持有人中具名汇金主体及资管计划',
      单位: '份、占基金总份额百分比',
      披露记录: rows,
    },
    [holdingsId],
  );
  const q = !same
    ? '两期具名披露的主体有哪些变化？'
    : shareDelta === 0 && Math.abs(delta) > 0.01
      ? '持有份额没变，占比为什么变了？'
      : '持有份额和占比的变化一致吗？';
  trigger('ask-fund', q, refs.fund);
}
function renderVolume() {
  segments(
    'units',
    [
      ['amount', '成交额'],
      ['volume', '成交量'],
    ],
    metric,
    (n) => {
      metric = n;
      renderVolume();
    },
  );
  const rows = data.volume,
    last = rows.at(-1),
    units = metric === 'amount' ? '亿元' : '万手';
  const sums = rows.map((r) => total(r[metric])),
    latest = sums.at(-1),
    average = total(sums.slice(-6, -1)) / 5;
  const change = 100 * (latest / average - 1),
    ceiling = Math.max(...sums);
  set('vol-date', last.day + ' · 沪深京 A 股股票样本');
  $('vol-num').replaceChildren(document.createTextNode(fmt(latest)), create('small', units));
  set('vol-compare', '较此前 5 个交易日均值 ' + signed(change, 1) + '%');
  const chart = create('div', null, 'vol-bars');
  rows.forEach((r, i) => {
    const bar = create('div', null, 'vol-bar');
    bar.style.height = (100 * sums[i]) / ceiling + '%';
    bar.title =
      r.day +
      ' · ' +
      fmt(sums[i]) +
      ' ' +
      units +
      '\n' +
      markets.map((m, j) => m + ' ' + fmt(r[metric][j])).join(' / ');
    r[metric].forEach((v, j) => {
      const block = create('span');
      block.style.height = (100 * v) / sums[i] + '%';
      block.style.background = colors[j];
      bar.append(block);
    });
    chart.append(bar);
  });
  $('volume-chart').replaceChildren(chart);
  $('volume-chart').setAttribute(
    'aria-label',
    '最近 ' +
      rows.length +
      ' 个交易日分市场' +
      (metric === 'amount' ? '成交额' : '成交量') +
      '，末日 ' +
      fmt(latest) +
      units,
  );
  $('vol-axis').replaceChildren(
    create('span', dateLabel(rows[0].day)),
    create('span', dateLabel(last.day)),
  );
  $('vol-parts').replaceChildren(
    ...markets.map((m, i) => {
      const s = create('span'),
        dot = create('i');
      dot.style.background = colors[i];
      s.append(dot, document.createTextNode(m + ' ' + fmt(last[metric][i], 0)));
      return s;
    }),
  );
  refs.vol = makeRef(
    '三市' + (metric === 'amount' ? '成交额' : '成交量') + ' · ' + last.day,
    {
      单位: units,
      样本数: last.n,
      市场顺序: markets,
      当日: last[metric],
      比较期: rows.slice(-6, -1).map((r) => ({ 日期: r.day, 各市: r[metric] })),
      五日合计均值: average,
    },
    [barsId, 'raw/reference/trade_calendar'],
  );
  $('ask-vol').onclick = () => choose('哪一市对这次成交变化贡献最大？', refs.vol);
}
function renderSectors() {
  segments(
    'windows',
    [
      [1, '1 日'],
      [5, '5 日'],
      [20, '20 日'],
    ],
    windowSize,
    (n) => {
      windowSize = n;
      renderSectors();
    },
  );
  const scope = data.industry,
    rows = [...scope.rows].sort((a, b) => b.excess[windowSize] - a.excess[windowSize]);
  const peak = Math.max(0.001, ...rows.map((r) => Math.abs(r.excess[windowSize]))),
    best = rows[0];
  set('sector-date', scope.start[windowSize] + ' 至 ' + scope.end + ' · 申万一级');
  set(
    'sector-lead',
    best.excess[windowSize] === 0
      ? best.name + '与沪深 300 持平'
      : best.name +
          (best.excess[windowSize] > 0 ? '跑赢' : '跑输') +
          '沪深 300 指数 ' +
          fmt(Math.abs(best.excess[windowSize]), 1) +
          ' 个百分点',
  );
  const selection = expanded || rows.length <= 5 ? rows : [...rows.slice(0, 3), ...rows.slice(-2)];
  $('rank').replaceChildren(
    ...selection.map((r) => {
      const rel = r.excess[windowSize],
        line = create('div', null, 'rank-row'),
        track = create('div', null, 'rank-track'),
        bar = create('i');
      bar.style.width = String((50 * Math.abs(rel)) / peak) + '%';
      bar.style[rel >= 0 ? 'left' : 'right'] = '50%';
      bar.style.background = rel >= 0 ? '#c88473' : '#73a18e';
      track.append(bar);
      line.append(
        create('span', r.name),
        track,
        create('b', signed(rel, 1), rel >= 0 ? 'pos' : 'neg'),
      );
      return line;
    }),
  );
  set('all-sectors', expanded ? '收起行业 ↑' : '查看全部 ' + rows.length + ' 个行业 ↓');
  $('all-sectors').setAttribute('aria-expanded', String(expanded));
  const question = best.name + '与大盘的差距是在哪几天拉开的？';
  refs.sector = makeRef(
    best.name + ' · ' + windowSize + ' 个交易日',
    {
      行业代码: best.code,
      口径: '申万2021一级行业指数',
      基准: '沪深300（000300.SH）',
      起点: scope.start[windowSize],
      终点: scope.end,
      单位: '百分点',
      相对涨跌: best.excess[windowSize],
      可比行业数: rows.length,
    },
    [swId, idxId, 'raw/reference/trade_calendar'],
  );
  trigger('ask-sector', question, refs.sector);
}
function renderQuotes() {
  $('quotes').replaceChildren(
    ...data.quotes.map((q) => {
      const el = create('div', null, 'quote'),
        name = create('div', null, 'quote-name');
      name.append(create('span', q.name), create('time', dateLabel(q.date)));
      const price = create('div');
      price.append(
        create('strong', fmt(q.price) + (q.unit === '%' ? '%' : '')),
        create('span', signed(q.change) + q.deltaUnit, q.change >= 0 ? 'delta pos' : 'delta neg'),
      );
      el.append(
        name,
        price,
        create('small', q.unit === '%' ? '收益率 · 较上次收盘' : q.unit + ' · 较上次收盘'),
      );
      el.title = q.date + ' 收盘，对比 ' + q.base;
      return el;
    }),
  );
}
function dialog(title, ...children) {
  set('dialog-title', title);
  $('dialog-body').replaceChildren(...children);
  if (!$('dialog').open) $('dialog').showModal();
}
function draftText(draft) {
  const ref = draft.reference;
  const lines = [
    draft.question,
    '',
    '引用 · ' + ref.title,
    JSON.stringify(ref.detail, null, 2),
    'Basic 第 ' + ref.edition + ' 号发行 · ' + ref.sha256,
    JSON.stringify(ref.manifests, null, 2),
  ];
  return lines.join('\n');
}
function showDraft() {
  if (!latestDraft) {
    dialog('研究草稿', create('p', '选择一条观察下的问题，或在提问栏输入你想研究的内容。'));
    return;
  }
  const draft = latestDraft,
    evidence = create('details'),
    summary = create('summary', '查看引用数据'),
    copy = create('button', '复制问题和引用', 'dialog-action');
  evidence.append(summary, create('pre', draftText(draft).split('\n').slice(2).join('\n')));
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(draftText(draft));
      copy.textContent = '已复制';
    } catch {
      const text = create('textarea');
      text.value = draftText(draft);
      text.setAttribute('aria-label', '可复制草稿');
      $('dialog-body').append(text);
      text.select();
    }
  };
  const edit = create('button', '继续编辑', 'dialog-action');
  edit.onclick = () => {
    $('dialog').close();
    choose(draft.question, draft.reference);
  };
  dialog(
    '研究草稿',
    create('p', draft.question, 'draft-text'),
    create('p', '引用 · ' + draft.reference.title),
    evidence,
    copy,
    edit,
    create(
      'small',
      storageAvailable
        ? '已保存在此浏览器，可复制到 Dorislab 新对话。'
        : '当前仅保存在此窗口，可复制到 Dorislab 新对话。',
    ),
  );
}
$('question-form').onsubmit = (e) => {
  e.preventDefault();
  const question = $('question').value.trim();
  if (!question) {
    $('question').focus();
    return;
  }
  latestDraft = {
    question,
    reference:
      reference ||
      makeRef(
        '市场观察 · ' + data.cutoff,
        { 观察截止日: data.cutoff },
        Object.keys(data.manifests),
      ),
  };
  try {
    localStorage.setItem(key, JSON.stringify(latestDraft));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
  showDraft();
};
$('fund').replaceChildren(
  ...Object.entries(data.funds)
    .filter(([, r]) => r.length >= 2)
    .map(([k]) => new Option((names[k] || k) + ' · ' + k.split('.')[0], k)),
);
$('fund').onchange = renderFund;
$('all-sectors').onclick = () => {
  expanded = !expanded;
  renderSectors();
};
$('open-draft').onclick = showDraft;
$('close-dialog').onclick = () => $('dialog').close();
$('sources').onclick = () => {
  const list = create('ul');
  Object.keys(data.manifests).forEach((id) => list.append(create('li', id)));
  dialog(
    '数据来源',
    create('p', 'Basic 第 ' + data.edition + ' 号发行 · 盘后快照'),
    create('p', '截至 ' + data.cutoff + ' 可用的收盘与已公告披露。各卡片标明各自的数据日。'),
    create('code', data.digest),
    list,
  );
};
set(
  'issue-date',
  new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
    timeZone: 'UTC',
  }).format(new Date(data.cutoff + 'T12:00:00Z')) + ' · 盘后',
);
function renderEquity() {
  const equity = data.equity;
  if (!equity.pairs) return;
  $('equity-details').hidden = false;
  $('equity-details').onclick = () => {
    const ask = create('button', '哪些股票在两期报告里都能找到同一主体？ ↗', 'dialog-action');
    const ref = makeRef(
      'A 股国家队持股披露 · ' + equity.end,
      {
        前期: equity.start,
        本期: equity.end,
        本期最晚公告日: equity.ann,
        涉及股票数: equity.stocks,
        主体数: equity.entities,
        可比记录: equity.pairs,
        持股数相同: equity.flat,
        单位: '股',
      },
      ['curated/state_team/equity_disclosed_holding_snapshot'],
    );
    ask.onclick = () => {
      $('dialog').close();
      choose('哪些股票在两期报告里都能找到同一主体？', ref);
    };
    dialog(
      'A 股股东披露',
      create('p', equity.start + ' 至 ' + equity.end + ' · 最近公告 ' + equity.ann),
      create('h3', equity.stocks + ' 只股票有可比的国家队持股披露'),
      create(
        'p',
        '逐笔匹配股票、主体、披露名称和股东口径后，共有 ' +
          equity.pairs +
          ' 对记录，其中 ' +
          equity.flat +
          ' 对的期末持股数相同。',
      ),
      create(
        'p',
        '依据数据源整理的前十大股东披露，仅统计两期均能具名匹配的持仓。两次披露之间的交易及未上榜持仓均不可见。',
      ),
      ask,
    );
  };
}
const todayTotal = total(data.volume.at(-1).amount);
const previousAvg = total(data.volume.slice(-6, -1).map((r) => total(r.amount))) / 5;
set(
  'daily-line',
  '三市股票成交 ' +
    fmt(todayTotal / 10000) +
    ' 万亿元，较此前五日均值' +
    (todayTotal >= previousAvg ? '高 ' : '低 ') +
    fmt(Math.abs(100 * (todayTotal / previousAvg - 1)), 1) +
    '%。',
);
renderFund();
renderVolume();
renderSectors();
renderQuotes();
renderEquity();
