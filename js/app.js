/* Ma3 — บันทึกกำไรขาดทุน (P/L Journal) */
(() => {
  'use strict';

  // ---------- helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => dstr(new Date());
  const monthKey = d => dstr(d).slice(0, 7);
  const sum = a => a.reduce((x, y) => x + y, 0);
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const TH_MF = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const TH_WD = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  const fmtDate = s => { const [y, m, d] = s.split('-').map(Number); return `${TH_WD[new Date(y, m - 1, d).getDay()]} ${d} ${TH_M[m - 1]} ${String(y + 543).slice(2)}`; };
  const fmtShort = s => `${+s.slice(8)} ${TH_M[+s.slice(5, 7) - 1]}`;
  const monthTitle = k => { const [y, m] = k.split('-').map(Number); return `${TH_MF[m - 1]} ${y + 543}`; };
  const shiftMonth = (k, n) => { const [y, m] = k.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 1)); };
  const round2 = n => { const r = Math.round(n * 100) / 100; return Object.is(r, -0) ? 0 : r; };
  const SYM = { USD: '$', THB: '฿' };
  const fmtMoney = (n, cur = S.settings.cur, sign = false) => {
    n = round2(n);
    const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (n < 0 ? '-' : sign && n > 0 ? '+' : '') + SYM[cur] + s;
  };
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

  // ---------- ตรวจ/ทำความสะอาดข้อมูล (กันข้อมูลเสียทำให้แอปพัง) ----------
  const isId = v => typeof v === 'string' && v.length > 0 && v.length < 200;
  const cur2 = v => (v === 'THB' ? 'THB' : 'USD');
  const posNum = v => (Number.isFinite(+v) && +v > 0 ? +v : null);
  function cleanPnl(r) {
    if (!r || !isId(r.id) || !DATE_RE.test(r.date) || !Number.isFinite(+r.amount)) return null;
    return {
      id: r.id, accountId: isId(r.accountId) ? r.accountId : 'main', date: r.date, currency: cur2(r.currency),
      amount: +r.amount, rate: posNum(r.rate), trades: Number.isInteger(r.trades) && r.trades >= 0 ? r.trades : null,
      note: String(r.note || ''), link: safeUrl(r.link),
      imageIds: Array.isArray(r.imageIds) ? r.imageIds.filter(isId) : [],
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
  function cleanAcc(r) {
    if (!r || !isId(r.id)) return null;
    return { id: r.id, name: String(r.name || 'บัญชี').slice(0, 60), broker: String(r.broker || '').slice(0, 60), createdAt: +r.createdAt || 0 };
  }
  function cleanImg(r) {
    if (!r || !isId(r.id) || typeof r.data !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(r.data)) return null;
    return { id: r.id, pnlId: String(r.pnlId || ''), data: r.data, createdAt: +r.createdAt || 0 };
  }
  const CLEAN = { pnl: cleanPnl, cash: cleanCash, accounts: cleanAcc, images: cleanImg };

  // ---------- state ----------
  let store;
  const S = { accounts: [], pnl: [], cash: [], settings: { rate: 36, cur: 'THB', account: 'all', lastCur: 'USD', lastCashCur: 'THB' } };
  let tab = 'dashboard';
  let calMonth = monthKey(new Date());
  let listMonth = monthKey(new Date());
  let charts = [];
  let formImgs = [], removedImgs = [], formToken = 0;
  let busy = false;          // กำลังบันทึก/ลบ → กันกดซ้ำและกันปิดหน้าต่างกลางคัน
  let unsubs = [];           // ตัวยกเลิกการฟังข้อมูลเรียลไทม์ (โหมดคลาวด์)

  const inAcc = r => S.settings.account === 'all' || r.accountId === S.settings.account;
  const val = (r, to = S.settings.cur) => {
    if (r.currency === to) return r.amount;
    const rate = r.rate || S.settings.rate;
    return to === 'THB' ? r.amount * rate : r.amount / rate;
  };
  const cashVal = r => (r.type === 'deposit' ? 1 : -1) * val(r);
  const accName = id => (S.accounts.find(a => a.id === id) || {}).name || '-';
  const defaultAcc = () => (S.settings.account !== 'all' && S.accounts.some(a => a.id === S.settings.account) ? S.settings.account : S.accounts[0].id);
  const upsert = (arr, rec) => { const i = arr.findIndex(x => x.id === rec.id); i >= 0 ? (arr[i] = rec) : arr.push(rec); };
  const saveSettings = () => store.put('meta', { id: 'settings', ...S.settings }).catch(e => console.warn('save settings', e));
  const byCreated = (a, b) => (a.createdAt || 0) - (b.createdAt || 0);

  function setCol(col, rows) {
    S[col] = (rows || []).map(CLEAN[col]).filter(Boolean);
    if (col === 'accounts') {
      S.accounts.sort(byCreated);
      if (S.settings.account !== 'all' && !S.accounts.some(a => a.id === S.settings.account)) S.settings.account = 'all';
    }
  }
  function applyMeta(m) {
    if (!m) return;
    const s = S.settings;
    if (posNum(m.rate)) s.rate = +m.rate;
    if (m.cur === 'USD' || m.cur === 'THB') s.cur = m.cur;
    if (isId(m.account)) s.account = m.account;
    if (m.lastCur === 'USD' || m.lastCur === 'THB') s.lastCur = m.lastCur;
    if (m.lastCashCur === 'USD' || m.lastCashCur === 'THB') s.lastCashCur = m.lastCashCur;
  }

  // ---------- UI basics ----------
  function toast(msg, ms = 2600) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
  }

  // ปุ่ม Back ของมือถือ: ปิดหน้าต่าง/รูปก่อน แทนที่จะออกจากแอป
  let skipPop = 0;
  const goBack = () => { skipPop++; history.back(); };
  const modalOpen = () => !$('#modal').classList.contains('hidden');
  const viewerOpen = () => !$('#viewer').classList.contains('hidden');
  const dialogOpen = () => !$('#dialog').classList.contains('hidden');

  function openModal(html) {
    formToken++;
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

  // วาดหน้าใหม่แบบรวบรวม (กันวาดซ้ำถี่ๆ ตอนข้อมูลซิงก์เข้ามา) และไม่วาดทับตอนกำลังพิมพ์ในหน้าตั้งค่า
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

  // ---------- calculations ----------
  function compute() {
    const pnl = S.pnl.filter(inAcc), cash = S.cash.filter(inAcc);
    const dep = sum(cash.filter(c => c.type === 'deposit').map(c => val(c)));
    const wd = sum(cash.filter(c => c.type === 'withdraw').map(c => val(c)));
    const total = sum(pnl.map(p => val(p)));
    const byDay = {}, byMonth = {};
    let trades = 0;
    for (const p of pnl) {
      const v = val(p);
      byDay[p.date] = (byDay[p.date] || 0) + v;
      byMonth[p.date.slice(0, 7)] = (byMonth[p.date.slice(0, 7)] || 0) + v;
      trades += p.trades || 0;
    }
    const t = today(), now = new Date();
    const ws = dstr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)));
    const range = f => sum(Object.entries(byDay).filter(([k]) => f(k)).map(([, v]) => v));
    const days = Object.values(byDay).map(round2);
    const wins = days.filter(v => v > 0), losses = days.filter(v => v < 0);
    const wallet = c => {
      const net = sum(cash.filter(x => x.currency === c).map(x => (x.type === 'deposit' ? 1 : -1) * x.amount));
      const p = sum(pnl.filter(x => x.currency === c).map(x => x.amount));
      return { net, pnl: p, bal: net + p };
    };
    let best = 0, worst = 0;
    for (const v of days) { if (v > best) best = v; if (v < worst) worst = v; }
    return {
      dep, wd, total, balance: dep - wd + total,
      pct: dep > 0 ? (total / dep) * 100 : 0,
      today: byDay[t] || 0,
      week: range(k => k >= ws && k <= t),
      month: range(k => k.startsWith(t.slice(0, 7))),
      year: range(k => k.startsWith(t.slice(0, 4))),
      byDay, byMonth, trades,
      tradingDays: days.length, winDays: wins.length, lossDays: losses.length,
      winRate: days.length ? (wins.length / days.length) * 100 : 0,
      avgWin: wins.length ? sum(wins) / wins.length : 0,
      avgLoss: losses.length ? sum(losses) / losses.length : 0,
      best, worst,
      pf: losses.length ? sum(wins) / Math.abs(sum(losses)) : (wins.length ? Infinity : 0),
      wallets: { USD: wallet('USD'), THB: wallet('THB') },
    };
  }

  // ---------- render ----------
  function render() {
    if (!S.accounts.length) return;
    charts.forEach(c => c.destroy()); charts = [];
    renderHeader();
    $$('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $('#fab').classList.toggle('hidden', tab === 'settings');
    try {
      ({ dashboard: renderDashboard, pnl: renderPnl, cash: renderCash, settings: renderSettings })[tab]();
    } catch (e) {
      console.error(e);
      $('#view').innerHTML = `<div class="card">เกิดข้อผิดพลาดในการแสดงผล: ${esc(errMsg(e))}</div>`;
    }
  }

  function renderHeader() {
    $$('.cur-toggle button').forEach(b => b.classList.toggle('active', b.dataset.v === S.settings.cur));
    const sel = $('#accountSel');
    sel.classList.toggle('hidden', S.accounts.length < 2);
    sel.innerHTML = `<option value="all">ทุกบัญชี</option>` +
      S.accounts.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
    sel.value = S.settings.account;
  }

  const tile = (label, v, signed = false) =>
    `<div class="tile"><div class="label">${label}</div><div class="num ${signed ? cls(v) : ''}">${fmtMoney(v, undefined, signed)}</div></div>`;

  function renderDashboard() {
    const c = compute(), cur = S.settings.cur;
    const w = (k) => {
      const x = c.wallets[k];
      return `<div class="wallet"><div class="wallet-h">${k === 'USD' ? '$ USD' : '฿ THB'}</div>
        <div class="row"><span>ฝากสุทธิ</span><b>${fmtMoney(x.net, k)}</b></div>
        <div class="row"><span>กำไร/ขาดทุน</span><b class="${cls(x.pnl)}">${fmtMoney(x.pnl, k, true)}</b></div>
        <div class="row total"><span>คงเหลือ</span><b>${fmtMoney(x.bal, k)}</b></div></div>`;
    };
    const st = (label, v) => `<div class="stat"><span>${label}</span><b>${v}</b></div>`;
    const empty = !S.pnl.some(inAcc) && !S.cash.some(inAcc);
    const mTot = c.byMonth[calMonth] || 0;

    $('#view').innerHTML = `
      ${empty ? `<div class="card hint-card">👋 เริ่มต้นใช้งาน: ไปที่แท็บ <b>ฝาก/ถอน</b> เพื่อบันทึกเงินฝากก้อนแรก แล้วบันทึกกำไร/ขาดทุนรายวันด้วยปุ่ม <b>+</b></div>` : ''}
      <section class="card hero">
        <div class="label">ยอดเงินคงเหลือ (${cur})${S.settings.account !== 'all' ? ' · ' + esc(accName(S.settings.account)) : ''}</div>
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
        <h3>ปฏิทินกำไร/ขาดทุน</h3>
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
        <h3>กำไร/ขาดทุนรายเดือน</h3>
        <div class="chart-box short"><canvas id="moChart"></canvas></div>
      </section>

      <section class="card">
        <h3>สถิติ (นับเป็นรายวัน)</h3>
        <div class="stats">
          ${st('วันที่เทรด', c.tradingDays)}
          ${st('Win rate', c.winRate.toFixed(1) + '%')}
          ${st('วันกำไร / ขาดทุน', `<span class="pos">${c.winDays}</span> / <span class="neg">${c.lossDays}</span>`)}
          ${st('Profit factor', c.pf === Infinity ? '∞' : c.pf.toFixed(2))}
          ${st('เฉลี่ยวันกำไร', `<span class="pos">${fmtMoney(c.avgWin, cur, true)}</span>`)}
          ${st('เฉลี่ยวันขาดทุน', `<span class="neg">${fmtMoney(c.avgLoss, cur, true)}</span>`)}
          ${st('วันที่ดีที่สุด', `<span class="${cls(c.best)}">${fmtMoney(c.best, cur, true)}</span>`)}
          ${st('วันที่แย่ที่สุด', `<span class="${cls(c.worst)}">${fmtMoney(c.worst, cur, true)}</span>`)}
          ${c.trades ? st('ออเดอร์ทั้งหมด', c.trades) : ''}
        </div>
      </section>

      <section class="card">
        <h3>แยกตามสกุลเงิน <small>(ยอดจริง ไม่แปลงค่า)</small></h3>
        <div class="wallets">${w('USD')}${w('THB')}</div>
      </section>`;
    drawCharts(c);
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
      h += `<button class="cal-d ${c} ${k === t ? 'today' : ''}" data-act="day" data-date="${k}">
        <span class="dn">${d}</span>${v !== undefined ? `<span class="dv">${compact(v)}</span>` : ''}</button>`;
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
        x: { ticks: { color: tick, maxRotation: 0, autoSkip: true, maxTicksLimit: 6 }, grid: { display: false } },
        y: { ticks: { color: tick, callback: v => compact(v).replace('+', '') }, grid: { color: grid } },
      },
      ...extra,
    };
  }

  function drawCharts(c) {
    const noData = (id, msg = 'ยังไม่มีข้อมูล') => { const el = $('#' + id); if (el) el.parentElement.innerHTML = `<div class="empty">${msg}</div>`; };
    if (!window.Chart) { noData('eqChart', 'โหลดกราฟไม่ได้ (ตรวจสอบอินเทอร์เน็ต)'); noData('moChart', 'โหลดกราฟไม่ได้'); return; }
    // equity curve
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
    // monthly bars (12 เดือนล่าสุด)
    const months = [];
    for (let i = 11; i >= 0; i--) months.push(shiftMonth(monthKey(new Date()), -i));
    const mv = months.map(k => round2(c.byMonth[k] || 0));
    if (mv.some(v => v)) {
      charts.push(new Chart($('#moChart'), {
        type: 'bar',
        data: {
          labels: months.map(k => TH_M[+k.slice(5) - 1]),
          datasets: [{ label: 'กำไร/ขาดทุน', data: mv, backgroundColor: mv.map(v => (v >= 0 ? '#22c55e' : '#ef4444')), borderRadius: 4 }],
        },
        options: chartOpts({ plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => fmtMoney(ctx.parsed.y, undefined, true) } } } }),
      }));
    } else noData('moChart');
  }

  function pnlItem(p) {
    return `<button class="item" data-act="edit-pnl" data-id="${esc(p.id)}">
      <div class="item-main">
        <b class="${cls(p.amount)}">${fmtMoney(p.amount, p.currency, true)}</b>
        ${p.currency !== S.settings.cur ? `<small class="muted">≈ ${fmtMoney(val(p), undefined, true)}</small>` : ''}
      </div>
      ${p.note ? `<div class="item-note">${esc(p.note)}</div>` : ''}
      <div class="item-meta">
        ${S.accounts.length > 1 ? `<span>🏦 ${esc(accName(p.accountId))}</span>` : ''}
        ${p.trades ? `<span>${p.trades} ออเดอร์</span>` : ''}
        ${p.imageIds.length ? `<span>📷 ${p.imageIds.length}</span>` : ''}
        ${p.link ? `<span>🔗 ลิงก์</span>` : ''}
      </div>
    </button>`;
  }

  function renderPnl() {
    const rows = S.pnl.filter(p => inAcc(p) && p.date.startsWith(listMonth));
    const byDate = {};
    rows.forEach(p => (byDate[p.date] = byDate[p.date] || []).push(p));
    const dates = Object.keys(byDate).sort().reverse();
    const dayTotals = dates.map(d => sum(byDate[d].map(p => val(p))));
    const tot = sum(dayTotals);
    $('#view').innerHTML = `
      <div class="month-nav sticky">
        <button class="icon-btn" data-act="list-prev" aria-label="เดือนก่อน">‹</button>
        <b>${monthTitle(listMonth)}</b>
        <button class="icon-btn" data-act="list-next" aria-label="เดือนถัดไป">›</button>
      </div>
      <section class="card summary">
        <div><span class="label">รวมเดือนนี้</span><div class="num ${cls(tot)}">${fmtMoney(tot, undefined, true)}</div></div>
        <div class="right"><span class="pos">▲ ${dayTotals.filter(v => cls(v) === 'pos').length} วัน</span><span class="neg">▼ ${dayTotals.filter(v => cls(v) === 'neg').length} วัน</span></div>
      </section>
      ${dates.length ? dates.map((d, i) => `
        <section class="day-group">
          <div class="day-head"><span>${fmtDate(d)}</span><b class="${cls(dayTotals[i])}">${fmtMoney(dayTotals[i], undefined, true)}</b></div>
          ${byDate[d].sort(byCreated).map(pnlItem).join('')}
        </section>`).join('') : '<div class="empty">ยังไม่มีรายการในเดือนนี้<br>กดปุ่ม + เพื่อเพิ่ม</div>'}`;
  }

  function renderCash() {
    const rows = S.cash.filter(inAcc).sort((a, b) => (a.date === b.date ? (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1));
    const c = compute();
    $('#view').innerHTML = `
      <section class="grid2 two">
        ${tile('ฝากรวม', c.dep)}${tile('ถอนรวม', c.wd)}
      </section>
      <section class="card summary">
        <div><span class="label">เงินฝากสุทธิ (${S.settings.cur})</span><div class="num">${fmtMoney(c.dep - c.wd)}</div></div>
      </section>
      ${rows.length ? `<section class="card list">${rows.map(r => `
        <button class="item row-item" data-act="edit-cash" data-id="${esc(r.id)}">
          <div class="badge ${r.type}">${r.type === 'deposit' ? 'ฝาก' : 'ถอน'}</div>
          <div class="grow">
            <div><b>${fmtMoney(r.amount, r.currency)}</b>
              ${r.currency !== S.settings.cur ? `<small class="muted">≈ ${fmtMoney(val(r))}</small>` : ''}</div>
            <div class="item-meta"><span>${fmtDate(r.date)}</span><span>@${r.rate || S.settings.rate}</span>
              ${S.accounts.length > 1 ? `<span>🏦 ${esc(accName(r.accountId))}</span>` : ''}</div>
            ${r.note ? `<div class="item-note">${esc(r.note)}</div>` : ''}
          </div>
        </button>`).join('')}</section>` : '<div class="empty">ยังไม่มีรายการฝาก/ถอน<br>กดปุ่ม + เพื่อเพิ่ม</div>'}`;
  }

  function renderSettings() {
    const cloud = store.mode === 'cloud';
    $('#view').innerHTML = `
      <section class="card">
        <h3>บัญชีผู้ใช้</h3>
        ${cloud
          ? `<p>☁️ โหมดคลาวด์ ซิงก์ข้อมูลทุกเครื่องอัตโนมัติ<br><small class="muted">${esc(store.user && store.user.email)}</small></p>
             <button class="btn" data-act="logout">ออกจากระบบ</button>`
          : `<p>📱 โหมดเก็บในเครื่อง: ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น<br><small class="muted">ตั้งค่า Firebase ในไฟล์ js/config.js เพื่อซิงก์ระหว่างมือถือและคอม (ดู README.md)</small></p>`}
      </section>

      <section class="card">
        <h3>อัตราแลกเปลี่ยนเริ่มต้น</h3>
        <p class="muted small">ใช้เป็นค่าตั้งต้นตอนบันทึกรายการใหม่ (แต่ละรายการแก้เรทของวันนั้นได้)</p>
        <div class="inline">
          <span>1 USD =</span>
          <input id="rateInput" type="number" inputmode="decimal" step="any" min="0" value="${S.settings.rate}">
          <span>บาท</span>
        </div>
        <div class="actions left">
          <button class="btn" data-act="fetch-rate">ดึงเรทล่าสุด</button>
          <button class="btn primary" data-act="save-rate">บันทึก</button>
        </div>
      </section>

      <section class="card">
        <h3>บัญชีเทรด</h3>
        ${S.accounts.map(a => `<div class="acc-row"><span>🏦 ${esc(a.name)}${a.broker ? ` <small class="muted">· ${esc(a.broker)}</small>` : ''}</span>
          <button class="btn small" data-act="edit-acc" data-id="${esc(a.id)}">แก้ไข</button></div>`).join('')}
        <button class="btn" data-act="add-acc">+ เพิ่มบัญชี</button>
      </section>

      <section class="card">
        <h3>สำรองข้อมูล</h3>
        <p class="muted small">ดาวน์โหลดข้อมูลทั้งหมดเป็นไฟล์ .json เก็บไว้ หรือนำเข้าจากไฟล์ (ใช้ย้ายข้อมูลจากโหมดเครื่องไปคลาวด์ได้)</p>
        <label class="check"><input type="checkbox" id="expImg" checked> รวมรูปภาพด้วย</label>
        <div class="actions left">
          <button class="btn" data-act="export">⬇️ ส่งออก</button>
          <button class="btn" data-act="import">⬆️ นำเข้า</button>
          <input type="file" id="importFile" accept=".json,application/json" hidden>
        </div>
      </section>
      <p class="center muted small">Ma3 P/L Journal v1.1</p>`;
  }

  // ---------- forms ----------
  const seg = (name, opts, cur) => `<div class="seg wide" data-name="${name}">
      ${opts.map(([v, l, c]) => `<button type="button" class="${v === cur ? 'active' : ''} ${c || ''}" data-act="seg" data-v="${v}">${l}</button>`).join('')}
      <input type="hidden" name="${name}" value="${cur}"></div>`;
  const accField = id => S.accounts.length > 1
    ? `<label>บัญชี<select name="accountId">${S.accounts.map(a => `<option value="${esc(a.id)}" ${a.id === id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>`
    : `<input type="hidden" name="accountId" value="${esc(S.accounts[0].id)}">`;
  const formActions = delAct => `<div class="actions">
      ${delAct ? `<button type="button" class="btn danger" data-act="${delAct}">ลบ</button>` : ''}
      <span class="grow"></span>
      <button type="button" class="btn" data-act="close">ยกเลิก</button>
      <button type="submit" class="btn primary">บันทึก</button></div>`;

  function openPnlForm(entry, date) {
    const e = entry || { date: date || today(), accountId: defaultAcc(), currency: S.settings.lastCur, amount: '', rate: S.settings.rate, trades: null, note: '', link: '', imageIds: [] };
    openModal(`
      <h2>${entry ? 'แก้ไข' : 'บันทึก'}กำไร/ขาดทุน</h2>
      <form id="pnlForm" data-id="${entry ? esc(entry.id) : ''}" novalidate>
        <label>วันที่<input type="date" name="date" value="${esc(e.date)}" required></label>
        ${accField(e.accountId)}
        ${seg('side', [['win', 'กำไร', 'g'], ['loss', 'ขาดทุน', 'r']], e.amount < 0 ? 'loss' : 'win')}
        ${seg('currency', [['USD', '$ USD'], ['THB', '฿ THB']], e.currency)}
        <label>จำนวนเงิน<input type="number" name="amount" inputmode="decimal" step="any" min="0" value="${e.amount === '' ? '' : Math.abs(e.amount)}" placeholder="0.00"></label>
        <label>อัตราแลกเปลี่ยน (1 USD = ? บาท)<input type="number" name="rate" inputmode="decimal" step="any" min="0" value="${e.rate || S.settings.rate}"></label>
        <label>จำนวนออเดอร์ <small class="muted">(ไม่บังคับ)</small><input type="number" name="trades" inputmode="numeric" min="0" step="1" value="${e.trades ?? ''}"></label>
        <label>บันทึก / เหตุผล<textarea name="note" rows="3" maxlength="2000" placeholder="เช่น XAUUSD เข้า Buy ตามแผน ชน TP">${esc(e.note)}</textarea></label>
        <label>ลิงก์ Snapshot TradingView <small class="muted">(ไม่บังคับ)</small><input type="url" name="link" value="${esc(e.link || '')}" placeholder="https://www.tradingview.com/x/..."></label>
        ${e.link ? `<a class="link-open" href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">🔗 เปิดลิงก์ Snapshot</a>` : ''}
        <div class="img-sec">
          <div class="img-head"><span>รูปการเข้าออเดอร์</span>
            <label class="btn small">+ เพิ่มรูป<input type="file" id="imgInput" accept="image/*" multiple hidden></label></div>
          <div class="muted small">บนคอม: แคปจาก TradingView แล้วกด Ctrl+V วางได้เลย</div>
          <div class="thumbs" id="thumbs"></div>
        </div>
        ${formActions(entry ? 'del-pnl' : '')}
      </form>`);
    // ใส่รูปเดิมเป็นตัวแทนไว้ก่อน (กดบันทึกระหว่างโหลดรูปก็ไม่ทำให้รูปเดิมหาย)
    formImgs = e.imageIds.map(id => ({ id, data: null, isNew: false, loading: true }));
    removedImgs = [];
    drawThumbs();
    if (e.imageIds.length) {
      const token = formToken;
      Promise.all(e.imageIds.map(id => store.get('images', id).catch(() => null))).then(imgs => {
        if (token !== formToken) return; // ปิด/เปลี่ยนหน้าต่างไปแล้ว
        const map = {};
        imgs.forEach(r => { const im = cleanImg(r); if (im) map[im.id] = im.data; });
        formImgs = formImgs.map(i => (i.loading ? { id: i.id, data: map[i.id] || null, isNew: false, missing: !map[i.id] } : i));
        drawThumbs();
      });
    }
  }

  function drawThumbs() {
    const el = $('#thumbs'); if (!el) return;
    el.innerHTML = formImgs.map(i => `<div class="thumb">
      ${i.data ? `<img src="${esc(i.data)}" data-act="view-img" alt="">` : `<div class="ph">${i.loading ? 'กำลังโหลด...' : 'โหลดรูปไม่ได้'}</div>`}
      <button type="button" class="x" data-act="rm-img" data-id="${esc(i.id)}" aria-label="ลบรูป">✕</button></div>`).join('');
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
        if (token !== formToken) return; // ผู้ใช้ปิดหน้าต่างไประหว่างย่อรูป
        formImgs.push({ id: uid(), data, isNew: true }); added++;
        drawThumbs();
      } catch (e) { console.warn(e); toast('อ่านรูปไม่ได้ (ลองแคปใหม่เป็น PNG/JPG)'); }
    }
    return added;
  }

  function openCashForm(entry) {
    const e = entry || { date: today(), accountId: defaultAcc(), type: 'deposit', currency: S.settings.lastCashCur, amount: '', rate: S.settings.rate, note: '' };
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
    const tot = sum(rows.map(p => val(p)));
    openModal(`
      <h2>${fmtDate(date)}</h2>
      ${rows.length ? `<div class="day-total">รวม <b class="${cls(tot)}">${fmtMoney(tot, undefined, true)}</b></div>${rows.map(pnlItem).join('')}`
        : '<div class="empty">ไม่มีรายการวันนี้</div>'}
      <div class="actions"><span class="grow"></span>
        <button class="btn" data-act="close">ปิด</button>
        <button class="btn primary" data-act="add-on" data-date="${esc(date)}">+ เพิ่มรายการ</button></div>`);
  }

  // ทำงานที่ต้องเขียนข้อมูล: กันกดซ้ำ, แสดงสถานะ, จับ error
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
    const linkRaw = String(fd.get('link') || '').trim(), link = safeUrl(linkRaw);
    if (linkRaw && !link) return toast('ลิงก์ต้องขึ้นต้นด้วย https://');
    if (formImgs.some(i => i.loading)) return toast('รอโหลดรูปเดิมสักครู่');
    const imgs = formImgs.slice(), removed = removedImgs.slice();
    const rec = {
      id: id || uid(), ...c,
      amount: fd.get('side') === 'loss' ? -amt : amt,
      trades, note: String(fd.get('note') || '').trim(), link,
      imageIds: imgs.map(i => i.id),
      createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now(),
    };
    await runBusy(form.querySelector('[type=submit]'), 'กำลังบันทึก...', async () => {
      for (const im of imgs.filter(i => i.isNew)) await store.put('images', { id: im.id, pnlId: rec.id, data: im.data, createdAt: Date.now() });
      await store.put('pnl', rec);
      for (const rid of removed) await store.remove('images', rid).catch(() => {});
      upsert(S.pnl, rec);
      if (S.settings.lastCur !== rec.currency) { S.settings.lastCur = rec.currency; saveSettings(); }
    }) && finish('บันทึกแล้ว ✓');
  }

  async function submitCash(form) {
    const fd = new FormData(form), id = form.dataset.id;
    const old = id ? S.cash.find(p => p.id === id) : null;
    if (id && !old) { toast('รายการนี้ถูกลบไปแล้ว'); closeModal(); return; }
    const c = readCommon(fd); if (!c) return;
    const amt = parseFloat(fd.get('amount'));
    if (!(amt > 0) || !Number.isFinite(amt)) return toast('กรุณาใส่จำนวนเงินมากกว่า 0');
    const rec = {
      id: id || uid(), ...c, type: fd.get('type') === 'withdraw' ? 'withdraw' : 'deposit', amount: amt,
      note: String(fd.get('note') || '').trim(), createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now(),
    };
    await runBusy(form.querySelector('[type=submit]'), 'กำลังบันทึก...', async () => {
      await store.put('cash', rec);
      upsert(S.cash, rec);
      if (S.settings.lastCashCur !== rec.currency) { S.settings.lastCashCur = rec.currency; saveSettings(); }
    }) && finish('บันทึกแล้ว ✓');
  }

  async function submitAcc(form) {
    const fd = new FormData(form), id = form.dataset.id;
    const old = id ? S.accounts.find(a => a.id === id) : null;
    const name = String(fd.get('name') || '').trim();
    if (!name) return toast('กรุณาใส่ชื่อบัญชี');
    if (S.accounts.some(a => a.id !== id && a.name.toLowerCase() === name.toLowerCase())) return toast('มีบัญชีชื่อนี้อยู่แล้ว');
    const rec = { ...(old || { id: uid(), createdAt: Date.now() }), name, broker: String(fd.get('broker') || '').trim() };
    await runBusy(form.querySelector('[type=submit]'), 'กำลังบันทึก...', async () => {
      await store.put('accounts', rec);
      upsert(S.accounts, rec);
    }) && finish('บันทึกแล้ว ✓');
  }

  async function deletePnl(btn) {
    const fid = $('#pnlForm').dataset.id, p = S.pnl.find(x => x.id === fid);
    if (!p) { closeModal(); return; }
    if (!(await confirmBox('ลบรายการนี้และรูปที่แนบ?', 'ลบ'))) return;
    await runBusy(btn, 'กำลังลบ...', async () => {
      await store.remove('pnl', fid);
      for (const iid of p.imageIds) await store.remove('images', iid).catch(() => {});
      S.pnl = S.pnl.filter(x => x.id !== fid);
    }) && finish('ลบแล้ว');
  }

  async function deleteCash(btn) {
    const fid = $('#cashForm').dataset.id;
    if (!(await confirmBox('ลบรายการฝาก/ถอนนี้?', 'ลบ'))) return;
    await runBusy(btn, 'กำลังลบ...', async () => {
      await store.remove('cash', fid);
      S.cash = S.cash.filter(x => x.id !== fid);
    }) && finish('ลบแล้ว');
  }

  async function deleteAccount(btn) {
    const id = $('#accForm').dataset.id, acc = S.accounts.find(a => a.id === id);
    if (!acc || S.accounts.length < 2) return;
    const pnl = S.pnl.filter(p => p.accountId === id), cash = S.cash.filter(c => c.accountId === id);
    const msg = pnl.length || cash.length
      ? `ลบบัญชี "${acc.name}"? รายการกำไร/ขาดทุน ${pnl.length} รายการ และฝาก/ถอน ${cash.length} รายการของบัญชีนี้จะถูกลบไปด้วย (กู้คืนไม่ได้ ยกเว้นมีไฟล์สำรอง)`
      : `ลบบัญชี "${acc.name}"?`;
    if (!(await confirmBox(msg, 'ลบบัญชี'))) return;
    await runBusy(btn, 'กำลังลบ...', async () => {
      // ลบรายการก่อน แล้วค่อยลบบัญชี (ถ้าล้มกลางทาง บัญชียังอยู่ให้ลบซ้ำได้)
      for (const p of pnl) {
        for (const iid of p.imageIds) await store.remove('images', iid).catch(() => {});
        await store.remove('pnl', p.id);
      }
      for (const c of cash) await store.remove('cash', c.id);
      await store.remove('accounts', id);
      S.pnl = S.pnl.filter(p => p.accountId !== id);
      S.cash = S.cash.filter(c => c.accountId !== id);
      S.accounts = S.accounts.filter(a => a.id !== id);
      if (S.settings.account === id) { S.settings.account = 'all'; saveSettings(); }
    }) && finish('ลบบัญชีแล้ว');
  }

  // ---------- backup ----------
  async function doExport(btn) {
    const withImg = $('#expImg') && $('#expImg').checked;
    await runBusy(btn, 'กำลังเตรียม...', async () => {
      const data = {
        app: 'ma3-pnl', version: 1, exportedAt: new Date().toISOString(),
        settings: S.settings, accounts: S.accounts, pnl: S.pnl, cash: S.cash,
        images: withImg ? (await store.list('images')).map(cleanImg).filter(Boolean) : [],
      };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      a.download = `pnl-backup-${today()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    });
  }

  async function doImport(file) {
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { return toast('ไฟล์ไม่ถูกต้อง'); }
    if (!data || data.app !== 'ma3-pnl') return toast('ไม่ใช่ไฟล์สำรองของแอปนี้');
    const rows = {};
    let bad = 0;
    for (const col of ['accounts', 'pnl', 'cash', 'images']) {
      const src = Array.isArray(data[col]) ? data[col] : [];
      rows[col] = src.map(CLEAN[col]).filter(Boolean);
      bad += src.length - rows[col].length;
    }
    // รายการที่อ้างบัญชีที่ไม่มี → สร้างบัญชีให้
    const accIds = new Set([...S.accounts, ...rows.accounts].map(a => a.id));
    for (const r of [...rows.pnl, ...rows.cash]) {
      if (!accIds.has(r.accountId)) { rows.accounts.push({ id: r.accountId, name: 'บัญชีนำเข้า ' + r.accountId.slice(0, 6), broker: '', createdAt: Date.now() }); accIds.add(r.accountId); }
    }
    const n = rows.pnl.length + rows.cash.length;
    if (!(await confirmBox(`นำเข้า ${n} รายการ, บัญชี ${rows.accounts.length}, รูป ${rows.images.length} รูป${bad ? ` (ข้าม ${bad} รายการที่ข้อมูลไม่ครบ)` : ''}? รายการเดิมที่ id ซ้ำจะถูกเขียนทับ`, 'นำเข้า'))) return;
    const total = rows.accounts.length + n + rows.images.length;
    let done = 0;
    await runBusy(null, '', async () => {
      for (const col of ['accounts', 'images', 'pnl', 'cash']) {
        for (const r of rows[col]) {
          await store.put(col, r);
          if (++done % 20 === 0) toast(`กำลังนำเข้า ${done}/${total}...`);
        }
      }
      if (store.mode === 'local') await loadLocal();
      else { for (const col of ['accounts', 'pnl', 'cash']) for (const r of rows[col]) upsert(S[col], r); render(); }
    }) && toast('นำเข้าเรียบร้อย ✓');
  }

  // ---------- events ----------
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-act],[data-tab]');
    if (!t) {
      if (e.target.id === 'modal') closeModal();
      else if (e.target.closest('#viewer')) hideViewer();
      return;
    }
    if (t.dataset.tab) { if (tab !== t.dataset.tab) { tab = t.dataset.tab; render(); } window.scrollTo(0, 0); return; }
    const id = t.dataset.id;
    switch (t.dataset.act) {
      case 'cur': S.settings.cur = t.dataset.v; saveSettings(); render(); break;
      case 'cal-prev': calMonth = shiftMonth(calMonth, -1); render(); break;
      case 'cal-next': calMonth = shiftMonth(calMonth, 1); render(); break;
      case 'list-prev': listMonth = shiftMonth(listMonth, -1); render(); break;
      case 'list-next': listMonth = shiftMonth(listMonth, 1); render(); break;
      case 'day': openDay(t.dataset.date); break;
      case 'add': if (!busy) (tab === 'cash' ? openCashForm() : openPnlForm()); break;
      case 'add-on': openPnlForm(null, t.dataset.date); break;
      case 'edit-pnl': { const p = S.pnl.find(x => x.id === id); p ? openPnlForm(p) : toast('ไม่พบรายการ'); break; }
      case 'edit-cash': { const p = S.cash.find(x => x.id === id); p ? openCashForm(p) : toast('ไม่พบรายการ'); break; }
      case 'add-acc': openAccForm(); break;
      case 'edit-acc': { const a = S.accounts.find(x => x.id === id); if (a) openAccForm(a); break; }
      case 'close': closeModal(); break;
      case 'seg': {
        const sg = t.closest('.seg');
        $$('button', sg).forEach(b => b.classList.toggle('active', b === t));
        $('input[type=hidden]', sg).value = t.dataset.v;
        break;
      }
      case 'view-img': showImage(t.src); break;
      case 'rm-img':
        formImgs = formImgs.filter(i => { if (i.id === id && !i.isNew) removedImgs.push(id); return i.id !== id; });
        drawThumbs(); break;
      case 'del-pnl': deletePnl(t); break;
      case 'del-cash': deleteCash(t); break;
      case 'del-acc': deleteAccount(t); break;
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
      case 'export': doExport(t); break;
      case 'import': $('#importFile').click(); break;
    }
  });

  document.addEventListener('submit', e => {
    e.preventDefault();
    if (busy) return;
    const f = e.target;
    if (f.id === 'pnlForm') submitPnl(f);
    else if (f.id === 'cashForm') submitCash(f);
    else if (f.id === 'accForm') submitAcc(f);
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'imgInput') { addFiles([...e.target.files]); e.target.value = ''; }
    else if (e.target.id === 'importFile') { doImport(e.target.files[0]); e.target.value = ''; }
    else if (e.target.id === 'accountSel') { S.settings.account = e.target.value; saveSettings(); render(); }
  });

  document.addEventListener('paste', e => {
    if (!$('#pnlForm') || !e.clipboardData) return;
    const files = [...e.clipboardData.items].filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile());
    if (files.length) { e.preventDefault(); addFiles(files).then(n => n && toast('วางรูปแล้ว')); }
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (viewerOpen()) hideViewer();
    else if (dialogOpen()) closeDialog(false);
    else if (modalOpen()) closeModal();
  });

  // กลับมาเปิดแอป (เช่น ข้ามวัน) → คำนวณ "วันนี้/สัปดาห์นี้" ใหม่
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !$('#app').classList.contains('hidden')) scheduleRender();
  });

  window.addEventListener('unhandledrejection', e => { console.error(e.reason); toast('เกิดข้อผิดพลาด: ' + errMsg(e.reason), 4000); });

  // ---------- boot ----------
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

  async function ensureAccount() {
    if (S.accounts.length) return;
    const a = { id: 'main', name: 'บัญชีหลัก', broker: '', createdAt: Date.now() };
    await store.put('accounts', a);
    if (!S.accounts.length) S.accounts = [a];
  }

  async function loadLocal() {
    const [acc, pnl, cash, meta] = await Promise.all([
      store.list('accounts'), store.list('pnl'), store.list('cash'), store.get('meta', 'settings'),
    ]);
    applyMeta(meta);
    setCol('accounts', acc); setCol('pnl', pnl); setCol('cash', cash);
    await ensureAccount();
    render();
  }

  function stopWatch() { unsubs.forEach(u => { try { u(); } catch { /* ignore */ } }); unsubs = []; }

  async function startCloud() {
    applyMeta(await store.get('meta', 'settings').catch(() => null));
    await new Promise((resolve, reject) => {
      let left = 3;
      for (const col of ['accounts', 'pnl', 'cash']) {
        let first = true;
        unsubs.push(store.watch(col, rows => {
          setCol(col, rows);
          if (first) { first = false; if (--left === 0) resolve(); }
          else scheduleRender();
        }, err => {
          console.error(err);
          if (first) reject(err); else toast('การซิงก์ขัดข้อง: ' + errMsg(err), 4000);
        }));
      }
    });
    await ensureAccount();
    render();
  }

  async function boot() {
    // ล้างสถานะ "หน้าต่างเปิดอยู่" ที่ค้างจากการรีเฟรช
    if (history.state && history.state.modal) history.replaceState(null, '');
    try {
      if (window.FIREBASE_CONFIG) {
        if (!window.firebase) throw new Error('โหลด Firebase ไม่ได้ ตรวจสอบการเชื่อมต่ออินเทอร์เน็ต');
        store = new CloudStore(window.FIREBASE_CONFIG);
        await store.init();
        if (store.redirectError) { const m = authMsg(store.redirectError); if (m) toast(m, 5000); }
        store.onAuth(async u => {
          stopWatch(); closeModal();
          if (!u) { show('login'); return; }
          show('loading');
          try { await startCloud(); show('app'); }
          catch (err) {
            console.error(err);
            showError(err.code === 'permission-denied'
              ? 'ไม่มีสิทธิ์เข้าถึงข้อมูล: ตรวจสอบกฎ (Rules) ใน Firestore ตาม README'
              : 'โหลดข้อมูลไม่สำเร็จ: ' + errMsg(err));
          }
        });
      } else {
        store = new LocalStore();
        await store.init();
        const b = $('#modeBanner');
        b.textContent = '📱 โหมดเก็บในเครื่อง: ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น';
        b.classList.remove('hidden');
        await loadLocal(); show('app');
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
