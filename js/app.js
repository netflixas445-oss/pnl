/* Ma3 — บันทึกกำไรขาดทุน (P/L Journal) v2 */
(() => {
  'use strict';

  // =====================================================================
  //  helpers & constants
  // =====================================================================
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => dstr(new Date());
  const monthKey = d => dstr(d).slice(0, 7);
  const sum = a => a.reduce((x, y) => x + y, 0);
  const DAY_MS = 864e5;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const TH_MF = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const TH_WD = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  const WD_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const WD_NAME = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'];
  const dow = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
  const fmtDate = s => { const [y, m, d] = s.split('-').map(Number); return `${TH_WD[new Date(y, m - 1, d).getDay()]} ${d} ${TH_M[m - 1]} ${String(y + 543).slice(2)}`; };
  const fmtShort = s => `${+s.slice(8)} ${TH_M[+s.slice(5, 7) - 1]}`;
  const fmtTs = ts => { const d = new Date(ts); return `${d.getDate()} ${TH_M[d.getMonth()]} ${d.getFullYear() + 543}`; };
  const monthTitle = k => { const [y, m] = k.split('-').map(Number); return `${TH_MF[m - 1]} ${y + 543}`; };
  const shiftMonth = (k, n) => { const [y, m] = k.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 1)); };
  const round2 = n => { const r = Math.round(n * 100) / 100; return Object.is(r, -0) ? 0 : r; };
  const SYM = { USD: '$', THB: '฿' };
  const fmtMoney = (n, cur = P.cur, sign = false) => {
    n = round2(n);
    const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (n < 0 ? '-' : sign && n > 0 ? '+' : '') + SYM[cur] + s;
  };
  const fmtNum = (n, d = 5) => (n == null ? '-' : (+n).toLocaleString('en-US', { maximumFractionDigits: d }));
  const fmtR = r => (r == null ? '-' : (r > 0 ? '+' : '') + r.toFixed(2) + 'R');
  const fmtPct = n => n.toFixed(1) + '%';
  const compact = n => {
    const a = Math.abs(n), s = n < 0 ? '-' : '+';
    if (a < 0.05) return '0';
    if (a >= 1e6) return s + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + (a / 1e3).toFixed(1) + 'k';
    return s + (a >= 100 ? Math.round(a) : a.toFixed(a % 1 ? 1 : 0));
  };
  const cls = n => { n = round2(n); return n > 0 ? 'pos' : n < 0 ? 'neg' : ''; };
  const safeUrl = u => { try { const x = new URL(String(u || '').trim()); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
  const errMsg = e => (e && (e.message || e.code)) || String(e);
  const matchQ = (text, q) => text.toLowerCase().includes(q.toLowerCase());

  const MOODS = [['calm', '😌 ใจเย็น'], ['confident', '💪 มั่นใจ'], ['greedy', '🤑 โลภ'], ['fear', '😨 กลัว'],
    ['fomo', '🏃 FOMO'], ['revenge', '😤 เอาคืน'], ['tired', '😴 เหนื่อย'], ['bored', '😐 เบื่อ']];
  const MOOD_LABEL = Object.fromEntries(MOODS);
  const RESULTS = [['tp', 'ชน TP'], ['sl', 'ชน SL'], ['be', 'เสมอทุน'], ['manual', 'ปิดเอง']];
  const RESULT_LABEL = Object.fromEntries(RESULTS);
  const DEFAULT_SETUPS = ['OB', 'FVG', 'BOS/CHoCH', 'Liquidity Sweep', 'Breakout', 'Trend'];
  const DEFAULT_SYMBOLS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD'];

  // =====================================================================
  //  ตรวจ/ทำความสะอาดข้อมูล (กันข้อมูลเสียทำให้แอปพัง)
  // =====================================================================
  const isId = v => typeof v === 'string' && v.length > 0 && v.length < 200;
  const cur2 = v => (v === 'THB' ? 'THB' : 'USD');
  const posNum = v => (v !== null && v !== '' && Number.isFinite(+v) && +v > 0 ? +v : null);
  const optNum = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v);
  const ids = a => (Array.isArray(a) ? a.filter(isId) : []);

  function cleanPnl(r) {
    if (!r || !isId(r.id) || !DATE_RE.test(r.date) || !Number.isFinite(+r.amount)) return null;
    const disc = Number.isInteger(r.discipline) && r.discipline >= 1 && r.discipline <= 5 ? r.discipline : 0;
    return {
      id: r.id, accountId: isId(r.accountId) ? r.accountId : 'main', date: r.date, currency: cur2(r.currency),
      amount: +r.amount, rate: posNum(r.rate), trades: Number.isInteger(r.trades) && r.trades >= 0 ? r.trades : null,
      note: String(r.note || ''), link: safeUrl(r.link), imageIds: ids(r.imageIds),
      discipline: disc, moods: Array.isArray(r.moods) ? r.moods.filter(m => MOOD_LABEL[m]) : [],
      createdAt: +r.createdAt || 0, updatedAt: +r.updatedAt || 0,
    };
  }
  function cleanCash(r) {
    if (!r || !isId(r.id) || !DATE_RE.test(r.date) || !(+r.amount > 0) || !['deposit', 'withdraw'].includes(r.type)) return null;
    return {
      id: r.id, accountId: isId(r.accountId) ? r.accountId : 'main', date: r.date, type: r.type, currency: cur2(r.currency),
      amount: +r.amount, rate: posNum(r.rate), note: String(r.note || ''), createdAt: +r.createdAt || 0, updatedAt: +r.updatedAt || 0,
    };
  }
  function cleanTrade(r) {
    if (!r || !isId(r.id) || !DATE_RE.test(r.date)) return null;
    const symbol = String(r.symbol || '').toUpperCase().replace(/[^A-Z0-9._/!-]/g, '').slice(0, 20);
    if (!symbol) return null;
    return {
      id: r.id, accountId: isId(r.accountId) ? r.accountId : 'main', date: r.date, symbol, side: r.side === 'sell' ? 'sell' : 'buy',
      setups: Array.isArray(r.setups) ? [...new Set(r.setups.map(s => String(s).trim().slice(0, 40)).filter(Boolean))].slice(0, 10) : [],
      entry: optNum(r.entry), sl: optNum(r.sl), tp: optNum(r.tp), exit: optNum(r.exit), lot: optNum(r.lot),
      result: RESULT_LABEL[r.result] ? r.result : null,
      pnl: optNum(r.pnl), currency: cur2(r.currency), rate: posNum(r.rate),
      note: String(r.note || ''), link: safeUrl(r.link), imageIds: ids(r.imageIds),
      createdAt: +r.createdAt || 0, updatedAt: +r.updatedAt || 0,
    };
  }
  function cleanAcc(r) {
    if (!r || !isId(r.id)) return null;
    return { id: r.id, name: String(r.name || 'บัญชี').slice(0, 60), broker: String(r.broker || '').slice(0, 60), createdAt: +r.createdAt || 0 };
  }
  function cleanImg(r) {
    if (!r || !isId(r.id) || typeof r.data !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(r.data)) return null;
    return { id: r.id, pnlId: String(r.pnlId || ''), data: r.data, createdAt: +r.createdAt || 0 };
  }
  const CLEAN = { pnl: cleanPnl, cash: cleanCash, trades: cleanTrade, accounts: cleanAcc, images: cleanImg };

  // =====================================================================
  //  state
  // =====================================================================
  let store;
  // ข้อมูลที่ซิงก์ทุกเครื่อง
  const S = {
    accounts: [], pnl: [], cash: [], trades: [],
    settings: {
      rate: 36, setups: DEFAULT_SETUPS.slice(),
      lossLimit: { value: 0, unit: 'THB' }, target: { value: 0, cur: 'THB' },
      lastBackup: 0, backupSnooze: 0,
    },
  };
  // ค่าที่แยกตามเครื่อง (สกุลเงินที่แสดง, บัญชีที่เลือก, ค่าล่าสุดในฟอร์ม)
  const PREF_KEY = 'ma3-prefs';
  const hadPrefs = (() => { try { return !!localStorage.getItem(PREF_KEY); } catch { return false; } })();
  const P = { cur: 'THB', account: 'all', lastCur: 'USD', lastCashCur: 'THB', lastTradeCur: 'USD' };
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY)) || {};
    for (const k of ['cur', 'lastCur', 'lastCashCur', 'lastTradeCur']) if (p[k] === 'USD' || p[k] === 'THB') P[k] = p[k];
    if (isId(p.account)) P.account = p.account;
  } catch { /* ignore */ }
  const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(P)); } catch { /* ignore */ } };

  let tab = 'dashboard';
  let calMonth = monthKey(new Date());
  let listMonth = monthKey(new Date());
  let tradeMonth = monthKey(new Date());
  let tradeScope = 'month', tradeSetup = '', tradeSym = '', tradeQuery = '', pnlQuery = '';
  let charts = [];
  let formImgs = [], removedImgs = [], formToken = 0;
  let busy = false;
  let unsubs = [];
  let summary = null; // { blob, url, name }

  // =====================================================================
  //  domain calculations
  // =====================================================================
  const inAcc = r => P.account === 'all' || r.accountId === P.account;
  const conv = (amount, currency, rate, to = P.cur) => {
    if (currency === to) return amount;
    const r = rate || S.settings.rate;
    return to === 'THB' ? amount * r : amount / r;
  };
  const val = (r, to = P.cur) => conv(r.amount, r.currency, r.rate, to);
  const cashVal = (r, to = P.cur) => (r.type === 'deposit' ? 1 : -1) * val(r, to);
  const tradeVal = (t, to = P.cur) => (t.pnl == null ? 0 : conv(t.pnl, t.currency, t.rate, to));
  const accName = id => (S.accounts.find(a => a.id === id) || {}).name || '-';
  const defaultAcc = () => (P.account !== 'all' && S.accounts.some(a => a.id === P.account) ? P.account : S.accounts[0].id);
  const upsert = (arr, rec) => { const i = arr.findIndex(x => x.id === rec.id); i >= 0 ? (arr[i] = rec) : arr.push(rec); };
  const saveSettings = () => store.put('meta', { id: 'settings', ...S.settings }).catch(e => console.warn('save settings', e));
  const byCreated = (a, b) => (a.createdAt || 0) - (b.createdAt || 0);

  function tradeR(t) {
    if (t.entry == null || t.sl == null) return null;
    const risk = Math.abs(t.entry - t.sl);
    if (!(risk > 0)) return null;
    let exit = t.exit;
    if (exit == null) {
      if (t.result === 'tp' && t.tp != null) exit = t.tp;
      else if (t.result === 'sl') exit = t.sl;
      else if (t.result === 'be') exit = t.entry;
      else return null;
    }
    return (t.side === 'buy' ? exit - t.entry : t.entry - exit) / risk;
  }
  function plannedRR(t) {
    if (t.entry == null || t.sl == null || t.tp == null) return null;
    const risk = Math.abs(t.entry - t.sl);
    return risk > 0 ? Math.abs(t.tp - t.entry) / risk : null;
  }
  // 1 = ชนะ, -1 = แพ้, 0 = เสมอ, null = ไม่ทราบ
  function tradeOutcome(t) {
    if (t.pnl != null) return t.pnl > 0 ? 1 : t.pnl < 0 ? -1 : 0;
    const r = tradeR(t);
    if (r != null) return r > 1e-6 ? 1 : r < -1e-6 ? -1 : 0;
    return t.result === 'tp' ? 1 : t.result === 'sl' ? -1 : t.result === 'be' ? 0 : null;
  }

  function setCol(col, rows) {
    S[col] = (rows || []).map(CLEAN[col]).filter(Boolean);
    if (col === 'accounts') {
      S.accounts.sort(byCreated);
      if (P.account !== 'all' && !S.accounts.some(a => a.id === P.account)) { P.account = 'all'; savePrefs(); }
    }
  }
  function applyMeta(m) {
    if (!m) return;
    const s = S.settings;
    if (posNum(m.rate)) s.rate = +m.rate;
    if (Array.isArray(m.setups)) s.setups = [...new Set(m.setups.map(x => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 50);
    // หมายเหตุ: ห้ามใช้ optNum(x) >= 0 ตรงๆ เพราะ null >= 0 เป็น true ใน JS
    const nonNeg = v => { const n = optNum(v); return n !== null && n >= 0 ? n : null; };
    if (m.lossLimit && nonNeg(m.lossLimit.value) !== null && ['THB', 'USD', 'PCT'].includes(m.lossLimit.unit)) s.lossLimit = { value: nonNeg(m.lossLimit.value), unit: m.lossLimit.unit };
    if (m.target && nonNeg(m.target.value) !== null) s.target = { value: nonNeg(m.target.value), cur: cur2(m.target.cur) };
    if (nonNeg(m.lastBackup) !== null) s.lastBackup = nonNeg(m.lastBackup);
    if (nonNeg(m.backupSnooze) !== null) s.backupSnooze = nonNeg(m.backupSnooze);
    // ย้ายค่าที่เคยเก็บรวม (v1) มาเป็นค่าประจำเครื่อง
    if (!hadPrefs && !applyMeta.migrated) {
      applyMeta.migrated = true;
      if (m.cur === 'USD' || m.cur === 'THB') P.cur = m.cur;
      if (isId(m.account)) P.account = m.account;
      if (m.lastCur === 'USD' || m.lastCur === 'THB') P.lastCur = m.lastCur;
      if (m.lastCashCur === 'USD' || m.lastCashCur === 'THB') P.lastCashCur = m.lastCashCur;
      savePrefs(); // บันทึกทันที เพราะค่าใน meta จะถูกเขียนทับรูปแบบใหม่
    }
  }

  // =====================================================================
  //  UI basics: toast / modal / dialog / back button
  // =====================================================================
  function toast(msg, ms = 2600) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
  }

  let skipPop = 0;
  const goBack = () => { skipPop++; history.back(); };
  const modalOpen = () => !$('#modal').classList.contains('hidden');
  const viewerOpen = () => !$('#viewer').classList.contains('hidden');
  const dialogOpen = () => !$('#dialog').classList.contains('hidden');

  function openModal(html) {
    formToken++;
    releaseSummary();
    $('#sheet').innerHTML = html;
    $('#sheet').scrollTop = 0;
    $('#modal').classList.remove('hidden');
    document.body.classList.add('noscroll');
    if (!(history.state && history.state.modal)) history.pushState({ modal: 1 }, '');
  }
  function closeModal(fromPop = false) {
    if (busy || !modalOpen()) return;
    formToken++;
    $('#modal').classList.add('hidden'); $('#sheet').innerHTML = '';
    formImgs = []; removedImgs = [];
    releaseSummary();
    document.body.classList.remove('noscroll');
    if (!fromPop && history.state && history.state.modal) goBack();
  }
  function showImage(src) {
    $('#viewer img').src = src; $('#viewer').classList.remove('hidden');
    history.pushState({ modal: 1, viewer: 1 }, '');
  }
  function hideViewer(fromPop = false) {
    if (!viewerOpen()) return;
    $('#viewer').classList.add('hidden'); $('#viewer img').removeAttribute('src');
    if (!fromPop && history.state && history.state.viewer) goBack();
  }
  let dialogResolve = null;
  function confirmBox(msg, ok = 'ยืนยัน') {
    return new Promise(res => {
      $('#dialogBox').innerHTML = `<p class="confirm-msg">${esc(msg)}</p>
        <div class="actions"><span class="grow"></span><button class="btn" id="cNo">ยกเลิก</button><button class="btn danger" id="cYes">${esc(ok)}</button></div>`;
      $('#dialog').classList.remove('hidden');
      dialogResolve = res;
      $('#cNo').onclick = () => closeDialog(false);
      $('#cYes').onclick = () => closeDialog(true);
    });
  }
  function closeDialog(v) {
    $('#dialog').classList.add('hidden');
    const r = dialogResolve; dialogResolve = null;
    if (r) r(v);
  }
  window.addEventListener('popstate', () => {
    if (skipPop) { skipPop--; return; }
    if (viewerOpen()) { hideViewer(true); return; }
    if (dialogOpen()) { closeDialog(false); history.pushState({ modal: 1 }, ''); return; }
    if (modalOpen()) {
      if (busy) { history.pushState({ modal: 1 }, ''); return; }
      closeModal(true);
    }
  });

  let renderQueued = false, renderPending = false;
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    setTimeout(() => {
      renderQueued = false;
      const a = document.activeElement;
      if (a && $('#view').contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { renderPending = true; return; }
      render();
    }, 50);
  }
  document.addEventListener('focusout', () => { if (renderPending) { renderPending = false; setTimeout(render, 0); } });

  // =====================================================================
  //  compute (dashboard statistics)
  // =====================================================================
  function compute() {
    const pnl = S.pnl.filter(inAcc), cash = S.cash.filter(inAcc);
    const dep = sum(cash.filter(c => c.type === 'deposit').map(c => val(c)));
    const wd = sum(cash.filter(c => c.type === 'withdraw').map(c => val(c)));
    const total = sum(pnl.map(p => val(p)));
    const byDay = {}, byMonth = {}, dayMeta = {};
    let trades = 0;
    for (const p of pnl) {
      const v = val(p);
      byDay[p.date] = (byDay[p.date] || 0) + v;
      byMonth[p.date.slice(0, 7)] = (byMonth[p.date.slice(0, 7)] || 0) + v;
      trades += p.trades || 0;
      const m = dayMeta[p.date] || (dayMeta[p.date] = { r: [], moods: new Set() });
      if (p.discipline) m.r.push(p.discipline);
      p.moods.forEach(x => m.moods.add(x));
    }
    const t = today(), now = new Date();
    const ws = dstr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)));
    const range = f => sum(Object.entries(byDay).filter(([k]) => f(k)).map(([, v]) => v));
    const dayList = Object.keys(byDay).sort().map(d => ({ d, v: round2(byDay[d]) }));
    const days = dayList.map(x => x.v);
    const wins = days.filter(v => v > 0), losses = days.filter(v => v < 0);
    let best = 0, worst = 0;
    for (const v of days) { if (v > best) best = v; if (v < worst) worst = v; }

    // ชนะ/แพ้ติดกัน
    let run = 0, runType = 0, maxW = 0, maxL = 0;
    for (const v of days) {
      const s = v > 0 ? 1 : v < 0 ? -1 : 0;
      if (s !== 0 && s === runType) run++; else { runType = s; run = s !== 0 ? 1 : 0; }
      if (runType === 1 && run > maxW) maxW = run;
      if (runType === -1 && run > maxL) maxL = run;
    }

    // วันในสัปดาห์
    const wdStat = Array.from({ length: 7 }, () => ({ sum: 0, n: 0, w: 0 }));
    for (const { d, v } of dayList) { const g = wdStat[dow(d)]; g.sum += v; g.n++; if (v > 0) g.w++; }

    // เดือนนี้ vs เดือนก่อน
    const mk = t.slice(0, 7);
    const mstat = k => {
      const ds = dayList.filter(x => x.d.startsWith(k));
      const tot = sum(ds.map(x => x.v)), w = ds.filter(x => x.v > 0).length;
      return { tot, days: ds.length, winRate: ds.length ? (w / ds.length) * 100 : 0, avg: ds.length ? tot / ds.length : 0 };
    };

    // Drawdown (คิดจากกำไร/ขาดทุนเท่านั้น ไม่นับฝาก/ถอน)
    const cashByDay = {};
    for (const c of cash) cashByDay[c.date] = (cashByDay[c.date] || 0) + cashVal(c);
    const allDates = [...new Set([...Object.keys(byDay), ...Object.keys(cashByDay)])].sort();
    let net = 0, cum = 0, peak = 0, maxDD = 0, maxDDp = 0, ddNow = 0, ddNowP = 0;
    for (const d of allDates) {
      net += cashByDay[d] || 0; cum += byDay[d] || 0;
      if (cum > peak) peak = cum;
      const dd = peak - cum, base = net + peak, p = base > 0 ? (dd / base) * 100 : 0;
      if (dd > maxDD) maxDD = dd;
      if (p > maxDDp) maxDDp = p;
      ddNow = dd; ddNowP = p;
    }

    // วินัย/อารมณ์
    const disc = Array.from({ length: 5 }, () => ({ n: 0, sum: 0, w: 0 }));
    const moodStat = {};
    for (const { d, v } of dayList) {
      const m = dayMeta[d]; if (!m) continue;
      if (m.r.length) { const g = disc[Math.round(sum(m.r) / m.r.length) - 1]; g.n++; g.sum += v; if (v > 0) g.w++; }
      for (const mo of m.moods) { const g = moodStat[mo] || (moodStat[mo] = { n: 0, sum: 0, w: 0 }); g.n++; g.sum += v; if (v > 0) g.w++; }
    }

    return {
      dep, wd, total, balance: dep - wd + total,
      pct: dep > 0 ? (total / dep) * 100 : 0,
      today: byDay[t] || 0,
      week: range(k => k >= ws && k <= t),
      month: range(k => k.startsWith(mk)),
      year: range(k => k.startsWith(t.slice(0, 4))),
      byDay, byMonth, trades,
      tradingDays: days.length, winDays: wins.length, lossDays: losses.length,
      winRate: days.length ? (wins.length / days.length) * 100 : 0,
      avgWin: wins.length ? sum(wins) / wins.length : 0,
      avgLoss: losses.length ? sum(losses) / losses.length : 0,
      best, worst,
      pf: losses.length ? sum(wins) / Math.abs(sum(losses)) : (wins.length ? Infinity : 0),
      streak: { type: runType, n: run, maxW, maxL },
      wdStat, cmp: { cur: mstat(mk), prev: mstat(shiftMonth(mk, -1)) },
      dd: { now: ddNow, nowP: ddNowP, max: maxDD, maxP: maxDDp },
      disc, moodStat,
      wallets: {
        USD: wallet(cash, pnl, 'USD'), THB: wallet(cash, pnl, 'THB'),
      },
    };
  }
  function wallet(cash, pnl, c) {
    const net = sum(cash.filter(x => x.currency === c).map(x => (x.type === 'deposit' ? 1 : -1) * x.amount));
    const p = sum(pnl.filter(x => x.currency === c).map(x => x.amount));
    return { net, pnl: p, bal: net + p };
  }

  function riskStatus(c) {
    const L = S.settings.lossLimit;
    if (!(L.value > 0)) return null;
    const t = today();
    let limit, todayPnl, cur;
    if (L.unit === 'PCT') {
      cur = P.cur;
      todayPnl = c.today;
      limit = ((c.balance - c.today) * L.value) / 100;
    } else {
      cur = L.unit; limit = L.value;
      todayPnl = sum(S.pnl.filter(p => inAcc(p) && p.date === t).map(p => val(p, cur)));
    }
    if (!(limit > 0)) return null;
    const loss = -Math.min(0, todayPnl);
    return { limit, loss, todayPnl, cur, ratio: loss / limit, unit: L.unit, value: L.value };
  }
  function targetStatus() {
    const T = S.settings.target;
    if (!(T.value > 0)) return null;
    const mk = today().slice(0, 7);
    const got = sum(S.pnl.filter(p => inAcc(p) && p.date.startsWith(mk)).map(p => val(p, T.cur)));
    return { got, target: T.value, cur: T.cur, ratio: got / T.value };
  }
  function backupDue() {
    const n = S.pnl.length + S.cash.length + S.trades.length;
    if (n < 5) return false;
    const now = Date.now();
    if (S.settings.backupSnooze > now) return false;
    return !S.settings.lastBackup || now - S.settings.lastBackup > 30 * DAY_MS;
  }

  // =====================================================================
  //  render
  // =====================================================================
  function render() {
    if (!S.accounts.length) return;
    // บัญชีที่เลือกไว้ถูกลบ/ไม่มีอยู่ (เช่น ค่าซิงก์มาทีหลังรายชื่อบัญชี) → กลับไปดูทุกบัญชี
    if (P.account !== 'all' && !S.accounts.some(a => a.id === P.account)) { P.account = 'all'; savePrefs(); }
    charts.forEach(c => c.destroy()); charts = [];
    renderHeader();
    $$('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $('#fab').classList.toggle('hidden', tab === 'settings');
    try {
      ({ dashboard: renderDashboard, pnl: renderPnl, trades: renderTrades, cash: renderCash, settings: renderSettings })[tab]();
    } catch (e) {
      console.error(e);
      $('#view').innerHTML = `<div class="card">เกิดข้อผิดพลาดในการแสดงผล: ${esc(errMsg(e))}</div>`;
    }
  }

  function renderHeader() {
    $$('.cur-toggle button').forEach(b => b.classList.toggle('active', b.dataset.v === P.cur));
    const sel = $('#accountSel');
    sel.classList.toggle('hidden', S.accounts.length < 2);
    sel.innerHTML = `<option value="all">ทุกบัญชี</option>` +
      S.accounts.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
    sel.value = P.account;
  }

  const tile = (label, v, signed = false) =>
    `<div class="tile"><div class="label">${label}</div><div class="num ${signed ? cls(v) : ''}">${fmtMoney(v, undefined, signed)}</div></div>`;
  const bar = (ratio, kind) => `<div class="pbar"><div class="pfill ${kind}" style="width:${Math.max(0, Math.min(100, ratio * 100)).toFixed(1)}%"></div></div>`;
  const statRow = (label, v) => `<div class="stat"><span>${label}</span><b>${v}</b></div>`;
  // Drawdown: ติดลบ = แดง, ไม่มี DD (อยู่ที่จุดสูงสุด) = เขียว
  const ddHtml = (amt, p, cur) => round2(amt) > 0
    ? `<span class="neg">-${fmtPct(p)} <small>${fmtMoney(-amt, cur)}</small></span>`
    : '<span class="pos">0.0% <small>ที่จุดสูงสุด</small></span>';

  function renderDashboard() {
    const c = compute(), cur = P.cur;
    const risk = riskStatus(c), tgt = targetStatus();
    const empty = !S.pnl.some(inAcc) && !S.cash.some(inAcc);
    const mTot = c.byMonth[calMonth] || 0;
    const hasDisc = c.disc.some(g => g.n) || Object.keys(c.moodStat).length;

    let banners = '';
    if (backupDue()) {
      const days = S.settings.lastBackup ? Math.floor((Date.now() - S.settings.lastBackup) / DAY_MS) : 0;
      banners += `<div class="alert info">💾 ${S.settings.lastBackup ? `ไม่ได้สำรองข้อมูลมา ${days} วันแล้ว` : 'ยังไม่เคยสำรองข้อมูลเป็นไฟล์'}
        <div class="alert-actions"><button class="btn small" data-act="snooze-backup">ไว้ทีหลัง</button><button class="btn small primary" data-act="export-now">สำรองตอนนี้</button></div></div>`;
    }
    if (risk && risk.ratio >= 1) banners += `<div class="alert danger">🛑 <b>ขาดทุนวันนี้ถึงลิมิตแล้ว</b> (${fmtMoney(-risk.loss, risk.cur)} / ลิมิต ${fmtMoney(risk.limit, risk.cur)})<br>หยุดเทรดวันนี้ พักก่อนแล้วค่อยกลับมาใหม่พรุ่งนี้</div>`;
    else if (risk && risk.ratio >= 0.8) banners += `<div class="alert warn">⚠️ ขาดทุนวันนี้ใกล้ลิมิตแล้ว ${fmtPct(risk.ratio * 100)} (${fmtMoney(-risk.loss, risk.cur)} / ${fmtMoney(risk.limit, risk.cur)})</div>`;

    const wdShown = WD_ORDER.filter(i => i >= 1 && i <= 5 || c.wdStat[i].n);
    const cmpRow = (label, a, b, fmt, higherBetter = true) => {
      const diff = b - a, up = diff > 0 ? '▲' : '▼';
      const arrow = Math.abs(diff) < 1e-9 ? ''
        : higherBetter === null ? `<span class="muted">${up}</span>`
          : `<span class="${(diff > 0) === higherBetter ? 'pos' : 'neg'}">${up}</span>`;
      return `<tr><td>${label}</td><td>${fmt(a)}</td><td>${fmt(b)} ${arrow}</td></tr>`;
    };
    const groupRow = (label, g) => `<tr><td>${label}</td><td>${g.n}</td><td>${g.n ? fmtPct((g.w / g.n) * 100) : '-'}</td><td class="${cls(g.n ? g.sum / g.n : 0)}">${g.n ? fmtMoney(g.sum / g.n, cur, true) : '-'}</td></tr>`;
    const streakTxt = c.streak.n ? (c.streak.type > 0 ? `<span class="pos">ชนะ ${c.streak.n} วันติด 🔥</span>` : `<span class="neg">แพ้ ${c.streak.n} วันติด</span>`) : '-';

    $('#view').innerHTML = `
      ${banners}
      ${empty ? `<div class="card hint-card">👋 เริ่มต้นใช้งาน: ไปที่แท็บ <b>ฝาก/ถอน</b> เพื่อบันทึกเงินฝากก้อนแรก แล้วบันทึกกำไร/ขาดทุนรายวันด้วยปุ่ม <b>+</b></div>` : ''}
      <section class="card hero">
        <div class="label">ยอดเงินคงเหลือ (${cur})${P.account !== 'all' ? ' · ' + esc(accName(P.account)) : ''}</div>
        <div class="big">${fmtMoney(c.balance)}</div>
        <div class="sub">กำไร/ขาดทุนสะสม <b class="${cls(c.total)}">${fmtMoney(c.total, cur, true)}</b>
          <span class="pill ${cls(c.total)}">${c.pct >= 0 ? '+' : ''}${c.pct.toFixed(2)}%</span></div>
      </section>

      <section class="grid2">
        ${tile('วันนี้', c.today, true)}${tile('สัปดาห์นี้', c.week, true)}
        ${tile('เดือนนี้', c.month, true)}${tile('ปีนี้', c.year, true)}
        ${tile('ฝากรวม', c.dep)}${tile('ถอนรวม', c.wd)}
      </section>

      <section class="card">
        <h3>ความเสี่ยง & เป้าหมาย</h3>
        ${risk ? `<div class="meter"><div class="meter-h"><span>ผลวันนี้ / ลิมิตขาดทุน</span><b><span class="${cls(risk.todayPnl)}">${fmtMoney(risk.todayPnl, risk.cur, true)}</span> / ${fmtMoney(risk.limit, risk.cur)}</b></div>
          ${bar(risk.ratio, risk.ratio >= 1 ? 'danger' : risk.ratio >= 0.8 ? 'warn' : 'ok')}</div>` : ''}
        ${tgt ? `<div class="meter"><div class="meter-h"><span>เป้ากำไรเดือนนี้</span><b><span class="${cls(tgt.got)}">${fmtMoney(tgt.got, tgt.cur, true)}</span> / ${fmtMoney(tgt.target, tgt.cur)} <span class="${cls(tgt.got)}">(${tgt.ratio >= 0 ? '' : '-'}${fmtPct(Math.abs(tgt.ratio * 100))})</span></b></div>
          ${bar(tgt.ratio, tgt.ratio >= 1 ? 'ok' : 'accent')}</div>` : ''}
        <div class="stats">
          ${statRow('Drawdown ตอนนี้', ddHtml(c.dd.now, c.dd.nowP, cur))}
          ${statRow('Max Drawdown', ddHtml(c.dd.max, c.dd.maxP, cur))}
        </div>
        ${!risk && !tgt ? '<p class="muted small hint-line">ตั้ง "ขาดทุนสูงสุดต่อวัน" และ "เป้ากำไรรายเดือน" ได้ที่ <a href="#" data-tab="settings">ตั้งค่า</a></p>' : ''}
      </section>

      <section class="card">
        <div class="card-h"><h3>ปฏิทินกำไร/ขาดทุน</h3><button class="btn small" data-act="summary">📤 สรุปเป็นรูป</button></div>
        <div class="month-nav">
          <button class="icon-btn" data-act="cal-prev" aria-label="เดือนก่อน">‹</button>
          <b>${monthTitle(calMonth)}</b>
          <button class="icon-btn" data-act="cal-next" aria-label="เดือนถัดไป">›</button>
        </div>
        ${calendarHtml(c.byDay)}
        <div class="cal-foot">รวมเดือนนี้ <b class="${cls(mTot)}">${fmtMoney(mTot, cur, true)}</b></div>
      </section>

      <section class="card">
        <h3>การเติบโตของพอร์ต</h3>
        <div class="chart-box"><canvas id="eqChart"></canvas></div>
      </section>

      <section class="card">
        <h3>เดือนนี้ vs เดือนก่อน <small>(เดือนนี้นับถึงวันนี้)</small></h3>
        <table class="tbl cmp"><thead><tr><th></th><th>${TH_M[+shiftMonth(today().slice(0, 7), -1).slice(5) - 1]}</th><th>${TH_M[new Date().getMonth()]}</th></tr></thead><tbody>
          ${cmpRow('กำไร/ขาดทุน', c.cmp.prev.tot, c.cmp.cur.tot, v => `<span class="${cls(v)}">${fmtMoney(v, cur, true)}</span>`)}
          ${cmpRow('Win rate', c.cmp.prev.winRate, c.cmp.cur.winRate, fmtPct)}
          ${cmpRow('วันที่เทรด', c.cmp.prev.days, c.cmp.cur.days, v => v, null)}
          ${cmpRow('เฉลี่ยต่อวัน', c.cmp.prev.avg, c.cmp.cur.avg, v => `<span class="${cls(v)}">${fmtMoney(v, cur, true)}</span>`)}
        </tbody></table>
      </section>

      <section class="card">
        <h3>กำไร/ขาดทุนรายเดือน</h3>
        <div class="chart-box short"><canvas id="moChart"></canvas></div>
      </section>

      <section class="card">
        <h3>ผลตามวันในสัปดาห์</h3>
        <div class="chart-box short"><canvas id="wdChart"></canvas></div>
        <div class="wd-row">${wdShown.map(i => `<div><b>${WD_NAME[i].slice(0, 2)}</b><span>${c.wdStat[i].n ? fmtPct((c.wdStat[i].w / c.wdStat[i].n) * 100) : '-'}</span></div>`).join('')}</div>
        <p class="muted small center">ตัวเลขล่าง = Win rate ของแต่ละวัน</p>
      </section>

      <section class="card">
        <h3>สถิติ (นับเป็นรายวัน)</h3>
        <div class="stats">
          ${statRow('วันที่เทรด', c.tradingDays)}
          ${statRow('Win rate', fmtPct(c.winRate))}
          ${statRow('วันกำไร / ขาดทุน', `<span class="pos">${c.winDays}</span> / <span class="neg">${c.lossDays}</span>`)}
          ${statRow('Profit factor', c.pf === Infinity ? '∞' : c.pf.toFixed(2))}
          ${statRow('เฉลี่ยวันกำไร', `<span class="pos">${fmtMoney(c.avgWin, cur, true)}</span>`)}
          ${statRow('เฉลี่ยวันขาดทุน', `<span class="neg">${fmtMoney(c.avgLoss, cur, true)}</span>`)}
          ${statRow('วันที่ดีที่สุด', `<span class="${cls(c.best)}">${fmtMoney(c.best, cur, true)}</span>`)}
          ${statRow('วันที่แย่ที่สุด', `<span class="${cls(c.worst)}">${fmtMoney(c.worst, cur, true)}</span>`)}
          ${statRow('ตอนนี้', streakTxt)}
          ${statRow('ชนะ / แพ้ ติดกันสูงสุด', `<span class="pos">${c.streak.maxW}</span> / <span class="neg">${c.streak.maxL}</span> วัน`)}
          ${c.trades ? statRow('ออเดอร์ทั้งหมด', c.trades) : ''}
        </div>
      </section>

      ${hasDisc ? `<section class="card">
        <h3>วินัย & อารมณ์</h3>
        <table class="tbl"><thead><tr><th>ทำตามแผน</th><th>วัน</th><th>Win</th><th>เฉลี่ย/วัน</th></tr></thead><tbody>
          ${c.disc.map((g, i) => (g.n ? groupRow('⭐'.repeat(i + 1), g) : '')).join('')}
        </tbody></table>
        ${Object.keys(c.moodStat).length ? `<table class="tbl"><thead><tr><th>อารมณ์</th><th>วัน</th><th>Win</th><th>เฉลี่ย/วัน</th></tr></thead><tbody>
          ${MOODS.filter(([k]) => c.moodStat[k]).map(([k, l]) => groupRow(l, c.moodStat[k])).join('')}
        </tbody></table>` : ''}
      </section>` : ''}

      <section class="card">
        <h3>แยกตามสกุลเงิน <small>(ยอดจริง ไม่แปลงค่า)</small></h3>
        <div class="wallets">${['USD', 'THB'].map(k => {
          const x = c.wallets[k];
          return `<div class="wallet"><div class="wallet-h">${k === 'USD' ? '$ USD' : '฿ THB'}</div>
            <div class="row"><span>ฝากสุทธิ</span><b>${fmtMoney(x.net, k)}</b></div>
            <div class="row"><span>กำไร/ขาดทุน</span><b class="${cls(x.pnl)}">${fmtMoney(x.pnl, k, true)}</b></div>
            <div class="row total"><span>คงเหลือ</span><b>${fmtMoney(x.bal, k)}</b></div></div>`;
        }).join('')}</div>
      </section>`;
    drawCharts(c, wdShown);
  }

  function calendarHtml(byDay) {
    const [y, m] = calMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate();
    const off = (first.getDay() + 6) % 7, t = today();
    let h = '<div class="cal">' + ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'].map(d => `<div class="cal-wd">${d}</div>`).join('');
    for (let i = 0; i < off; i++) h += '<div></div>';
    for (let d = 1; d <= n; d++) {
      const k = `${calMonth}-${pad(d)}`, v = byDay[k];
      const c = v === undefined ? '' : cls(v) === 'pos' ? 'win' : cls(v) === 'neg' ? 'loss' : 'flat';
      const hasTrade = S.trades.some(x => x.date === k && inAcc(x));
      h += `<button class="cal-d ${c} ${k === t ? 'today' : ''}" data-act="day" data-date="${k}">
        <span class="dn">${d}${hasTrade ? '<i class="tdot"></i>' : ''}</span>${v !== undefined ? `<span class="dv">${compact(v)}</span>` : ''}</button>`;
    }
    return h + '</div>';
  }

  function chartOpts(extra = {}) {
    const tick = '#8b9bb4', grid = 'rgba(148,163,184,.12)';
    return {
      responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: tick, boxWidth: 12, font: { family: 'Noto Sans Thai' } } },
        tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${fmtMoney(ctx.parsed.y)}` } },
      },
      scales: {
        x: { ticks: { color: tick, maxRotation: 0, autoSkip: true, maxTicksLimit: 7 }, grid: { display: false } },
        y: { ticks: { color: tick, callback: v => compact(v).replace('+', '') }, grid: { color: grid } },
      },
      ...extra,
    };
  }
  const barOpts = () => chartOpts({ plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => fmtMoney(ctx.parsed.y, undefined, true) } } } });

  function drawCharts(c, wdShown) {
    const noData = (id, msg = 'ยังไม่มีข้อมูล') => { const el = $('#' + id); if (el) el.parentElement.innerHTML = `<div class="empty">${msg}</div>`; };
    if (!window.Chart) { ['eqChart', 'moChart', 'wdChart'].forEach(id => noData(id, 'โหลดกราฟไม่ได้ (ตรวจสอบอินเทอร์เน็ต)')); return; }
    const ev = [
      ...S.cash.filter(inAcc).map(x => ({ d: x.date, v: cashVal(x), p: 0 })),
      ...S.pnl.filter(inAcc).map(x => ({ d: x.date, v: val(x), p: val(x) })),
    ].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    const labels = [], bal = [], cum = [];
    let b = 0, cp = 0;
    for (const e of ev) {
      b += e.v; cp += e.p;
      if (labels[labels.length - 1] === e.d) { bal[bal.length - 1] = round2(b); cum[cum.length - 1] = round2(cp); }
      else { labels.push(e.d); bal.push(round2(b)); cum.push(round2(cp)); }
    }
    if (labels.length) {
      charts.push(new Chart($('#eqChart'), {
        type: 'line',
        data: {
          labels: labels.map(fmtShort),
          datasets: [
            { label: 'ยอดคงเหลือ', data: bal, borderColor: '#38bdf8', backgroundColor: 'rgba(56,189,248,.12)', fill: true, tension: .25, pointRadius: labels.length > 40 ? 0 : 2 },
            { label: 'กำไรสะสม', data: cum, borderColor: '#22c55e', borderDash: [5, 4], tension: .25, pointRadius: 0 },
          ],
        },
        options: chartOpts(),
      }));
    } else noData('eqChart');

    const months = [];
    for (let i = 11; i >= 0; i--) months.push(shiftMonth(monthKey(new Date()), -i));
    const mv = months.map(k => round2(c.byMonth[k] || 0));
    if (mv.some(v => v)) {
      charts.push(new Chart($('#moChart'), {
        type: 'bar',
        data: { labels: months.map(k => TH_M[+k.slice(5) - 1]), datasets: [{ label: 'กำไร/ขาดทุน', data: mv, backgroundColor: mv.map(v => (v >= 0 ? '#22c55e' : '#ef4444')), borderRadius: 4 }] },
        options: barOpts(),
      }));
    } else noData('moChart');

    const wv = wdShown.map(i => round2(c.wdStat[i].sum));
    if (wv.some(v => v)) {
      charts.push(new Chart($('#wdChart'), {
        type: 'bar',
        data: { labels: wdShown.map(i => WD_NAME[i]), datasets: [{ label: 'รวม', data: wv, backgroundColor: wv.map(v => (v >= 0 ? '#22c55e' : '#ef4444')), borderRadius: 4 }] },
        options: barOpts(),
      }));
    } else noData('wdChart');
  }

  // ---------- รายวัน ----------
  function pnlItem(p) {
    return `<button class="item" data-act="edit-pnl" data-id="${esc(p.id)}">
      <div class="item-main">
        <b class="${cls(p.amount)}">${fmtMoney(p.amount, p.currency, true)}</b>
        ${p.currency !== P.cur ? `<small class="muted">≈ ${fmtMoney(val(p), undefined, true)}</small>` : ''}
        ${p.discipline ? `<span class="stars-sm">${'★'.repeat(p.discipline)}<i>${'★'.repeat(5 - p.discipline)}</i></span>` : ''}
      </div>
      ${p.note ? `<div class="item-note">${esc(p.note)}</div>` : ''}
      <div class="item-meta">
        ${S.accounts.length > 1 ? `<span>🏦 ${esc(accName(p.accountId))}</span>` : ''}
        ${p.trades ? `<span>${p.trades} ออเดอร์</span>` : ''}
        ${p.moods.map(m => `<span>${MOOD_LABEL[m]}</span>`).join('')}
        ${p.imageIds.length ? `<span>📷 ${p.imageIds.length}</span>` : ''}
        ${p.link ? `<span>🔗 ลิงก์</span>` : ''}
      </div>
    </button>`;
  }

  function renderPnl() {
    $('#view').innerHTML = `
      <div class="searchbar"><input type="search" id="pq" placeholder="🔍 ค้นหาในบันทึก / อารมณ์ (ทุกเดือน)" value="${esc(pnlQuery)}" autocomplete="off"></div>
      <div id="pbody"></div>`;
    renderPnlBody();
  }
  function renderPnlBody() {
    const el = $('#pbody'); if (!el) return;
    const q = pnlQuery.trim();
    const rows = S.pnl.filter(p => inAcc(p) && (q
      ? matchQ(`${p.note} ${p.moods.map(m => MOOD_LABEL[m]).join(' ')} ${p.date}`, q)
      : p.date.startsWith(listMonth)));
    const byDate = {};
    rows.forEach(p => (byDate[p.date] = byDate[p.date] || []).push(p));
    const dates = Object.keys(byDate).sort().reverse();
    const dayTotals = dates.map(d => sum(byDate[d].map(p => val(p))));
    const tot = sum(dayTotals);
    el.innerHTML = `
      ${q ? `<div class="muted small search-info">พบ ${rows.length} รายการ จากทุกเดือน</div>` : `
      <div class="month-nav sticky">
        <button class="icon-btn" data-act="list-prev" aria-label="เดือนก่อน">‹</button>
        <b>${monthTitle(listMonth)}</b>
        <button class="icon-btn" data-act="list-next" aria-label="เดือนถัดไป">›</button>
      </div>`}
      <section class="card summary">
        <div><span class="label">${q ? 'รวมผลการค้นหา' : 'รวมเดือนนี้'}</span><div class="num ${cls(tot)}">${fmtMoney(tot, undefined, true)}</div></div>
        <div class="right"><span class="pos">▲ ${dayTotals.filter(v => cls(v) === 'pos').length} วัน</span><span class="neg">▼ ${dayTotals.filter(v => cls(v) === 'neg').length} วัน</span></div>
      </section>
      ${dates.length ? dates.map((d, i) => `
        <section class="day-group">
          <div class="day-head"><span>${fmtDate(d)}</span><b class="${cls(dayTotals[i])}">${fmtMoney(dayTotals[i], undefined, true)}</b></div>
          ${byDate[d].sort(byCreated).map(pnlItem).join('')}
        </section>`).join('') : `<div class="empty">${q ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีรายการในเดือนนี้<br>กดปุ่ม + เพื่อเพิ่ม'}</div>`}`;
  }

  // ---------- ออเดอร์ ----------
  function tradeItem(t) {
    const r = tradeR(t), rr = plannedRR(t);
    return `<button class="item trade" data-act="edit-trade" data-id="${esc(t.id)}">
      ${t.imageIds.length ? `<div class="tthumb" data-img="${esc(t.imageIds[0])}">${t.imageIds.length > 1 ? `<span>+${t.imageIds.length - 1}</span>` : ''}</div>` : ''}
      <div class="tbody">
        <div class="trade-top">
          <b>${esc(t.symbol)}</b><span class="side ${t.side}">${t.side.toUpperCase()}</span>
          ${t.result ? `<span class="res ${t.result}">${RESULT_LABEL[t.result]}</span>` : ''}
          <span class="grow"></span>
          ${t.pnl != null ? `<b class="${cls(t.pnl)}">${fmtMoney(t.pnl, t.currency, true)}</b>` : ''}
        </div>
        ${t.setups.length ? `<div class="chips mini">${t.setups.map(s => `<span class="chip on">${esc(s)}</span>`).join('')}</div>` : ''}
        <div class="item-meta">
          ${r != null ? `<span class="${cls(r)}">${fmtR(r)}</span>` : ''}
          ${rr != null ? `<span>RR 1:${rr.toFixed(2)}</span>` : ''}
          ${t.lot != null ? `<span>lot ${fmtNum(t.lot, 2)}</span>` : ''}
          ${S.accounts.length > 1 ? `<span>🏦 ${esc(accName(t.accountId))}</span>` : ''}
          ${t.link ? '<span>🔗</span>' : ''}
        </div>
        ${t.note ? `<div class="item-note clamp">${esc(t.note)}</div>` : ''}
      </div>
    </button>`;
  }

  function symbolsByUse() {
    const cnt = {};
    for (const t of S.trades) cnt[t.symbol] = (cnt[t.symbol] || 0) + 1;
    const used = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]);
    return [...new Set([...used, ...DEFAULT_SYMBOLS])];
  }

  function renderTrades() {
    const syms = [...new Set(S.trades.filter(inAcc).map(t => t.symbol))].sort();
    const setups = [...new Set([...S.settings.setups, ...S.trades.flatMap(t => t.setups)])];
    if (tradeSetup && !setups.includes(tradeSetup)) tradeSetup = '';
    if (tradeSym && !syms.includes(tradeSym)) tradeSym = '';
    $('#view').innerHTML = `
      <div class="searchbar"><input type="search" id="tq" placeholder="🔍 ค้นหา คู่เงิน / setup / บันทึก (ทุกเดือน)" value="${esc(tradeQuery)}" autocomplete="off"></div>
      <div class="filters">
        <div class="seg">
          <button data-act="tscope" data-v="month" class="${tradeScope === 'month' ? 'active' : ''}">รายเดือน</button>
          <button data-act="tscope" data-v="all" class="${tradeScope === 'all' ? 'active' : ''}">ทั้งหมด</button>
        </div>
        <select id="tfSetup"><option value="">ทุก Setup</option>${setups.map(s => `<option value="${esc(s)}" ${s === tradeSetup ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <select id="tfSym"><option value="">ทุกคู่</option>${syms.map(s => `<option value="${esc(s)}" ${s === tradeSym ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
      </div>
      <div id="tlist"></div>`;
    renderTradesBody();
  }

  function groupStats(list, keyFn) {
    const m = new Map();
    for (const t of list) {
      for (const k of keyFn(t)) {
        const g = m.get(k) || { k, n: 0, w: 0, l: 0, pnl: 0, rs: [] };
        g.n++;
        const o = tradeOutcome(t);
        if (o === 1) g.w++; else if (o === -1) g.l++;
        g.pnl += tradeVal(t);
        const r = tradeR(t); if (r != null) g.rs.push(r);
        m.set(k, g);
      }
    }
    return [...m.values()].sort((a, b) => b.pnl - a.pnl || b.n - a.n);
  }
  function statTable(title, rows) {
    if (!rows.length) return '';
    return `<table class="tbl"><thead><tr><th>${title}</th><th>ออเดอร์</th><th>Win</th><th>กำไร</th><th>R เฉลี่ย</th></tr></thead><tbody>
      ${rows.map(g => {
        const avgR = g.rs.length ? sum(g.rs) / g.rs.length : null;
        return `<tr><td>${esc(g.k)}</td><td>${g.n}</td><td>${g.w + g.l ? fmtPct((g.w / (g.w + g.l)) * 100) : '-'}</td>
          <td class="${cls(g.pnl)}">${fmtMoney(g.pnl, undefined, true)}</td><td class="${avgR == null ? '' : cls(avgR)}">${fmtR(avgR)}</td></tr>`;
      }).join('')}</tbody></table>`;
  }

  function renderTradesBody() {
    const el = $('#tlist'); if (!el) return;
    const q = tradeQuery.trim();
    const list = S.trades.filter(t => inAcc(t)
      && (q ? matchQ(`${t.symbol} ${t.side} ${t.setups.join(' ')} ${t.note} ${t.result ? RESULT_LABEL[t.result] : ''} ${t.date}`, q)
        : tradeScope === 'all' || t.date.startsWith(tradeMonth))
      && (!tradeSetup || t.setups.includes(tradeSetup))
      && (!tradeSym || t.symbol === tradeSym));
    const out = list.map(tradeOutcome);
    const w = out.filter(o => o === 1).length, l = out.filter(o => o === -1).length;
    const rs = list.map(tradeR).filter(r => r != null);
    const tot = sum(list.map(t => tradeVal(t)));
    const byDate = {};
    list.forEach(t => (byDate[t.date] = byDate[t.date] || []).push(t));
    const dates = Object.keys(byDate).sort().reverse();

    el.innerHTML = `
      ${q ? `<div class="muted small search-info">พบ ${list.length} ออเดอร์ จากทุกเดือน</div>`
        : tradeScope === 'month' ? `<div class="month-nav sticky">
        <button class="icon-btn" data-act="tlist-prev" aria-label="เดือนก่อน">‹</button>
        <b>${monthTitle(tradeMonth)}</b>
        <button class="icon-btn" data-act="tlist-next" aria-label="เดือนถัดไป">›</button></div>` : ''}
      <section class="card">
        <div class="stats four">
          ${statRow('ออเดอร์', list.length)}
          ${statRow('Win rate', w + l ? fmtPct((w / (w + l)) * 100) : '-')}
          ${statRow('กำไรรวม', `<span class="${cls(tot)}">${fmtMoney(tot, undefined, true)}</span>`)}
          ${statRow('R เฉลี่ย', rs.length ? `<span class="${cls(sum(rs))}">${fmtR(sum(rs) / rs.length)}</span>` : '-')}
        </div>
        ${list.length ? `<details class="analysis" ${list.length >= 3 ? 'open' : ''}><summary>📊 วิเคราะห์ตาม Setup / คู่เงิน / ฝั่ง</summary>
          ${statTable('Setup', groupStats(list, t => (t.setups.length ? t.setups : ['(ไม่ระบุ)'])))}
          ${statTable('คู่เงิน', groupStats(list, t => [t.symbol]))}
          ${statTable('ฝั่ง', groupStats(list, t => [t.side.toUpperCase()]))}
          <p class="muted small">Win rate ไม่นับออเดอร์เสมอทุน · กำไรนับเฉพาะออเดอร์ที่ใส่จำนวนเงิน · ไม่รวมกับยอดเงินในพอร์ต</p>
        </details>` : ''}
      </section>
      ${dates.length ? dates.map(d => `
        <section class="day-group">
          <div class="day-head"><span>${fmtDate(d)}</span><span>${byDate[d].length} ออเดอร์</span></div>
          ${byDate[d].sort(byCreated).map(tradeItem).join('')}
        </section>`).join('') : `<div class="empty">${q ? 'ไม่พบออเดอร์ที่ค้นหา' : 'ยังไม่มีออเดอร์<br>กดปุ่ม + เพื่อบันทึกออเดอร์ที่อยากเก็บไว้ทบทวน'}</div>`}`;
    loadThumbs(el);
  }

  // ---------- ฝาก/ถอน ----------
  function renderCash() {
    const rows = S.cash.filter(inAcc).sort((a, b) => (a.date === b.date ? (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1));
    const c = compute();
    $('#view').innerHTML = `
      <section class="grid2 two">${tile('ฝากรวม', c.dep)}${tile('ถอนรวม', c.wd)}</section>
      <section class="card summary">
        <div><span class="label">เงินฝากสุทธิ (${P.cur})</span><div class="num">${fmtMoney(c.dep - c.wd)}</div></div>
      </section>
      ${rows.length ? `<section class="card list">${rows.map(r => `
        <button class="item row-item" data-act="edit-cash" data-id="${esc(r.id)}">
          <div class="badge ${r.type}">${r.type === 'deposit' ? 'ฝาก' : 'ถอน'}</div>
          <div class="grow">
            <div><b>${fmtMoney(r.amount, r.currency)}</b>
              ${r.currency !== P.cur ? `<small class="muted">≈ ${fmtMoney(val(r))}</small>` : ''}</div>
            <div class="item-meta"><span>${fmtDate(r.date)}</span><span>@${r.rate || S.settings.rate}</span>
              ${S.accounts.length > 1 ? `<span>🏦 ${esc(accName(r.accountId))}</span>` : ''}</div>
            ${r.note ? `<div class="item-note">${esc(r.note)}</div>` : ''}
          </div>
        </button>`).join('')}</section>` : '<div class="empty">ยังไม่มีรายการฝาก/ถอน<br>กดปุ่ม + เพื่อเพิ่ม</div>'}`;
  }

  // ---------- ตั้งค่า ----------
  function renderSettings() {
    const cloud = store.mode === 'cloud';
    const L = S.settings.lossLimit, T = S.settings.target, pin = pinCfg();
    const curOpts = (sel, withPct) => `<option value="THB" ${sel === 'THB' ? 'selected' : ''}>฿ บาท</option><option value="USD" ${sel === 'USD' ? 'selected' : ''}>$ USD</option>${withPct ? `<option value="PCT" ${sel === 'PCT' ? 'selected' : ''}>% ของพอร์ต</option>` : ''}`;
    $('#view').innerHTML = `
      <section class="card">
        <h3>บัญชีผู้ใช้</h3>
        ${cloud
          ? `<p>☁️ โหมดคลาวด์ ซิงก์ข้อมูลทุกเครื่องอัตโนมัติ<br><small class="muted">${esc(store.user && store.user.email)}</small></p>
             <button class="btn" data-act="logout">ออกจากระบบ</button>`
          : `<p>📱 โหมดเก็บในเครื่อง: ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น<br><small class="muted">ตั้งค่า Firebase ในไฟล์ js/config.js เพื่อซิงก์ระหว่างมือถือและคอม (ดู README.md)</small></p>`}
      </section>

      <section class="card">
        <h3>🛡️ คุมความเสี่ยง & เป้าหมาย</h3>
        <label class="lbl">ขาดทุนสูงสุดต่อวัน <small class="muted">(0 = ปิด)</small></label>
        <div class="inline"><input id="lossVal" type="number" inputmode="decimal" step="any" min="0" value="${L.value || ''}" placeholder="0"><select id="lossUnit">${curOpts(L.unit, true)}</select></div>
        <label class="lbl">เป้ากำไรต่อเดือน <small class="muted">(0 = ปิด)</small></label>
        <div class="inline"><input id="tgtVal" type="number" inputmode="decimal" step="any" min="0" value="${T.value || ''}" placeholder="0"><select id="tgtCur">${curOpts(T.cur, false)}</select></div>
        <div class="actions left"><button class="btn primary" data-act="save-risk">บันทึก</button></div>
      </section>

      <section class="card">
        <h3>อัตราแลกเปลี่ยนเริ่มต้น</h3>
        <p class="muted small">ใช้เป็นค่าตั้งต้นตอนบันทึกรายการใหม่ (แต่ละรายการแก้เรทของวันนั้นได้)</p>
        <div class="inline"><span>1 USD =</span><input id="rateInput" type="number" inputmode="decimal" step="any" min="0" value="${S.settings.rate}"><span>บาท</span></div>
        <div class="actions left">
          <button class="btn" data-act="fetch-rate">ดึงเรทล่าสุด</button>
          <button class="btn primary" data-act="save-rate">บันทึก</button>
        </div>
      </section>

      <section class="card">
        <h3>🎯 รายการ Setup</h3>
        <p class="muted small">ใช้เลือกตอนบันทึกออเดอร์ (ลบออกจากรายการได้ ออเดอร์เดิมไม่หาย)</p>
        <div class="chips">${S.settings.setups.map(s => `<span class="chip on">${esc(s)}<button class="chip-x" data-act="rm-setup" data-v="${esc(s)}" aria-label="ลบ">✕</button></span>`).join('') || '<span class="muted small">ยังไม่มี</span>'}</div>
        <div class="inline"><input id="newSetup" type="text" maxlength="40" placeholder="เพิ่ม Setup ใหม่"><button class="btn" data-act="add-setup">เพิ่ม</button></div>
      </section>

      <section class="card">
        <h3>บัญชีเทรด</h3>
        ${S.accounts.map(a => `<div class="acc-row"><span>🏦 ${esc(a.name)}${a.broker ? ` <small class="muted">· ${esc(a.broker)}</small>` : ''}</span>
          <button class="btn small" data-act="edit-acc" data-id="${esc(a.id)}">แก้ไข</button></div>`).join('')}
        <button class="btn" data-act="add-acc">+ เพิ่มบัญชี</button>
      </section>

      <section class="card">
        <h3>🔒 ล็อกด้วย PIN <small>(เฉพาะเครื่องนี้)</small></h3>
        ${!pinSupported() ? '<p class="muted small">เบราว์เซอร์นี้ไม่รองรับ (ต้องเปิดผ่าน https)</p>' : pin ? `
          <p class="small">เปิดใช้อยู่ · ล็อกเมื่อออกจากแอปเกิน
            <select id="pinAfter">${[[0, 'ทันที'], [1, '1 นาที'], [5, '5 นาที'], [15, '15 นาที']].map(([v, l]) => `<option value="${v}" ${pin.after === v ? 'selected' : ''}>${l}</option>`).join('')}</select></p>
          <div class="actions left"><button class="btn" data-act="pin-change">เปลี่ยน PIN</button><button class="btn danger" data-act="pin-remove">ปิด PIN</button></div>`
        : `<p class="muted small">กัน คนอื่นหยิบมือถือแล้วเห็นข้อมูล (ถ้าลืม PIN ให้ออกจากระบบแล้วล็อกอินใหม่)</p>
          <button class="btn primary" data-act="pin-set">ตั้ง PIN</button>`}
      </section>

      <section class="card">
        <h3>💾 สำรองข้อมูล</h3>
        <p class="muted small">ดาวน์โหลดข้อมูลทั้งหมดเป็นไฟล์ .json เก็บไว้ หรือนำเข้าจากไฟล์<br>
          สำรองล่าสุด: <b>${S.settings.lastBackup ? fmtTs(S.settings.lastBackup) : 'ยังไม่เคย'}</b></p>
        <label class="check"><input type="checkbox" id="expImg" checked> รวมรูปภาพด้วย</label>
        <div class="actions left">
          <button class="btn" data-act="export">⬇️ ส่งออก</button>
          <button class="btn" data-act="import">⬆️ นำเข้า</button>
          <input type="file" id="importFile" accept=".json,application/json" hidden>
        </div>
      </section>
      <p class="center muted small">Ma3 P/L Journal v2.1</p>`;
  }

  // =====================================================================
  //  forms
  // =====================================================================
  const seg = (name, opts, cur, optional = false) => `<div class="seg wide" data-name="${name}" ${optional ? 'data-optional="1"' : ''}>
      ${opts.map(([v, l, c]) => `<button type="button" class="${v === cur ? 'active' : ''} ${c || ''}" data-act="seg" data-v="${v}">${l}</button>`).join('')}
      <input type="hidden" name="${name}" value="${cur || ''}"></div>`;
  const accField = id => S.accounts.length > 1
    ? `<label>บัญชี<select name="accountId">${S.accounts.map(a => `<option value="${esc(a.id)}" ${a.id === id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>`
    : `<input type="hidden" name="accountId" value="${esc(S.accounts[0].id)}">`;
  const formActions = delAct => `<div class="actions">
      ${delAct ? `<button type="button" class="btn danger" data-act="${delAct}">ลบ</button>` : ''}
      <span class="grow"></span>
      <button type="button" class="btn" data-act="close">ยกเลิก</button>
      <button type="submit" class="btn primary">บันทึก</button></div>`;
  const imgSection = () => `<div class="img-sec">
      <div class="img-head"><span>รูปจาก TradingView</span>
        <label class="btn small">+ เพิ่มรูป<input type="file" id="imgInput" accept="image/*" multiple hidden></label></div>
      <div class="muted small">บนคอม: แคปหน้าจอแล้วกด Ctrl+V วางได้เลย</div>
      <div class="thumbs" id="thumbs"></div>
    </div>`;
  const linkField = link => `<label>ลิงก์ Snapshot TradingView <small class="muted">(ไม่บังคับ)</small><input type="url" name="link" value="${esc(link || '')}" placeholder="https://www.tradingview.com/x/..."></label>
    ${link ? `<a class="link-open" href="${esc(link)}" target="_blank" rel="noopener noreferrer">🔗 เปิดลิงก์ Snapshot</a>` : ''}`;
  const chipSelect = (id, items, selected) => `<div class="chips select" id="${id}">${items.map(([v, l]) => `<button type="button" class="chip ${selected.includes(v) ? 'on' : ''}" data-act="tog-chip" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;

  // เตรียมรูปเดิม: ใส่ตัวแทนไว้ก่อน (กดบันทึกระหว่างโหลดก็ไม่ทำให้รูปเดิมหาย)
  function initImgs(imageIds) {
    formImgs = imageIds.map(id => ({ id, data: null, isNew: false, loading: true }));
    removedImgs = [];
    drawThumbs();
    if (!imageIds.length) return;
    const token = formToken;
    Promise.all(imageIds.map(getImg)).then(datas => {
      if (token !== formToken) return;
      const map = {}; imageIds.forEach((id, i) => { if (datas[i]) map[id] = datas[i]; });
      formImgs = formImgs.map(i => (i.loading ? { id: i.id, data: map[i.id] || null, isNew: false, missing: !map[i.id] } : i));
      drawThumbs();
    });
  }

  function openPnlForm(entry, date) {
    const e = entry || { date: date || today(), accountId: defaultAcc(), currency: P.lastCur, amount: '', rate: S.settings.rate, trades: null, note: '', link: '', imageIds: [], discipline: 0, moods: [] };
    openModal(`
      <h2>${entry ? 'แก้ไข' : 'บันทึก'}กำไร/ขาดทุนรายวัน</h2>
      <form id="pnlForm" data-id="${entry ? esc(entry.id) : ''}" novalidate>
        <label>วันที่<input type="date" name="date" value="${esc(e.date)}" required></label>
        ${accField(e.accountId)}
        ${seg('side', [['win', 'กำไร', 'g'], ['loss', 'ขาดทุน', 'r']], e.amount < 0 ? 'loss' : 'win')}
        ${seg('currency', [['USD', '$ USD'], ['THB', '฿ THB']], e.currency)}
        <label>จำนวนเงิน<input type="number" name="amount" inputmode="decimal" step="any" min="0" value="${e.amount === '' ? '' : Math.abs(e.amount)}" placeholder="0.00"></label>
        <label>อัตราแลกเปลี่ยน (1 USD = ? บาท)<input type="number" name="rate" inputmode="decimal" step="any" min="0" value="${e.rate || S.settings.rate}"></label>
        <label>จำนวนออเดอร์ <small class="muted">(ไม่บังคับ)</small><input type="number" name="trades" inputmode="numeric" min="0" step="1" value="${e.trades ?? ''}"></label>
        <div class="lbl">ทำตามแผนแค่ไหน <small class="muted">(ไม่บังคับ)</small></div>
        <div class="stars" id="stars">${[1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= e.discipline ? 'on' : ''}" data-act="star" data-v="${i}">★</button>`).join('')}
          <input type="hidden" name="discipline" value="${e.discipline}"></div>
        <div class="lbl">อารมณ์วันนี้ <small class="muted">(เลือกได้หลายอัน)</small></div>
        ${chipSelect('moodChips', MOODS, e.moods)}
        <label>บันทึก / เหตุผล<textarea name="note" rows="3" maxlength="2000" placeholder="เช่น XAUUSD เข้า Buy ตามแผน ชน TP">${esc(e.note)}</textarea></label>
        ${linkField(e.link)}
        ${imgSection()}
        ${formActions(entry ? 'del-pnl' : '')}
      </form>`);
    initImgs(e.imageIds);
  }

  function openTradeForm(entry, date) {
    const e = entry || {
      date: date || today(), accountId: defaultAcc(), symbol: '', side: 'buy', setups: [], entry: null, sl: null, tp: null, exit: null, lot: null,
      result: null, pnl: null, currency: P.lastTradeCur, rate: S.settings.rate, note: '', link: '', imageIds: [],
    };
    const syms = symbolsByUse();
    const setupList = [...new Set([...S.settings.setups, ...e.setups])];
    const nv = v => (v == null ? '' : v);
    openModal(`
      <h2>${entry ? 'แก้ไข' : 'บันทึก'}ออเดอร์</h2>
      <form id="tradeForm" data-id="${entry ? esc(entry.id) : ''}" novalidate>
        <div class="row2">
          <label>วันที่<input type="date" name="date" value="${esc(e.date)}"></label>
          <label>คู่เงิน<input type="text" name="symbol" list="symList" value="${esc(e.symbol)}" placeholder="XAUUSD" autocapitalize="characters" autocomplete="off" maxlength="20"></label>
        </div>
        <datalist id="symList">${syms.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
        <div class="chips quick">${syms.slice(0, 6).map(s => `<button type="button" class="chip" data-act="pick-sym" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        ${accField(e.accountId)}
        ${seg('side', [['buy', '▲ BUY', 'g'], ['sell', '▼ SELL', 'r']], e.side)}
        <div class="lbl">Setup <small class="muted">(เลือกได้หลายอัน · แก้รายการได้ในตั้งค่า)</small></div>
        ${setupList.length ? chipSelect('setupChips', setupList.map(s => [s, s]), e.setups) : '<p class="muted small">ยังไม่มี Setup — เพิ่มได้ในหน้าตั้งค่า</p>'}
        <div class="row2">
          <label>จุดเข้า<input type="number" name="entry" inputmode="decimal" step="any" value="${nv(e.entry)}"></label>
          <label>Lot<input type="number" name="lot" inputmode="decimal" step="any" min="0" value="${nv(e.lot)}"></label>
        </div>
        <div class="row3">
          <label>SL<input type="number" name="sl" inputmode="decimal" step="any" value="${nv(e.sl)}"></label>
          <label>TP<input type="number" name="tp" inputmode="decimal" step="any" value="${nv(e.tp)}"></label>
          <label>จุดออก<input type="number" name="exit" inputmode="decimal" step="any" value="${nv(e.exit)}"></label>
        </div>
        <div class="rr-info" id="rrInfo"></div>
        <div class="lbl">ผลลัพธ์</div>
        ${seg('result', RESULTS, e.result, true)}
        <div class="lbl">กำไร/ขาดทุนของออเดอร์ <small class="muted">(ไม่บังคับ · ไม่รวมกับยอดพอร์ต)</small></div>
        ${seg('pside', [['win', 'กำไร', 'g'], ['loss', 'ขาดทุน', 'r']], e.pnl < 0 ? 'loss' : 'win')}
        <div class="row2">
          <label>จำนวนเงิน<input type="number" name="amount" inputmode="decimal" step="any" min="0" value="${e.pnl == null ? '' : Math.abs(e.pnl)}" placeholder="0.00"></label>
          <label>สกุลเงิน<select name="currency"><option value="USD" ${e.currency === 'USD' ? 'selected' : ''}>$ USD</option><option value="THB" ${e.currency === 'THB' ? 'selected' : ''}>฿ THB</option></select></label>
        </div>
        <input type="hidden" name="rate" value="${e.rate || S.settings.rate}">
        <label>บันทึก / บทเรียน<textarea name="note" rows="3" maxlength="2000" placeholder="เช่น เข้าตาม OB H1 รอ CHoCH M15 / ออกเร็วไปเพราะกลัว">${esc(e.note)}</textarea></label>
        ${linkField(e.link)}
        ${imgSection()}
        ${formActions(entry ? 'del-trade' : '')}
      </form>`);
    initImgs(e.imageIds);
    updateRR();
  }

  function updateRR() {
    const f = $('#tradeForm'); if (!f) return;
    const g = n => { const v = f.elements[n].value.trim(); return v === '' || !Number.isFinite(+v) ? null : +v; };
    const t = { entry: g('entry'), sl: g('sl'), tp: g('tp'), exit: g('exit'), side: f.elements.side.value, result: f.elements.result.value || null };
    const parts = [];
    if (t.entry != null && t.sl != null && Math.abs(t.entry - t.sl) > 0) {
      parts.push(`ระยะ SL ${fmtNum(Math.abs(t.entry - t.sl))}`);
      const rr = plannedRR(t); if (rr != null) parts.push(`RR แผน 1:${rr.toFixed(2)}`);
      const r = tradeR(t); if (r != null) parts.push(`ผลจริง <b class="${cls(r)}">${fmtR(r)}</b>`);
      if ((t.side === 'buy' && t.sl > t.entry) || (t.side === 'sell' && t.sl < t.entry)) parts.push('<span class="neg">⚠️ SL อยู่ผิดฝั่ง</span>');
    }
    $('#rrInfo').innerHTML = parts.join(' · ') || '<span class="muted">ใส่จุดเข้า + SL แล้วระบบคำนวณ R ให้อัตโนมัติ</span>';
  }

  function drawThumbs() {
    const el = $('#thumbs'); if (!el) return;
    el.innerHTML = formImgs.map(i => `<div class="thumb">
      ${i.data ? `<img src="${esc(i.data)}" data-act="view-img" alt="">` : `<div class="ph">${i.loading ? 'กำลังโหลด...' : 'โหลดรูปไม่ได้'}</div>`}
      <button type="button" class="x" data-act="rm-img" data-id="${esc(i.id)}" aria-label="ลบรูป">✕</button></div>`).join('');
  }

  function openCashForm(entry) {
    const e = entry || { date: today(), accountId: defaultAcc(), type: 'deposit', currency: P.lastCashCur, amount: '', rate: S.settings.rate, note: '' };
    openModal(`
      <h2>${entry ? 'แก้ไข' : 'บันทึก'}ฝาก/ถอน</h2>
      <form id="cashForm" data-id="${entry ? esc(entry.id) : ''}" novalidate>
        <label>วันที่<input type="date" name="date" value="${esc(e.date)}" required></label>
        ${accField(e.accountId)}
        ${seg('type', [['deposit', 'ฝากเงิน', 'g'], ['withdraw', 'ถอนเงิน', 'r']], e.type)}
        ${seg('currency', [['THB', '฿ THB'], ['USD', '$ USD']], e.currency)}
        <label>จำนวนเงิน<input type="number" name="amount" inputmode="decimal" step="any" min="0" value="${e.amount}" placeholder="0.00"></label>
        <label>อัตราแลกเปลี่ยน (1 USD = ? บาท)<input type="number" name="rate" inputmode="decimal" step="any" min="0" value="${e.rate || S.settings.rate}"></label>
        <label>หมายเหตุ<input type="text" name="note" maxlength="300" value="${esc(e.note)}" placeholder="เช่น โอนผ่านธนาคาร"></label>
        ${formActions(entry ? 'del-cash' : '')}
      </form>`);
  }

  function openAccForm(acc) {
    openModal(`
      <h2>${acc ? 'แก้ไขบัญชี' : 'เพิ่มบัญชีเทรด'}</h2>
      <form id="accForm" data-id="${acc ? esc(acc.id) : ''}" novalidate>
        <label>ชื่อบัญชี<input type="text" name="name" maxlength="60" value="${esc(acc ? acc.name : '')}" placeholder="เช่น บัญชีหลัก, Cent"></label>
        <label>โบรกเกอร์ <small class="muted">(ไม่บังคับ)</small><input type="text" name="broker" maxlength="60" value="${esc(acc ? acc.broker : '')}"></label>
        ${formActions(acc && S.accounts.length > 1 ? 'del-acc' : '')}
      </form>`);
  }

  function openDay(date) {
    const rows = S.pnl.filter(p => inAcc(p) && p.date === date).sort(byCreated);
    const trades = S.trades.filter(t => inAcc(t) && t.date === date).sort(byCreated);
    const tot = sum(rows.map(p => val(p)));
    openModal(`
      <h2>${fmtDate(date)}</h2>
      ${rows.length ? `<div class="day-total">รวม <b class="${cls(tot)}">${fmtMoney(tot, undefined, true)}</b></div>${rows.map(pnlItem).join('')}`
        : '<div class="empty small-empty">ยังไม่มีกำไร/ขาดทุนวันนี้</div>'}
      ${trades.length ? `<h3 class="sub-h">ออเดอร์ (${trades.length})</h3><div id="dayTrades">${trades.map(tradeItem).join('')}</div>` : ''}
      <div class="actions wrap"><span class="grow"></span>
        <button class="btn" data-act="close">ปิด</button>
        <button class="btn" data-act="add-trade-on" data-date="${esc(date)}">+ ออเดอร์</button>
        <button class="btn primary" data-act="add-on" data-date="${esc(date)}">+ รายวัน</button></div>`);
    loadThumbs($('#sheet'));
  }

  function openAddMenu() {
    openModal(`
      <h2>บันทึกอะไร?</h2>
      <div class="menu-list">
        <button class="menu-btn" data-act="add-pnl"><span>📈</span><div><b>กำไร/ขาดทุนรายวัน</b><small>ยอดรวมของวัน (นับเข้าพอร์ต)</small></div></button>
        <button class="menu-btn" data-act="add-trade"><span>🎯</span><div><b>ออเดอร์</b><small>เก็บรูป จุดเข้า/SL/TP ไว้ทบทวน</small></div></button>
        <button class="menu-btn" data-act="add-cash"><span>💰</span><div><b>ฝาก/ถอน</b><small>เงินเข้า-ออกพอร์ต</small></div></button>
      </div>
      <div class="actions"><span class="grow"></span><button class="btn" data-act="close">ยกเลิก</button></div>`);
  }

  // =====================================================================
  //  images
  // =====================================================================
  const imgCache = new Map();
  function getImg(id) {
    if (imgCache.has(id)) return imgCache.get(id);
    const p = store.get('images', id).then(r => { const im = cleanImg(r); if (!im) imgCache.delete(id); return im ? im.data : null; })
      .catch(() => { imgCache.delete(id); return null; });
    imgCache.set(id, p);
    if (imgCache.size > 80) imgCache.delete(imgCache.keys().next().value);
    return p;
  }
  function loadThumbs(root) {
    $$('.tthumb[data-img]', root).forEach(el => {
      getImg(el.dataset.img).then(d => { if (d && el.isConnected) { el.style.backgroundImage = `url("${d}")`; el.classList.add('ok'); } });
    });
  }

  async function compressImage(file) {
    const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(file); });
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('decode')); i.src = url; });
    if (!img.width || !img.height) throw new Error('empty image');
    let maxW = 1600, q = 0.8, out = '';
    for (let k = 0; k < 8; k++) {
      const sc = Math.min(1, maxW / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.width * sc)); cv.height = Math.max(1, Math.round(img.height * sc));
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, 0, 0, cv.width, cv.height);
      out = cv.toDataURL('image/jpeg', q);
      if (out.length < 700000) return out; // Firestore จำกัด 1MB ต่อเอกสาร
      maxW *= 0.8; q = Math.max(0.5, q - 0.08);
    }
    if (out.length >= 900000) throw new Error('too large');
    return out;
  }

  const MAX_IMGS = 10;
  async function addFiles(files) {
    const token = formToken;
    let added = 0;
    for (const f of files) {
      if (!f || !/^image\//.test(f.type)) continue;
      if (formImgs.length >= MAX_IMGS) { toast(`แนบได้สูงสุด ${MAX_IMGS} รูปต่อรายการ`); break; }
      try {
        const data = await compressImage(f);
        if (token !== formToken) return added;
        formImgs.push({ id: uid(), data, isNew: true }); added++;
        drawThumbs();
      } catch (e) { console.warn(e); toast('อ่านรูปไม่ได้ (ลองแคปใหม่เป็น PNG/JPG)'); }
    }
    return added;
  }
  async function saveNewImages(ownerId, imgs) {
    for (const im of imgs.filter(i => i.isNew)) {
      await store.put('images', { id: im.id, pnlId: ownerId, data: im.data, createdAt: Date.now() });
      imgCache.set(im.id, Promise.resolve(im.data));
    }
  }
  async function removeImages(list) {
    for (const id of list) { imgCache.delete(id); await store.remove('images', id).catch(() => {}); }
  }

  // =====================================================================
  //  save / delete
  // =====================================================================
  async function runBusy(btn, label, fn) {
    if (busy) return false;
    busy = true;
    const t = btn && btn.textContent;
    if (btn) { btn.disabled = true; btn.textContent = label; }
    try { await fn(); return true; }
    catch (err) { console.error(err); toast('ไม่สำเร็จ: ' + errMsg(err), 4000); return false; }
    finally { busy = false; if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = t; } }
  }
  const finish = msg => { closeModal(); render(); toast(msg); };

  function readCommon(fd) {
    const date = String(fd.get('date') || '');
    if (!DATE_RE.test(date)) { toast('กรุณาเลือกวันที่'); return null; }
    const accountId = String(fd.get('accountId') || '');
    if (!S.accounts.some(a => a.id === accountId)) { toast('ไม่พบบัญชีที่เลือก'); return null; }
    const rateRaw = String(fd.get('rate') || '').trim();
    const rate = rateRaw === '' ? S.settings.rate : posNum(rateRaw);
    if (!rate) { toast('อัตราแลกเปลี่ยนต้องมากกว่า 0'); return null; }
    return { date, accountId, rate, currency: cur2(fd.get('currency')) };
  }
  function readLink(fd) {
    const raw = String(fd.get('link') || '').trim(), link = safeUrl(raw);
    if (raw && !link) { toast('ลิงก์ต้องขึ้นต้นด้วย https://'); return null; }
    return link;
  }

  async function submitPnl(form) {
    const fd = new FormData(form), id = form.dataset.id;
    const old = id ? S.pnl.find(p => p.id === id) : null;
    if (id && !old) { toast('รายการนี้ถูกลบไปแล้ว'); closeModal(); return; }
    const c = readCommon(fd); if (!c) return;
    const amt = parseFloat(fd.get('amount'));
    if (!(amt >= 0) || !Number.isFinite(amt)) return toast('กรุณาใส่จำนวนเงิน');
    const tr = String(fd.get('trades') || '').trim();
    const trades = tr === '' ? null : parseInt(tr, 10);
    if (trades !== null && !(trades >= 0)) return toast('จำนวนออเดอร์ไม่ถูกต้อง');
    const link = readLink(fd); if (link === null) return;
    if (formImgs.some(i => i.loading)) return toast('รอโหลดรูปเดิมสักครู่');
    const imgs = formImgs.slice(), removed = removedImgs.slice();
    const rec = cleanPnl({
      id: id || uid(), ...c,
      amount: fd.get('side') === 'loss' ? -amt : amt,
      trades, note: String(fd.get('note') || '').trim(), link,
      discipline: parseInt(fd.get('discipline'), 10) || 0,
      moods: $$('#moodChips .chip.on', form).map(b => b.dataset.v),
      imageIds: imgs.map(i => i.id),
      createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now(),
    });
    const ok = await runBusy(form.querySelector('[type=submit]'), 'กำลังบันทึก...', async () => {
      await saveNewImages(rec.id, imgs);
      await store.put('pnl', rec);
      await removeImages(removed);
      upsert(S.pnl, rec);
      if (P.lastCur !== rec.currency) { P.lastCur = rec.currency; savePrefs(); }
    });
    if (!ok) return;
    finish('บันทึกแล้ว ✓');
    const risk = rec.date === today() ? riskStatus(compute()) : null;
    if (risk && risk.ratio >= 1) toast('🛑 ขาดทุนวันนี้ถึงลิมิตแล้ว หยุดเทรดก่อนนะครับ', 5000);
  }

  async function submitTrade(form) {
    const fd = new FormData(form), id = form.dataset.id;
    const old = id ? S.trades.find(t => t.id === id) : null;
    if (id && !old) { toast('ออเดอร์นี้ถูกลบไปแล้ว'); closeModal(); return; }
    const c = readCommon(fd); if (!c) return;
    const symbol = String(fd.get('symbol') || '').toUpperCase().replace(/\s+/g, '');
    if (!symbol) return toast('กรุณาใส่คู่เงิน');
    const num = n => { const v = String(fd.get(n) || '').trim(); return v === '' ? null : Number.isFinite(+v) ? +v : NaN; };
    const nums = { entry: num('entry'), sl: num('sl'), tp: num('tp'), exit: num('exit'), lot: num('lot') };
    if (Object.values(nums).some(Number.isNaN)) return toast('ตัวเลขราคา/lot ไม่ถูกต้อง');
    const amtRaw = String(fd.get('amount') || '').trim();
    let pnl = null;
    if (amtRaw !== '') {
      const a = +amtRaw;
      if (!(a >= 0) || !Number.isFinite(a)) return toast('จำนวนเงินไม่ถูกต้อง');
      pnl = fd.get('pside') === 'loss' ? -a : a;
    }
    const link = readLink(fd); if (link === null) return;
    if (formImgs.some(i => i.loading)) return toast('รอโหลดรูปเดิมสักครู่');
    const imgs = formImgs.slice(), removed = removedImgs.slice();
    const rec = cleanTrade({
      id: id || uid(), ...c, symbol, side: fd.get('side'), ...nums,
      setups: $$('#setupChips .chip.on', form).map(b => b.dataset.v),
      result: fd.get('result') || null, pnl,
      note: String(fd.get('note') || '').trim(), link, imageIds: imgs.map(i => i.id),
      createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now(),
    });
    if (!rec) return toast('ข้อมูลไม่ถูกต้อง');
    const ok = await runBusy(form.querySelector('[type=submit]'), 'กำลังบันทึก...', async () => {
      await saveNewImages(rec.id, imgs);
      await store.put('trades', rec);
      await removeImages(removed);
      upsert(S.trades, rec);
      if (P.lastTradeCur !== rec.currency) { P.lastTradeCur = rec.currency; savePrefs(); }
    });
    if (ok) finish('บันทึกออเดอร์แล้ว ✓');
  }

  async function submitCash(form) {
    const fd = new FormData(form), id = form.dataset.id;
    const old = id ? S.cash.find(p => p.id === id) : null;
    if (id && !old) { toast('รายการนี้ถูกลบไปแล้ว'); closeModal(); return; }
    const c = readCommon(fd); if (!c) return;
    const amt = parseFloat(fd.get('amount'));
    if (!(amt > 0) || !Number.isFinite(amt)) return toast('กรุณาใส่จำนวนเงินมากกว่า 0');
    const rec = cleanCash({
      id: id || uid(), ...c, type: fd.get('type') === 'withdraw' ? 'withdraw' : 'deposit', amount: amt,
      note: String(fd.get('note') || '').trim(), createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now(),
    });
    const ok = await runBusy(form.querySelector('[type=submit]'), 'กำลังบันทึก...', async () => {
      await store.put('cash', rec);
      upsert(S.cash, rec);
      if (P.lastCashCur !== rec.currency) { P.lastCashCur = rec.currency; savePrefs(); }
    });
    if (ok) finish('บันทึกแล้ว ✓');
  }

  async function submitAcc(form) {
    const fd = new FormData(form), id = form.dataset.id;
    const old = id ? S.accounts.find(a => a.id === id) : null;
    const name = String(fd.get('name') || '').trim();
    if (!name) return toast('กรุณาใส่ชื่อบัญชี');
    if (S.accounts.some(a => a.id !== id && a.name.toLowerCase() === name.toLowerCase())) return toast('มีบัญชีชื่อนี้อยู่แล้ว');
    const rec = { ...(old || { id: uid(), createdAt: Date.now() }), name, broker: String(fd.get('broker') || '').trim() };
    const ok = await runBusy(form.querySelector('[type=submit]'), 'กำลังบันทึก...', async () => {
      await store.put('accounts', rec);
      upsert(S.accounts, rec);
    });
    if (ok) finish('บันทึกแล้ว ✓');
  }

  async function deleteRecord(btn, col, formId, label) {
    const fid = $('#' + formId).dataset.id, rec = S[col].find(x => x.id === fid);
    if (!rec) { closeModal(); return; }
    if (!(await confirmBox(label, 'ลบ'))) return;
    const ok = await runBusy(btn, 'กำลังลบ...', async () => {
      await store.remove(col, fid);
      if (rec.imageIds) await removeImages(rec.imageIds);
      S[col] = S[col].filter(x => x.id !== fid);
    });
    if (ok) finish('ลบแล้ว');
  }

  async function deleteAccount(btn) {
    const id = $('#accForm').dataset.id, acc = S.accounts.find(a => a.id === id);
    if (!acc || S.accounts.length < 2) return;
    const pnl = S.pnl.filter(p => p.accountId === id), cash = S.cash.filter(c => c.accountId === id), trades = S.trades.filter(t => t.accountId === id);
    const n = pnl.length + cash.length + trades.length;
    const msg = n
      ? `ลบบัญชี "${acc.name}"? รายการของบัญชีนี้จะถูกลบไปด้วย: กำไร/ขาดทุน ${pnl.length}, ฝาก/ถอน ${cash.length}, ออเดอร์ ${trades.length} (กู้คืนไม่ได้ ยกเว้นมีไฟล์สำรอง)`
      : `ลบบัญชี "${acc.name}"?`;
    if (!(await confirmBox(msg, 'ลบบัญชี'))) return;
    const ok = await runBusy(btn, 'กำลังลบ...', async () => {
      // ลบรายการก่อน แล้วค่อยลบบัญชี (ถ้าล้มกลางทาง บัญชียังอยู่ให้ลบซ้ำได้)
      for (const [col, list] of [['pnl', pnl], ['trades', trades], ['cash', cash]]) {
        for (const r of list) {
          if (r.imageIds) await removeImages(r.imageIds);
          await store.remove(col, r.id);
        }
      }
      await store.remove('accounts', id);
      S.pnl = S.pnl.filter(p => p.accountId !== id);
      S.cash = S.cash.filter(c => c.accountId !== id);
      S.trades = S.trades.filter(t => t.accountId !== id);
      S.accounts = S.accounts.filter(a => a.id !== id);
      if (P.account === id) { P.account = 'all'; savePrefs(); }
    });
    if (ok) finish('ลบบัญชีแล้ว');
  }

  // =====================================================================
  //  สรุปเดือนเป็นรูปภาพ
  // =====================================================================
  function releaseSummary() { if (summary) { URL.revokeObjectURL(summary.url); summary = null; } }

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  async function drawSummary(mk) {
    try { await Promise.race([document.fonts.load('700 40px "Noto Sans Thai"'), new Promise(r => setTimeout(r, 1500))]); } catch { /* ignore */ }
    const cur = P.cur, F = (w, s) => `${w} ${s}px "Noto Sans Thai", sans-serif`;
    const W = 1080, H = 1350, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#12304d'); g.addColorStop(0.55, '#0b1220'); g.addColorStop(1, '#0b1220');
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    const pnl = S.pnl.filter(p => inAcc(p) && p.date.startsWith(mk));
    const byDay = {};
    pnl.forEach(p => { byDay[p.date] = (byDay[p.date] || 0) + val(p); });
    const days = Object.values(byDay).map(round2);
    const tot = sum(days), w = days.filter(v => v > 0).length, l = days.filter(v => v < 0).length;
    const best = days.length ? Math.max(...days) : 0, worst = days.length ? Math.min(...days) : 0;
    const before = `${mk}-01`;
    const startBal = sum(S.cash.filter(c => inAcc(c) && c.date < before).map(c => cashVal(c))) + sum(S.pnl.filter(p => inAcc(p) && p.date < before).map(p => val(p)));
    const nTrades = S.trades.filter(t => inAcc(t) && t.date.startsWith(mk)).length;
    const color = v => (round2(v) > 0 ? '#22c55e' : round2(v) < 0 ? '#ef4444' : '#e6edf7');

    x.textBaseline = 'alphabetic';
    x.fillStyle = '#8b9bb4'; x.font = F(500, 38); x.fillText('สรุปผลการเทรด', 70, 105);
    x.fillStyle = '#e6edf7'; x.font = F(700, 66); x.fillText(monthTitle(mk), 70, 185);
    if (P.account !== 'all') { x.fillStyle = '#8b9bb4'; x.font = F(500, 32); x.textAlign = 'right'; x.fillText(accName(P.account), W - 70, 105); x.textAlign = 'left'; }

    x.fillStyle = color(tot); x.font = F(700, 104); x.fillText(fmtMoney(tot, cur, true), 70, 320);
    if (startBal > 0) { x.fillStyle = '#8b9bb4'; x.font = F(500, 36); x.fillText(`${tot >= 0 ? '+' : ''}${((tot / startBal) * 100).toFixed(2)}% จากยอดต้นเดือน`, 70, 375); }

    const boxes = [
      ['วันที่เทรด', `${days.length} วัน`, '#e6edf7'],
      ['Win rate', days.length ? fmtPct((w / days.length) * 100) : '-', '#e6edf7'],
      ['วันกำไร / ขาดทุน', `${w} / ${l}`, '#e6edf7'],
      ['วันที่ดีที่สุด', fmtMoney(best, cur, true), color(best)],
      ['วันที่แย่ที่สุด', fmtMoney(worst, cur, true), color(worst)],
      ['ออเดอร์ที่บันทึก', `${nTrades}`, '#e6edf7'],
    ];
    const bw = 300, bh = 112, gx = 20, by0 = 415;
    boxes.forEach(([lab, v, col], i) => {
      const bx = 70 + (i % 3) * (bw + gx), byy = by0 + Math.floor(i / 3) * (bh + gx);
      x.fillStyle = 'rgba(26,37,57,.9)'; rrect(x, bx, byy, bw, bh, 18); x.fill();
      x.fillStyle = '#8b9bb4'; x.font = F(500, 26); x.fillText(lab, bx + 22, byy + 42);
      x.fillStyle = col; x.font = F(700, 38); x.fillText(v, bx + 22, byy + 90);
    });

    // ปฏิทิน
    const [y, m] = mk.split('-').map(Number);
    const n = new Date(y, m, 0).getDate(), off = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const cw = 128, ch = 84, cg = 8, cx0 = 70, cy0 = 720;
    x.textAlign = 'center';
    ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'].forEach((d, i) => { x.fillStyle = '#8b9bb4'; x.font = F(500, 26); x.fillText(d, cx0 + i * (cw + cg) + cw / 2, cy0 - 14); });
    for (let d = 1; d <= n; d++) {
      const idx = off + d - 1, col = idx % 7, row = Math.floor(idx / 7);
      const bx = cx0 + col * (cw + cg), byy = cy0 + row * (ch + cg);
      const v = byDay[`${mk}-${pad(d)}`];
      x.fillStyle = v === undefined ? 'rgba(26,37,57,.9)' : round2(v) > 0 ? 'rgba(34,197,94,.28)' : round2(v) < 0 ? 'rgba(239,68,68,.28)' : 'rgba(148,163,184,.2)';
      rrect(x, bx, byy, cw, ch, 12); x.fill();
      x.fillStyle = '#8b9bb4'; x.font = F(500, 22); x.fillText(String(d), bx + cw / 2, byy + 30);
      if (v !== undefined) { x.fillStyle = color(v); x.font = F(700, 26); x.fillText(compact(v), bx + cw / 2, byy + 66); }
    }
    x.textAlign = 'left';
    x.fillStyle = '#5b6b84'; x.font = F(500, 24); x.fillText(`P/L Journal · ${cur} · สร้างเมื่อ ${fmtTs(Date.now())}`, 70, H - 40);
    return new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('สร้างรูปไม่สำเร็จ'))), 'image/png'));
  }

  async function openSummary() {
    toast('กำลังสร้างรูป...');
    const blob = await drawSummary(calMonth);
    const name = `pnl-summary-${calMonth}.png`;
    let canShare = false;
    try { canShare = !!(navigator.canShare && navigator.canShare({ files: [new File([blob], name, { type: 'image/png' })] })); } catch { /* ignore */ }
    openModal(`
      <h2>สรุป ${monthTitle(calMonth)}</h2>
      <img class="summary-img" id="sumImg" alt="สรุปผลเดือน">
      <div class="actions"><span class="grow"></span>
        <button class="btn" data-act="close">ปิด</button>
        <button class="btn ${canShare ? '' : 'primary'}" data-act="dl-summary">⬇️ บันทึกรูป</button>
        ${canShare ? '<button class="btn primary" data-act="share-summary">📤 แชร์</button>' : ''}
      </div>`);
    summary = { blob, name, url: URL.createObjectURL(blob) };
    $('#sumImg').src = summary.url;
  }

  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // =====================================================================
  //  backup
  // =====================================================================
  async function doExport(btn, withImg) {
    if (withImg === undefined) withImg = !$('#expImg') || $('#expImg').checked;
    const ok = await runBusy(btn, 'กำลังเตรียม...', async () => {
      const data = {
        app: 'ma3-pnl', version: 2, exportedAt: new Date().toISOString(),
        settings: S.settings, accounts: S.accounts, pnl: S.pnl, cash: S.cash, trades: S.trades,
        images: withImg ? (await store.list('images')).map(cleanImg).filter(Boolean) : [],
      };
      const saved = await saveFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), `pnl-backup-${today()}.json`, 'ไฟล์สำรองข้อมูล P/L');
      if (!saved) throw new Error('ยกเลิกแล้ว');
      S.settings.lastBackup = Date.now(); S.settings.backupSnooze = 0;
      saveSettings();
    });
    if (ok) { toast('ส่งออกไฟล์สำรองแล้ว ✓'); render(); }
  }

  // บันทึกไฟล์: มือถือใช้เมนูแชร์ (บันทึกลงไฟล์/ส่งไลน์ได้ และใช้ได้ในแอปหน้าจอโฮม iPhone) คอมใช้ดาวน์โหลด
  // คืนค่า false ถ้าผู้ใช้กดยกเลิก
  async function saveFile(blob, name, title) {
    const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.canShare) {
      const file = new File([blob], name, { type: blob.type });
      let can = false;
      try { can = navigator.canShare({ files: [file] }); } catch { /* ignore */ }
      if (can) {
        try { await navigator.share({ files: [file], title }); return true; }
        catch (err) { if (err && err.name === 'AbortError') return false; /* อื่นๆ → ดาวน์โหลดแทน */ }
      }
    }
    downloadBlob(blob, name);
    return true;
  }

  async function doImport(file) {
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { return toast('ไฟล์ไม่ถูกต้อง'); }
    if (!data || data.app !== 'ma3-pnl') return toast('ไม่ใช่ไฟล์สำรองของแอปนี้');
    const rows = {};
    let bad = 0;
    for (const col of ['accounts', 'pnl', 'cash', 'trades', 'images']) {
      const src = Array.isArray(data[col]) ? data[col] : [];
      rows[col] = src.map(CLEAN[col]).filter(Boolean);
      bad += src.length - rows[col].length;
    }
    const accIds = new Set([...S.accounts, ...rows.accounts].map(a => a.id));
    for (const r of [...rows.pnl, ...rows.cash, ...rows.trades]) {
      if (!accIds.has(r.accountId)) { rows.accounts.push({ id: r.accountId, name: 'บัญชีนำเข้า ' + r.accountId.slice(0, 6), broker: '', createdAt: Date.now() }); accIds.add(r.accountId); }
    }
    const n = rows.pnl.length + rows.cash.length + rows.trades.length;
    if (!(await confirmBox(`นำเข้า ${n} รายการ (ออเดอร์ ${rows.trades.length}), บัญชี ${rows.accounts.length}, รูป ${rows.images.length} รูป${bad ? ` (ข้าม ${bad} รายการที่ข้อมูลไม่ครบ)` : ''}? รายการเดิมที่ id ซ้ำจะถูกเขียนทับ`, 'นำเข้า'))) return;
    const total = rows.accounts.length + n + rows.images.length;
    let done = 0;
    const ok = await runBusy(null, '', async () => {
      for (const col of ['accounts', 'images', 'pnl', 'cash', 'trades']) {
        for (const r of rows[col]) {
          await store.put(col, r);
          if (++done % 20 === 0) toast(`กำลังนำเข้า ${done}/${total}...`);
        }
      }
      if (data.settings && Array.isArray(data.settings.setups)) {
        S.settings.setups = [...new Set([...S.settings.setups, ...data.settings.setups.map(s => String(s).trim()).filter(Boolean)])].slice(0, 50);
        saveSettings();
      }
      if (store.mode === 'local') await loadLocal();
      else { for (const col of ['accounts', 'pnl', 'cash', 'trades']) for (const r of rows[col]) upsert(S[col], r); render(); }
    });
    if (ok) toast('นำเข้าเรียบร้อย ✓');
  }

  // =====================================================================
  //  PIN lock (เฉพาะเครื่องนี้)
  // =====================================================================
  const PIN_KEY = 'ma3-pin';
  const pinSupported = () => !!(window.crypto && crypto.subtle && window.isSecureContext);
  const pinCfg = () => {
    try { const c = JSON.parse(localStorage.getItem(PIN_KEY)); return c && c.hash && c.salt && c.len ? c : null; } catch { return null; }
  };
  async function hashPin(pin, salt) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
    return [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  let pinState = null, locked = false, pinFails = 0, pinBlockedUntil = 0, hiddenAt = 0;

  function openPin(opts) {
    pinState = { buf: '', ...opts };
    drawPin('');
    $('#lock').classList.remove('hidden');
  }
  function drawPin(msg) {
    const s = pinState; if (!s) return;
    const len = s.auto || 6;
    $('#lock').innerHTML = `<div class="lock-box">
      <div class="lock-logo">🔒</div>
      <div class="lock-title">${esc(s.title)}</div>
      <div class="dots">${Array.from({ length: len }, (_, i) => `<i class="${i < s.buf.length ? 'on' : ''}"></i>`).join('')}</div>
      <div class="lock-msg">${esc(msg || s.sub || '')}</div>
      <div class="keypad">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button data-act="pin-key" data-v="${d}">${d}</button>`).join('')}
        ${s.forgot ? '<button class="txt" data-act="pin-forgot">ลืม PIN</button>' : s.cancel ? '<button class="txt" data-act="pin-cancel">ยกเลิก</button>' : '<span></span>'}
        <button data-act="pin-key" data-v="0">0</button>
        <button class="txt" data-act="pin-del">⌫</button>
      </div>
      ${s.auto ? '' : `<button class="btn primary big" data-act="pin-ok" ${s.buf.length >= 4 ? '' : 'disabled'}>ตกลง</button>`}
    </div>`;
  }
  function closePin() { pinState = null; $('#lock').classList.add('hidden'); $('#lock').innerHTML = ''; }
  async function pinSubmit() {
    const s = pinState; if (!s) return;
    const pin = s.buf;
    const r = await s.onSubmit(pin);
    if (r === true || pinState !== s) return;
    s.buf = '';
    drawPin(typeof r === 'string' ? r : '');
    const box = $('.lock-box'); if (box) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
  }
  function pinPress(d) {
    const s = pinState; if (!s) return;
    const max = s.auto || 6;
    if (s.buf.length >= max) return;
    s.buf += d;
    drawPin('');
    if (s.auto && s.buf.length === s.auto) setTimeout(pinSubmit, 80);
  }

  function lockApp() {
    const cfg = pinCfg(); if (!cfg || !pinSupported()) return;
    locked = true;
    openPin({
      title: 'ใส่ PIN เพื่อเปิดแอป', auto: cfg.len,
      onSubmit: async pin => {
        if (Date.now() < pinBlockedUntil) return `ใส่ผิดหลายครั้ง รอ ${Math.ceil((pinBlockedUntil - Date.now()) / 1000)} วินาที`;
        if (await hashPin(pin, cfg.salt) === cfg.hash) { pinFails = 0; locked = false; closePin(); return true; }
        if (++pinFails >= 5) { pinFails = 0; pinBlockedUntil = Date.now() + 30000; return 'ผิด 5 ครั้ง รอ 30 วินาที'; }
        return 'PIN ไม่ถูกต้อง';
      },
      forgot: forgotPin,
    });
  }
  async function forgotPin() {
    const cloud = store && store.mode === 'cloud';
    const msg = cloud
      ? 'ลืม PIN? ระบบจะออกจากระบบและล้าง PIN ของเครื่องนี้ จากนั้นล็อกอิน Google ใหม่ได้ตามปกติ (ข้อมูลไม่หาย)'
      : 'ลืม PIN? ระบบจะล้าง PIN ของเครื่องนี้ (ข้อมูลไม่หาย)';
    $('#dialog').classList.add('on-top');
    const ok = await confirmBox(msg, cloud ? 'ออกจากระบบ' : 'ล้าง PIN');
    $('#dialog').classList.remove('on-top');
    if (!ok) return;
    try { localStorage.removeItem(PIN_KEY); } catch { /* ignore */ }
    locked = false; closePin();
    if (cloud) store.signOut();
  }

  function setPinFlow(after) {
    openPin({
      title: 'ตั้ง PIN ใหม่ (4–6 หลัก)', cancel: true,
      onSubmit: async first => {
        if (first.length < 4) return 'ต้องมีอย่างน้อย 4 หลัก';
        openPin({
          title: 'ใส่ PIN อีกครั้งเพื่อยืนยัน', auto: first.length, cancel: true,
          onSubmit: async second => {
            if (second !== first) { setTimeout(() => setPinFlow(after), 900); return 'PIN ไม่ตรงกัน ลองใหม่'; }
            const salt = uid() + uid();
            try { localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash: await hashPin(first, salt), len: first.length, after })); }
            catch { return 'บันทึก PIN ไม่ได้'; }
            closePin(); render(); toast('ตั้ง PIN แล้ว ✓');
            return true;
          },
        });
        return true;
      },
    });
  }
  function verifyPinThen(title, fn) {
    const cfg = pinCfg(); if (!cfg) return fn();
    openPin({
      title, auto: cfg.len, cancel: true,
      onSubmit: async pin => {
        if (await hashPin(pin, cfg.salt) !== cfg.hash) return 'PIN ไม่ถูกต้อง';
        closePin(); fn(); return true;
      },
    });
  }

  // =====================================================================
  //  events
  // =====================================================================
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-act],[data-tab]');
    if (!t) {
      if (e.target.id === 'modal') closeModal();
      else if (e.target.closest('#viewer')) hideViewer();
      return;
    }
    if (t.tagName === 'A') e.preventDefault();
    if (t.dataset.tab) {
      if (modalOpen()) closeModal();
      if (tab !== t.dataset.tab) { tab = t.dataset.tab; render(); }
      window.scrollTo(0, 0); return;
    }
    const id = t.dataset.id;
    switch (t.dataset.act) {
      // --- pin keypad ---
      case 'pin-key': pinPress(t.dataset.v); break;
      case 'pin-del': if (pinState) { pinState.buf = pinState.buf.slice(0, -1); drawPin(''); } break;
      case 'pin-ok': pinSubmit(); break;
      case 'pin-cancel': closePin(); break;
      case 'pin-forgot': forgotPin(); break;
      case 'pin-set': setPinFlow(1); break;
      case 'pin-change': verifyPinThen('ใส่ PIN เดิม', () => setPinFlow((pinCfg() || {}).after ?? 1)); break;
      case 'pin-remove': verifyPinThen('ใส่ PIN เพื่อปิดการล็อก', () => { localStorage.removeItem(PIN_KEY); render(); toast('ปิด PIN แล้ว'); }); break;

      // --- navigation ---
      case 'cur': P.cur = t.dataset.v; savePrefs(); render(); break;
      case 'cal-prev': calMonth = shiftMonth(calMonth, -1); render(); break;
      case 'cal-next': calMonth = shiftMonth(calMonth, 1); render(); break;
      case 'list-prev': listMonth = shiftMonth(listMonth, -1); renderPnlBody(); break;
      case 'list-next': listMonth = shiftMonth(listMonth, 1); renderPnlBody(); break;
      case 'tlist-prev': tradeMonth = shiftMonth(tradeMonth, -1); renderTradesBody(); break;
      case 'tlist-next': tradeMonth = shiftMonth(tradeMonth, 1); renderTradesBody(); break;
      case 'tscope':
        tradeScope = t.dataset.v;
        $$('[data-act=tscope]').forEach(b => b.classList.toggle('active', b === t));
        renderTradesBody(); break;
      case 'day': openDay(t.dataset.date); break;

      // --- open forms ---
      case 'add':
        if (busy) break;
        if (tab === 'cash') openCashForm();
        else if (tab === 'trades') openTradeForm();
        else if (tab === 'pnl') openPnlForm();
        else openAddMenu();
        break;
      case 'add-pnl': openPnlForm(); break;
      case 'add-trade': openTradeForm(); break;
      case 'add-cash': openCashForm(); break;
      case 'add-on': openPnlForm(null, t.dataset.date); break;
      case 'add-trade-on': openTradeForm(null, t.dataset.date); break;
      case 'edit-pnl': { const p = S.pnl.find(x => x.id === id); p ? openPnlForm(p) : toast('ไม่พบรายการ'); break; }
      case 'edit-trade': { const p = S.trades.find(x => x.id === id); p ? openTradeForm(p) : toast('ไม่พบออเดอร์'); break; }
      case 'edit-cash': { const p = S.cash.find(x => x.id === id); p ? openCashForm(p) : toast('ไม่พบรายการ'); break; }
      case 'add-acc': openAccForm(); break;
      case 'edit-acc': { const a = S.accounts.find(x => x.id === id); if (a) openAccForm(a); break; }
      case 'close': closeModal(); break;

      // --- form controls ---
      case 'seg': {
        const sg = t.closest('.seg'), inp = $('input[type=hidden]', sg);
        if (sg.dataset.optional && t.classList.contains('active')) { t.classList.remove('active'); inp.value = ''; }
        else { $$('button', sg).forEach(b => b.classList.toggle('active', b === t)); inp.value = t.dataset.v; }
        updateRR();
        break;
      }
      case 'tog-chip': t.classList.toggle('on'); break;
      case 'star': {
        const box = t.closest('.stars'), inp = $('input', box), v = +t.dataset.v;
        const nv = +inp.value === v ? 0 : v;
        inp.value = nv;
        $$('button', box).forEach(b => b.classList.toggle('on', +b.dataset.v <= nv));
        break;
      }
      case 'pick-sym': { const f = $('#tradeForm'); if (f) f.elements.symbol.value = t.dataset.v; break; }
      case 'view-img': showImage(t.src); break;
      case 'rm-img':
        formImgs = formImgs.filter(i => { if (i.id === id && !i.isNew) removedImgs.push(id); return i.id !== id; });
        drawThumbs(); break;

      // --- delete ---
      case 'del-pnl': deleteRecord(t, 'pnl', 'pnlForm', 'ลบรายการนี้และรูปที่แนบ?'); break;
      case 'del-trade': deleteRecord(t, 'trades', 'tradeForm', 'ลบออเดอร์นี้และรูปที่แนบ?'); break;
      case 'del-cash': deleteRecord(t, 'cash', 'cashForm', 'ลบรายการฝาก/ถอนนี้?'); break;
      case 'del-acc': deleteAccount(t); break;

      // --- summary image ---
      case 'summary': openSummary().catch(err => toast('สร้างรูปไม่สำเร็จ: ' + errMsg(err))); break;
      case 'dl-summary': if (summary) downloadBlob(summary.blob, summary.name); break;
      case 'share-summary':
        if (summary) {
          try { await navigator.share({ files: [new File([summary.blob], summary.name, { type: 'image/png' })], title: 'สรุปผลการเทรด' }); }
          catch (err) { if (err && err.name !== 'AbortError') downloadBlob(summary.blob, summary.name); }
        }
        break;

      // --- settings ---
      case 'login': {
        t.disabled = true;
        try { await store.signIn(); }
        catch (err) { const m = authMsg(err); if (m) toast(m, 5000); }
        finally { t.disabled = false; }
        break;
      }
      case 'logout': if (await confirmBox('ออกจากระบบ?', 'ออกจากระบบ')) store.signOut(); break;
      case 'reload': location.reload(); break;
      case 'fetch-rate':
        await runBusy(t, 'กำลังดึง...', async () => {
          const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
          const j = await (await fetch('https://open.er-api.com/v6/latest/USD', { signal: ctl.signal })).json();
          clearTimeout(tm);
          const r = j && j.rates && +j.rates.THB;
          if (!(r > 0)) throw new Error('ไม่พบเรท');
          $('#rateInput').value = r.toFixed(2);
          toast('ดึงเรทแล้ว กดบันทึกเพื่อใช้ค่านี้');
        });
        break;
      case 'save-rate': {
        const r = posNum($('#rateInput').value);
        if (!r) return toast('เรทไม่ถูกต้อง');
        S.settings.rate = r; saveSettings(); toast('บันทึกเรทแล้ว ✓'); break;
      }
      case 'save-risk': {
        const lv = $('#lossVal').value.trim(), tv = $('#tgtVal').value.trim();
        const lossV = lv === '' ? 0 : +lv, tgtV = tv === '' ? 0 : +tv;
        if (!(lossV >= 0) || !(tgtV >= 0)) return toast('ตัวเลขไม่ถูกต้อง');
        if ($('#lossUnit').value === 'PCT' && lossV > 100) return toast('เปอร์เซ็นต์ต้องไม่เกิน 100');
        S.settings.lossLimit = { value: lossV, unit: $('#lossUnit').value };
        S.settings.target = { value: tgtV, cur: cur2($('#tgtCur').value) };
        saveSettings(); toast('บันทึกแล้ว ✓'); break;
      }
      case 'add-setup': {
        const inp = $('#newSetup'), v = inp.value.trim().slice(0, 40);
        if (!v) return toast('พิมพ์ชื่อ Setup ก่อน');
        if (S.settings.setups.some(s => s.toLowerCase() === v.toLowerCase())) return toast('มี Setup นี้แล้ว');
        S.settings.setups.push(v); saveSettings(); render(); toast('เพิ่มแล้ว ✓'); break;
      }
      case 'rm-setup': S.settings.setups = S.settings.setups.filter(s => s !== t.dataset.v); saveSettings(); render(); break;
      case 'export': doExport(t); break;
      case 'export-now': doExport(t, true); break;
      case 'snooze-backup': S.settings.backupSnooze = Date.now() + 7 * DAY_MS; saveSettings(); render(); break;
      case 'import': $('#importFile').click(); break;
    }
  });

  document.addEventListener('submit', e => {
    e.preventDefault();
    if (busy) return;
    const f = e.target;
    if (f.id === 'pnlForm') submitPnl(f);
    else if (f.id === 'tradeForm') submitTrade(f);
    else if (f.id === 'cashForm') submitCash(f);
    else if (f.id === 'accForm') submitAcc(f);
  });

  document.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'pq') { pnlQuery = e.target.value; renderPnlBody(); }
    else if (id === 'tq') { tradeQuery = e.target.value; renderTradesBody(); }
    else if (e.target.closest('#tradeForm')) updateRR();
  });

  document.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'imgInput') { addFiles([...e.target.files]); e.target.value = ''; }
    else if (id === 'importFile') { doImport(e.target.files[0]); e.target.value = ''; }
    else if (id === 'accountSel') { P.account = e.target.value; savePrefs(); render(); }
    else if (id === 'tfSetup') { tradeSetup = e.target.value; renderTradesBody(); }
    else if (id === 'tfSym') { tradeSym = e.target.value; renderTradesBody(); }
    else if (id === 'pinAfter') {
      const c = pinCfg(); if (c) { c.after = +e.target.value; localStorage.setItem(PIN_KEY, JSON.stringify(c)); toast('บันทึกแล้ว ✓'); }
    }
  });

  document.addEventListener('paste', e => {
    if (!$('#thumbs') || !e.clipboardData) return;
    const files = [...e.clipboardData.items].filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile());
    if (files.length) { e.preventDefault(); addFiles(files).then(n => n && toast('วางรูปแล้ว')); }
  });

  document.addEventListener('keydown', e => {
    if (pinState) {
      if (dialogOpen()) return;
      if (/^\d$/.test(e.key)) { pinPress(e.key); e.preventDefault(); }
      else if (e.key === 'Backspace') { pinState.buf = pinState.buf.slice(0, -1); drawPin(''); e.preventDefault(); }
      else if (e.key === 'Enter' && !pinState.auto && pinState.buf.length >= 4) pinSubmit();
      else if (e.key === 'Escape' && pinState.cancel) closePin();
      return;
    }
    if (e.key !== 'Escape') return;
    if (viewerOpen()) hideViewer();
    else if (dialogOpen()) closeDialog(false);
    else if (modalOpen()) closeModal();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if ($('#app').classList.contains('hidden')) return;
    const cfg = pinCfg();
    if (cfg && !locked && hiddenAt && Date.now() - hiddenAt >= (cfg.after || 0) * 60000) lockApp();
    scheduleRender();
  });

  window.addEventListener('unhandledrejection', e => { console.error(e.reason); toast('เกิดข้อผิดพลาด: ' + errMsg(e.reason), 4000); });

  // =====================================================================
  //  boot
  // =====================================================================
  const AUTH_MSG = {
    'auth/unauthorized-domain': 'โดเมนนี้ยังไม่ได้อนุญาตใน Firebase (Authentication → Settings → Authorized domains)',
    'auth/popup-closed-by-user': '',
    'auth/cancelled-popup-request': '',
    'auth/network-request-failed': 'เชื่อมต่ออินเทอร์เน็ตไม่ได้',
    'auth/operation-not-allowed': 'ยังไม่ได้เปิดการล็อกอินด้วย Google ใน Firebase',
  };
  const authMsg = err => (err && err.code in AUTH_MSG ? AUTH_MSG[err.code] : 'เข้าสู่ระบบไม่สำเร็จ: ' + errMsg(err));

  const show = id => ['login', 'loading', 'app'].forEach(x => $('#' + x).classList.toggle('hidden', x !== id));
  function showError(msg) {
    show('loading');
    $('#loading').innerHTML = `<div class="center"><p>${esc(msg)}</p><button class="btn primary" data-act="reload">ลองใหม่</button></div>`;
  }
  function showApp() { if (pinCfg()) lockApp(); show('app'); }

  async function ensureAccount() {
    if (S.accounts.length) return;
    const a = { id: 'main', name: 'บัญชีหลัก', broker: '', createdAt: Date.now() };
    await store.put('accounts', a);
    if (!S.accounts.length) S.accounts = [a];
  }

  async function loadLocal() {
    const [acc, pnl, cash, trades, meta] = await Promise.all([
      store.list('accounts'), store.list('pnl'), store.list('cash'), store.list('trades'), store.get('meta', 'settings'),
    ]);
    applyMeta(meta);
    setCol('accounts', acc); setCol('pnl', pnl); setCol('cash', cash); setCol('trades', trades);
    await ensureAccount();
    render();
  }

  function stopWatch() { unsubs.forEach(u => { try { u(); } catch { /* ignore */ } }); unsubs = []; }

  async function startCloud() {
    await new Promise((resolve, reject) => {
      let left = 5;
      const done = () => { if (--left === 0) resolve(); };
      for (const col of ['accounts', 'pnl', 'cash', 'trades']) {
        let first = true;
        unsubs.push(store.watch(col, rows => {
          setCol(col, rows);
          if (first) { first = false; done(); } else scheduleRender();
        }, err => {
          console.error(err);
          if (first) reject(err); else toast('การซิงก์ขัดข้อง: ' + errMsg(err), 4000);
        }));
      }
      let firstMeta = true;
      unsubs.push(store.watchDoc('meta', 'settings', m => {
        applyMeta(m);
        if (firstMeta) { firstMeta = false; done(); } else scheduleRender();
      }, err => { console.warn(err); if (firstMeta) { firstMeta = false; done(); } }));
    });
    await ensureAccount();
    render();
  }

  async function boot() {
    if (history.state && history.state.modal) history.replaceState(null, '');
    try {
      if (window.FIREBASE_CONFIG) {
        if (!window.firebase) throw new Error('โหลด Firebase ไม่ได้ ตรวจสอบการเชื่อมต่ออินเทอร์เน็ต');
        store = new CloudStore(window.FIREBASE_CONFIG);
        await store.init();
        if (store.redirectError) { const m = authMsg(store.redirectError); if (m) toast(m, 5000); }
        store.onAuth(async u => {
          stopWatch(); closeModal(); imgCache.clear();
          if (!u) { locked = false; closePin(); show('login'); return; }
          show('loading');
          try { await startCloud(); showApp(); }
          catch (err) {
            console.error(err);
            showError(err.code === 'permission-denied'
              ? 'ไม่มีสิทธิ์เข้าถึงข้อมูล: ตรวจสอบกฎ (Rules) ใน Firestore และอีเมลที่ใช้ล็อกอิน'
              : 'โหลดข้อมูลไม่สำเร็จ: ' + errMsg(err));
          }
        });
      } else {
        store = new LocalStore();
        await store.init();
        const b = $('#modeBanner');
        b.textContent = '📱 โหมดเก็บในเครื่อง: ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น';
        b.classList.remove('hidden');
        await loadLocal(); showApp();
      }
    } catch (err) {
      console.error(err);
      showError('เกิดข้อผิดพลาด: ' + errMsg(err));
    }
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  boot();
})();
