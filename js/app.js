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
  const fmtMoney = (n, cur = 'USD', sign = false) => {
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
  // v2.33: 🚪 กติกาปิดก่อน TP — ตั้งไว้ล่วงหน้า แล้วบันทึกว่าออเดอร์ "ปิดเอง" ปิดเพราะกติกาข้อไหน หรือนอกแผน (อารมณ์)
  const DEFAULT_EXIT_RULES = [
    { id: 'ex1', text: 'ราคาไปถึง 1R แล้วเกิดแท่งกลับตัว → ปิด' },
    { id: 'ex2', text: 'เกิด CHoCH สวนทางใน TF ที่เข้า → ปิด' },
    { id: 'ex3', text: 'มีข่าว 🔥 ภายใน 15 นาที → ปิด/ลด lot' },
    { id: 'ex4', text: 'ชนโซน/Swing ฝั่งตรงข้ามก่อน TP → ปิดครึ่ง' },
    { id: 'ex5', text: 'ถือข้าม Session / นานเกินแผนแล้วไม่ไปไหน → ปิด' },
  ];
  const WHY_OFF = '⚠️ นอกแผน (อารมณ์)', WHY_NONE = '❔ ยังไม่ระบุ';
  // v2.45: 🤖 ผลเช็คแผนกับ AI ก่อนเข้า (เก็บติดออเดอร์) { v: match|partial|no, s: [Setup ที่ AI จับคู่], at, rid }
  const AIP = { match: '✅ ตรงแผน', partial: '⚠️ ตรงบางส่วน', no: '❌ ไม่ตรงแผน' };
  const cleanAiPlan = p => (!p || typeof p !== 'object' || !AIP[p.v] ? null : {
    v: p.v, s: Array.isArray(p.s) ? [...new Set(p.s.map(x => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 6) : [],
    at: +p.at || 0, ...(isId(p.rid) ? { rid: p.rid } : {}) });
  // closeWhy: { plan: true, t: ข้อความกติกา ณ ตอนบันทึก } | { plan: false, t: '' } | null
  const cleanWhy = w => (!w || typeof w !== 'object' ? null
    : w.plan === true && typeof w.t === 'string' && w.t.trim() ? { plan: true, t: w.t.trim().slice(0, 80) }
      : w.plan === false ? { plan: false, t: '' } : null);
  const whyLabel = t => (t.closeWhy ? (t.closeWhy.plan ? '✓ ตามแผน' : WHY_OFF) : WHY_NONE);
  const RESULT_LABEL = Object.fromEntries(RESULTS);
  // v2.22: Setup ใหม่ของกลุ่ม ตำแหน่งราคา / TF ของโซน (เพิ่มให้ผู้ใช้เดิมครั้งเดียวผ่าน sgVer)
  const SETUPS_V2 = ['Discount', 'Premium', 'OTE 0.618-0.786', 'H4', 'H1', 'M15'];
  const DEFAULT_SETUPS = ['OB', 'FVG', 'Liquidity Sweep', 'Breakout', 'Fibo', ...SETUPS_V2, 'เข้าก่อน CHoCH', 'เข้าหลัง CHoCH', 'ตาม Trend', 'สวน Trend'];
  // v2.21: กลุ่มของ Setup · v2.22: + ตำแหน่งราคา, TF ของโซน และตั้งได้ว่าแต่ละกลุ่มเลือกได้ 1 หรือหลายอัน
  const SETUP_GROUPS = [['zone', '📍 โซน', 'โซน'], ['pos', '📐 ตำแหน่งราคา', 'ตำแหน่งราคา'], ['tf', '🕐 TF ของโซน', 'TF ของโซน'],
    ['timing', '⏱️ จังหวะเข้า', 'จังหวะเข้า'], ['dir', '🧭 ทิศทาง', 'ทิศทาง'], ['other', '🏷️ อื่นๆ', 'อื่นๆ']];
  const SG_KEYS = SETUP_GROUPS.map(g => g[0]);
  const SG_MULTI_DEF = { zone: true, pos: true, tf: true, timing: false, dir: false, other: true };
  const SG_LABEL = Object.fromEntries(SETUP_GROUPS.map(g => [g[0], g[1]]));
  const SG_PLAIN = Object.fromEntries(SETUP_GROUPS.map(g => [g[0], g[2]]));
  // เดากลุ่มจากชื่อ (ใช้เมื่อผู้ใช้ยังไม่ได้กำหนดเอง)
  function guessSetupGroup(name) {
    const n = String(name).toLowerCase();
    if (/^\s*(m|h|d|w|mn)\d{1,3}\s*$|^\s*\d{1,3}\s*(m|h|d|w|mn|min)\s*$|^tf\b|timeframe|ไทม์เฟรม/.test(n)) return 'tf';
    if (/fibo|discount|premium|\bote\b|equilibrium|ดิสเคาท์|พรีเมียม/.test(n)) return 'pos';
    if (/choch|เข้าก่อน|เข้าหลัง|confirm|retest|รีเทส|จังหวะ/.test(n)) return 'timing';
    if (/trend|เทรน|สวน|ตามน้ำ|ทวน/.test(n)) return 'dir';
    if (/(^|[^a-z])ob([^a-z]|$)|order ?block|fvg|imbalance|liquid|sweep|กวาด|pdl|pdh|pwl|pwh|breakout|break out|supply|demand|zone|โซน|แนวรับ|แนวต้าน|bos/.test(n)) return 'zone';
    return 'other';
  }
  const DEFAULT_SYMBOLS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD'];

  // =====================================================================
  //  ตรวจ/ทำความสะอาดข้อมูล (กันข้อมูลเสียทำให้แอปพัง)
  // =====================================================================
  const isId = v => typeof v === 'string' && v.length > 0 && v.length < 200;
  const cur2 = v => (v === 'THB' ? 'THB' : 'USD');
  const posNum = v => (v !== null && v !== '' && Number.isFinite(+v) && +v > 0 ? +v : null);
  const optNum = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v);
  const ids = a => (Array.isArray(a) ? a.filter(isId) : []);

  // เวลา "HH:MM" (ไม่บังคับ) — input type=time บางเครื่องส่ง "HH:MM:SS" มา จึงตัดเหลือ 5 ตัว
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  const cleanTime = v => { const s = String(v || '').trim().slice(0, 5); return TIME_RE.test(s) ? s : ''; };
  const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

  function cleanPnl(r) {
    if (!r || !isId(r.id) || !DATE_RE.test(r.date) || !Number.isFinite(+r.amount)) return null;
    const disc = Number.isInteger(r.discipline) && r.discipline >= 1 && r.discipline <= 5 ? r.discipline : 0;
    return {
      id: r.id, accountId: isId(r.accountId) ? r.accountId : 'main', date: r.date, currency: cur2(r.currency),
      amount: +r.amount, rate: posNum(r.rate), trades: Number.isInteger(r.trades) && r.trades >= 0 ? r.trades : null,
      time: cleanTime(r.time),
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
      id: r.id, accountId: isId(r.accountId) ? r.accountId : 'main', date: r.date, time: cleanTime(r.time), symbol, side: r.side === 'sell' ? 'sell' : 'buy',
      setups: Array.isArray(r.setups) ? [...new Set(r.setups.map(s => String(s).trim().slice(0, 40)).filter(Boolean))].slice(0, 20) : [],
      entry: optNum(r.entry), sl: optNum(r.sl), tp: optNum(r.tp), exit: optNum(r.exit), lot: optNum(r.lot),
      result: RESULT_LABEL[r.result] ? r.result : null,
      kind: r.kind === 'real' || r.kind === 'test' ? r.kind : (isId(r.mt5Id) ? 'real' : 'test'), // ✅ จริง / 🧪 ทดสอบ
      // Checklist ก่อนเข้า (เฉพาะออเดอร์ทดสอบ) เก็บข้อความของข้อ ณ วันที่บันทึก → แก้รายการในตั้งค่าทีหลังประวัติไม่เพี้ยน
      checks: Array.isArray(r.checks) ? r.checks.filter(c => c && typeof c.t === 'string' && c.t.trim()).slice(0, 30).map(c => ({ t: c.t.trim().slice(0, 80), ok: c.ok === true })) : [],
      closeWhy: r.result === 'manual' ? cleanWhy(r.closeWhy) : null, // เหตุผลที่ปิดก่อน TP (เฉพาะผล "ปิดเอง")
      pnl: optNum(r.pnl), currency: cur2(r.currency), rate: posNum(r.rate),
      commission: optNum(r.commission), swap: optNum(r.swap),
      note: String(r.note || ''), link: safeUrl(r.link), imageIds: ids(r.imageIds),
      ...(isId(r.mt5Id) ? { mt5Id: r.mt5Id } : {}),
      ...(DATE_RE.test(r.closeDate || '') ? { closeDate: r.closeDate, closeTime: cleanTime(r.closeTime) } : {}),
      ...(cleanAiPlan(r.aiPlan) ? { aiPlan: cleanAiPlan(r.aiPlan) } : {}),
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
  function cleanReport(r) {
    if (!r || !isId(r.id) || typeof r.text !== 'string') return null;
    const s = v => String(v || '').slice(0, 200);
    return {
      id: r.id, kind: ['day', 'range', 'image', 'news', 'plan'].includes(r.kind) ? r.kind : 'day', title: s(r.title), model: s(r.model),
      text: r.text.slice(0, 200000), date: DATE_RE.test(r.date || '') ? r.date : '', from: DATE_RE.test(r.from || '') ? r.from : '',
      to: DATE_RE.test(r.to || '') ? r.to : '', tradeId: isId(r.tradeId) ? r.tradeId : '',
      inTok: +r.inTok || 0, outTok: +r.outTok || 0, cost: +r.cost || 0, createdAt: +r.createdAt || 0, updatedAt: +r.updatedAt || 0,
    };
  }
  const CLEAN = { pnl: cleanPnl, cash: cleanCash, trades: cleanTrade, accounts: cleanAcc, images: cleanImg, reports: cleanReport };

  // =====================================================================
  //  state
  // =====================================================================
  let store;
  // ข้อมูลที่ซิงก์ทุกเครื่อง
  const S = {
    accounts: [], pnl: [], cash: [], trades: [],
    reports: [], reportsLoaded: false, // รายงาน AI (โหลดเมื่อเปิดดูครั้งแรก)
    settings: {
      rate: 36, setups: DEFAULT_SETUPS.slice(), setupGroups: {}, sgMulti: {}, sgVer: 2, setupFavs: [], // setupFavs: [{ name, setups[] }] ชุดโปรด (สูงสุด 5) // setupGroups: { ชื่อ Setup: กลุ่ม } · sgMulti: { กลุ่ม: เลือกได้หลายอัน? }
      lossLimit: { value: 0, unit: 'USD' }, target: { value: 0, cur: 'USD' },
      lastBackup: 0, backupSnooze: 0,
      contracts: {}, // ขนาดสัญญาที่ผู้ใช้เพิ่มเอง { SYMBOL: { size, q } }
      exitRules: DEFAULT_EXIT_RULES.map(r => ({ ...r })), // 🚪 กติกาปิดก่อน TP [{ id, text }]
      checklist: [], // ✅ Checklist ก่อนเข้าออเดอร์ [{ id, text, auto: ''|'rr'|'limit', rr }]
      setupDesc: {}, // v2.45: คำอธิบาย/กฎของแต่ละ Setup { ชื่อ: ข้อความ } — ให้ AI เช็คแผนเข้าใจสไตล์ผู้ใช้
    },
  };
  // ค่าที่แยกตามเครื่อง (สกุลเงินที่แสดง, บัญชีที่เลือก, ค่าล่าสุดในฟอร์ม)
  const PREF_KEY = 'ma3-prefs';
  const hadPrefs = (() => { try { return !!localStorage.getItem(PREF_KEY); } catch { return false; } })();
  const P = { cur: 'THB', account: 'all', lastCur: 'USD', lastCashCur: 'THB', lastTradeCur: 'USD', riskVal: 1, riskMode: 'pct', tradeKind: 'all', aiTest: false,
    nAlert: { on: true, leads: [5], all: false, sound: true, notif: false }, // nAlert = แจ้งเตือนก่อนข่าว
    cAlert: { tfs: [15, 60], leads: [1], sound: true, vib: true, notif: false } }; // v2.49: ⏰ เตือนก่อนปิดแท่งเทียน
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY)) || {};
    for (const k of ['cur', 'lastCur', 'lastCashCur', 'lastTradeCur']) if (p[k] === 'USD' || p[k] === 'THB') P[k] = p[k];
    if (isId(p.account)) P.account = p.account;
    if (posNum(p.riskVal)) P.riskVal = +p.riskVal;
    if (p.riskMode === 'usd' || p.riskMode === 'pct') P.riskMode = p.riskMode;
    if (['all', 'real', 'test'].includes(p.tradeKind)) P.tradeKind = p.tradeKind;
    P.aiTest = p.aiTest === true;
    if (p.nAlert && typeof p.nAlert === 'object') {
      const n = p.nAlert;
      const leads = (Array.isArray(n.leads) ? n.leads : []).map(Number).filter(x => Number.isInteger(x) && x >= 1 && x <= 180).slice(0, 4);
      P.nAlert = { on: n.on !== false, leads: Array.isArray(n.leads) ? leads : [5], all: n.all === true, sound: n.sound !== false, notif: n.notif === true };
    }
    if (p.cAlert && typeof p.cAlert === 'object') {
      const c = p.cAlert, nums = (a, ok) => [...new Set((Array.isArray(a) ? a : []).map(Number).filter(ok))].sort((x, y) => x - y);
      P.cAlert = { tfs: nums(c.tfs, x => [5, 15, 30, 60, 240].includes(x)), leads: nums(c.leads, x => [1, 2, 3, 5].includes(x)),
        sound: c.sound !== false, vib: c.vib !== false, notif: c.notif === true };
    }
  } catch { /* ignore */ }
  const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(P)); } catch { /* ignore */ } };

  let tab = 'dashboard';
  let calMonth = monthKey(new Date());
  let listMonth = monthKey(new Date());
  let tradeMonth = monthKey(new Date());
  let tradeScope = 'month', tradeSetup = '', tradeSym = '', tradeQuery = '', pnlQuery = '';
  let tradeSess = '', tradeOut = '', tradeView = 'list';
  let cashView = 'USD'; // แท็บฝาก/ถอน: 'USD' (พอร์ต MT5) หรือ 'THB' (เงินบาท)
  let tradeCharts = [];
  let review = null;   // { items: [{ t, imgId, k, n }], i }
  let mt5 = null;      // ข้อมูลที่อ่านจากไฟล์ MT5 (รอยืนยันนำเข้า)
  let charts = [];
  let formImgs = [], removedImgs = [], formToken = 0;
  let busy = false;
  let unsubs = [];
  let summary = null; // { blob, url, name }

  // =====================================================================
  //  domain calculations
  // =====================================================================
  const inAcc = r => P.account === 'all' || r.accountId === P.account;
  // v2.4: พอร์ต = USD เท่านั้น (ตรงกับ MT5) · เงินบาทเป็นกระเป๋าแยก ไม่มีการแปลงเรท
  const isUSD = r => r.currency !== 'THB';
  const val = r => (isUSD(r) ? r.amount : 0);                                    // กำไร/ขาดทุนที่นับในพอร์ต
  const cashVal = r => (isUSD(r) ? (r.type === 'deposit' ? 1 : -1) * r.amount : 0); // ฝาก/ถอนที่นับในพอร์ต
  const portCash = r => inAcc(r) && isUSD(r);   // ฝาก/ถอน USD (พอร์ต MT5)
  const thbCash = r => inAcc(r) && !isUSD(r);   // ฝาก/ถอนเงินบาท (กระเป๋าแยก)
  const portPnl = r => inAcc(r) && isUSD(r);
  // กำไรสุทธิของออเดอร์ = กำไร − ค่าคอม + Swap (null ถ้าไม่ได้ใส่กำไร)
  const tradeNet = t => (t.pnl == null ? null : round2(t.pnl - (t.commission || 0) + (t.swap || 0)));
  const tradeVal = t => (t.pnl == null || !isUSD(t) ? 0 : tradeNet(t));
  const accName = id => (S.accounts.find(a => a.id === id) || {}).name || '-';
  const defaultAcc = () => (P.account !== 'all' && S.accounts.some(a => a.id === P.account) ? P.account : S.accounts[0].id);
  const upsert = (arr, rec) => { const i = arr.findIndex(x => x.id === rec.id); i >= 0 ? (arr[i] = rec) : arr.push(rec); };
  // v2.27: บันทึกเฉพาะค่าที่เปลี่ยนจริง เทียบกับค่าล่าสุดที่โหลดมา (metaBase)
  // เดิมเขียนทับทั้งเอกสาร → เครื่องที่เปิดด้วยแคชเก่าเคยเขียนค่าเก่าทับค่าใหม่บนเซิร์ฟเวอร์
  let metaBase = null;
  const snapSettings = () => JSON.parse(JSON.stringify(S.settings));
  const saveSettings = () => {
    const base = metaBase || {}, fields = {};
    for (const k of Object.keys(S.settings)) {
      if (JSON.stringify(S.settings[k]) !== JSON.stringify(base[k])) fields[k] = JSON.parse(JSON.stringify(S.settings[k]));
    }
    if (!Object.keys(fields).length) return Promise.resolve();
    metaBase = { ...base, ...fields };
    histRecord('edit');
    return store.patch('meta', 'settings', fields).catch(e => console.warn('save settings', e));
  };
  // v2.28: ประวัติค่าตั้งค่า (เก็บในเครื่องนี้ 15 ครั้งล่าสุด) — กู้คืนได้ถ้าค่าหาย/ถูกทับ
  const HIST_KEY = 'ma3-settings-hist', HIST_MAX = 15, HIST_MERGE_MS = 10 * 60 * 1000;
  const HIST_FIELDS = ['setups', 'setupGroups', 'sgMulti', 'setupFavs', 'setupDesc', 'checklist', 'exitRules', 'lossLimit', 'target', 'contracts'];
  const histLoad = () => { try { const h = JSON.parse(localStorage.getItem(HIST_KEY)); return Array.isArray(h) ? h.filter(x => x && x.data && x.at) : []; } catch { return []; } };
  const histPick = () => Object.fromEntries(HIST_FIELDS.map(k => [k, JSON.parse(JSON.stringify(S.settings[k] ?? null))]));
  function histRecord(src) {
    try {
      const h = histLoad(), data = histPick(), j = JSON.stringify(data), last = h[0];
      if (last && JSON.stringify(last.data) === j) return;
      const now = Math.max(Date.now(), last ? last.at + 1 : 0); // เวลาไม่ซ้ำกัน (ใช้ระบุรายการตอนกู้คืน)
      // แก้ต่อเนื่องในเครื่องนี้ภายใน 10 นาที = รวมเป็นรายการเดียว (กันประวัติเต็มเร็วตอนจัด Setup)
      if (last && src === 'edit' && last.src === 'edit' && now - last.at < HIST_MERGE_MS) h.shift();
      h.unshift({ at: now, src, data });
      localStorage.setItem(HIST_KEY, JSON.stringify(h.slice(0, HIST_MAX)));
    } catch (e) { console.warn('history', e); }
  }
  const histSummary = d => [`Setup ${(d.setups || []).length}`, `Checklist ${(d.checklist || []).length}`, `ชุดโปรด ${(d.setupFavs || []).length}`].join(' · ');
  const HIST_NAMES = { setups: 'Setup', setupGroups: 'กลุ่ม Setup', sgMulti: 'โหมดเลือกกลุ่ม', setupFavs: 'ชุดโปรด', setupDesc: 'คำอธิบาย Setup', checklist: 'Checklist', exitRules: 'กติกาปิดก่อน TP', lossLimit: 'ลิมิตขาดทุน', target: 'เป้าหมาย', contracts: 'ขนาดสัญญา' };
  // ฟิลด์ที่ไม่มีในรายการประวัติ (บันทึกก่อนมีฟิลด์นั้น) = ไม่เปลี่ยน · กู้คืนก็ไม่แตะฟิลด์นั้น
  const histDiff = d => HIST_FIELDS.filter(k => d[k] !== undefined && JSON.stringify(d[k] ?? null) !== JSON.stringify(S.settings[k] ?? null)).map(k => HIST_NAMES[k]);
  function histHtml() {
    const h = histLoad();
    const fmt = ts => { const d = new Date(ts); return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    return `<section class="card">
      <h3>↩️ ประวัติค่าตั้งค่า</h3>
      <p class="muted small">เก็บ Setup · กลุ่ม · ชุดโปรด · Checklist · กติกาปิด · ลิมิต/เป้าหมาย · ขนาดสัญญา ไว้ในเครื่องนี้ ${HIST_MAX} ครั้งล่าสุด<br>ถ้าค่าหายหรือถูกทับ กด "กู้คืน" ที่รายการก่อนหน้าได้ (กู้แล้วซิงก์ไปทุกเครื่อง · กู้ซ้ำกลับได้)</p>
      ${h.length ? `<div class="hist-list">${h.map((x, i) => {
        const diff = histDiff(x.data);
        return `<details class="hist-row"><summary><span><b>${fmt(x.at)}</b> <small class="muted">${x.src === 'edit' ? 'แก้ในเครื่องนี้' : 'ซิงก์จากเซิร์ฟเวอร์'}</small><br><small>${histSummary(x.data)}</small></span>
          ${diff.length ? `<button type="button" class="btn small" data-act="hist-restore" data-at="${x.at}">กู้คืน</button>` : '<small class="muted">= ปัจจุบัน</small>'}</summary>
          <div class="hist-body small">${diff.length ? `<div class="muted">ต่างจากปัจจุบัน: ${diff.join(', ')}</div>` : ''}
            <div><b>Setup:</b> ${esc((x.data.setups || []).join(', ')) || '-'}</div>
            <div><b>ชุดโปรด:</b> ${esc((x.data.setupFavs || []).map(f => `${f.side === 'sell' ? '🔴' : f.side === 'buy' ? '🟢' : ''}${f.name}`).join(' | ')) || '-'}</div>
            <div><b>Checklist:</b> ${(x.data.checklist || []).length ? `<ol>${x.data.checklist.map(c => `<li>${esc(c.text || '')}</li>`).join('')}</ol>` : '-'}</div></div></details>`;
      }).join('')}</div>` : '<p class="muted small">ยังไม่มีประวัติ (จะเริ่มเก็บตั้งแต่ตอนนี้)</p>'}
    </section>`;
  }
  const byCreated = (a, b) => (a.createdAt || 0) - (b.createdAt || 0);
  // เรียงตามเวลาในวัน (รายการที่ไม่ใส่เวลาอยู่ท้าย) แล้วตามลำดับที่บันทึก
  const byTime = (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99') || byCreated(a, b);
  const timeField = (time, date) => `<label>เวลา<input type="time" name="time" value="${esc(time != null ? time : (date === today() ? nowTime() : ''))}"></label>`;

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
  // ---- Session (เวลาไทย) ----
  const SESSIONS = [['asia', '🌏 เอเชีย', 5, 13], ['london', '💷 ลอนดอน', 14, 18], ['overlap', '🔥 ลอนดอน+NY', 19, 23], ['ny', '💵 NY ช่วงท้าย', 0, 4]];
  const SESS_LABEL = Object.fromEntries(SESSIONS.map(s => [s[0], s[1]]));
  const sessionOf = time => {
    if (!time) return null;
    const h = +time.slice(0, 2);
    const s = SESSIONS.find(([, , a, b]) => h >= a && h <= b);
    return s ? s[0] : null;
  };

  // ---- ขนาดสัญญา (Exness Standard) สำหรับคำนวณ Lot ----
  // q: 'USD' = ราคาเป็น USD (XXXUSD), 'BASE' = USD เป็นสกุลหลัก (USDXXX ต้องหารด้วยราคา)
  const CONTRACTS = {
    XAUUSD: { size: 100, q: 'USD' }, XAGUSD: { size: 5000, q: 'USD' }, BTCUSD: { size: 1, q: 'USD' }, ETHUSD: { size: 1, q: 'USD' },
    EURUSD: { size: 1e5, q: 'USD' }, GBPUSD: { size: 1e5, q: 'USD' }, AUDUSD: { size: 1e5, q: 'USD' }, NZDUSD: { size: 1e5, q: 'USD' },
    USDJPY: { size: 1e5, q: 'BASE' }, USDCHF: { size: 1e5, q: 'BASE' }, USDCAD: { size: 1e5, q: 'BASE' },
  };
  // ตัดตัวพิมพ์เล็กท้ายชื่อแบบ Exness (XAUUSDm → XAUUSD) แต่ไม่ตัดถ้าพิมพ์เล็กทั้งคำ (eurusd → EURUSD)
  const normSym = s => String(s || '').trim().replace(/^([A-Z0-9._/!-]{3,})[a-z]{1,3}$/, '$1').toUpperCase().replace(/[^A-Z0-9._/!-]/g, '').slice(0, 20);
  const contractOf = sym => (S.settings.contracts || {})[sym] || CONTRACTS[sym] || null;
  // คำนวณ Lot จากความเสี่ยง → { lot, riskUSD, perLot, tpUSD, rr } หรือ { err }
  function calcLot({ symbol, entry, sl, tp, bal, risk, mode }) {
    const sym = normSym(symbol);
    if (!sym) return { err: 'ใส่คู่เงิน' };
    const c = contractOf(sym);
    if (!c) return { err: `ยังไม่รู้ขนาดสัญญาของ ${sym} — เพิ่มได้ในตั้งค่า` };
    if (!(entry > 0) || !(sl > 0)) return { err: 'ใส่จุดเข้าและ SL' };
    const dist = Math.abs(entry - sl);
    if (!(dist > 0)) return { err: 'SL ต้องไม่เท่ากับจุดเข้า' };
    const perLot = dist * c.size / (c.q === 'BASE' ? entry : 1); // ขาดทุนต่อ 1 lot ถ้าชน SL (USD)
    const riskUSD = mode === 'usd' ? risk : (bal * risk) / 100;
    if (!(riskUSD > 0)) return { err: 'ใส่ความเสี่ยงและยอดพอร์ต' };
    const raw = riskUSD / perLot;
    const lot = Math.floor(raw * 100 + 1e-9) / 100;
    const out = { sym, lot: Math.max(lot, 0.01), raw, perLot, riskTarget: riskUSD, riskUSD: Math.max(lot, 0.01) * perLot };
    if (lot < 0.01) out.warn = `ความเสี่ยงต่ำกว่า lot ขั้นต่ำ — เปิด 0.01 จะเสี่ยงจริง $${(0.01 * perLot).toFixed(2)}`;
    if (tp > 0) { const td = Math.abs(tp - entry); out.tpUSD = out.lot * td * c.size / (c.q === 'BASE' ? entry : 1); out.rr = td / dist; }
    return out;
  }

  // 1 = ชนะ, -1 = แพ้, 0 = เสมอ, null = ไม่ทราบ
  function tradeOutcome(t) {
    const net = tradeNet(t);
    if (net != null) return net > 0 ? 1 : net < 0 ? -1 : 0;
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
  function cleanSetupGroups(o) {
    const out = {};
    for (const [k, v] of Object.entries(o || {}).slice(0, 300)) {
      const name = String(k).trim().slice(0, 40);
      if (name && !BAD_KEYS.has(name) && SG_KEYS.includes(v)) out[name] = v;
    }
    return out;
  }
  const MAX_FAVS = 5;
  const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  // v2.25: ชุดโปรดจำฝั่ง BUY/SELL (side) — ชุดเก่าที่ใส่ "BUY"/"SELL" เป็น Setup จะถูกแปลงเป็น side ให้อัตโนมัติ
  const SIDE_SETUP_RE = /^[^a-z0-9ก-๙]*(buy|sell)[^a-z0-9ก-๙]*$/i;
  const sideOfSetup = s => { const m = SIDE_SETUP_RE.exec(String(s)); return m ? m[1].toLowerCase() : null; };
  const SIDE_ICON = { buy: '🟢 ', sell: '🔴 ' };
  let favsMigrated = false;
  function cleanFavs(a) {
    return (Array.isArray(a) ? a : []).map(f => {
      let setups = Array.isArray(f && f.setups) ? [...new Set(f.setups.map(x => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 20) : [];
      let side = f && (f.side === 'buy' || f.side === 'sell') ? f.side : null, name = String((f && f.name) || '').trim();
      const sideTags = setups.filter(s => sideOfSetup(s));
      if (sideTags.length) {
        if (!side) { const sides = [...new Set(sideTags.map(sideOfSetup))]; if (sides.length === 1) side = sides[0]; }
        setups = setups.filter(s => !sideOfSetup(s));
        name = ''; favsMigrated = true;
      }
      return { name: (name || setups.join(' + ')).slice(0, 80), setups, side };
    }).filter(f => f.setups.length).slice(0, MAX_FAVS);
  }
  const favKey = f => `${f.side || ''}:${sortSetups(f.setups).join('|')}`;
  const favBarHtml = () => `<div class="chips sg-fav" id="setupFavs">${S.settings.setupFavs.map((f, i) => `<button type="button" class="chip fav" data-act="fav-apply" data-i="${i}" title="${esc(f.name)}">⭐ ${SIDE_ICON[f.side] || ''}${esc(f.name)}</button>`).join('')}
    ${S.settings.setupFavs.length < MAX_FAVS ? '<button type="button" class="chip fav-add" data-act="fav-save">＋ บันทึกที่เลือกเป็นชุดโปรด</button>' : ''}</div>`;
  const SD_MAX = 400;
  const cleanSetupDesc = o => Object.fromEntries(Object.entries(o).filter(([k, v]) => k && k.length <= 40 && !BAD_KEYS.has(k) && typeof v === 'string' && v.trim())
    .slice(0, 60).map(([k, v]) => [k, v.trim().slice(0, SD_MAX)]));
  const setupDescOf = name => (Object.prototype.hasOwnProperty.call(S.settings.setupDesc || {}, name) ? S.settings.setupDesc[name] : '');
  const setupGroupOf = name => {
    const sg = S.settings.setupGroups || {};
    return Object.prototype.hasOwnProperty.call(sg, name) && SG_KEYS.includes(sg[name]) ? sg[name] : guessSetupGroup(name);
  };
  // กลุ่มนี้เลือกได้อันเดียวหรือไม่ (อื่นๆ เลือกได้หลายอันเสมอ)
  const sgSingle = g => g !== 'other' && !((S.settings.sgMulti || {})[g] ?? SG_MULTI_DEF[g]);
  // จัด Setup เป็นกลุ่มตามลำดับ SETUP_GROUPS: [[key, [names]]] (ข้ามกลุ่มว่าง)
  const groupSetups = names => SG_KEYS.map(g => [g, names.filter(s => setupGroupOf(s) === g)]).filter(([, a]) => a.length);
  const sortSetups = names => groupSetups(names).flatMap(([, a]) => a);
  // แปลงรูปแบบค่าตั้งค่าเก่าครั้งเดียว — เรียกเฉพาะตอนได้ข้อมูลจากเซิร์ฟเวอร์จริง (ไม่ใช่แคชเก่า)
  // คืนรายชื่อฟิลด์ที่ต้องบันทึกกลับ
  function migrateMeta() {
    const s = S.settings, keys = [];
    if ((+s.sgVer || 0) < 2) { // v2.22: เพิ่ม Setup กลุ่มใหม่ + ย้าย Fibo ไปกลุ่มตำแหน่งราคา
      s.setups = [...new Set([...s.setups, ...SETUPS_V2])].slice(0, 50);
      if (s.setupGroups.Fibo === 'zone') { const { Fibo, ...rest } = s.setupGroups; s.setupGroups = rest; }
      s.sgVer = 2; keys.push('setups', 'setupGroups', 'sgVer');
    }
    if (favsMigrated) keys.push('setupFavs');        // v2.25: BUY/SELL ในชุดโปรด → side
    if (applyMeta.dirty) keys.push('lossLimit', 'target'); // v2.4: ลิมิตเงินบาท → USD
    favsMigrated = false; applyMeta.dirty = false;
    return keys;
  }
  // รับค่าตั้งค่าทั้งเอกสาร (จากเซิร์ฟเวอร์/แคช/ไฟล์ในเครื่อง) แล้วจำไว้เป็นฐานสำหรับ saveSettings
  function receiveMeta(m, fromCache = false) {
    favsMigrated = false; applyMeta.dirty = false;
    applyMeta(m);
    metaBase = m ? snapSettings() : {};
    if (fromCache) { favsMigrated = false; applyMeta.dirty = false; return; }
    const keys = migrateMeta();
    if (m) histRecord('sync');
    if (keys.length) { keys.forEach(k => delete metaBase[k]); saveSettings(); }
  }
  function applyMeta(m) {
    if (!m) return;
    const s = S.settings;
    if (posNum(m.rate)) s.rate = +m.rate;
    if (Array.isArray(m.setups)) s.setups = [...new Set(m.setups.map(x => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 50);
    if (m.setupGroups && typeof m.setupGroups === 'object' && !Array.isArray(m.setupGroups)) s.setupGroups = cleanSetupGroups(m.setupGroups);
    if (Array.isArray(m.exitRules)) s.exitRules = m.exitRules.filter(c => c && isId(c.id) && typeof c.text === 'string' && c.text.trim()).slice(0, 20).map(c => ({ id: c.id, text: c.text.trim().slice(0, 80) }));
    if (Array.isArray(m.setupFavs)) { favsMigrated = false; s.setupFavs = cleanFavs(m.setupFavs); }
    if (m.setupDesc && typeof m.setupDesc === 'object' && !Array.isArray(m.setupDesc)) s.setupDesc = cleanSetupDesc(m.setupDesc);
    if (m.sgMulti && typeof m.sgMulti === 'object') s.sgMulti = Object.fromEntries(SG_KEYS.filter(g => typeof m.sgMulti[g] === 'boolean').map(g => [g, m.sgMulti[g]]));
    if (Array.isArray(m.setups)) s.sgVer = Math.max(+m.sgVer || 0, 1);
    // หมายเหตุ: ห้ามใช้ optNum(x) >= 0 ตรงๆ เพราะ null >= 0 เป็น true ใน JS
    const nonNeg = v => { const n = optNum(v); return n !== null && n >= 0 ? n : null; };
    // v2.4: ลิมิต/เป้าหมายเป็น USD เท่านั้น — ค่าเดิมที่ตั้งเป็นบาทแปลงเป็น USD ครั้งเดียวด้วยเรทที่บันทึกไว้
    const toUsd = v => Math.round((v / (s.rate || 36)) * 100) / 100;
    if (m.lossLimit && nonNeg(m.lossLimit.value) !== null && ['THB', 'USD', 'PCT'].includes(m.lossLimit.unit)) {
      const v = nonNeg(m.lossLimit.value);
      if (m.lossLimit.unit === 'THB') { s.lossLimit = { value: toUsd(v), unit: 'USD' }; applyMeta.dirty = true; }
      else s.lossLimit = { value: v, unit: m.lossLimit.unit };
    }
    if (m.target && nonNeg(m.target.value) !== null) {
      const v = nonNeg(m.target.value);
      if (m.target.cur === 'THB') { s.target = { value: toUsd(v), cur: 'USD' }; applyMeta.dirty = true; }
      else s.target = { value: v, cur: 'USD' };
    }
    if (nonNeg(m.lastBackup) !== null) s.lastBackup = nonNeg(m.lastBackup);
    if (nonNeg(m.backupSnooze) !== null) s.backupSnooze = nonNeg(m.backupSnooze);
    if (Array.isArray(m.checklist)) {
      s.checklist = m.checklist.filter(c => c && isId(c.id) && typeof c.text === 'string' && c.text.trim()).slice(0, 30)
        .map(c => ({ id: c.id, text: c.text.trim().slice(0, 80), auto: ['rr', 'limit'].includes(c.auto) ? c.auto : '', rr: posNum(c.rr) || 2 }));
    }
    if (m.contracts && typeof m.contracts === 'object') {
      const c = {};
      for (const [k, v] of Object.entries(m.contracts).slice(0, 100)) {
        const sym = normSym(k);
        if (sym && v && posNum(v.size) && (v.q === 'USD' || v.q === 'BASE')) c[sym] = { size: +v.size, q: v.q };
      }
      s.contracts = c;
    }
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
  // หน้าต่างที่มีฟอร์มให้กรอก (บันทึกรายการ/ออเดอร์/ฝากถอน/บัญชี/คำนวณ Lot/นำเข้า/AI)
  const isFormModal = () => modalOpen() && !!$('#sheet form');
  async function askCloseForm() {
    if (dialogOpen()) return;
    if (await confirmBox('ปิดฟอร์มนี้โดยไม่บันทึก? ข้อมูลที่กรอกไว้จะหายไป', 'ปิดฟอร์ม')) closeModal();
  }
  // v2.40: 📈 กราฟ (TradingView widget ฟรี) — แสดงเต็มจอทับทุกหน้า (ฟอร์มที่กรอกอยู่ไม่หาย)
  // โหลดเฉพาะตอนกดเปิด · ปิดแล้วลบทิ้งทันที (ไม่ทำงานค้างเบื้องหลัง) · จำ TF ล่าสุดไว้ในเครื่องนี้
  const CHART_KEY = 'ma3-chart';
  const CHART_SYM = 'STONEXTRADING:XAUUSD'; // v2.41: StoneX — ใกล้เคียงราคา Exness ที่สุด (ผู้ใช้เทียบแล้ว)
  const CHART_TF = [['1', '1m'], ['5', '5m'], ['15', '15m'], ['60', '1h'], ['240', '4h'], ['D', 'D']];
  const chartTf = () => { try { const c = JSON.parse(localStorage.getItem(CHART_KEY)) || {}; return CHART_TF.some(x => x[0] === c.tf) ? c.tf : '15'; } catch { return '15'; } };
  const chartOpen = () => !$('#chartView').classList.contains('hidden');
  function openChart() {
    if (chartOpen()) return;
    const v = $('#chartView');
    v.innerHTML = `<div class="cv-top">
        <b class="cv-title">📈<span> XAUUSD</span></b>
        <div class="cv-tf">${CHART_TF.map(([k, l]) => `<button type="button" class="chip" data-act="chart-tf" data-tf="${k}">${l}</button>`).join('')}</div>
        <button type="button" class="chip cv-ca" data-act="ca-toggle" title="เตือนก่อนปิดแท่งเทียน">⏰</button>
        <a class="btn small cv-tv" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(CHART_SYM)}" target="_blank" rel="noopener noreferrer" title="เปิดใน TradingView (ล็อกอินแล้วอินดิเคเตอร์ของคุณมาครบ)">TV ↗</a>
        <button type="button" class="rv-x" data-act="chart-close" aria-label="ปิดกราฟ">✕</button>
      </div>
      <div class="cv-body" id="cvBody"></div>
      <div class="cv-note muted small"><b id="cvCd" class="cv-cd"></b> · ราคาจาก StoneX (อาจต่างจาก Exness เล็กน้อย) · อินดิเคเตอร์ส่วนตัว กด "TV ↗"</div>`;
    v.classList.remove('hidden');
    document.documentElement.classList.add('chart-on'); // กันดึงจอลงแล้วรีโหลดแอป (ฟอร์มที่กรอกค้างจะหาย)
    history.pushState({ modal: 1, chart: 1 }, '');
    mountChart();
    caEnsure();
  }
  function mountChart() {
    const b = $('#cvBody'); if (!b) return;
    const tf = chartTf();
    $$('#chartView [data-act="chart-tf"]').forEach(x => x.classList.toggle('on', x.dataset.tf === tf));
    b.innerHTML = '<div class="cv-loading muted">กำลังโหลดกราฟ...</div>';
    const c = document.createElement('div'); c.className = 'tradingview-widget-container'; c.style.height = '100%';
    const inner = document.createElement('div'); inner.className = 'tradingview-widget-container__widget'; inner.style.height = '100%';
    const s = document.createElement('script');
    s.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'; s.async = true;
    // สคริปต์ของ TradingView อ่านการตั้งค่าจากเนื้อหาของแท็ก script ตัวเอง
    s.textContent = JSON.stringify({
      autosize: true, symbol: CHART_SYM, interval: tf, timezone: 'Asia/Bangkok', theme: 'dark', style: '1', locale: 'th_TH',
      allow_symbol_change: true, withdateranges: true, hide_side_toolbar: false, details: false, calendar: false, save_image: true,
      backgroundColor: '#0b1220', support_host: 'https://www.tradingview.com',
    });
    s.onerror = () => { const x = $('#cvBody'); if (x) x.innerHTML = '<div class="empty">โหลดกราฟไม่ได้ (ตรวจสอบอินเทอร์เน็ต)</div>'; };
    c.appendChild(inner); c.appendChild(s);
    b.appendChild(c);
    setTimeout(() => { const l = $('#cvBody .cv-loading'); if (l) l.remove(); }, 1500);
  }
  function closeChart(fromPop = false) {
    if (!chartOpen()) return;
    const v = $('#chartView');
    v.classList.add('hidden'); v.innerHTML = ''; // ลบ iframe ทิ้ง → หยุดโหลดราคา/ใช้เน็ต
    document.documentElement.classList.remove('chart-on');
    if (!fromPop && history.state && history.state.chart) goBack();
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
  let dialogResolve = null, dialogPushed = false;
  function confirmBox(msg, ok = 'ยืนยัน') {
    if (dialogResolve) closeDialog(false); // กันกล่องซ้อน
    return new Promise(res => {
      $('#dialogBox').innerHTML = `<p class="confirm-msg">${esc(msg)}</p>
        <div class="actions"><span class="grow"></span><button class="btn" id="cNo">ยกเลิก</button><button class="btn danger" id="cYes">${esc(ok)}</button></div>`;
      $('#dialog').classList.remove('hidden');
      dialogResolve = res;
      // ถ้าไม่มีหน้าต่างอื่นเปิดอยู่ ให้ปุ่ม Back ปิดกล่องนี้ (ไม่ใช่ออกจากแอป)
      dialogPushed = !modalOpen() && !(history.state && history.state.modal);
      if (dialogPushed) history.pushState({ modal: 1, dlg: 1 }, '');
      $('#cNo').onclick = () => closeDialog(false);
      $('#cYes').onclick = () => closeDialog(true);
    });
  }
  function closeDialog(v, fromPop = false) {
    $('#dialog').classList.add('hidden');
    if (dialogPushed) { dialogPushed = false; if (!fromPop && history.state && history.state.dlg) goBack(); }
    const r = dialogResolve; dialogResolve = null;
    if (r) r(v);
  }
  // ปัดซ้าย/ขวาในโหมดทบทวนรูป
  let touchX = null, touchY = null;
  document.addEventListener('touchstart', e => {
    if (!review || !e.target.closest('#review')) return;
    touchX = e.touches[0].clientX; touchY = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!review || touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
    touchX = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) moveReview(dx < 0 ? 1 : -1);
  }, { passive: true });

  window.addEventListener('popstate', () => {
    if (skipPop) { skipPop--; return; }
    if (chartOpen()) { closeChart(true); return; }
    if (viewerOpen()) { hideViewer(true); return; }
    if (review) { closeReview('none'); return; }
    if (dialogOpen()) {
      const standalone = dialogPushed;
      closeDialog(false, true);
      if (!standalone) history.pushState({ modal: 1 }, ''); // กล่องซ้อนบนหน้าต่าง → คงหน้าต่างไว้
      return;
    }
    if (modalOpen()) {
      if (busy) { history.pushState({ modal: 1 }, ''); return; }
      // ฟอร์มที่กำลังกรอก: ปุ่ม Back ไม่ปิดทันที → ถามก่อน (กันข้อมูลที่พิมพ์หาย)
      if (isFormModal()) { history.pushState({ modal: 1 }, ''); askCloseForm(); return; }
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
    const pnl = S.pnl.filter(portPnl), cash = S.cash.filter(portCash);
    const dep = sum(cash.filter(c => c.type === 'deposit').map(c => c.amount));
    const wd = sum(cash.filter(c => c.type === 'withdraw').map(c => c.amount));
    const thb = S.cash.filter(thbCash);
    const thbDep = sum(thb.filter(c => c.type === 'deposit').map(c => c.amount));
    const thbWd = sum(thb.filter(c => c.type === 'withdraw').map(c => c.amount));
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
    // % คิดเทียบกับขนาดพอร์ต ณ จุดสูงสุดครั้งล่าสุด (การถอนเงินหลังจากนั้นจึงไม่ทำให้ % เพี้ยน)
    let net = 0, cum = 0, peak = 0, peakBase = 0, maxDD = 0, maxDDp = 0, ddNow = 0, ddNowP = 0;
    for (const d of allDates) {
      net += cashByDay[d] || 0; cum += byDay[d] || 0;
      if (cum >= peak) { peak = cum; peakBase = net + cum; }
      const dd = peak - cum, p = peakBase > 0 ? Math.min(100, (dd / peakBase) * 100) : 0;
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
      thb: { dep: thbDep, wd: thbWd, net: thbDep - thbWd, n: thb.length },
    };
  }

  function riskStatus(c) {
    const L = S.settings.lossLimit;
    if (!(L.value > 0)) return null;
    const todayPnl = c.today;
    const limit = L.unit === 'PCT' ? ((c.balance - c.today) * L.value) / 100 : L.value;
    if (!(limit > 0)) return null;
    const loss = -Math.min(0, todayPnl);
    return { limit, loss, todayPnl, cur: 'USD', ratio: loss / limit, unit: L.unit, value: L.value };
  }
  function targetStatus() {
    const T = S.settings.target;
    if (!(T.value > 0)) return null;
    const mk = today().slice(0, 7);
    const got = sum(S.pnl.filter(p => portPnl(p) && p.date.startsWith(mk)).map(val));
    return { got, target: T.value, cur: 'USD', ratio: got / T.value };
  }
  // กำไร/ขาดทุนเก่าที่ลงเป็นเงินบาท (v2.4 ไม่นับในพอร์ตแล้ว → ให้ผู้ใช้กดลบ)
  const legacyThbPnl = () => S.pnl.filter(p => !isUSD(p));
  function backupDue() {
    const n = S.pnl.length + S.cash.length + S.trades.length;
    if (n < 5) return false;
    const now = Date.now();
    if (S.settings.backupSnooze > now) return false;
    return !S.settings.lastBackup || now - S.settings.lastBackup > 7 * DAY_MS; // v2.43: เตือนทุก 7 วัน (เดิม 30)
  }

  // =====================================================================
  //  v2.43: ⑤ เตือนก่อนเข้าออเดอร์ (แพ้ติดกัน / ใกล้ลิมิตวันนี้)
  // =====================================================================
  function dayGuard() {
    const d = today();
    // ตัวที่จดเองแต่มีคู่ MT5 ที่ยังไม่ได้รวม = ออเดอร์เดียวกัน → นับครั้งเดียว (ใช้ตัว MT5)
    const list = S.trades.filter(t => inAcc(t) && t.date === d && (t.mt5Id || !mergeCands(t).length)).sort(byTime);
    let streak = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const o = tradeOutcome(list[i]);
      if (o == null) continue; // ยังไม่มีผล (ถืออยู่) → ข้าม
      if (o === -1) streak++; else break;
    }
    const c = compute();
    const dayPnl = Math.min(c.today, sum(list.map(tradeVal))); // ยอดรายวัน หรือรวมออเดอร์วันนี้ — เอาที่ขาดทุนมากกว่า
    const L = S.settings.lossLimit;
    const limit = L.value > 0 ? (L.unit === 'PCT' ? ((c.balance - c.today) * L.value) / 100 : L.value) : 0;
    const loss = -Math.min(0, dayPnl);
    const ratio = limit > 0 ? loss / limit : 0;
    if (streak < 2 && ratio < 0.8) return null;
    return { streak, loss, limit, ratio, stop: ratio >= 1 || streak >= 3 };
  }
  const guardMsg = g => [
    g.streak >= 2 ? `แพ้ติดกัน ${g.streak} ไม้วันนี้` : '',
    g.limit > 0 && g.ratio >= 0.8 ? `ขาดทุนวันนี้ ${fmtMoney(-g.loss)} = ${fmtPct(g.ratio * 100)} ของลิมิต ${fmtMoney(g.limit)}` : '',
  ].filter(Boolean).join(' · ');

  // =====================================================================
  //  v2.43: ② รีวิวประจำสัปดาห์ (ไม่ใช้ AI · คำนวณจากข้อมูลในเครื่อง)
  // =====================================================================
  function weekStats(mon) {
    const sun = addDays(mon, 6);
    const tr = S.trades.filter(t => inAcc(t) && t.kind === 'real' && t.date >= mon && t.date <= sun);
    const out = tr.map(tradeOutcome), w = out.filter(o => o === 1).length, l = out.filter(o => o === -1).length;
    const rs = tr.map(tradeR).filter(r => r != null);
    const days = S.pnl.filter(p => portPnl(p) && p.date >= mon && p.date <= sun);
    return { mon, sun, tr, n: tr.length, pnl: sum(days.map(val)), hasPnl: days.length > 0,
      wr: w + l ? (w / (w + l)) * 100 : null, r: rs.length ? sum(rs) / rs.length : null };
  }
  function weekReviewHtml() {
    const thisMon = mondayOf(today());
    let cur = weekStats(thisMon), label = 'สัปดาห์นี้';
    if (!cur.n && !cur.hasPnl) { cur = weekStats(addDays(thisMon, -7)); label = 'สัปดาห์ที่แล้ว'; } // ต้นสัปดาห์ยังไม่มีข้อมูล → โชว์สัปดาห์ก่อน
    if (!cur.n && !cur.hasPnl) return '';
    const prev = weekStats(addDays(cur.mon, -7));
    const row = (name, a, b, fmt, better = true) => {
      const arrow = a == null || b == null || Math.abs(b - a) < 1e-9 ? ''
        : better === null ? `<span class="muted">${b > a ? '▲' : '▼'}</span>` : `<span class="${(b > a) === better ? 'pos' : 'neg'}">${b > a ? '▲' : '▼'}</span>`;
      return `<tr><td>${name}</td><td>${a == null ? '-' : fmt(a)}</td><td>${b == null ? '-' : fmt(b)} ${arrow}</td></tr>`;
    };
    const money = v => `<span class="${cls(v)}">${fmtMoney(v, 'USD', true)}</span>`;
    // ข้อสังเกต
    const notes = [];
    const bySetup = {};
    cur.tr.forEach(t => t.setups.forEach(s => { const g = bySetup[s] || (bySetup[s] = { n: 0, v: 0 }); g.n++; g.v += tradeVal(t); }));
    const ss = Object.entries(bySetup).sort((a, b) => b[1].v - a[1].v);
    if (ss.length && ss[0][1].v > 0) notes.push(`🏆 Setup ดีสุด: <b>${esc(ss[0][0])}</b> ${money(ss[0][1].v)} <small class="muted">(${ss[0][1].n} ไม้)</small>`);
    const worst = ss[ss.length - 1];
    if (worst && worst[1].v < 0) notes.push(`📉 Setup แย่สุด: <b>${esc(worst[0])}</b> ${money(worst[1].v)} <small class="muted">(${worst[1].n} ไม้)</small>`);
    const off = cur.tr.filter(t => t.closeWhy && !t.closeWhy.plan);
    if (off.length) notes.push(`⚠️ ปิดนอกแผน <b>${off.length}</b> ครั้ง รวม ${money(sum(off.map(tradeVal)))}`);
    const bySess = {};
    cur.tr.forEach(t => { const k = sessionOf(t.time); if (!k) return; const g = bySess[k] || (bySess[k] = { n: 0, v: 0 }); g.n++; g.v += tradeVal(t); });
    const sw = Object.entries(bySess).sort((a, b) => a[1].v - b[1].v)[0];
    if (sw && sw[1].v < 0) notes.push(`⏰ เสียมากสุดช่วง <b>${SESS_LABEL[sw[0]]}</b> ${money(sw[1].v)} <small class="muted">(${sw[1].n} ไม้)</small>`);
    const untag = cur.tr.filter(t => !t.setups.length).length;
    if (untag) notes.push(`🏷️ ยังไม่ติด Setup ${untag} ออเดอร์ <button class="btn small" data-act="tag-start" data-mon="${cur.mon}">ติดเลย</button>`);
    return `<section class="card">
      <h3>📅 รีวิว${label} <small>(${fmtShort(cur.mon)} – ${fmtShort(cur.sun)})</small></h3>
      <table class="tbl cmp"><thead><tr><th></th><th>สัปดาห์ก่อน</th><th>${label}</th></tr></thead><tbody>
        ${row('กำไร/ขาดทุน', prev.hasPnl ? prev.pnl : null, cur.hasPnl ? cur.pnl : null, money)}
        ${row('ออเดอร์', prev.n, cur.n, v => v, null)}
        ${row('Win rate', prev.wr, cur.wr, fmtPct)}
        ${row('R เฉลี่ย', prev.r, cur.r, v => `<span class="${cls(v)}">${fmtR(v)}</span>`)}
      </tbody></table>
      ${notes.length ? `<ul class="wk-notes">${notes.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
      <p class="muted small">ออเดอร์นับเฉพาะ ✅ จริง · กำไร/ขาดทุนจากยอดรายวัน</p>
    </section>`;
  }

  // =====================================================================
  //  v2.43: ④ "ทิ้งไว้บนโต๊ะ" — ออเดอร์ปิดเองที่ตั้ง TP ไว้ ถ้าถือถึง TP จะได้เพิ่มเท่าไหร่ (สมมติ)
  // =====================================================================
  function leftTable(man) {
    // TP ต้องอยู่ฝั่งกำไร (BUY: TP > จุดเข้า · SELL: TP < จุดเข้า) — กันพิมพ์ TP ผิดฝั่งแล้วได้ตัวเลขเพี้ยน
    const rows = man.filter(t => plannedRR(t) != null && tradeR(t) != null && (t.side === 'buy' ? t.tp > t.entry : t.tp < t.entry));
    if (!rows.length) return '';
    const usdLeft = t => {
      const c = contractOf(t.symbol);
      if (!c || t.lot == null || t.pnl == null || !isUSD(t)) return null;
      return t.lot * Math.abs(t.tp - t.entry) * c.size / (c.q === 'BASE' ? t.entry : 1) - t.pnl;
    };
    const groups = [['✓ ตามแผน', t => t.closeWhy && t.closeWhy.plan], [WHY_OFF, t => t.closeWhy && !t.closeWhy.plan], [WHY_NONE, t => !t.closeWhy]];
    const body = groups.map(([k, f]) => {
      const g = rows.filter(f); if (!g.length) return '';
      const avg = a => sum(a) / a.length;
      const real = avg(g.map(tradeR)), plan = avg(g.map(plannedRR)), us = g.map(usdLeft).filter(v => v != null);
      return `<tr class="${g.length < FEW_N ? 'few' : ''}"><td>${esc(k)}</td><td>${g.length}</td><td class="${cls(real)}">${fmtR(real)}</td><td>${fmtR(plan)}</td>
        <td class="${cls(plan - real) === 'pos' ? 'neg' : ''}">${fmtR(plan - real)}</td><td>${us.length ? fmtMoney(sum(us), 'USD') : '-'}</td></tr>`;
    }).join('');
    return `<div class="tbl-scroll"><table class="tbl stat"><thead><tr><th>💸 ถ้าถือถึง TP</th><th>ออเดอร์</th><th>R จริง</th><th>R ถึง TP</th><th>ทิ้งไว้/ไม้</th><th>ทิ้งไว้รวม</th></tr></thead><tbody>${body}</tbody></table></div>
      <p class="muted small stat-note">⚠️ สมมติว่าราคาไปถึง TP ทุกไม้ — ระบบไม่รู้ว่าราคาไปถึงจริงไหม ใช้ดูภาพรวมว่าปิดเร็วไปแค่ไหน (เฉพาะออเดอร์ที่มีจุดเข้า/SL/TP/ราคาปิด)</p>`;
  }

  // =====================================================================
  //  v2.43: ① ไล่ติด Setup ย้อนหลังทีละออเดอร์
  // =====================================================================
  let tagQ = null;
  function startTag(list) {
    list = list.filter(t => !t.setups.length).sort(byDateDesc);
    if (!list.length) return toast('ไม่มีออเดอร์ที่ยังไม่ติด Setup');
    tagQ = { ids: list.map(t => t.id), i: 0, done: 0 };
    drawTag();
  }
  function endTag() {
    const n = tagQ ? tagQ.done : 0;
    tagQ = null; closeModal(); render();
    toast(n ? `ติด Setup แล้ว ${n} ออเดอร์ ✓` : 'ปิดโหมดไล่ติด Setup');
  }
  function drawTag() {
    if (!tagQ) return;
    let t = null;
    while (tagQ.i < tagQ.ids.length) {
      t = S.trades.find(x => x.id === tagQ.ids[tagQ.i]);
      if (t && !t.setups.length) break; // ข้ามตัวที่ถูกลบ/ติดแล้ว (เช่น ซิงก์จากอีกเครื่อง)
      tagQ.i++; t = null;
    }
    if (!t) return endTag();
    const r = tradeR(t), left = tagQ.ids.length - tagQ.i;
    openModal(`<h2>🏷️ ไล่ติด Setup <small class="muted">เหลือ ${left} · ติดแล้ว ${tagQ.done}</small></h2>
      <div class="tag-trade">
        ${t.imageIds.length ? `<div class="tthumb" data-img="${esc(t.imageIds[0])}" data-act="tag-img" title="ดูรูปเต็ม">${t.imageIds.length > 1 ? `<span>+${t.imageIds.length - 1}</span>` : ''}</div>` : ''}
        <div class="grow">
          <div><b>${esc(t.symbol)}</b> <span class="side ${t.side}">${t.side.toUpperCase()}</span> ${t.kind === 'test' ? '<span class="kind-test">🧪</span>' : ''}
            ${t.result ? `<span class="res ${t.result}">${RESULT_LABEL[t.result]}</span>` : ''}
            ${t.pnl != null ? `<b class="${cls(tradeNet(t))}">${fmtMoney(tradeNet(t), t.currency, true)}</b>` : ''}</div>
          <div class="muted small">${fmtDate(t.date)} ${t.time ? '🕐 ' + t.time : ''}${t.closeTime ? ` → ${t.closeDate && t.closeDate !== t.date ? fmtShort(t.closeDate) + ' ' : ''}${t.closeTime}` : ''}
            ${r != null ? ` · <span class="${cls(r)}">${fmtR(r)}</span>` : ''}${t.lot != null ? ` · lot ${fmtNum(t.lot, 2)}` : ''}${t.entry != null ? ` · เข้า ${fmtNum(t.entry)}` : ''}</div>
          ${t.note ? `<div class="small item-note clamp">${esc(t.note)}</div>` : ''}
        </div>
      </div>
      ${S.settings.setupFavs.length ? `<div class="chips sg-fav">${S.settings.setupFavs.map((f, i) => `<button type="button" class="chip fav" data-act="fav-apply" data-i="${i}">⭐ ${SIDE_ICON[f.side] || ''}${esc(f.name)}</button>`).join('')}</div>` : ''}
      <div id="setupChips" class="setup-groups">${groupSetups(S.settings.setups).map(([g, a]) => `<div class="sg">
        <div class="sg-h">${SG_LABEL[g]} <small class="muted">${sgSingle(g) ? '(เลือก 1)' : '(เลือกได้หลายอัน)'}</small></div>
        <div class="chips select">${a.map(s => `<button type="button" class="chip" data-act="tog-chip" data-g="${g}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`).join('')}</div>
      <p class="muted small">📈 กราฟ: เลื่อนไปวันที่ ${fmtShort(t.date)} ${t.time || ''} เพื่อดูจังหวะเข้า (กราฟไม่กระโดดไปเอง)</p>
      <div class="actions">
        <button type="button" class="btn" data-act="chart-open">📈 กราฟ</button>
        <button type="button" class="btn" data-act="tag-end">ปิด</button>
        <span class="grow"></span>
        <button type="button" class="btn" data-act="tag-skip">ข้าม</button>
        <button type="button" class="btn primary" data-act="tag-save">บันทึก & ถัดไป</button>
      </div>`);
    loadThumbs($('#sheet'));
  }
  async function saveTag() {
    if (!tagQ) return;
    const t = S.trades.find(x => x.id === tagQ.ids[tagQ.i]);
    if (!t) { tagQ.i++; return drawTag(); }
    const sel = sortSetups($$('#setupChips .chip.on').map(b => b.dataset.v));
    if (!sel.length) return toast('เลือก Setup อย่างน้อย 1 อัน หรือกด "ข้าม"');
    const rec = cleanTrade({ ...t, setups: sel, updatedAt: Date.now() });
    if (!rec) return toast('ข้อมูลไม่ถูกต้อง');
    const ok = await runBusy(null, '', async () => { await store.put('trades', rec); upsert(S.trades, rec); });
    if (!ok || !tagQ) return;
    tagQ.done++; tagQ.i++;
    scheduleRender(); // หน้าข้างหลังอัปเดตตาม
    drawTag();
  }

  // =====================================================================
  //  render
  // =====================================================================
  function render() {
    if (!S.accounts.length) return;
    // บัญชีที่เลือกไว้ถูกลบ/ไม่มีอยู่ (เช่น ค่าซิงก์มาทีหลังรายชื่อบัญชี) → กลับไปดูทุกบัญชี
    if (P.account !== 'all' && !S.accounts.some(a => a.id === P.account)) { P.account = 'all'; savePrefs(); }
    charts.forEach(c => c.destroy()); charts = [];
    tradeCharts.forEach(c => c.destroy()); tradeCharts = [];
    if (render.last !== tab) { anaOpen = false; render.last = tab; } // เปลี่ยนหน้า (ทุกทาง) → กล่องวิเคราะห์กลับไปปิด
    renderHeader();
    $$('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $('#fab').classList.toggle('hidden', tab === 'settings' || tab === 'ai' || tab === 'news');
    try {
      ({ dashboard: renderDashboard, pnl: renderPnl, trades: renderTrades, cash: renderCash, ai: renderAi, news: renderNews, settings: renderSettings })[tab]();
    } catch (e) {
      console.error(e);
      $('#view').innerHTML = `<div class="card">เกิดข้อผิดพลาดในการแสดงผล: ${esc(errMsg(e))}</div>`;
    }
  }

  function renderHeader() {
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
    const c = compute(), cur = 'USD';
    const risk = riskStatus(c), tgt = targetStatus();
    const empty = !S.pnl.some(portPnl) && !S.cash.some(portCash);
    const legacy = legacyThbPnl();
    const mTot = c.byMonth[calMonth] || 0;
    const hasDisc = c.disc.some(g => g.n) || Object.keys(c.moodStat).length;

    let banners = '';
    if (legacy.length) {
      banners += `<div class="alert warn">🧹 พบกำไร/ขาดทุนที่ลงเป็น<b>เงินบาท</b> ${legacy.length} รายการ — ตอนนี้พอร์ตนับเป็น USD อย่างเดียว รายการเหล่านี้จึงไม่ถูกนับแล้ว
        <div class="alert-actions"><button class="btn small danger" data-act="del-thb-pnl">ลบทิ้ง ${legacy.length} รายการ</button></div></div>`;
    }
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
        <div class="label">💵 พอร์ต USD (MT5)${P.account !== 'all' ? ' · ' + esc(accName(P.account)) : ''}</div>
        <div class="big">${fmtMoney(c.balance)}</div>
        <div class="sub">กำไร/ขาดทุนสะสม <b class="${cls(c.total)}">${fmtMoney(c.total, cur, true)}</b>
          <span class="pill ${cls(c.total)}">${c.pct >= 0 ? '+' : ''}${c.pct.toFixed(2)}%</span></div>
      </section>

      <section class="grid2">
        ${tile('วันนี้', c.today, true)}${tile('สัปดาห์นี้', c.week, true)}
        ${tile('เดือนนี้', c.month, true)}${tile('ปีนี้', c.year, true)}
        ${tile('ฝากรวม (USD)', c.dep)}${tile('ถอนรวม (USD)', c.wd)}
      </section>

      ${c.thb.n ? `<section class="card thb-card">
        <h3>🏦 เงินบาท <small>(ยอดโอนจริง · แยกจากพอร์ต ไม่แปลงเรท)</small></h3>
        <div class="stats three">
          ${statRow('ฝากรวม', fmtMoney(c.thb.dep, 'THB'))}
          ${statRow('ถอนรวม', fmtMoney(c.thb.wd, 'THB'))}
          ${statRow('สุทธิที่ลงไป', `<span class="${c.thb.net > 0 ? '' : 'pos'}">${fmtMoney(c.thb.net, 'THB')}</span>`)}
        </div>
      </section>` : ''}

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
        ${!risk && !tgt ? '<p class="muted small hint-line">ตั้ง "ขาดทุนสูงสุดต่อวัน" และ "เป้ากำไรรายเดือน" ได้ที่ <a href="#" data-act="go-set" data-k="riskSettings">ตั้งค่า</a></p>' : ''}
      </section>

      ${weekReviewHtml()}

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
      </section>` : ''}`;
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
      ...S.cash.filter(portCash).map(x => ({ d: x.date, v: cashVal(x), p: 0 })),
      ...S.pnl.filter(portPnl).map(x => ({ d: x.date, v: val(x), p: val(x) })),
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
        ${!isUSD(p) ? '<small class="muted">เงินบาท · ไม่นับในพอร์ต</small>' : ''}
        ${p.discipline ? `<span class="stars-sm">${'★'.repeat(p.discipline)}<i>${'★'.repeat(5 - p.discipline)}</i></span>` : ''}
      </div>
      ${p.note ? `<div class="item-note">${esc(p.note)}</div>` : ''}
      <div class="item-meta">
        ${p.time ? `<span>🕐 ${p.time}</span>` : ''}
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
  // ---------- แบ่งหน้า (20 รายการต่อหน้า) ----------
  const PAGE_SIZE = 20;
  const pages = { pnl: 1, trades: 1, cash: 1, ai: 1 };
  const resetPages = () => { pages.pnl = 1; pages.trades = 1; pages.cash = 1; };
  // เรียงใหม่สุดก่อน (วันที่ล่าสุดอยู่บน) และในวันเดียวกันเรียงตามเวลา
  // v2.31: ล่าสุดอยู่บนสุด — วันใหม่ก่อน และในวันเดียวกันเวลาล่าสุดก่อน (รายการที่ไม่ใส่เวลาอยู่ท้ายวัน)
  const byTimeDesc = (a, b) => {
    if (!a.time !== !b.time) return a.time ? -1 : 1;
    return (b.time || '').localeCompare(a.time || '') || (b.createdAt || 0) - (a.createdAt || 0);
  };
  const byDateDesc = (a, b) => (a.date === b.date ? byTimeDesc(a, b) : a.date < b.date ? 1 : -1);
  function paginate(list, key) {
    const n = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const p = Math.min(Math.max(1, pages[key]), n);
    pages[key] = p;
    return { items: list.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE), page: p, pages: n, total: list.length, offset: (p - 1) * PAGE_SIZE };
  }
  const pagerHtml = (pg, key) => (pg.pages <= 1 ? '' : `<div class="pager">
      <button class="btn small" data-act="page" data-key="${key}" data-p="${pg.page - 1}" ${pg.page <= 1 ? 'disabled' : ''}>‹ ก่อนหน้า</button>
      <span>หน้า <b>${pg.page}</b> / ${pg.pages}<small class="muted"> · ${pg.offset + 1}–${pg.offset + pg.items.length} จาก ${pg.total}</small></span>
      <button class="btn small" data-act="page" data-key="${key}" data-p="${pg.page + 1}" ${pg.page >= pg.pages ? 'disabled' : ''}>ถัดไป ›</button></div>`);
  // จัดกลุ่มตามวันที่ โดยคงลำดับเดิมของรายการ
  const groupByDate = items => { const m = new Map(); for (const x of items) { if (!m.has(x.date)) m.set(x.date, []); m.get(x.date).push(x); } return m; };

  function renderPnlBody() {
    const el = $('#pbody'); if (!el) return;
    const q = pnlQuery.trim();
    const rows = S.pnl.filter(p => inAcc(p) && (q
      ? matchQ(`${p.note} ${p.moods.map(m => MOOD_LABEL[m]).join(' ')} ${p.date}`, q)
      : p.date.startsWith(listMonth))).sort(byDateDesc);
    const fullDay = {}; // ยอดรวมทั้งวัน (ไม่ใช่แค่ส่วนที่อยู่ในหน้านี้)
    rows.forEach(p => { fullDay[p.date] = (fullDay[p.date] || 0) + val(p); });
    const dayTotals = Object.values(fullDay);
    const tot = sum(dayTotals);
    const pg = paginate(rows, 'pnl');
    const groups = groupByDate(pg.items);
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
      ${rows.length ? pagerHtml(pg, 'pnl') + [...groups].map(([d, items]) => `
        <section class="day-group">
          <div class="day-head"><span>${fmtDate(d)}</span><b class="${cls(fullDay[d])}">${fmtMoney(fullDay[d], undefined, true)}</b></div>
          ${items.map(pnlItem).join('')}
        </section>`).join('') + pagerHtml(pg, 'pnl') : `<div class="empty">${q ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีรายการในเดือนนี้<br>กดปุ่ม + เพื่อเพิ่ม'}</div>`}`;
  }

  // ---------- ออเดอร์ ----------
  function tradeItem(t) {
    const r = tradeR(t), rr = plannedRR(t);
    return `<button class="item trade" data-act="edit-trade" data-id="${esc(t.id)}">
      ${t.imageIds.length ? `<div class="tthumb" data-img="${esc(t.imageIds[0])}">${t.imageIds.length > 1 ? `<span>+${t.imageIds.length - 1}</span>` : ''}</div>` : ''}
      <div class="tbody">
        <div class="trade-top">
          <b>${esc(t.symbol)}</b><span class="side ${t.side}">${t.side.toUpperCase()}</span>
          ${t.kind === 'test' ? '<span class="kind-test">🧪 ทดสอบ</span>' : ''}
          ${t.checks.length ? ckBadge(t) : ''}
          ${t.aiPlan ? `<span class="ai-badge ${t.aiPlan.v}" title="AI เช็คแผนก่อนเข้า">🤖${AIP[t.aiPlan.v].slice(0, 2)}</span>` : ''}
          ${t.result ? `<span class="res ${t.result}">${RESULT_LABEL[t.result]}</span>` : ''}
          <span class="grow"></span>
          ${t.pnl != null ? `<b class="${cls(tradeNet(t))}">${fmtMoney(tradeNet(t), t.currency, true)}</b>` : ''}
        </div>
        ${t.setups.length ? `<div class="chips mini">${sortSetups(t.setups).map(s => `<span class="chip on">${esc(s)}</span>`).join('')}</div>` : ''}
        <div class="item-meta">
          ${t.result === 'manual' ? (t.closeWhy
            ? `<span class="why ${t.closeWhy.plan ? 'ok' : 'off'}" data-act="why-open" data-id="${esc(t.id)}" title="${esc(t.closeWhy.plan ? t.closeWhy.t : 'ปิดนอกแผน')}">${t.closeWhy.plan ? '🚪 ตามแผน' : '⚠️ นอกแผน'}</span>`
            : `<span class="why ask" data-act="why-open" data-id="${esc(t.id)}">🚪 ปิดเพราะ?</span>`) : ''}
          ${!t.mt5Id && mergeCands(t).length ? `<span class="why merge" data-act="merge-open" data-id="${esc(t.id)}">🔗 รวมกับ MT5</span>` : ''}
          ${t.time ? `<span>🕐 ${t.time}</span>` : ''}
          ${t.commission ? `<span>คอม -${fmtMoney(t.commission, t.currency)}</span>` : ''}
          ${t.swap ? `<span>swap <span class="${cls(t.swap)}">${fmtMoney(t.swap, t.currency, true)}</span></span>` : ''}
          ${t.mt5Id ? '<span>MT5</span>' : ''}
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
        <div class="seg">
          <button data-act="tview" data-v="list" class="${tradeView === 'list' ? 'active' : ''}">☰ รายการ</button>
          <button data-act="tview" data-v="gallery" class="${tradeView === 'gallery' ? 'active' : ''}">🖼️ แกลเลอรี</button>
        </div>
      </div>
      <div class="filters">
        <select id="tfSetup"><option value="">ทุก Setup</option>${groupSetups(setups).map(([g, a]) => `<optgroup label="${esc(SG_PLAIN[g])}">${a.map(s => `<option value="${esc(s)}" ${s === tradeSetup ? 'selected' : ''}>${esc(s)}</option>`).join('')}</optgroup>`).join('')}</select>
        <select id="tfSym"><option value="">ทุกคู่</option>${syms.map(s => `<option value="${esc(s)}" ${s === tradeSym ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <select id="tfSess"><option value="">ทุก Session</option>${SESSIONS.map(([k, l]) => `<option value="${k}" ${k === tradeSess ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select id="tfKind">${[['all', 'ทุกประเภท'], ['real', '✅ จริง'], ['test', '🧪 ทดสอบ']].map(([k, l]) => `<option value="${k}" ${k === P.tradeKind ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select id="tfOut"><option value="">ผลทั้งหมด</option>${[['win', '✅ ชนะ'], ['loss', '❌ แพ้'], ['be', '➖ เสมอ']].map(([k, l]) => `<option value="${k}" ${k === tradeOut ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div id="tlist"></div>`;
    renderTradesBody();
  }

  function filteredTrades() {
    const q = tradeQuery.trim();
    const OUT = { win: 1, loss: -1, be: 0 };
    return S.trades.filter(t => inAcc(t)
      && (q ? matchQ(`${t.symbol} ${t.side} ${t.setups.join(' ')} ${t.note} ${t.result ? RESULT_LABEL[t.result] : ''} ${t.date}`, q)
        : tradeScope === 'all' || t.date.startsWith(tradeMonth))
      && (!tradeSetup || t.setups.includes(tradeSetup))
      && (!tradeSym || t.symbol === tradeSym)
      && (!tradeSess || sessionOf(t.time) === tradeSess)
      && (!tradeOut || tradeOutcome(t) === OUT[tradeOut])
      && (P.tradeKind === 'all' || t.kind === P.tradeKind));
  }

  function drawHourChart(list) {
    const el = $('#hrChart'); if (!el || !window.Chart) return;
    const sums = Array(24).fill(0), cnt = Array(24).fill(0), wins = Array(24).fill(0);
    for (const t of list) {
      if (!t.time) continue;
      const h = +t.time.slice(0, 2); sums[h] += tradeVal(t); cnt[h]++;
      if (tradeOutcome(t) === 1) wins[h]++;
    }
    const data = sums.map(round2);
    tradeCharts.push(new Chart(el, {
      type: 'bar',
      data: { labels: data.map((_, h) => String(h)), datasets: [{ label: 'กำไร', data, backgroundColor: data.map(v => (v >= 0 ? '#22c55e' : '#ef4444')), borderRadius: 3 }] },
      options: chartOpts({
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { title: it => `${it[0].label}:00–${it[0].label}:59 น.`, label: ctx => `${fmtMoney(ctx.parsed.y, undefined, true)} · ${cnt[ctx.dataIndex]} ออเดอร์ · Win ${cnt[ctx.dataIndex] ? Math.round((wins[ctx.dataIndex] / cnt[ctx.dataIndex]) * 100) : 0}%` } },
        },
      }),
    }));
  }

  function groupStats(list, keyFn) {
    const m = new Map();
    for (const t of list) {
      for (const k of keyFn(t)) {
        const g = m.get(k) || { k, n: 0, np: 0, w: 0, l: 0, pnl: 0, gw: 0, gl: 0, rs: [] };
        g.n++;
        const o = tradeOutcome(t);
        if (o === 1) g.w++; else if (o === -1) g.l++;
        const v = tradeVal(t);
        if (t.pnl != null && isUSD(t)) g.np++;
        g.pnl += v; if (v > 0) g.gw += v; else if (v < 0) g.gl -= v;
        const r = tradeR(t); if (r != null) g.rs.push(r);
        m.set(k, g);
      }
    }
    return [...m.values()].sort((a, b) => b.pnl - a.pnl || b.n - a.n);
  }
  // v2.23: แถวที่มีออเดอร์น้อยกว่า FEW_N แสดงจาง + "ข้อมูลน้อย" · เพิ่ม เฉลี่ย/ออเดอร์ และ Profit Factor
  const FEW_N = 10;
  const fmtPF = g => (g.gl > 0 ? (g.gw / g.gl).toFixed(2) : g.gw > 0 ? '∞' : '-');
  function statTable(title, rows) {
    if (!rows.length) return '';
    return `<div class="tbl-scroll"><table class="tbl stat"><thead><tr><th>${title}</th><th>ออเดอร์</th><th>Win</th><th>กำไร</th><th>เฉลี่ย</th><th>PF</th><th>R เฉลี่ย</th></tr></thead><tbody>
      ${rows.map(g => {
        const avgR = g.rs.length ? sum(g.rs) / g.rs.length : null, avg = g.np ? g.pnl / g.np : null, few = g.n < FEW_N;
        const pfCls = g.gl > 0 ? (g.gw / g.gl >= 1 ? 'pos' : 'neg') : g.gw > 0 ? 'pos' : '';
        return `<tr class="${few ? 'few' : ''}"><td>${esc(g.k)}${few ? ' <small class="few-tag">ข้อมูลน้อย</small>' : ''}</td><td>${g.n}</td><td>${g.w + g.l ? fmtPct((g.w / (g.w + g.l)) * 100) : '-'}</td>
          <td class="${cls(g.pnl)}">${fmtMoney(g.pnl, undefined, true)}</td><td class="${avg == null ? '' : cls(avg)}">${avg == null ? '-' : fmtMoney(avg, undefined, true)}</td>
          <td class="${pfCls}">${fmtPF(g)}</td><td class="${avgR == null ? '' : cls(avgR)}">${fmtR(avgR)}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  }

  // ตารางวิเคราะห์ Setup แยกกลุ่ม + ตาราง "ชุด Setup" (โซน + จังหวะ + ทิศทาง ที่ใช้คู่กัน)
  function setupTables(list) {
    if (!list.some(t => t.setups.length)) return statTable('Setup', groupStats(list, () => ['(ไม่ระบุ)']));
    const parts = SG_KEYS.filter(g => list.some(t => t.setups.some(s => setupGroupOf(s) === g))).map(g =>
      statTable(SG_LABEL[g], groupStats(list, t => {
        const a = t.setups.filter(s => setupGroupOf(s) === g);
        return a.length ? a : ['(ไม่ระบุ)'];
      })));
    if (list.some(t => t.setups.length > 1)) {
      const rows = groupStats(list, t => [t.setups.length ? sortSetups(t.setups).join(' + ') : '(ไม่ระบุ)']);
      parts.push(statTable('🧩 ชุด Setup', rows.slice(0, 15)) + (rows.length > 15 ? `<p class="muted small">แสดง 15 ชุดแรกจาก ${rows.length} ชุด (เรียงตามกำไร)</p>` : ''));
    }
    return parts.join('');
  }

  function renderTradesBody() {
    const el = $('#tlist'); if (!el) return;
    tradeCharts.forEach(c => c.destroy()); tradeCharts = [];
    const q = tradeQuery.trim();
    const list = filteredTrades();
    const timed = list.filter(t => t.time);
    const out = list.map(tradeOutcome);
    const w = out.filter(o => o === 1).length, l = out.filter(o => o === -1).length;
    const rs = list.map(tradeR).filter(r => r != null);
    const tot = sum(list.map(t => tradeVal(t)));
    const dayCount = {};
    list.forEach(t => { dayCount[t.date] = (dayCount[t.date] || 0) + 1; });
    // รายการ: แบ่งหน้าทุกออเดอร์ · แกลเลอรี: แบ่งหน้าเฉพาะออเดอร์ที่มีรูป
    const pg = paginate(tradeView === 'gallery' ? galleryTrades(list) : list.slice().sort(byDateDesc), 'trades');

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
        ${list.some(t => !t.setups.length) ? `<div class="tag-cta"><button class="btn small" data-act="tag-start">🏷️ ไล่ติด Setup (${list.filter(t => !t.setups.length).length} ออเดอร์ยังไม่มี)</button></div>` : ''}
        ${list.length ? `<details class="analysis" ${anaOpen ? 'open' : ''}><summary>📊 วิเคราะห์ตาม Setup / Session / เวลา / คู่เงิน</summary>
          <p class="muted small stat-note">เฉลี่ย = กำไรเฉลี่ยต่อออเดอร์ที่มีผลกำไร/ขาดทุน (ตัวบอกว่าทำเงินจริงไหม) · PF = กำไรรวม ÷ ขาดทุนรวม (มากกว่า 1 = ได้กำไร) · แถวจาง = น้อยกว่า ${FEW_N} ออเดอร์ ยังสรุปไม่ได้</p>
          ${setupTables(list)}
          ${ckTables(list)}
          ${whyTables(list)}
          ${statTable('🤖 AI เช็คแผน', groupStats(list.filter(t => t.aiPlan), t => [AIP[t.aiPlan.v]]))}
          ${timed.length ? `${statTable('Session', groupStats(timed, t => [SESS_LABEL[sessionOf(t.time)]]))}
            <div class="lbl">กำไรตามชั่วโมง (เวลาไทย)</div>
            <div class="chart-box short"><canvas id="hrChart"></canvas></div>` : '<p class="muted small">ใส่เวลาในออเดอร์เพื่อดูผลตาม Session และรายชั่วโมง</p>'}
          ${statTable('คู่เงิน', groupStats(list, t => [t.symbol]))}
          ${statTable('ฝั่ง', groupStats(list, t => [t.side.toUpperCase()]))}
          <p class="muted small">Win rate ไม่นับออเดอร์เสมอทุน · กำไรเป็นกำไรสุทธิ (หักค่าคอม/รวม Swap) · ไม่รวมกับยอดเงินในพอร์ต
            · Session: เอเชีย 05–13 น., ลอนดอน 14–18 น., ลอนดอน+NY 19–23 น., NY ช่วงท้าย 00–04 น.</p>
        </details>` : ''}
      </section>
      ${tradeView === 'gallery' ? galleryHtml(pg) : list.length ? pagerHtml(pg, 'trades') + [...groupByDate(pg.items)].map(([d, items]) => `
        <section class="day-group">
          <div class="day-head"><span>${fmtDate(d)}</span><span>${dayCount[d]} ออเดอร์</span></div>
          ${items.map(tradeItem).join('')}
        </section>`).join('') + pagerHtml(pg, 'trades') : `<div class="empty">${q ? 'ไม่พบออเดอร์ที่ค้นหา' : 'ยังไม่มีออเดอร์<br>กดปุ่ม + เพื่อบันทึกออเดอร์ที่อยากเก็บไว้ทบทวน'}</div>`}`;
    if (timed.length) drawHourChart(timed);
    loadThumbs(el);
  }

  // ---------- แกลเลอรี / ทบทวนรูป ----------
  const galleryTrades = list => list.filter(t => t.imageIds.length).sort(byDateDesc);
  function galleryHtml(pg) {
    if (!pg.total) return '<div class="empty">ไม่มีออเดอร์ที่แนบรูปในตัวกรองนี้</div>';
    return pagerHtml(pg, 'trades') + `<div class="gallery">${pg.items.map((t, i) => {
      const net = tradeNet(t), o = tradeOutcome(t);
      // data-i = ลำดับในรายการทั้งหมด (ไม่ใช่ในหน้า) เพื่อให้หน้าดูรูปเปิดตรงออเดอร์
      return `<button class="g-tile ${o === 1 ? 'win' : o === -1 ? 'loss' : ''}" data-act="review" data-i="${pg.offset + i}">
        <div class="tthumb" data-img="${esc(t.imageIds[0])}">${t.imageIds.length > 1 ? `<span>+${t.imageIds.length - 1}</span>` : ''}</div>
        <div class="g-cap"><b>${esc(t.symbol)}</b> <span class="side ${t.side}">${t.side.toUpperCase()}</span>
          ${net != null ? `<b class="${cls(net)}">${fmtMoney(net, t.currency, true)}</b>` : ''}<br><small>${fmtShort(t.date)}${t.time ? ' ' + t.time : ''}</small></div>
      </button>`;
    }).join('')}</div>` + pagerHtml(pg, 'trades');
  }

  function openReview(startTrade) {
    const g = galleryTrades(filteredTrades());
    const items = [];
    g.forEach(t => t.imageIds.forEach((imgId, k) => items.push({ t, imgId, k, n: t.imageIds.length })));
    if (!items.length) return;
    const start = Math.max(0, items.findIndex(x => x.t === g[startTrade]));
    review = { items, i: start };
    $('#review').classList.remove('hidden');
    document.body.classList.add('noscroll');
    history.pushState({ modal: 1, review: 1 }, '');
    drawReview();
  }
  function drawReview() {
    if (!review) return;
    const { items, i } = review, it = items[i], t = it.t;
    const net = tradeNet(t), r = tradeR(t);
    $('#rvCount').textContent = `${i + 1} / ${items.length}`;
    const img = $('#rvImg');
    img.removeAttribute('src'); $('#rvLoading').classList.remove('hidden');
    getImg(it.imgId).then(d => {
      if (!review || review.items[review.i] !== it) return;
      $('#rvLoading').classList.toggle('hidden', !!d);
      if (d) img.src = d; else $('#rvLoading').textContent = 'โหลดรูปไม่ได้';
    });
    [items[i + 1], items[i - 1]].forEach(x => x && getImg(x.imgId)); // โหลดรูปข้างเคียงรอไว้
    $('#rvInfo').innerHTML = `
      <div class="trade-top"><b>${esc(t.symbol)}</b><span class="side ${t.side}">${t.side.toUpperCase()}</span>
        ${t.result ? `<span class="res ${t.result}">${RESULT_LABEL[t.result]}</span>` : ''}
        ${it.n > 1 ? `<span class="muted small">รูป ${it.k + 1}/${it.n}</span>` : ''}
        <span class="grow"></span>${net != null ? `<b class="${cls(net)}">${fmtMoney(net, t.currency, true)}</b>` : ''}</div>
      <div class="item-meta"><span>${fmtDate(t.date)}${t.time ? ' 🕐 ' + t.time : ''}</span>
        ${r != null ? `<span class="${cls(r)}">${fmtR(r)}</span>` : ''}
        ${sortSetups(t.setups).map(s => `<span class="chip on">${esc(s)}</span>`).join('')}</div>
      ${t.note ? `<div class="item-note">${esc(t.note)}</div>` : ''}
      <div class="rv-acts"><button class="btn small" data-act="rv-edit" data-id="${esc(t.id)}">✏️ แก้ไขออเดอร์</button>
        <button class="btn small primary" data-act="rv-ai" data-id="${esc(t.id)}">🤖 ให้ AI ดูรูปนี้</button></div>`;
  }
  function moveReview(d) {
    if (!review) return;
    const n = review.i + d;
    if (n < 0 || n >= review.items.length) { toast(n < 0 ? 'รูปแรกแล้ว' : 'รูปสุดท้ายแล้ว', 1200); return; }
    review.i = n; drawReview();
  }
  const reviewOpen = () => !!review;
  function closeReview(how = 'back') {
    if (!review) return;
    review = null;
    $('#review').classList.add('hidden'); $('#rvImg').removeAttribute('src');
    if (!modalOpen()) document.body.classList.remove('noscroll');
    if (history.state && history.state.review) {
      if (how === 'back') goBack();
      else if (how === 'replace') history.replaceState({ modal: 1 }, ''); // เปิดหน้าต่างอื่นต่อในตำแหน่งประวัติเดิม
    }
  }

  // ---------- ฝาก/ถอน ----------
  function renderCash() {
    const thbView = cashView === 'THB';
    const rows = S.cash.filter(thbView ? thbCash : portCash)
      .sort((a, b) => (a.date === b.date ? (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1));
    const pg = paginate(rows, 'cash');
    const c = compute();
    const dep = thbView ? c.thb.dep : c.dep, wd = thbView ? c.thb.wd : c.wd, cur = thbView ? 'THB' : 'USD';
    $('#view').innerHTML = `
      <div class="seg wide cash-tabs">
        <button data-act="cash-view" data-v="USD" class="${thbView ? '' : 'active'}">💵 USD (พอร์ต MT5)</button>
        <button data-act="cash-view" data-v="THB" class="${thbView ? 'active' : ''}">🏦 เงินบาท (โอนจริง)</button>
      </div>
      <section class="grid2 three">
        <div class="tile"><div class="label">ฝากรวม</div><div class="num">${fmtMoney(dep, cur)}</div></div>
        <div class="tile"><div class="label">ถอนรวม</div><div class="num">${fmtMoney(wd, cur)}</div></div>
        <div class="tile"><div class="label">สุทธิ</div><div class="num">${fmtMoney(dep - wd, cur)}</div></div>
      </section>
      <p class="muted small cash-hint">${thbView
        ? 'เงินบาทที่โอนเข้า-ออกจริงจากธนาคาร · แยกจากพอร์ต ไม่นำไปคำนวณกำไร/ขาดทุน'
        : 'เงินเข้า-ออกพอร์ต MT5 เป็น USD · นำเข้าจาก MT5 ได้ที่หน้าตั้งค่า'}</p>
      ${rows.length ? pagerHtml(pg, 'cash') + `<section class="card list">${pg.items.map(r => `
        <button class="item row-item" data-act="edit-cash" data-id="${esc(r.id)}">
          <div class="badge ${r.type}">${r.type === 'deposit' ? 'ฝาก' : 'ถอน'}</div>
          <div class="grow">
            <div><b>${fmtMoney(r.amount, r.currency)}</b></div>
            <div class="item-meta"><span>${fmtDate(r.date)}</span>
              ${r.id.startsWith('mt5c-') ? '<span>MT5</span>' : ''}
              ${S.accounts.length > 1 ? `<span>🏦 ${esc(accName(r.accountId))}</span>` : ''}</div>
            ${r.note ? `<div class="item-note">${esc(r.note)}</div>` : ''}
          </div>
        </button>`).join('')}</section>` + pagerHtml(pg, 'cash') : `<div class="empty">ยังไม่มีรายการ${thbView ? 'เงินบาท' : ' USD'}<br>กดปุ่ม + เพื่อเพิ่ม</div>`}`;
  }

  // ---------- ตั้งค่า ----------
  function renderSettings() {
    const cloud = store.mode === 'cloud';
    const L = S.settings.lossLimit, T = S.settings.target, pin = pinCfg();
    const curOpts = (sel, withPct) => `<option value="USD" ${sel === 'USD' ? 'selected' : ''}>$ USD</option>${withPct ? `<option value="PCT" ${sel === 'PCT' ? 'selected' : ''}>% ของพอร์ต</option>` : ''}`;
    $('#view').innerHTML = `
      <section class="card nofold">
        <h3>บัญชีผู้ใช้</h3>
        ${cloud
          ? `<p>☁️ โหมดคลาวด์ ซิงก์ข้อมูลทุกเครื่องอัตโนมัติ<br><small class="muted">${esc(store.user && store.user.email)}</small></p>
             <button class="btn" data-act="logout">ออกจากระบบ</button>`
          : `<p>📱 โหมดเก็บในเครื่อง: ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น<br><small class="muted">ตั้งค่า Firebase ในไฟล์ js/config.js เพื่อซิงก์ระหว่างมือถือและคอม (ดู README.md)</small></p>`}
      </section>

      <section class="card" id="riskSettings">
        <h3>🛡️ คุมความเสี่ยง & เป้าหมาย</h3>
        <label class="lbl">ขาดทุนสูงสุดต่อวัน <small class="muted">(0 = ปิด)</small></label>
        <div class="inline"><input id="lossVal" type="number" inputmode="decimal" step="any" min="0" value="${L.value || ''}" placeholder="0"><select id="lossUnit">${curOpts(L.unit, true)}</select></div>
        <label class="lbl">เป้ากำไรต่อเดือน <small class="muted">(0 = ปิด)</small></label>
        <div class="inline"><input id="tgtVal" type="number" inputmode="decimal" step="any" min="0" value="${T.value || ''}" placeholder="0"><select id="tgtCur">${curOpts(T.cur, false)}</select></div>
        <div class="actions left"><button class="btn primary" data-act="save-risk">บันทึก</button></div>
      </section>

      <section class="card" id="aiSettings">
        <h3>🤖 AI โค้ช (Claude API)</h3>
        <p class="muted small">API Key เก็บไว้<b>ในเครื่องนี้เท่านั้น</b> ไม่ขึ้น GitHub และไม่ซิงก์ไป Firebase (มือถือกับคอมต้องใส่แยกกัน)
          · แนะนำตั้งวงเงินใช้จ่ายต่อเดือนใน <a href="https://console.anthropic.com" target="_blank" rel="noopener noreferrer">Anthropic Console</a></p>
        ${aiCfg().key ? `<p class="small">Key ปัจจุบัน: <code>${esc(maskKey(aiCfg().key))}</code></p>` : ''}
        <label class="lbl">${aiCfg().key ? 'เปลี่ยน API Key' : 'API Key'}</label>
        <div class="inline-pm"><input id="aiKey" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-..." value="">
          <button type="button" class="btn small" data-act="ai-eye" aria-label="แสดง/ซ่อน">👁</button></div>
        <label class="lbl" style="margin-top:12px">โมเดล</label>
        <select id="aiModel" class="full-sel">${Object.entries(AI_MODELS).map(([k, v]) => `<option value="${k}" ${aiCfg().model === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
        <p class="muted small">ราคาโดยประมาณ: Opus 5.5 สรุปรายวัน ~$0.10–0.15 / รีวิว ~$0.15–0.40 · Sonnet 5.5 ประมาณครึ่งหนึ่ง</p>
        <div class="actions left">
          <button class="btn primary" data-act="ai-save">บันทึก</button>
          <button class="btn" data-act="ai-test">ทดสอบการเชื่อมต่อ</button>
          ${aiCfg().key ? '<button class="btn danger" data-act="ai-clear">ลบ Key</button>' : ''}
        </div>
      </section>

      ${naSettingsHtml()}

      ${caSettingsHtml()}

      <section class="card">
        <h3>📥 นำเข้าจาก MT5</h3>
        <p class="muted small">MT5 บนคอม → หน้าต่าง Toolbox แท็บ <b>History</b> → คลิกขวา → <b>Report</b> → <b>HTML</b> แล้วเลือกไฟล์ที่ได้<br>
          นำเข้าไฟล์เดิมซ้ำได้ ระบบข้ามรายการที่มีอยู่แล้ว · วันที่บันทึกกำไร/ขาดทุนเองไว้จะไม่ถูกแตะ</p>
        <button class="btn" data-act="mt5-import">📄 เลือกไฟล์ Report</button>
        <input type="file" id="mt5File" accept=".html,.htm,text/html" hidden>
      </section>

      <section class="card">
        <h3>🧮 ขนาดสัญญา (คำนวณ Lot)</h3>
        <p class="muted small">มีให้แล้ว (Exness Standard): ${Object.keys(CONTRACTS).join(', ')}</p>
        ${Object.keys(S.settings.contracts).length ? `<div class="chips">${Object.entries(S.settings.contracts).map(([k, v]) => `<span class="chip on">${esc(k)} · ${fmtNum(v.size, 4)}${v.q === 'BASE' ? ' (USD หลัก)' : ''}<button class="chip-x" data-act="rm-contract" data-v="${esc(k)}" aria-label="ลบ">✕</button></span>`).join('')}</div>` : ''}
        <div class="inline wrap">
          <input id="ctSym" type="text" maxlength="20" placeholder="คู่ เช่น US30" autocapitalize="characters">
          <input id="ctSize" type="number" inputmode="decimal" step="any" min="0" placeholder="1 lot = ?">
          <select id="ctQ"><option value="USD">ราคาเป็น USD</option><option value="BASE">USD เป็นสกุลหลัก</option></select>
          <button class="btn" data-act="add-contract">เพิ่ม</button>
        </div>
      </section>

      <section class="card">
        <h3>🎯 รายการ Setup</h3>
        <p class="muted small">ใช้เลือกตอนบันทึกออเดอร์ · ปุ่มข้างชื่อกลุ่ม = สลับ เลือก 1 / หลายอัน<br>แตะชื่อ Setup เพื่อ <b>เขียนคำอธิบาย/กฎ</b> หรือย้ายกลุ่ม (📝 = มีคำอธิบายแล้ว · AI ใช้ตอนเช็คแผน) · ✕ ลบออกจากรายการ (ออเดอร์เดิมไม่หาย)</p>
        ${S.settings.setups.length ? groupSetups(S.settings.setups).map(([g, a]) => `<div class="sg"><div class="sg-h">${SG_LABEL[g]}
          ${g === 'other' ? '<small class="muted">(เลือกได้หลายอัน)</small>' : `<button type="button" class="sg-mode" data-act="sg-multi" data-g="${g}">${sgSingle(g) ? 'เลือก 1' : 'เลือกได้หลายอัน'} ⇄</button>`}</div>
          <div class="chips">${a.map(s => `<span class="chip on"><button type="button" class="chip-mv" data-act="mv-setup" data-v="${esc(s)}" title="แตะเพื่อเขียนคำอธิบาย / ย้ายกลุ่ม">${setupDescOf(s) ? '📝 ' : ''}${esc(s)}</button><button class="chip-x" data-act="rm-setup" data-v="${esc(s)}" aria-label="ลบ">✕</button></span>`).join('')}</div></div>`).join('') : '<p class="muted small">ยังไม่มี</p>'}
        <div class="inline sg-add"><input id="newSetup" type="text" maxlength="40" placeholder="เพิ่ม Setup ใหม่">
          <select id="newSetupG" aria-label="กลุ่ม"><option value="">กลุ่ม: อัตโนมัติ</option>${SETUP_GROUPS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
          <button class="btn" data-act="add-setup">เพิ่ม</button></div>
        <div class="sg-h fav-h">⭐ ชุดโปรด <small class="muted">(สร้างได้ในฟอร์มออเดอร์: เลือก BUY/SELL และ Setup แล้วกด "＋ บันทึกที่เลือกเป็นชุดโปรด" · สูงสุด ${MAX_FAVS} ชุด)</small></div>
        ${S.settings.setupFavs.length ? `<div class="fav-list">${S.settings.setupFavs.map((f, i) => `<div class="fav-row"><span>⭐ ${SIDE_ICON[f.side] || ''}${esc(f.name)}</span><button class="chip-x" data-act="fav-rm" data-i="${i}" aria-label="ลบชุดโปรด">✕</button></div>`).join('')}</div>` : '<p class="muted small">ยังไม่มี</p>'}
      </section>

      ${ckSettingsHtml()}

      ${whySettingsHtml()}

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

      ${histHtml()}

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
      <p class="center muted small">Ma3 P/L Journal v2.51</p>`;
    foldSettings();
  }
  // v2.34: หน้าตั้งค่าแบบย่อ — โชว์แค่หัวข้อ แตะเพื่อขยาย (ยกเว้น "บัญชีผู้ใช้") · จำว่าเปิดหัวข้อไหนไว้ในเครื่องนี้
  const FOLD_KEY = 'ma3-set-open';
  let setOpen = null;
  const foldOpen = () => {
    if (!setOpen) { try { const a = JSON.parse(localStorage.getItem(FOLD_KEY) || '[]'); setOpen = new Set(Array.isArray(a) ? a.filter(x => typeof x === 'string') : []); } catch { setOpen = new Set(); } }
    return setOpen;
  };
  const foldSave = () => { try { localStorage.setItem(FOLD_KEY, JSON.stringify([...foldOpen()].slice(0, 30))); } catch { /* เต็ม/ปิดไว้ → จำแค่รอบนี้ */ } };
  function goSettings(key) {
    foldOpen().add(key); foldSave();
    if (modalOpen()) closeModal();
    tab = 'settings'; render();
    setTimeout(() => { const s = document.getElementById(key); if (s) s.scrollIntoView({ block: 'start' }); }, 50);
  }
  // v2.36: กล่อง "📊 วิเคราะห์" ในหน้าออเดอร์ ปิดไว้เสมอเมื่อเข้าหน้า — เปิดเมื่อผู้ใช้กดเอง
  // (เปิดค้างไว้ระหว่างอยู่ในหน้าออเดอร์ แม้กรองหรือซิงก์แล้ววาดใหม่ · ออกจากแท็บแล้วกลับมา = ปิด)
  let anaOpen = false;
  document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('analysis')) anaOpen = e.target.open; }, true);
  function foldSettings() {
    const open = foldOpen();
    $$('#view > section.card').forEach(sec => {
      if (sec.classList.contains('nofold')) return; // บัญชีผู้ใช้ — แสดงเต็มเสมอ
      const h = sec.firstElementChild;
      if (!h || h.tagName !== 'H3') return;
      const key = sec.id || h.textContent.trim().slice(0, 40);
      const body = document.createElement('div');
      body.className = 'fold-body';
      while (h.nextSibling) body.appendChild(h.nextSibling);
      sec.appendChild(body);
      sec.classList.add('fold');
      sec.classList.toggle('open', open.has(key));
      sec.dataset.fold = key;
      h.dataset.act = 'fold';
      h.setAttribute('role', 'button');
      h.tabIndex = 0; // ใช้คีย์บอร์ด (Enter/Space) บนคอมได้
      h.setAttribute('aria-expanded', open.has(key) ? 'true' : 'false');
    });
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
        <button type="button" class="btn small" data-act="chart-open">📈 ดูกราฟ</button>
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
    const e = entry || { date: date || today(), accountId: defaultAcc(), currency: 'USD', amount: '', rate: S.settings.rate, trades: null, note: '', link: '', imageIds: [], discipline: 0, moods: [] };
    openModal(`
      <h2>${entry ? 'แก้ไข' : 'บันทึก'}กำไร/ขาดทุนรายวัน</h2>
      <form id="pnlForm" data-id="${entry ? esc(entry.id) : ''}" novalidate>
        <div class="row2">
          <label>วันที่<input type="date" name="date" value="${esc(e.date)}" required></label>
          ${timeField(e.time, e.date)}
        </div>
        ${accField(e.accountId)}
        ${seg('side', [['win', 'กำไร', 'g'], ['loss', 'ขาดทุน', 'r']], e.amount < 0 ? 'loss' : 'win')}
        <input type="hidden" name="currency" value="${e.currency === 'THB' ? 'THB' : 'USD'}">
        <label>จำนวนเงิน<input type="number" name="amount" inputmode="decimal" step="any" min="0" value="${e.amount === '' ? '' : Math.abs(e.amount)}" placeholder="0.00"></label>
        <input type="hidden" name="rate" value="${e.rate || S.settings.rate}">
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

  // ยอดพอร์ตปัจจุบัน (ตามบัญชีที่เลือกดู) ในสกุลที่ต้องการ
  const balanceIn = () => sum(S.cash.filter(portCash).map(cashVal)) + sum(S.pnl.filter(portPnl).map(val)); // ยอดพอร์ต USD
  const lotInputs = () => `
    <div class="row2">
      <label>ยอดพอร์ต ($)<input type="number" id="lcBal" inputmode="decimal" step="any" min="0" value="${Math.max(0, round2(balanceIn('USD'))) || ''}"></label>
      <label>ความเสี่ยงต่อออเดอร์<div class="inline-pm"><input type="number" id="lcRisk" inputmode="decimal" step="any" min="0" value="${P.riskVal}">
        <select id="lcMode"><option value="pct" ${P.riskMode === 'pct' ? 'selected' : ''}>%</option><option value="usd" ${P.riskMode === 'usd' ? 'selected' : ''}>$</option></select></div></label>
    </div>
    <div class="rr-info lc-out" id="lcOut"></div>`;

  function openCalc(preset = {}) {
    const syms = symbolsByUse();
    const nv = v => (v == null ? '' : v);
    openModal(`
      <h2>🧮 คำนวณ Lot</h2>
      <form id="calcForm" novalidate>
        <label>คู่เงิน<input type="text" name="symbol" list="symList" value="${esc(preset.symbol || syms[0] || '')}" autocapitalize="characters" autocomplete="off" maxlength="20"></label>
        <datalist id="symList">${syms.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
        <div class="chips quick">${syms.slice(0, 6).map(s => `<button type="button" class="chip" data-act="pick-sym" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        <div class="row3">
          <label>จุดเข้า<input type="number" name="entry" inputmode="decimal" step="any" value="${nv(preset.entry)}"></label>
          <label>SL<input type="number" name="sl" inputmode="decimal" step="any" value="${nv(preset.sl)}"></label>
          <label>TP <small class="muted">(ถ้ามี)</small><input type="number" name="tp" inputmode="decimal" step="any" value="${nv(preset.tp)}"></label>
        </div>
        ${lotInputs()}
        <p class="muted small">ขนาดสัญญาตามบัญชี Exness Standard (XAUUSD 1 lot = 100 oz) · Lot ปัดลงทีละ 0.01 เพื่อไม่ให้เสี่ยงเกินที่ตั้งไว้</p>
        <div class="actions"><span class="grow"></span>
          <button type="button" class="btn" data-act="close">ปิด</button>
          <button type="button" class="btn primary" data-act="lc-to-trade">📝 บันทึกเป็นออเดอร์</button></div>
      </form>`);
    updateLot();
  }

  // อ่านค่าจากฟอร์มที่เปิดอยู่ (ฟอร์มออเดอร์ หรือ เครื่องคำนวณ) แล้วคำนวณ Lot
  function lotFromForm() {
    const f = $('#tradeForm') || $('#calcForm'); if (!f || !$('#lcOut')) return null;
    const g = n => { const el = f.elements[n]; const v = el ? el.value.trim() : ''; return v === '' || !Number.isFinite(+v) ? null : +v; };
    return calcLot({
      symbol: f.elements.symbol.value, entry: g('entry'), sl: g('sl'), tp: g('tp'),
      bal: +$('#lcBal').value || 0, risk: +$('#lcRisk').value || 0, mode: $('#lcMode').value,
    });
  }
  function updateLot() {
    const el = $('#lcOut'); if (!el) return;
    const r = lotFromForm();
    if (!r || r.err) { el.innerHTML = `<span class="muted">${esc(r ? r.err : '')}</span>`; return; }
    const bal = +$('#lcBal').value || 0;
    el.innerHTML = `Lot ที่ควรเปิด <b class="big-lot">${r.lot.toFixed(2)}</b>
      <div>เสี่ยงจริง <b class="neg">-$${r.riskUSD.toFixed(2)}</b>${bal > 0 ? ` (${((r.riskUSD / bal) * 100).toFixed(2)}% ของพอร์ต)` : ''}
      ${r.tpUSD != null ? ` · ถึง TP ได้ <b class="pos">+$${r.tpUSD.toFixed(2)}</b> (RR 1:${r.rr.toFixed(2)})` : ''}</div>
      ${r.warn ? `<div class="warn-txt">⚠️ ${esc(r.warn)}</div>` : ''}`;
  }

  function openTradeForm(entry, date, preset = {}) {
    const e = entry || {
      date: date || today(), accountId: defaultAcc(), symbol: '', side: 'buy', setups: [], entry: null, sl: null, tp: null, exit: null, lot: null,
      result: null, pnl: null, commission: null, swap: null, kind: 'test', currency: 'USD', rate: S.settings.rate, note: '', link: '', imageIds: [],
      ...preset,
    };
    const syms = symbolsByUse();
    const setupList = [...new Set([...S.settings.setups, ...e.setups])];
    const setupHtml = `<div id="setupChips" class="setup-groups">${groupSetups(setupList).map(([g, a]) => `<div class="sg">
      <div class="sg-h">${SG_LABEL[g]} <small class="muted">${sgSingle(g) ? '(เลือก 1)' : '(เลือกได้หลายอัน)'}</small></div>
      <div class="chips select">${a.map(s => `<button type="button" class="chip ${e.setups.includes(s) ? 'on' : ''}" data-act="tog-chip" data-g="${g}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`).join('')}</div>`;
    const nv = v => (v == null ? '' : v);
    const guard = entry ? null : dayGuard();
    openModal(`
      <h2>${entry ? 'แก้ไข' : 'บันทึก'}ออเดอร์</h2>
      <form id="tradeForm" data-id="${entry ? esc(entry.id) : ''}" novalidate>
        ${guard ? `<div class="alert ${guard.stop ? 'danger' : 'warn'} small ${e.date === today() ? '' : 'hidden'}" id="guardBox">${guard.stop ? '🛑' : '⚠️'} ${guardMsg(guard)} — ${guard.stop ? 'ควรหยุดพักวันนี้' : 'พักสัก 15–30 นาทีก่อนเข้าไม้ถัดไปไหม?'}</div>` : ''}
        <div class="row2">
          <label>วันที่<input type="date" name="date" value="${esc(e.date)}"></label>
          ${timeField(e.time, e.date)}
        </div>
        <label>คู่เงิน<input type="text" name="symbol" list="symList" value="${esc(e.symbol)}" placeholder="XAUUSD" autocapitalize="characters" autocomplete="off" maxlength="20"></label>
        <datalist id="symList">${syms.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
        <div class="chips quick">${syms.slice(0, 6).map(s => `<button type="button" class="chip" data-act="pick-sym" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        ${accField(e.accountId)}
        ${seg('kind', [['real', '✅ เทรดจริง'], ['test', '🧪 ทดสอบ (ไม่ได้เทรดจริง)']], e.kind || 'test')}
        ${ckBoxHtml(e, !!preset.ckOn)}
        ${seg('side', [['buy', '▲ BUY', 'g'], ['sell', '▼ SELL', 'r']], e.side)}
        <div class="lbl">Setup <small class="muted">(แตะซ้ำเพื่อยกเลิก · แก้รายการได้ในตั้งค่า)</small></div>
        ${setupList.length ? favBarHtml() + setupHtml : '<p class="muted small">ยังไม่มี Setup — เพิ่มได้ในหน้าตั้งค่า</p>'}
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
        <details class="calc" id="lotCalc"><summary>🧮 คำนวณ Lot จากความเสี่ยง</summary>
          ${lotInputs()}
          <button type="button" class="btn small primary" data-act="lc-use">ใช้ Lot นี้</button>
        </details>
        <div class="lbl">ผลลัพธ์</div>
        ${seg('result', RESULTS, e.result, true)}
        ${whyBoxHtml(e)}
        <div class="lbl">กำไร/ขาดทุนของออเดอร์ <small class="muted">(ไม่บังคับ · ไม่รวมกับยอดพอร์ต)</small></div>
        ${seg('pside', [['win', 'กำไร', 'g'], ['loss', 'ขาดทุน', 'r']], e.pnl < 0 ? 'loss' : 'win')}
        <div class="row2">
          <label>จำนวนเงิน<input type="number" name="amount" inputmode="decimal" step="any" min="0" value="${e.pnl == null ? '' : Math.abs(e.pnl)}" placeholder="0.00"></label>
          <input type="hidden" name="currency" value="${e.currency === 'THB' ? 'THB' : 'USD'}">
        </div>
        <div class="row2">
          <label>ค่าคอม <small class="muted">(ถูกหัก)</small><input type="number" name="commission" inputmode="decimal" step="any" min="0" value="${nv(e.commission)}" placeholder="0.00"></label>
          <label>Swap <small class="muted">(+ ได้ / − เสีย)</small><div class="inline-pm"><input type="number" name="swap" inputmode="decimal" step="any" value="${nv(e.swap)}" placeholder="0.00">
            <button type="button" class="btn small" data-act="pm" data-for="swap" aria-label="สลับบวก/ลบ">±</button></div></label>
        </div>
        <div class="muted small net-info" id="netInfo"></div>
        <input type="hidden" name="rate" value="${e.rate || S.settings.rate}">
        <label>บันทึก / บทเรียน<textarea name="note" rows="3" maxlength="2000" placeholder="เช่น เข้าตาม OB H1 รอ CHoCH M15 / ออกเร็วไปเพราะกลัว">${esc(e.note)}</textarea></label>
        ${linkField(e.link)}
        ${imgSection()}
        <div id="aiImgSlot"></div>
        ${planBoxHtml(e)}
        ${entry && !entry.mt5Id && mergeCands(entry).length ? `<div class="alert info small merge-hint">🔗 พบออเดอร์ MT5 ที่น่าจะเป็นตัวเดียวกัน
          <button type="button" class="btn small" data-act="merge-open" data-id="${esc(entry.id)}">รวมกับ MT5</button><br><span class="muted">(ใช้ข้อมูลที่บันทึกไว้แล้ว — ถ้าแก้ฟอร์มนี้อยู่ กดบันทึกก่อน)</span></div>` : ''}
        ${formActions(entry ? 'del-trade' : '')}
      </form>`);
    planRes = null; planCk = null; planPick = [];
    initImgs(e.imageIds);
    updateRR();
  }

  // =====================================================================
  //  ✅ Checklist ก่อนเข้าออเดอร์ (เฉพาะออเดอร์ทดสอบ)
  // =====================================================================
  let ckItems = [];    // รายการในฟอร์มที่เปิดอยู่ [{ t, ok, auto, rr, touched }]
  let ckLimitOk = null; // ผลเช็ค "ยังไม่ถึงลิมิตขาดทุนวันนี้" (คิดครั้งเดียวตอนเปิดฟอร์ม; null = ยังไม่ได้ตั้งลิมิต)
  // เปิด/ปิด Checklist ในฟอร์ม: ปิดไว้เป็นค่าเริ่มต้น (ประหยัดพื้นที่) เปิดเองเมื่อออเดอร์มี Checklist อยู่แล้ว
  // หรือเปิดจากเมนู "เช็คลิสต์ก่อนเข้าออเดอร์" — ปิดอยู่ = ไม่บันทึกและไม่ถาม
  let ckEnabled = false;
  const ckOkCount = t => t.checks.filter(c => c.ok).length;
  const ckBadge = t => {
    const n = ckOkCount(t), all = t.checks.length;
    return `<span class="ck-badge ${n === all ? 'full' : 'part'}">✓ ${n}/${all}</span>`;
  };
  function ckBoxHtml(e, forceOn = false) {
    const rules = S.settings.checklist;
    ckEnabled = forceOn || !!(e.checks && e.checks.length);
    // ออเดอร์เดิมที่มี Checklist แล้ว → ใช้ของเดิม (ภาพถ่าย ณ วันที่บันทึก) / ใหม่ → ใช้รายการปัจจุบัน
    ckItems = e.checks && e.checks.length
      ? e.checks.map(c => { const r = rules.find(x => x.text === c.t); return { t: c.t, ok: c.ok, auto: r ? r.auto : '', rr: r ? r.rr : 2, touched: true }; })
      : rules.map(r => ({ t: r.text, ok: false, auto: r.auto, rr: r.rr, touched: false }));
    const risk = riskStatus(compute());
    ckLimitOk = risk ? risk.ratio < 1 : null;
    const autoTag = it => (it.auto === 'rr' ? `อัตโนมัติ RR ≥ ${it.rr}` : it.auto === 'limit' ? 'อัตโนมัติ ลิมิตวันนี้' : '');
    return `<div class="ck-box ${ckEnabled ? 'on' : ''}" id="ckBox">
      <div class="ck-head"><label class="ck-toggle"><input type="checkbox" id="ckOn" ${ckEnabled ? 'checked' : ''}> <b>✅ ใช้ Checklist ก่อนเข้าออเดอร์</b></label><span id="ckScore"></span></div>
      <div id="ckBody" class="${ckEnabled ? '' : 'hidden'}">
      ${ckItems.length ? `<div class="ck-list">${ckItems.map((it, i) => `
        <label class="ck-item"><input type="checkbox" data-ck="${i}" ${it.ok ? 'checked' : ''}>
          <span>${esc(it.t)}${autoTag(it) ? ` <small class="muted">· ${autoTag(it)}</small>` : ''}</span></label>`).join('')}</div>`
        : '<p class="muted small">ยังไม่มีรายการ — เพิ่มได้ที่ ตั้งค่า → ✅ Checklist ก่อนเข้าออเดอร์</p>'}
      </div>
    </div>`;
  }
  // อัปเดตแบบสด: เปิด/ปิดกล่อง, ติ๊กอัตโนมัติ (ถ้าผู้ใช้ยังไม่แตะข้อนั้น), คะแนน
  function updateChecklist(f, t) {
    const box = $('#ckBox'); if (!box) return;
    box.classList.toggle('on', ckEnabled);
    $('#ckBody').classList.toggle('hidden', !ckEnabled);
    const rr = plannedRR(t);
    // "ยังไม่ถึงลิมิตวันนี้" ใช้ได้เฉพาะออเดอร์ของวันนี้ (ออเดอร์ย้อนหลังจาก MT5 ให้ติ๊กเอง)
    const isToday = f.elements.date.value === today();
    ckItems.forEach((it, i) => {
      if (it.touched) return;
      if (it.auto === 'rr') it.ok = rr != null && rr >= it.rr - 1e-9;
      else if (it.auto === 'limit') it.ok = isToday && ckLimitOk === true;
      else return;
      const cb = box.querySelector(`[data-ck="${i}"]`); if (cb) cb.checked = it.ok;
    });
    const sc = $('#ckScore'); if (!sc) return;
    if (!ckEnabled || !ckItems.length) { sc.textContent = ''; return; }
    const n = ckItems.filter(i => i.ok).length;
    sc.className = n === ckItems.length ? 'pos' : 'warn-txt';
    sc.textContent = n === ckItems.length ? `ผ่านครบ ${n}/${n} ✓` : `ผ่าน ${n}/${ckItems.length}`;
  }
  // ตารางวิเคราะห์: ครบทุกข้อ vs ไม่ครบ และ "ข้ามข้อนี้แล้วผลเป็นอย่างไร"
  function ckTables(list) {
    const withCk = list.filter(t => t.checks.length);
    if (!withCk.length) return '';
    return statTable('Checklist', groupStats(withCk, t => [ckOkCount(t) === t.checks.length ? '✅ ครบทุกข้อ' : '⚠️ ไม่ครบ']))
      + statTable('ข้ามข้อ', groupStats(withCk.filter(t => t.checks.some(c => !c.ok)), t => t.checks.filter(c => !c.ok).map(c => c.t)));
  }
  // ฟอร์มออเดอร์: กล่อง "เหตุผลที่ปิดก่อน TP" (แสดงเมื่อผลเป็น ปิดเอง · ติ๊กเปิด/ปิดได้)
  function whyBoxHtml(e) {
    const w = e.closeWhy, rules = S.settings.exitRules.map(r => r.text);
    if (w && w.plan && !rules.includes(w.t)) rules.push(w.t); // กติกาที่ถูกลบไปแล้วแต่ออเดอร์นี้เคยใช้
    return `<div class="ck-box why-box ${w ? 'on' : ''} ${e.result === 'manual' ? '' : 'hidden'}" id="whyBox">
      <div class="ck-head"><label class="ck-toggle"><input type="checkbox" id="whyOn" ${w ? 'checked' : ''}> <b>🚪 บันทึกเหตุผลที่ปิดก่อน TP</b></label></div>
      <div id="whyBody" class="${w ? '' : 'hidden'}"><div class="ck-list">
        ${rules.map(r => `<label class="ck-item"><input type="radio" name="why" value="${esc(r)}" ${w && w.plan && w.t === r ? 'checked' : ''}><span>${esc(r)}</span></label>`).join('')}
        <label class="ck-item off"><input type="radio" name="why" value="__off" ${w && !w.plan ? 'checked' : ''}><span>${WHY_OFF} — ไม่ได้อยู่ในกติกา</span></label>
      </div>${rules.length ? '' : '<p class="muted small">ยังไม่มีกติกา — เพิ่มได้ที่ ตั้งค่า → 🚪 กติกาปิดก่อน TP</p>'}</div>
    </div>`;
  }
  function whySettingsHtml() {
    const L = S.settings.exitRules;
    return `<section class="card">
      <h3>🚪 กติกาปิดก่อน TP</h3>
      <p class="muted small">ตั้งไว้ล่วงหน้าว่าจะปิดหรือเลื่อน SL เมื่อเกิดอะไร — ออเดอร์ที่ผลเป็น "ปิดเอง" แตะ "🚪 ปิดเพราะ?" บนการ์ด เพื่อเลือกข้อที่ใช้ หรือ "นอกแผน"
        · หน้าวิเคราะห์จะเทียบผล ตามแผน vs นอกแผน · แก้/ลบทีหลังได้ ออเดอร์เดิมไม่เพี้ยน</p>
      ${L.length ? `<div class="ck-rules">${L.map((c, i) => `<div class="ck-rule">
        <span class="grow">${i + 1}. ${esc(c.text)}</span>
        <button class="btn small" data-act="ex-up" data-id="${esc(c.id)}" ${i === 0 ? 'disabled' : ''} aria-label="ขึ้น">↑</button>
        <button class="btn small" data-act="ex-down" data-id="${esc(c.id)}" ${i === L.length - 1 ? 'disabled' : ''} aria-label="ลง">↓</button>
        <button class="btn small danger" data-act="ex-del" data-id="${esc(c.id)}" aria-label="ลบ">✕</button></div>`).join('')}</div>`
        : '<p class="muted small">ยังไม่มีกติกา</p>'}
      <div class="inline"><input id="exText" type="text" maxlength="80" placeholder="เช่น ราคาชน PDH ก่อน TP → ปิดครึ่ง">
        <button class="btn primary" data-act="ex-add">เพิ่ม</button></div>
    </section>`;
  }
  // ตารางวิเคราะห์ออเดอร์ "ปิดเอง": ตามแผน vs นอกแผน + ผลรายกติกา
  function whyTables(list) {
    const man = list.filter(t => t.result === 'manual');
    if (!man.length) return '';
    const plan = man.filter(t => t.closeWhy && t.closeWhy.plan);
    return statTable('🚪 ปิดเองก่อน TP', groupStats(man, t => [whyLabel(t)]))
      + (plan.length ? statTable('กติกาที่ใช้ปิด', groupStats(plan, t => [t.closeWhy.t])) : '')
      + leftTable(man);
  }
  function ckSettingsHtml() {
    const L = S.settings.checklist;
    return `<section class="card">
      <h3>✅ Checklist ก่อนเข้าออเดอร์</h3>
      <p class="muted small">ใช้ได้ทั้งออเดอร์ ✅ จริงและ 🧪 ทดสอบ — ในฟอร์มออเดอร์ติ๊ก "ใช้ Checklist" เพื่อเปิด ถ้าไม่ครบระบบจะถามก่อนบันทึก · แก้/ลบทีหลังได้ ออเดอร์เดิมไม่เพี้ยน
        · ข้อ "ลิมิตวันนี้" ติ๊กอัตโนมัติเฉพาะออเดอร์ของวันนี้</p>
      ${L.length ? `<div class="ck-rules">${L.map((c, i) => `<div class="ck-rule">
        <span class="grow">${i + 1}. ${esc(c.text)}${c.auto ? ` <small class="muted">· ${c.auto === 'rr' ? `อัตโนมัติ RR ≥ ${c.rr}` : 'อัตโนมัติ ลิมิตวันนี้'}</small>` : ''}</span>
        <button class="btn small" data-act="ck-up" data-id="${esc(c.id)}" ${i === 0 ? 'disabled' : ''} aria-label="ขึ้น">↑</button>
        <button class="btn small" data-act="ck-down" data-id="${esc(c.id)}" ${i === L.length - 1 ? 'disabled' : ''} aria-label="ลง">↓</button>
        <button class="btn small danger" data-act="ck-del" data-id="${esc(c.id)}" aria-label="ลบ">✕</button></div>`).join('')}</div>`
        : '<p class="muted small">ยังไม่มีรายการ</p>'}
      <label class="lbl">เพิ่มข้อใหม่</label>
      <input id="ckText" class="full-sel" type="text" maxlength="80" placeholder="เช่น รอ CHoCH M15 ยืนยันก่อนเข้า">
      <div class="inline wrap">
        <select id="ckAuto"><option value="">ติ๊กเอง</option><option value="rr">อัตโนมัติ: RR ≥</option><option value="limit">อัตโนมัติ: ยังไม่ถึงลิมิตขาดทุนวันนี้</option></select>
        <input id="ckRR" type="number" inputmode="decimal" step="any" min="0" value="2" title="ค่า RR ขั้นต่ำ (ใช้กับแบบ RR)">
        <button class="btn primary" data-act="ck-add">เพิ่ม</button>
      </div>
    </section>`;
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
    updateChecklist(f, t);
    const wb = $('#whyBox'); if (wb) wb.classList.toggle('hidden', t.result !== 'manual');
    const gb = $('#guardBox'); if (gb) gb.classList.toggle('hidden', f.elements.date.value !== today());
    // กำไรสุทธิ
    const amt = g('amount');
    const net = amt == null ? null : (f.elements.pside.value === 'loss' ? -amt : amt) - (g('commission') || 0) + (g('swap') || 0);
    $('#netInfo').innerHTML = net == null || (!g('commission') && !g('swap')) ? ''
      : `กำไรสุทธิ (หักค่าคอม/รวม Swap): <b class="${cls(net)}">${fmtMoney(net, cur2(f.elements.currency.value), true)}</b>`;
    updateLot();
  }

  function drawThumbs() {
    const el = $('#thumbs'); if (!el) return;
    el.innerHTML = formImgs.map(i => `<div class="thumb">
      ${i.data ? `<img src="${esc(i.data)}" data-act="view-img" alt="">` : `<div class="ph">${i.loading ? 'กำลังโหลด...' : 'โหลดรูปไม่ได้'}</div>`}
      <button type="button" class="x" data-act="rm-img" data-id="${esc(i.id)}" aria-label="ลบรูป">✕</button></div>`).join('');
    // ฟอร์มออเดอร์: ปุ่ม "ให้ AI ดูรูป" ขึ้นทันทีที่มีรูป (ถ้ารูปยังไม่บันทึก ระบบจะเตือนให้บันทึกก่อน)
    const slot = $('#aiImgSlot'), f = $('#tradeForm');
    if (slot && f) {
      slot.innerHTML = formImgs.length
        ? `<button type="button" class="btn ai-img-btn" data-act="ai-img-form" data-id="${esc(f.dataset.id || '')}">🤖 ให้ AI ดูรูปออเดอร์นี้</button>` : '';
    }
  }

  function openCashForm(entry) {
    const e = entry || { date: today(), accountId: defaultAcc(), type: 'deposit', currency: cashView, amount: '', rate: S.settings.rate, note: '' };
    openModal(`
      <h2>${entry ? 'แก้ไข' : 'บันทึก'}ฝาก/ถอน</h2>
      <form id="cashForm" data-id="${entry ? esc(entry.id) : ''}" novalidate>
        <label>วันที่<input type="date" name="date" value="${esc(e.date)}" required></label>
        ${accField(e.accountId)}
        ${seg('type', [['deposit', 'ฝากเงิน', 'g'], ['withdraw', 'ถอนเงิน', 'r']], e.type)}
        ${seg('currency', [['USD', '💵 USD (พอร์ต MT5)'], ['THB', '🏦 เงินบาท (โอนจริง)']], e.currency)}
        <label>จำนวนเงิน<input type="number" name="amount" inputmode="decimal" step="any" min="0" value="${e.amount}" placeholder="0.00"></label>
        <input type="hidden" name="rate" value="${e.rate || S.settings.rate}">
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
    const rows = S.pnl.filter(p => inAcc(p) && p.date === date).sort(byTime);
    const trades = S.trades.filter(t => inAcc(t) && t.date === date).sort(byTime);
    const tot = sum(rows.map(p => val(p)));
    openModal(`
      <h2>${fmtDate(date)}</h2>
      ${rows.length ? `<div class="day-total">รวม <b class="${cls(tot)}">${fmtMoney(tot, undefined, true)}</b></div>${rows.map(pnlItem).join('')}`
        : '<div class="empty small-empty">ยังไม่มีกำไร/ขาดทุนวันนี้</div>'}
      ${trades.length ? `<h3 class="sub-h">ออเดอร์ (${trades.length})</h3><div id="dayTrades">${trades.map(tradeItem).join('')}</div>` : ''}
      <div class="actions wrap">
        ${rows.length || trades.length ? `<button class="btn" data-act="ai-day" data-date="${esc(date)}">🤖 สรุปวันนี้</button>` : ''}
        <span class="grow"></span>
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
        <button class="menu-btn" data-act="add-check"><span>✅</span><div><b>เช็คลิสต์ก่อนเข้าออเดอร์</b><small>เปิดออเดอร์ทดสอบพร้อม Checklist</small></div></button>
        <button class="menu-btn" data-act="add-trade"><span>🎯</span><div><b>ออเดอร์</b><small>เก็บรูป จุดเข้า/SL/TP ไว้ทบทวน</small></div></button>
        <button class="menu-btn" data-act="add-cash-thb"><span>🏦</span><div><b>ฝาก/ถอนเงินบาท</b><small>ยอดโอนจริงจากธนาคาร (ฝั่ง USD มาจาก MT5)</small></div></button>
        <button class="menu-btn" data-act="open-calc"><span>🧮</span><div><b>คำนวณ Lot</b><small>จากยอดพอร์ต, % ความเสี่ยง และ SL</small></div></button>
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
    return { date, time: cleanTime(fd.get('time')), accountId, rate, currency: cur2(fd.get('currency')) };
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
    const nums = { entry: num('entry'), sl: num('sl'), tp: num('tp'), exit: num('exit'), lot: num('lot'), commission: num('commission'), swap: num('swap') };
    if (Object.values(nums).some(Number.isNaN)) return toast('ตัวเลขราคา/lot/ค่าคอม ไม่ถูกต้อง');
    if (nums.commission != null && nums.commission < 0) return toast('ค่าคอมใส่เป็นตัวเลขบวก (ระบบหักให้เอง)');
    const amtRaw = String(fd.get('amount') || '').trim();
    let pnl = null;
    if (amtRaw !== '') {
      const a = +amtRaw;
      if (!(a >= 0) || !Number.isFinite(a)) return toast('จำนวนเงินไม่ถูกต้อง');
      pnl = fd.get('pside') === 'loss' ? -a : a;
    }
    const link = readLink(fd); if (link === null) return;
    if (formImgs.some(i => i.loading)) return toast('รอโหลดรูปเดิมสักครู่');
    const kind = fd.get('kind') === 'real' ? 'real' : 'test';
    // Checklist ใช้ได้ทั้งออเดอร์จริงและทดสอบ — บันทึกเฉพาะเมื่อเปิดใช้
    const checks = ckEnabled ? ckItems.map(i => ({ t: i.t, ok: !!i.ok })) : [];
    const miss = checks.filter(c => !c.ok);
    if (miss.length && !(await confirmBox(`Checklist ยังไม่ครบ ${miss.length} ข้อ: ${miss.map(c => c.t).join(', ')} — บันทึกต่อไหม?`, 'บันทึกต่อ'))) return;
    let closeWhy = null;
    if (fd.get('result') === 'manual' && form.querySelector('#whyOn') && form.querySelector('#whyOn').checked) {
      const wv = fd.get('why');
      if (!wv) return toast('เลือกเหตุผลที่ปิดก่อน TP หรือเอาติ๊ก "บันทึกเหตุผล" ออก');
      closeWhy = wv === '__off' ? { plan: false, t: '' } : { plan: true, t: String(wv) };
    }
    const imgs = formImgs.slice(), removed = removedImgs.slice();
    const rec = cleanTrade({
      id: id || uid(), ...c, symbol, side: fd.get('side'), ...nums, checks, closeWhy,
      setups: sortSetups($$('#setupChips .chip.on', form).map(b => b.dataset.v)),
      result: fd.get('result') || null, pnl, kind,
      closeDate: old ? old.closeDate : undefined, closeTime: old ? old.closeTime : undefined, // วันที่ปิดจาก MT5 ต้องไม่หายเมื่อแก้ไข
      note: String(fd.get('note') || '').trim(), link, imageIds: imgs.map(i => i.id),
      mt5Id: old ? old.mt5Id : undefined, // เก็บเลข Position จาก MT5 ไว้ (กันนำเข้าซ้ำ)
      aiPlan: (planRes && fd.get('side') === planSide ? planRes : null) || (old ? old.aiPlan : undefined), // ผลเช็คแผนกับ AI ล่าสุดของฟอร์มนี้ (ถ้าสลับ BUY/SELL หลังเช็ค ไม่ใช้ผลนั้น)
      createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now(),
    });
    if (!rec) return toast('ข้อมูลไม่ถูกต้อง');
    const ok = await runBusy(form.querySelector('[type=submit]'), 'กำลังบันทึก...', async () => {
      await saveNewImages(rec.id, imgs);
      await store.put('trades', rec);
      await removeImages(removed);
      upsert(S.trades, rec);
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
      cashView = rec.currency; // กลับไปที่ส่วนเดียวกับรายการที่เพิ่งบันทึก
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
    const cur = 'USD', F = (w, s) => `${w} ${s}px "Noto Sans Thai", sans-serif`;
    const W = 1080, H = 1350, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#12304d'); g.addColorStop(0.55, '#0b1220'); g.addColorStop(1, '#0b1220');
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    const pnl = S.pnl.filter(p => portPnl(p) && p.date.startsWith(mk));
    const byDay = {};
    pnl.forEach(p => { byDay[p.date] = (byDay[p.date] || 0) + val(p); });
    const days = Object.values(byDay).map(round2);
    const tot = sum(days), w = days.filter(v => v > 0).length, l = days.filter(v => v < 0).length;
    const best = days.length ? Math.max(...days) : 0, worst = days.length ? Math.min(...days) : 0;
    const before = `${mk}-01`;
    const startBal = sum(S.cash.filter(c => portCash(c) && c.date < before).map(c => cashVal(c))) + sum(S.pnl.filter(p => portPnl(p) && p.date < before).map(p => val(p)));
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
  //  นำเข้าจาก MT5 (ไฟล์ Report แบบ HTML)
  //  อ่านตารางตามชื่อคอลัมน์ภาษาอังกฤษที่ MT5 ใช้ทุกภาษา (Volume, S / L, T / P, Swap, Balance)
  // =====================================================================
  const MT5_DT = /^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/;
  const mtNum = s => { const v = String(s || '').replace(/[\s ]/g, ''); return v === '' || !Number.isFinite(+v) ? null : +v; };
  // เวลาเซิร์ฟเวอร์ + offset ชั่วโมง → { date, time } (คำนวณแบบ UTC เพื่อไม่ให้เขตเวลาเครื่องมายุ่ง)
  function mtShift(s, off) {
    const m = MT5_DT.exec(s); if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] + off, +m[5], +(m[6] || 0)));
    return { date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` };
  }

  function parseMt5(text) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const pos = [], deals = [];
    let mode = null, H = null, isReport = false;
    const cm = (doc.body ? doc.body.textContent : '').match(/\((USD|USC|EUR|GBP|JPY|THB)[,\s ]/);
    const currency = cm ? cm[1] : 'USD';
    for (const tr of doc.querySelectorAll('tr')) {
      if (tr.querySelector('th')) { mode = null; continue; } // หัวข้อ section ใหม่
      const cells = [...tr.children].filter(c => !c.classList.contains('hidden')).map(c => c.textContent.replace(/ /g, ' ').trim());
      const has = k => cells.includes(k);
      if (has('Volume')) isReport = true;
      if (has('Volume') && has('S / L') && has('Swap')) { mode = 'pos'; H = { vol: cells.indexOf('Volume'), sl: cells.indexOf('S / L'), tp: cells.indexOf('T / P'), swap: cells.indexOf('Swap') }; continue; }
      if (has('Volume') && has('Balance')) { mode = 'deal'; H = { bal: cells.indexOf('Balance') }; continue; }
      if (has('Volume') && has('S / L')) { mode = 'order'; continue; }
      if (!MT5_DT.test(cells[0] || '')) continue;
      if (mode === 'pos' && cells.length > H.swap + 1) {
        pos.push({
          open: cells[0], id: cells[1], symbol: cells[2], type: (cells[3] || '').toLowerCase(),
          lot: mtNum(cells[H.vol]), entry: mtNum(cells[H.vol + 1]), sl: mtNum(cells[H.sl]), tp: mtNum(cells[H.tp]),
          close: cells[H.tp + 1], exit: mtNum(cells[H.tp + 2]),
          commission: mtNum(cells[H.swap - 1]), swap: mtNum(cells[H.swap]), profit: mtNum(cells[H.swap + 1]),
        });
      } else if (mode === 'deal' && cells.length > H.bal && (cells[3] || '').toLowerCase() === 'balance') {
        deals.push({ time: cells[0], id: cells[1], amount: mtNum(cells[H.bal - 1]), comment: cells[cells.length - 1] || '' });
      }
    }
    return {
      currency, isReport,
      pos: pos.filter(p => /^\d+$/.test(p.id) && MT5_DT.test(p.close) && p.profit != null && (p.type === 'buy' || p.type === 'sell')),
      deals: deals.filter(d => /^\d+$/.test(d.id) && d.amount),
    };
  }

  async function readMt5File(file) {
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) return toast('ไฟล์ใหญ่เกินไป');
    try {
      const buf = await file.arrayBuffer(), u8 = new Uint8Array(buf);
      const enc = u8[0] === 0xFF && u8[1] === 0xFE ? 'utf-16le' : u8[0] === 0xFE && u8[1] === 0xFF ? 'utf-16be' : 'utf-8';
      const parsed = parseMt5(new TextDecoder(enc).decode(buf));
      if (!parsed.pos.length && !parsed.deals.length) {
        // v2.30: แยกกรณี "เป็น Report จริงแต่ไม่มีรายการ" (มักเลือกช่วงวันที่/บัญชีผิดตอนส่งออก) ออกจาก "ไม่ใช่ไฟล์ Report"
        return toast(parsed.isReport
          ? 'ไฟล์ Report นี้ไม่มีออเดอร์ที่ปิดแล้วหรือรายการฝาก/ถอนเลย — ตรวจช่วงวันที่ที่เลือกตอนส่งออก และบัญชีที่ล็อกอินใน MT5'
          : 'ไม่พบข้อมูลในไฟล์ (ต้องเป็นไฟล์ Report แบบ HTML จาก MT5)', 7000);
      }
      mt5 = parsed;
      openMt5Preview();
    } catch (err) { console.error(err); toast('อ่านไฟล์ไม่ได้: ' + errMsg(err), 5000); }
  }

  function buildMt5(off, acc) {
    const k = mt5.currency === 'USC' ? 0.01 : 1; // บัญชี Cent → แปลงเป็น USD
    const have = new Set([...S.trades, ...S.pnl, ...S.cash].map(x => x.id));
    const near = (a, b) => a != null && b != null && Math.abs(a - b) <= Math.abs(b) * 0.0003;
    const base = Date.now();
    const existing = new Map(S.trades.map(t => [t.id, t]));
    const trades = [], patches = [], touched = new Set();
    mt5.pos.forEach((p, i) => {
      const o = mtShift(p.open, off), c = mtShift(p.close, off);
      const result = near(p.exit, p.tp) ? 'tp' : near(p.exit, p.sl) ? (near(p.sl, p.entry) ? 'be' : 'sl') : p.profit === 0 ? 'be' : 'manual';
      const rec = cleanTrade({
        id: 'mt5-' + p.id, mt5Id: p.id, accountId: acc, date: o.date, time: o.time, closeDate: c.date, closeTime: c.time,
        symbol: normSym(p.symbol), side: p.type,
        entry: p.entry, sl: p.sl || null, tp: p.tp || null, exit: p.exit, lot: p.lot, result,
        pnl: round2(p.profit * k), commission: p.commission ? round2(-p.commission * k) : null, swap: p.swap ? round2(p.swap * k) : null,
        kind: 'real', currency: 'USD', rate: S.settings.rate, note: '', link: '', imageIds: [], setups: [], createdAt: base + i, updatedAt: base + i,
      });
      if (!rec) return;
      touched.add(c.date);
      const ex = existing.get(rec.id);
      if (!ex) trades.push(rec);
      // ออเดอร์ที่นำเข้าก่อน v2.6 ยังไม่มีวันที่ปิด → เติมให้ครั้งเดียว (ไม่แตะ Setup/รูป/บันทึกที่ผู้ใช้เพิ่ม)
      else if (!ex.closeDate && ex.accountId === acc) patches.push({ ...ex, closeDate: c.date, closeTime: c.time });
    });
    const dupTrades = mt5.pos.length - trades.length;

    // รายวัน: คิดจาก "ออเดอร์ MT5 ทั้งหมดในแอป" ของวันนั้น (ไม่ใช่แค่ในไฟล์) → นำเข้าไฟล์ช่วงไหนก็ได้ยอดถูก
    //  - วันที่ลงเอง (ไม่ใช่ mt5d-) → ไม่แตะ
    //  - วันที่เคยนำเข้าแล้ว (mt5d-) → อัปเดตยอดถ้าเปลี่ยน (เก็บดาว/อารมณ์/รูปที่ผู้ใช้เพิ่มไว้)
    const pool = new Map();
    for (const t of S.trades) if (t.accountId === acc && t.mt5Id) pool.set(t.id, t);
    for (const t of [...patches, ...trades]) pool.set(t.id, t);
    const byClose = {};
    for (const t of pool.values()) {
      if (!t.closeDate || !touched.has(t.closeDate)) continue;
      const g = byClose[t.closeDate] || (byClose[t.closeDate] = { net: 0, n: 0 });
      g.net += tradeNet(t) || 0; g.n++;
    }
    const daily = [], updatedDays = [], skippedDays = [];
    for (const [date, g] of Object.entries(byClose).sort()) {
      const id = `mt5d-${acc}-${date}`, amount = round2(g.net);
      const mine = S.pnl.find(p => p.id === id);
      const manual = S.pnl.some(p => p.accountId === acc && p.date === date && p.id !== id);
      if (manual) { skippedDays.push(date); continue; }
      const note = `นำเข้าจาก MT5 (${g.n} ออเดอร์)`;
      if (mine) {
        if (round2(mine.amount) === amount && mine.trades === g.n) continue; // ยอดเท่าเดิม
        daily.push(cleanPnl({ ...mine, amount, trades: g.n, note: mine.note.startsWith('นำเข้าจาก MT5') ? note : mine.note, updatedAt: base }));
        updatedDays.push(date);
      } else {
        daily.push(cleanPnl({
          id, accountId: acc, date, time: '', currency: 'USD', amount, rate: S.settings.rate,
          trades: g.n, note, imageIds: [], createdAt: base, updatedAt: base,
        }));
      }
    }
    const cash = [];
    mt5.deals.forEach((d, i) => {
      const t = mtShift(d.time, off);
      const rec = cleanCash({
        id: 'mt5c-' + d.id, accountId: acc, date: t.date, type: d.amount > 0 ? 'deposit' : 'withdraw', currency: 'USD',
        amount: round2(Math.abs(d.amount * k)), rate: S.settings.rate, note: ('MT5 ' + d.comment).slice(0, 60), createdAt: base + i, updatedAt: base + i,
      });
      if (rec && !have.has(rec.id)) cash.push(rec);
    });
    const dates = mt5.pos.map(p => mtShift(p.open, off).date).sort();
    return { trades, patches, dupTrades, daily, updatedDays, skippedDays, cash, dupCash: mt5.deals.length - cash.length, from: dates[0], to: dates[dates.length - 1] };
  }

  function openMt5Preview() {
    const offs = []; for (let h = -12; h <= 12; h++) offs.push(h);
    openModal(`
      <h2>📥 นำเข้าจาก MT5</h2>
      <form id="mt5Form" novalidate>
        <p class="small">พบในไฟล์: <b>${mt5.pos.length}</b> ออเดอร์ · ฝาก/ถอน <b>${mt5.deals.length}</b> รายการ · บัญชี ${esc(mt5.currency)}${mt5.currency === 'USC' ? ' (Cent → แปลงเป็น USD ให้)' : ''}</p>
        ${S.accounts.length > 1 ? `<label>นำเข้าไปที่บัญชี<select name="accountId">${S.accounts.map(a => `<option value="${esc(a.id)}" ${a.id === defaultAcc() ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>`
          : `<input type="hidden" name="accountId" value="${esc(S.accounts[0].id)}">`}
        <label>แปลงเวลาเซิร์ฟเวอร์เป็นเวลาไทย
          <select name="off">${offs.map(h => `<option value="${h}" ${h === 7 ? 'selected' : ''}>${h >= 0 ? '+' : ''}${h} ชม.${h === 7 ? ' (Exness GMT+0 → ไทย ✓ แนะนำ)' : ''}</option>`).join('')}</select></label>
        <label class="check"><input type="checkbox" name="doTrades" checked> ออเดอร์ <span class="muted" id="mtTrades"></span></label>
        <label class="check"><input type="checkbox" name="doDaily" checked> กำไร/ขาดทุนรายวัน <span class="muted" id="mtDaily"></span></label>
        <label class="check"><input type="checkbox" name="doCash"> ฝาก/ถอน <span class="muted" id="mtCash"></span></label>
        <div id="mt5Warn"></div>
        <div class="rr-info" id="mt5Prev"></div>
        <div class="actions"><span class="grow"></span>
          <button type="button" class="btn" data-act="close">ยกเลิก</button>
          <button type="button" class="btn primary" data-act="mt5-go">นำเข้า</button></div>
      </form>`);
    // ติ๊กฝาก/ถอนให้อัตโนมัติ เฉพาะเมื่อบัญชียังไม่มีฝาก/ถอนที่ลงเอง (กันยอดซ้ำ)
    const f = $('#mt5Form');
    f.elements.doCash.checked = !S.cash.some(c => c.accountId === f.elements.accountId.value && isUSD(c) && !c.id.startsWith('mt5c-'));
    drawMt5Preview();
  }

  function drawMt5Preview() {
    const f = $('#mt5Form'); if (!f || !mt5) return;
    const acc = f.elements.accountId.value, b = buildMt5(+f.elements.off.value, acc);
    $('#mtTrades').textContent = `(ใหม่ ${b.trades.length}${b.dupTrades ? ` · มีอยู่แล้ว ${b.dupTrades}` : ''})`;
    const nNew = b.daily.length - b.updatedDays.length;
    $('#mtDaily').textContent = `(สร้าง ${nNew} วัน${b.updatedDays.length ? ` · อัปเดตยอด ${b.updatedDays.length} วัน` : ''}${b.skippedDays.length ? ` · ข้าม ${b.skippedDays.length} วันที่ลงเอง` : ''})`;
    $('#mtCash').textContent = `(ใหม่ ${b.cash.length}${b.dupCash ? ` · มีอยู่แล้ว ${b.dupCash}` : ''})`;
    const manualCash = S.cash.some(c => c.accountId === acc && isUSD(c) && !c.id.startsWith('mt5c-'));
    $('#mt5Warn').innerHTML = manualCash && b.cash.length
      ? '<div class="alert warn small">⚠️ บัญชีนี้มีฝาก/ถอนที่ลงเองไว้แล้ว ถ้าติ๊ก "ฝาก/ถอน" ยอดอาจซ้ำ — แนะนำให้ไม่ติ๊ก หรือลบรายการที่ลงเองก่อน</div>' : '';
    $('#mt5Prev').innerHTML = `ช่วงวันที่ ${b.from ? `${fmtDate(b.from)} – ${fmtDate(b.to)}` : '-'}
      ${b.updatedDays.length ? `<div>อัปเดตยอดรายวัน (มีออเดอร์เพิ่ม): ${b.updatedDays.slice(-6).map(fmtShort).join(', ')}${b.updatedDays.length > 6 ? ' …' : ''}</div>` : ''}
      ${b.skippedDays.length ? `<div class="muted small">วันที่ข้าม (คุณลงเองไว้): ${b.skippedDays.slice(0, 6).map(fmtShort).join(', ')}${b.skippedDays.length > 6 ? ' …' : ''}</div>` : ''}`;
  }

  async function doMt5Import(btn) {
    const f = $('#mt5Form'); if (!f || !mt5) return;
    const b = buildMt5(+f.elements.off.value, f.elements.accountId.value);
    const jobs = [
      ['trades', f.elements.doTrades.checked ? [...b.trades, ...b.patches] : b.patches],
      ['pnl', f.elements.doDaily.checked ? b.daily : []],
      ['cash', f.elements.doCash.checked ? b.cash : []],
    ].filter(([, l]) => l.length);
    if (!jobs.length) return toast('ไม่มีรายการใหม่ให้นำเข้า');
    const total = sum(jobs.map(([, l]) => l.length));
    let done = 0;
    const ok = await runBusy(btn, 'กำลังนำเข้า...', async () => {
      for (const [col, list] of jobs) {
        if (typeof store.putMany === 'function') await store.putMany(col, list, n => toast(`กำลังนำเข้า ${done + n}/${total}...`));
        else for (const r of list) await store.put(col, r); // กันกรณี store.js เวอร์ชันเก่าค้างแคช
        done += list.length;
        for (const r of list) upsert(S[col], r);
      }
    });
    if (!ok) return;
    mt5 = null;
    const parts = [];
    if (f.elements.doTrades.checked) parts.push(`ออเดอร์ใหม่ ${b.trades.length}`);
    if (f.elements.doDaily.checked) parts.push(`รายวัน ${b.daily.length - b.updatedDays.length} วัน${b.updatedDays.length ? ` (อัปเดต ${b.updatedDays.length})` : ''}`);
    if (f.elements.doCash.checked) parts.push(`ฝาก/ถอน ${b.cash.length}`);
    finish(`นำเข้าแล้ว: ${parts.join(', ')} ✓`);
    // v2.38: มีออเดอร์ที่จดเองตรงกับออเดอร์ที่เพิ่งนำเข้า → เสนอรวม
    const pairs = f.elements.doTrades.checked && b.trades.length ? autoPairs(b.trades) : [];
    if (pairs.length) setTimeout(() => openAutoMerge(pairs), 400);
  }

  // =====================================================================
  //  v2.38: 🔗 รวมออเดอร์ที่จดเอง เข้ากับออเดอร์ MT5 ตัวเดียวกัน
  //  ยึด MT5 เป็นหลัก (ราคา/lot/กำไร/เวลา) + ย้าย Setup · รูป · บันทึก · ลิงก์ · Checklist · เหตุผลที่ปิด มาจากตัวที่จดเอง
  // =====================================================================
  const MERGE_MIN = 30; // เวลาห่างกันได้ไม่เกิน (นาที)
  const tMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t.time || ''); return m ? +m[1] * 60 + +m[2] : null; };
  // นาทีนับจากวันที่+เวลา → เทียบข้ามเที่ยงคืนได้ (เช่น จด 23:55 แต่ MT5 เปิด 00:05 ของวันถัดไป)
  const tAbs = t => { const n = tMin(t), d = Date.parse(t.date + 'T00:00:00Z'); return n == null || !Number.isFinite(d) ? null : d / 60000 + n; };
  const mGap = (a, b) => { const x = tAbs(a), y = tAbs(b); return x == null || y == null ? null : Math.abs(x - y); };
  const lotMiss = (m, x) => (m.lot != null && x.lot != null && Math.abs(m.lot - x.lot) > 1e-9 ? 1 : 0);
  // ออเดอร์ MT5 ที่น่าจะเป็นตัวเดียวกับ m: คู่เงิน + ฝั่งเดียวกัน · มีเวลาทั้งคู่ → ห่างไม่เกิน 30 นาที / ไม่มีเวลา → วันเดียวกัน · ใกล้สุดก่อน
  function mergeCands(m, pool = S.trades) {
    if (!m || m.mt5Id) return [];
    return pool.filter(x => {
      if (!x.mt5Id || x.id === m.id || x.symbol !== m.symbol || x.side !== m.side) return false;
      const g = mGap(m, x);
      return g != null ? g <= MERGE_MIN : x.date === m.date;
    })
      .sort((a, b) => (mGap(m, a) ?? 9999) - (mGap(m, b) ?? 9999)
        || lotMiss(m, a) - lotMiss(m, b));
  }
  function mergeRec(m, x) {
    const join = (a, b) => [a, b].map(v => String(v || '').trim()).filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join('\n');
    return cleanTrade({
      ...x, kind: 'real',
      setups: sortSetups([...new Set([...x.setups, ...m.setups])]),
      imageIds: [...new Set([...x.imageIds, ...m.imageIds])],
      note: join(x.note, m.note),
      link: x.link || m.link || '',
      checks: m.checks.length ? m.checks : x.checks,
      closeWhy: m.closeWhy || x.closeWhy || null, // cleanTrade เก็บไว้เฉพาะผล "ปิดเอง"
      aiPlan: m.aiPlan || x.aiPlan || null,
      updatedAt: Date.now(),
    });
  }
  // บันทึกออเดอร์ที่รวมแล้วก่อน แล้วค่อยลบตัวที่จดเอง (ถ้าล้มกลางทาง ข้อมูลไม่หาย แค่ยังมี 2 ตัว) · ไม่ลบรูป เพราะย้ายไปอยู่กับตัว MT5
  async function doMerge(m, x) {
    const rec = mergeRec(m, x);
    if (!rec) throw new Error('ข้อมูลไม่ถูกต้อง');
    await store.put('trades', rec); upsert(S.trades, rec);
    await store.remove('trades', m.id); S.trades = S.trades.filter(t => t.id !== m.id);
    return rec;
  }
  const mergeInfo = m => [m.setups.length ? `Setup ${m.setups.length}` : '', m.imageIds.length ? `รูป ${m.imageIds.length}` : '',
    m.note ? 'บันทึก' : '', m.checks.length ? 'Checklist' : '', m.closeWhy ? 'เหตุผลที่ปิด' : ''].filter(Boolean).join(' · ') || 'ไม่มีข้อมูลเพิ่ม';
  const mt5Line = x => `🕐 ${x.time || '-'} · lot ${x.lot != null ? fmtNum(x.lot, 2) : '-'} · ${x.pnl != null ? fmtMoney(tradeNet(x), x.currency, true) : '-'} · ${RESULT_LABEL[x.result] || '-'}`;
  function openMerge(id) {
    const m = S.trades.find(t => t.id === id);
    if (!m) return toast('ไม่พบออเดอร์');
    const c = mergeCands(m);
    if (!c.length) return toast(`ไม่พบออเดอร์ MT5 ที่ตรงกัน (${esc(m.symbol)} ${m.side.toUpperCase()} เวลาห่างไม่เกิน ${MERGE_MIN} นาที) — นำเข้า MT5 ก่อน`, 5000);
    openModal(`<h2>🔗 รวมกับออเดอร์ MT5</h2>
      <p class="small">ออเดอร์ที่จดเอง: <b>${esc(m.symbol)} ${m.side.toUpperCase()}</b> ${fmtDate(m.date)} ${m.time || ''}<br><span class="muted">จะย้าย: ${mergeInfo(m)}</span></p>
      <p class="muted small">เลือกออเดอร์ MT5 ที่เป็นตัวเดียวกัน — ราคา / lot / กำไร / เวลา ใช้ของ MT5 · ตัวที่จดเองจะถูกลบหลังรวม (รูปไม่หาย)</p>
      <div class="menu-list">${c.map(x => {
        const g = mGap(m, x);
        return `<button class="menu-btn" data-act="merge-pick" data-id="${esc(m.id)}" data-x="${esc(x.id)}"><span>📄</span><div><b>${mt5Line(x)}</b><small>${g != null ? `ห่าง ${g} นาที` : 'ไม่มีเวลาให้เทียบ'}${x.setups.length || x.imageIds.length ? ' · มี Setup/รูปอยู่แล้ว (จะรวมกัน)' : ''}</small></div></button>`;
      }).join('')}</div>
      <div class="actions"><span class="grow"></span><button class="btn" data-act="close">ยกเลิก</button></div>`);
  }
  async function pickMerge(btn, id, xid) {
    const m = S.trades.find(t => t.id === id), x = S.trades.find(t => t.id === xid);
    if (!m || !x) { toast('ไม่พบออเดอร์'); closeModal(); return; }
    const lost = m.closeWhy && x.result !== 'manual';
    if (!(await confirmBox(`รวมออเดอร์ที่จดเอง (${fmtShort(m.date)} ${m.time || ''}) เข้ากับ MT5 (${x.time || '-'} · ${x.pnl != null ? fmtMoney(tradeNet(x), x.currency, true) : '-'})? ย้าย: ${mergeInfo(m)} · ตัวที่จดเองจะถูกลบ${lost ? ` · ⚠️ ผลของ MT5 คือ "${RESULT_LABEL[x.result] || '-'}" จึงไม่เก็บเหตุผลที่ปิด` : ''} (ย้อนกลับไม่ได้)`, 'รวม'))) return;
    const ok = await runBusy(null, '', () => doMerge(m, x));
    if (ok) finish('รวมออเดอร์แล้ว ✓');
  }
  // หลังนำเข้า MT5: จับคู่ออเดอร์ที่จดเองกับออเดอร์ที่เพิ่งนำเข้า (ตัวละ 1 คู่ · ใกล้สุดก่อน)
  // ไม่มีเวลาให้เทียบ → จับเฉพาะเมื่อวันนั้นมีตัวเลือกเดียว (กันจับผิดตัว)
  let mergePairs = [];
  function autoPairs(fresh) {
    const freshIds = new Set(fresh.map(t => t.id)), pool = S.trades.filter(t => freshIds.has(t.id));
    const all = [];
    S.trades.filter(t => !t.mt5Id).forEach(m => {
      const c = mergeCands(m, pool);
      c.forEach(x => { const g = mGap(m, x); if (g != null || c.length === 1) all.push({ m, x, g: g ?? 9999 }); });
    });
    all.sort((a, b) => a.g - b.g || lotMiss(a.m, a.x) - lotMiss(b.m, b.x));
    const usedM = new Set(), usedX = new Set(), out = [];
    for (const p of all) if (!usedM.has(p.m.id) && !usedX.has(p.x.id)) { usedM.add(p.m.id); usedX.add(p.x.id); out.push(p); }
    return out.sort((a, b) => byDateDesc(a.x, b.x));
  }
  function openAutoMerge(pairs) {
    mergePairs = pairs;
    openModal(`<h2>🔗 พบออเดอร์ที่จดเองตรงกับ MT5</h2>
      <p class="muted small">${pairs.length} คู่ น่าจะเป็นออเดอร์เดียวกัน (คู่เงิน + ฝั่งเดียวกัน เวลาห่างไม่เกิน ${MERGE_MIN} นาที) — ติ๊กคู่ที่ต้องการรวม
        · ใช้ราคา/lot/กำไร/เวลาของ MT5 + ย้าย Setup/รูป/บันทึก/Checklist/เหตุผลที่ปิดจากตัวที่จดเอง · ตัวที่จดเองจะถูกลบ (รูปไม่หาย)</p>
      <div class="ck-list">${pairs.map((p, i) => `<label class="ck-item merge-pair"><input type="checkbox" data-mp="${i}" checked>
        <span><b>${esc(p.m.symbol)} ${p.m.side.toUpperCase()}</b> ${fmtShort(p.m.date)} · จดเอง ${p.m.time || '-'}${p.m.kind === 'test' ? ' 🧪' : ''} <small class="muted">(${mergeInfo(p.m)})</small><br>
        ↳ MT5 ${mt5Line(p.x)}${p.g < 9999 ? ` <small class="muted">· ห่าง ${p.g} นาที</small>` : ''}${p.m.closeWhy && p.x.result !== 'manual' ? ' <small class="neg">· ไม่เก็บเหตุผลที่ปิด (ผลไม่ใช่ปิดเอง)</small>' : ''}</span></label>`).join('')}</div>
      <p class="muted small">รวมแล้วย้อนกลับไม่ได้ · ไม่แน่ใจคู่ไหน เอาติ๊กออกก่อน แล้วค่อยรวมทีหลังจากปุ่ม "🔗 รวมกับ MT5" บนการ์ด</p>
      <div class="actions"><span class="grow"></span><button class="btn" data-act="close">ข้าม</button><button class="btn primary" data-act="merge-auto">รวมที่เลือก</button></div>`);
  }
  async function runAutoMerge(btn) {
    const sel = $$('[data-mp]').filter(c => c.checked).map(c => mergePairs[+c.dataset.mp]).filter(Boolean);
    if (!sel.length) return toast('ยังไม่ได้เลือกคู่ไหน');
    let n = 0;
    const ok = await runBusy(btn, 'กำลังรวม...', async () => {
      for (const p of sel) {
        const m = S.trades.find(t => t.id === p.m.id), x = S.trades.find(t => t.id === p.x.id);
        if (m && x) { await doMerge(m, x); n++; }
      }
    });
    mergePairs = [];
    if (ok) finish(`รวมแล้ว ${n} ออเดอร์ ✓`);
    else if (n) { closeModal(); render(); toast(`รวมได้ ${n} ออเดอร์ ที่เหลือเกิดข้อผิดพลาด — ลองใหม่จากปุ่มบนการ์ด`, 5000); }
  }

  // =====================================================================
  //  🤖 AI โค้ช (Claude API)
  //  - API Key เก็บใน localStorage ของเครื่องนี้เท่านั้น (ไม่ขึ้น GitHub / Firebase)
  //  - เรียก API จากเบราว์เซอร์โดยตรงด้วย Anthropic SDK ตัวทางการ (dangerouslyAllowBrowser)
  // =====================================================================
  const AI_KEY = 'ma3-ai';
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.16.0/+esm';
  const AI_MODELS = {
    'claude-opus-5-5': { label: 'Claude Opus 5.5 — วิเคราะห์ลึกที่สุด', short: 'Opus 5.5' },
    'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5 — ถูกกว่าครึ่งหนึ่ง', short: 'Sonnet 5.5' },
  };
  // ราคา USD ต่อ 1 ล้าน token (input / output) — รวมโมเดลสำรองที่อาจถูกใช้เมื่อโมเดลหลักปฏิเสธ
  const AI_PRICE = {
    'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10],
    'claude-opus-5': [5, 25], 'claude-sonnet-5': [2, 10], 'claude-opus-4-8': [5, 25],
  };
  const aiCfg = () => {
    try {
      const c = JSON.parse(localStorage.getItem(AI_KEY)) || {};
      return { key: typeof c.key === 'string' ? c.key : '', model: AI_MODELS[c.model] ? c.model : 'claude-opus-5-5' };
    } catch { return { key: '', model: 'claude-opus-5-5' }; }
  };
  const saveAiCfg = c => { try { localStorage.setItem(AI_KEY, JSON.stringify(c)); return true; } catch { return false; } };
  const maskKey = k => (k ? `${k.slice(0, 10)}••••${k.slice(-4)}` : '');

  let sdkPromise = null;
  function loadSdk() {
    if (!sdkPromise) {
      sdkPromise = import(SDK_URL).then(m => m.default || m.Anthropic).catch(err => {
        sdkPromise = null; console.error(err);
        throw new Error('โหลด Claude SDK ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
      });
    }
    return sdkPromise;
  }
  async function aiClient() {
    const c = aiCfg();
    if (!c.key) throw new Error('ยังไม่ได้ใส่ API Key — ไปที่ ตั้งค่า → 🤖 AI โค้ช');
    const Anthropic = await loadSdk();
    return { Anthropic, model: c.model, client: new Anthropic({ apiKey: c.key, dangerouslyAllowBrowser: true }) };
  }
  // แปล error ของ SDK เป็นข้อความภาษาไทย (เรียงจากเจาะจงที่สุด)
  function aiErrMsg(err, A) {
    if (A) {
      if (err instanceof A.AuthenticationError) return 'API Key ไม่ถูกต้องหรือถูกยกเลิก — ตรวจ Key ในหน้าตั้งค่า';
      if (err instanceof A.PermissionDeniedError) return 'Key นี้ไม่มีสิทธิ์ใช้โมเดลนี้';
      if (err instanceof A.NotFoundError) return 'ไม่พบโมเดลที่เลือก';
      if (err instanceof A.RateLimitError) return 'เรียกใช้ถี่เกินไป รอสักครู่แล้วลองใหม่';
      if (err instanceof A.BadRequestError) return /credit|balance/i.test(err.message || '') ? 'เครดิตใน Anthropic Console ไม่พอ — เติมเครดิตก่อน' : 'คำขอไม่ถูกต้อง: ' + errMsg(err);
      if (err instanceof A.APIConnectionError) return 'เชื่อมต่อ Claude ไม่ได้ ตรวจสอบอินเทอร์เน็ต';
      if (err instanceof A.APIError && err.status >= 500) return 'เซิร์ฟเวอร์ Claude มีปัญหาชั่วคราว ลองใหม่อีกครั้ง';
    }
    return errMsg(err);
  }
  const aiCost = (model, u) => {
    const p = AI_PRICE[model] || AI_PRICE['claude-opus-5-5'];
    const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1;
    return (inTok * p[0] + (u.output_tokens || 0) * p[1]) / 1e6;
  };

  const AI_SYSTEM = `คุณคือโค้ชด้านวินัยและการบริหารความเสี่ยงของเทรดเดอร์รายย่อยคนหนึ่ง (เทรด XAUUSD เป็นหลัก บัญชี Exness Standard หน่วย USD เวลาทั้งหมดเป็นเวลาไทย)
หน้าที่: อ่านบันทึกการเทรดของเขาเองแล้วช่วยให้เขาเห็นพฤติกรรมของตัวเองชัดขึ้น
- วิเคราะห์จากข้อมูลที่ให้เท่านั้น อ้างตัวเลขจริงประกอบทุกข้อสังเกต ห้ามแต่งข้อมูลที่ไม่มี ถ้าข้อมูลน้อยเกินสรุป ให้บอกตรงๆ
- โฟกัส: วินัย การทำตามแผน ขนาด Lot/ความเสี่ยง จังหวะเวลา (Session/ชั่วโมง) การเทรดเอาคืนหลังแพ้ การเทรดถี่เกินไป Setup ที่ได้ผล/ไม่ได้ผล
- ไม่ทำนายราคา ไม่บอกให้ซื้อหรือขาย ไม่ให้คำแนะนำการลงทุน
- ตรงไปตรงมาแต่ให้กำลังใจ เหมือนโค้ชที่หวังดี
- ตอบเป็นภาษาไทย ใช้ Markdown แบบง่าย: หัวข้อ ##, รายการ -, ตัวหนา ** — ห้ามใช้ตาราง
- กระชับ: สรุปรายวันไม่เกินประมาณ 600 คำ รีวิวช่วงเวลาไม่เกินประมาณ 1,000 คำ เลือกเฉพาะประเด็นที่สำคัญที่สุด
- ออเดอร์ "ทดสอบ" คือแผนที่เขาลองเข้าบนกระดาษ ไม่ได้เทรดจริง ห้ามนับรวมกับผลจริง ให้ใช้เพื่อเทียบว่าแผนกับการเทรดจริงต่างกันอย่างไรเท่านั้น`;

  // ---------- เตรียมข้อมูลส่งให้ AI (กระชับ อ่านง่าย) ----------
  const n2 = v => (v == null ? '-' : String(round2(v)));
  function tradeLine(t) {
    const r = tradeR(t), net = tradeNet(t);
    return [t.date, t.time || '--:--', t.symbol, t.side.toUpperCase(), `lot=${n2(t.lot)}`, `entry=${t.entry ?? '-'}`, `sl=${t.sl ?? '-'}`,
      `tp=${t.tp ?? '-'}`, `exit=${t.exit ?? '-'}`, `ผล=${t.result ? RESULT_LABEL[t.result] : '-'}`, `net=${net == null ? '-' : net}`,
      `R=${r == null ? '-' : r.toFixed(2)}`, `session=${SESS_LABEL[sessionOf(t.time)] || '-'}`,
      t.setups.length ? `setup=${sortSetups(t.setups).map(s => `${SG_PLAIN[setupGroupOf(s)]}:${s}`).join(' / ')}` : '',
      t.result === 'manual' ? `ปิดเพราะ=${t.closeWhy ? (t.closeWhy.plan ? `กติกา"${t.closeWhy.t}"` : 'นอกแผน(อารมณ์)') : 'ไม่ระบุ'}` : '',
      t.aiPlan ? `AIเช็คแผนก่อนเข้า=${AIP[t.aiPlan.v]}` : '',
      t.checks.length ? `checklist=${t.checks.filter(c => c.ok).length}/${t.checks.length}${t.checks.some(c => !c.ok) ? ` ข้าม:[${t.checks.filter(c => !c.ok).map(c => c.t).join('; ')}]` : ''}` : '',
      t.note ? `note="${t.note.replace(/\s+/g, ' ').slice(0, 160)}"` : ''].filter(Boolean).join(' | ');
  }
  function pnlLine(p) {
    return [p.date, p.time || '', `${p.amount >= 0 ? '+' : ''}${round2(p.amount)} USD`, p.trades ? `${p.trades} ออเดอร์` : '',
      p.discipline ? `ทำตามแผน ${p.discipline}/5` : '', p.moods.length ? `อารมณ์: ${p.moods.map(m => MOOD_LABEL[m]).join(', ')}` : '',
      p.note && !p.note.startsWith('นำเข้าจาก MT5') ? `บันทึก: "${p.note.replace(/\s+/g, ' ').slice(0, 200)}"` : ''].filter(Boolean).join(' | ');
  }
  // สถิติของชุดออเดอร์ (คำนวณในแอป เพื่อให้ AI ไม่ต้องคำนวณเองและตัวเลขแม่น)
  function tradeStats(list) {
    const out = list.map(tradeOutcome), w = out.filter(o => o === 1).length, l = out.filter(o => o === -1).length;
    const nets = list.map(tradeNet).filter(v => v != null);
    const gw = sum(nets.filter(v => v > 0)), gl = -sum(nets.filter(v => v < 0));
    const rs = list.map(tradeR).filter(v => v != null);
    const grp = (title, keyFn) => groupStats(list, keyFn).map(g => `  - ${title} ${g.k}: ${g.n} ออเดอร์, win ${g.w + g.l ? Math.round((g.w / (g.w + g.l)) * 100) : 0}%, net ${round2(g.pnl)}`).join('\n');
    const hours = groupStats(list.filter(t => t.time), t => [`${t.time.slice(0, 2)}:00`]).sort((a, b) => a.k.localeCompare(b.k));
    return [
      `ออเดอร์ ${list.length} | ชนะ ${w} แพ้ ${l} | win rate ${w + l ? ((w / (w + l)) * 100).toFixed(1) : 0}% | net ${round2(sum(nets))} USD`,
      `กำไรเฉลี่ย/ออเดอร์ชนะ ${w ? round2(gw / w) : 0} | ขาดทุนเฉลี่ย/ออเดอร์แพ้ ${l ? round2(-gl / l) : 0} | profit factor ${gl ? (gw / gl).toFixed(2) : '-'} | R เฉลี่ย ${rs.length ? (sum(rs) / rs.length).toFixed(2) : '-'} | ไม่ได้ตั้ง SL ${list.filter(t => t.sl == null).length} ออเดอร์`,
      `ตาม Session:\n${grp('', t => [SESS_LABEL[sessionOf(t.time)] || 'ไม่ระบุเวลา'])}`,
      hours.length ? `ตามชั่วโมง:\n${hours.map(g => `  - ${g.k}: ${g.n} ออเดอร์, win ${g.w + g.l ? Math.round((g.w / (g.w + g.l)) * 100) : 0}%, net ${round2(g.pnl)}`).join('\n')}` : '',
      `ตามวัน:\n${grp('', t => [WD_NAME[dow(t.date)]])}`,
      `ตามฝั่ง:\n${grp('', t => [t.side.toUpperCase()])}`,
      list.some(t => t.result === 'manual') ? `ออเดอร์ปิดเองก่อน TP (ตามกติกาที่ตั้งไว้ vs นอกแผน):\n${grp('', t => (t.result === 'manual' ? [whyLabel(t)] : []))}` : '',
      ...SG_KEYS.filter(g => list.some(t => t.setups.some(s => setupGroupOf(s) === g))).map(g =>
        `ตาม Setup กลุ่ม${SG_PLAIN[g]}:\n${grp('', t => { const a = t.setups.filter(s => setupGroupOf(s) === g); return a.length ? a : ['ไม่ระบุ']; })}`),
      list.some(t => t.setups.length > 1) ? `ตามชุด Setup ที่ใช้คู่กัน (5 ชุดที่กำไรมากสุด/น้อยสุด):\n${(() => {
        const rows = groupStats(list, t => [t.setups.length ? sortSetups(t.setups).join(' + ') : 'ไม่ระบุ']);
        const pick = rows.length > 10 ? [...rows.slice(0, 5), ...rows.slice(-5)] : rows;
        return pick.map(g => `  - ${g.k}: ${g.n} ออเดอร์, win ${g.w + g.l ? Math.round((g.w / (g.w + g.l)) * 100) : 0}%, net ${round2(g.pnl)}`).join('\n');
      })()}` : '',
    ].filter(Boolean).join('\n');
  }
  function riskText() {
    const L = S.settings.lossLimit, T = S.settings.target;
    return [`ยอดพอร์ตปัจจุบัน ${round2(balanceIn())} USD`,
      L.value > 0 ? `ลิมิตขาดทุนต่อวันที่ตั้งไว้: ${L.unit === 'PCT' ? L.value + '% ของพอร์ต' : L.value + ' USD'}` : 'ยังไม่ได้ตั้งลิมิตขาดทุนต่อวัน',
      T.value > 0 ? `เป้ากำไรต่อเดือน: ${T.value} USD` : '',
      S.settings.exitRules.length ? `กติกาปิดก่อน TP ที่ผู้ใช้ตั้งไว้: ${S.settings.exitRules.map((r, i) => `${i + 1}) ${r.text}`).join(' ')}` : ''].filter(Boolean).join(' | ');
  }
  // AI ใช้เฉพาะออเดอร์จริงเป็นหลัก · ออเดอร์ทดสอบส่งแยกหัวข้อเมื่อผู้ใช้เลือก "รวมออเดอร์ทดสอบ"
  const aiTrades = pred => S.trades.filter(t => inAcc(t) && isUSD(t) && pred(t));
  const tradesOn = (d, kind = 'real') => aiTrades(t => t.kind === kind && t.date === d).sort(byTime);
  const tradesIn = (a, b, kind = 'real') => aiTrades(t => t.kind === kind && t.date >= a && t.date <= b).sort(byDateDesc).reverse();
  const testSection = list => (P.aiTest && list.length ? `

## ออเดอร์ 🧪 ทดสอบ (ไม่ได้เทรดจริง — แผนที่ลองเข้า ห้ามนับรวมกับผลจริง)
${tradeStats(list)}
${list.length > 120 ? `(แสดง 120 ออเดอร์ล่าสุดจาก ${list.length})\n` : ''}${list.slice(-120).map(tradeLine).join('\n')}` : '');
  const pnlIn = (a, b) => S.pnl.filter(p => portPnl(p) && p.date >= a && p.date <= b).sort(byDateDesc).reverse();
  const addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return dstr(new Date(y, m - 1, dd + n)); };

  function buildDayPrompt(d) {
    const trades = tradesOn(d), pnl = pnlIn(d, d), tests = P.aiTest ? tradesOn(d, 'test') : [];
    const prev = Object.entries(S.pnl.filter(p => portPnl(p) && p.date < d).reduce((m, p) => { m[p.date] = (m[p.date] || 0) + p.amount; return m; }, {}))
      .sort().slice(-7).map(([k, v]) => `${k}: ${v >= 0 ? '+' : ''}${round2(v)}`);
    return `## งาน: สรุปการเทรดวัน ${fmtDate(d)} (${d})
ขอโครงคำตอบ: ## ภาพรวมวันนี้ / ## สิ่งที่ทำได้ดี / ## จุดที่ต้องระวัง${tests.length ? ' / ## เทียบแผนทดสอบกับที่เทรดจริง' : ''} / ## 3 ข้อสำหรับพรุ่งนี้ (สั้น ทำได้จริง)
ถ้ามีการเทรดถี่หลังแพ้ เทรดเกินลิมิต หรือไม่ตั้ง SL ให้ชี้ชัดๆ พร้อมเวลา

## ข้อมูลความเสี่ยง
${riskText()}

## กำไร/ขาดทุนรายวันของวันนี้ (นับเข้าพอร์ต)
${pnl.length ? pnl.map(pnlLine).join('\n') : 'ไม่มีรายการ'}

## สถิติออเดอร์วันนี้
${trades.length ? tradeStats(trades) : 'ไม่มีออเดอร์'}

## ออเดอร์ทั้งหมดของวันนี้ (เรียงตามเวลา)
${trades.length ? trades.map(tradeLine).join('\n') : '-'}

## ผล 7 วันเทรดก่อนหน้า (เพื่อดูแนวโน้ม)
${prev.join('\n') || '-'}${testSection(tests)}`;
  }

  function buildRangePrompt(a, b) {
    const trades = tradesIn(a, b), pnl = pnlIn(a, b), tests = P.aiTest ? tradesIn(a, b, 'test') : [];
    const days = Math.round((new Date(b) - new Date(a)) / DAY_MS) + 1;
    const pa = addDays(a, -days), pb = addDays(a, -1);
    const prevTrades = tradesIn(pa, pb), prevPnl = pnlIn(pa, pb);
    const dayTot = {};
    pnl.forEach(p => { dayTot[p.date] = (dayTot[p.date] || 0) + p.amount; });
    const dayVals = Object.values(dayTot);
    // ถ้าออเดอร์เยอะมาก ส่งเฉพาะออเดอร์ที่มีบันทึก/Setup + ออเดอร์ที่ได้/เสียมากสุด (สถิติยังคิดจากทั้งหมด)
    let detail = trades;
    if (trades.length > 250) {
      const byNet = trades.filter(t => tradeNet(t) != null).sort((x, y) => tradeNet(x) - tradeNet(y));
      const pick = new Set([...trades.filter(t => t.note || t.setups.length), ...byNet.slice(0, 25), ...byNet.slice(-25)]);
      detail = trades.filter(t => pick.has(t));
    }
    const cashIn = S.cash.filter(c => portCash(c) && c.date >= a && c.date <= b);
    return `## งาน: รีวิวการเทรดช่วง ${fmtDate(a)} – ${fmtDate(b)} (${days} วัน)
ขอโครงคำตอบ: ## สรุปช่วงนี้ / ## แพทเทิร์นที่เจอ (อ้างตัวเลข) / ## เทียบกับช่วงก่อนหน้า / ## จุดแข็ง / ## จุดอ่อนที่ควรแก้${tests.length ? ' / ## เทียบแผนทดสอบกับที่เทรดจริง' : ''} / ## กฎที่แนะนำให้ลองใช้ (3–5 ข้อ วัดผลได้)
ให้ความสำคัญกับแพทเทิร์นที่เกิดซ้ำ เช่น Session/ชั่วโมงที่แพ้บ่อย การเทรดถี่หลังแพ้ ความสัมพันธ์ระหว่างอารมณ์/วินัยกับผล

## ข้อมูลความเสี่ยง
${riskText()}
ฝาก/ถอน USD ในช่วงนี้: ฝาก ${round2(sum(cashIn.filter(c => c.type === 'deposit').map(c => c.amount)))} ถอน ${round2(sum(cashIn.filter(c => c.type === 'withdraw').map(c => c.amount)))}

## ผลรายวัน (นับเข้าพอร์ต)
วันเทรด ${dayVals.length} วัน | วันกำไร ${dayVals.filter(v => v > 0).length} | วันขาดทุน ${dayVals.filter(v => v < 0).length} | รวม ${round2(sum(dayVals))} USD
${pnl.map(pnlLine).join('\n') || '-'}

## สถิติออเดอร์ช่วงนี้
${trades.length ? tradeStats(trades) : 'ไม่มีออเดอร์'}

## ช่วงก่อนหน้า (${pa} ถึง ${pb}) เพื่อเปรียบเทียบ
รวมรายวัน ${round2(sum(prevPnl.map(p => p.amount)))} USD
${prevTrades.length ? tradeStats(prevTrades) : 'ไม่มีออเดอร์'}

## รายการออเดอร์จริง${detail.length < trades.length ? ` (คัดมา ${detail.length} จาก ${trades.length}: ที่มีบันทึก/Setup และที่ได้-เสียมากที่สุด)` : ''}
${detail.map(tradeLine).join('\n') || '-'}${testSection(tests)}`;
  }

  async function buildImageContent(t) {
    const datas = (await Promise.all(t.imageIds.slice(0, 3).map(getImg))).filter(Boolean);
    if (!datas.length) throw new Error('โหลดรูปของออเดอร์นี้ไม่ได้');
    const imgs = datas.map(d => {
      const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(d);
      return m ? { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } } : null;
    }).filter(Boolean);
    return [...imgs, {
      type: 'text',
      text: `## งาน: ทบทวนออเดอร์จากรูปกราฟ TradingView ที่แนบ (${imgs.length} รูป)
ข้อมูลออเดอร์: ${tradeLine(t)}
ขอโครงคำตอบ: ## เห็นอะไรในกราฟ / ## จุดเข้าสอดคล้องกับ Setup ที่ติดไว้หรือไม่ / ## SL-TP เหมาะสมไหม / ## บทเรียนจากออเดอร์นี้
ถ้ารูปไม่ชัดหรือไม่เห็นจุดเข้า ให้บอกตรงๆ ห้ามเดา`,
    }];
  }

  // ---------- เรียก AI แบบสตรีม แล้วบันทึกรายงาน ----------
  function mdToHtml(md) {
    const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
    let html = '', list = null;
    const closeList = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const raw of String(md).split('\n')) {
      const line = raw.trimEnd();
      let m;
      if ((m = /^#{1,2}\s+(.*)/.exec(line))) { closeList(); html += `<h3>${inline(m[1])}</h3>`; }
      else if ((m = /^#{3,6}\s+(.*)/.exec(line))) { closeList(); html += `<h4>${inline(m[1])}</h4>`; }
      else if ((m = /^\s*[-*•]\s+(.*)/.exec(line))) { if (list !== 'ul') { closeList(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = /^\s*\d+[.)]\s+(.*)/.exec(line))) { if (list !== 'ol') { closeList(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
      else if (!line.trim()) closeList();
      else { closeList(); html += `<p>${inline(line)}</p>`; }
    }
    closeList();
    return html;
  }

  let aiRunning = false;
  let aiCont = null; // ข้อมูลสำหรับปุ่ม "เขียนต่อ" เมื่อคำตอบยาวเกินเพดาน
  const CONT_NOTE = '_(คำตอบยาวเกินกำหนด — กด "▶️ เขียนต่อ" เพื่อให้ AI เขียนส่วนที่เหลือ)_';
  // cont = { rep, content, effort } → เขียนต่อจากรายงานเดิม (บันทึกทับรายงานเดิม รวมค่าใช้จ่าย)
  async function runAi({ kind, title, content, effort, meta }, cont = null) {
    if (aiRunning) return toast('AI กำลังทำงานอยู่ รอสักครู่');
    const cfg = aiCfg();
    if (!cfg.key) { toast('ยังไม่ได้ใส่ API Key — ไปที่ ตั้งค่า → 🤖 AI โค้ช', 4000); goSettings('aiSettings'); return; }
    const prior = cont ? cont.rep.text.replace(CONT_NOTE, '').trimEnd() : '';
    openModal(`
      <h2>🤖 ${esc(title)}</h2>
      <div class="muted small">${esc(AI_MODELS[cfg.model].short)} · ข้อความจะทยอยขึ้น ปิดหน้าต่างได้ รายงานจะถูกบันทึกไว้เมื่อเสร็จ</div>
      <div class="ai-out md" id="aiOut">${prior ? mdToHtml(prior) : ''}<div class="ai-wait">⏳ AI กำลัง${cont ? 'เขียนต่อ' : 'อ่านข้อมูลและวิเคราะห์'}... (ประมาณ 20–90 วินาที)</div></div>
      <div class="muted small" id="aiMeta"></div>
      <div class="actions" id="aiActions"><span class="grow"></span><button class="btn" data-act="close">ปิด</button></div>`);
    aiRunning = true;
    let A = null, text = '', lastDraw = 0, saved = false;
    const full = () => (prior ? `${prior}\n${text}` : text);
    // กันจอมือถือดับระหว่าง AI เขียน (ถ้าเบราว์เซอร์รองรับ) — จอดับแล้วการเชื่อมต่อมักหลุด
    let wake = null;
    try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch { /* ไม่รองรับ/ถูกปฏิเสธ ก็ทำงานต่อได้ */ }
    const draw = (force = false) => {
      const el = $('#aiOut'); if (!el) return;
      const now = Date.now();
      if (!force && now - lastDraw < 150) return;
      lastDraw = now;
      el.innerHTML = mdToHtml(full()) || '<div class="ai-wait">⏳ AI กำลังวิเคราะห์...</div>';
    };
    try {
      const ai = await aiClient(); A = ai.Anthropic;
      const messages = cont
        ? [{ role: 'user', content: cont.content }, { role: 'assistant', content: prior },
          { role: 'user', content: 'เขียนต่อจากจุดที่ค้างไว้ทันที ห้ามเขียนซ้ำส่วนที่เขียนไปแล้ว และสรุปให้จบ' }]
        : [{ role: 'user', content }];
      // max_tokens รวมการคิดของ AI ด้วย จึงตั้งเพดานสูง (จ่ายตามที่ใช้จริง ไม่ใช่ตามเพดาน)
      // ถ้าโมเดลหลักปฏิเสธ (ระบบความปลอดภัย) ให้ Anthropic ส่งต่อโมเดลสำรองอัตโนมัติ
      const stream = ai.client.beta.messages.stream({
        model: ai.model,
        max_tokens: 64000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort },
        system: AI_SYSTEM,
        messages,
      });
      for await (const ev of stream) {
        if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') { text += ev.delta.text; draw(); }
      }
      const msg = await stream.finalMessage();
      if (msg.stop_reason === 'refusal') throw new Error('AI ปฏิเสธการวิเคราะห์ครั้งนี้ ลองใหม่อีกครั้ง');
      text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('') || text;
      const cut = msg.stop_reason === 'max_tokens';
      const cost = aiCost(msg.model, msg.usage || {});
      const u = msg.usage || {};
      const base = cont ? cont.rep : { id: uid(), kind, title, ...meta, inTok: 0, outTok: 0, cost: 0, createdAt: Date.now() };
      const rep = {
        ...base, model: msg.model, text: full() + (cut ? `\n\n${CONT_NOTE}` : ''),
        inTok: base.inTok + (u.input_tokens || 0), outTok: base.outTok + (u.output_tokens || 0),
        cost: round2((base.cost + cost) * 1000) / 1000,
      };
      await store.put('reports', rep);
      saved = true;
      if (S.reportsLoaded) upsert(S.reports, rep);
      aiCont = cut ? { rep, content: cont ? cont.content : content, effort, title } : null;
      const el = $('#aiOut'); if (el) el.innerHTML = mdToHtml(rep.text);
      const m = $('#aiMeta');
      if (m) m.innerHTML = `✓ บันทึกรายงานแล้ว · ${esc(msg.model)} · ครั้งนี้ ~<b>$${cost.toFixed(3)}</b>${cont ? ` · รวมทั้งรายงาน ~$${rep.cost.toFixed(3)}` : ''} (~฿${(rep.cost * (S.settings.rate || 36)).toFixed(2)})`;
      const acts = $('#aiActions');
      if (acts && cut) acts.insertAdjacentHTML('afterbegin', '<button class="btn primary" data-act="ai-cont">▶️ เขียนต่อ</button>');
      if (!el) toast('รายงาน AI เสร็จแล้ว ✓ ดูได้ที่แท็บ 🤖 AI', 4000);
      if (tab === 'ai') drawAiList();
    } catch (err) {
      console.error(err);
      const msg = aiErrMsg(err, A);
      // หลุดกลางทาง (เช่น จอดับ/เน็ตหลุด) แต่ได้ข้อความมาบ้างแล้ว → เก็บส่วนที่ได้ไว้ และให้กด "เขียนต่อ" ได้
      let partial = null;
      if (!saved && text.trim().length > 80) {
        try {
          const base = cont ? cont.rep : { id: uid(), kind, title, ...meta, inTok: 0, outTok: 0, cost: 0, createdAt: Date.now(), model: cfg.model };
          partial = { ...base, text: `${full()}\n\n${CONT_NOTE}` };
          await store.put('reports', partial);
          if (S.reportsLoaded) upsert(S.reports, partial);
          aiCont = { rep: partial, content: cont ? cont.content : content, effort, title };
        } catch (e2) { console.warn('save partial', e2); partial = null; }
      }
      const el = $('#aiOut');
      if (el) {
        el.innerHTML = `${full() ? mdToHtml(full()) : ''}<div class="alert danger">⚠️ ${esc(msg)}${partial ? '<br>เก็บส่วนที่เขียนมาแล้วไว้ให้ กด "▶️ เขียนต่อ" เพื่อให้จบ' : ''}</div>`;
        const acts = $('#aiActions');
        if (acts && partial) acts.insertAdjacentHTML('afterbegin', '<button class="btn primary" data-act="ai-cont">▶️ เขียนต่อ</button>');
      } else toast('AI: ' + msg + (partial ? ' (เก็บส่วนที่ได้ไว้ที่แท็บ AI แล้ว)' : ''), 5000);
      if (partial && tab === 'ai') drawAiList();
    } finally {
      aiRunning = false;
      if (wake) wake.release().catch(() => {});
    }
  }
  function aiContinue() {
    if (!aiCont) return toast('ไม่มีรายงานที่ต้องเขียนต่อ');
    const c = aiCont;
    runAi({ title: c.title, effort: c.effort }, { rep: c.rep, content: c.content, effort: c.effort });
  }

  // =====================================================================
  //  v2.45: 🤖 เช็คแผนกับ AI ก่อนเข้า (ใช้รูปกราฟที่แนบในฟอร์ม + แผน + กฎ Setup/Checklist ของผู้ใช้)
  //  AI ไม่ได้ดูกราฟ TradingView ในแอปเอง (เบราว์เซอร์ไม่อนุญาตให้อ่านหน้าเว็บอื่นที่ฝังไว้) → ผู้ใช้แคปหน้าจอแล้วแนบ
  // =====================================================================
  let planRes = null;  // ผลเช็คของฟอร์มที่เปิดอยู่ (บันทึกติดออเดอร์ตอนกดบันทึก)
  let planPick = [];   // Setup ที่ AI จับคู่ได้ (ปุ่ม "ใช้ Setup นี้")
  let planSide = '';   // ฝั่งที่ใช้ตอนเช็ค
  let planCk = null;   // { pass:[เลขข้อ], fail:[], texts:[ข้อความ ณ ตอนเช็ค] } ผล Checklist จาก AI
  const PLAN_SYSTEM = `คุณคือผู้ช่วยตรวจแผนเทรด "ก่อนเข้า" ของเทรดเดอร์รายย่อยคนหนึ่ง (เทรด XAUUSD เป็นหลัก บัญชี Exness Standard หน่วย USD เวลาไทย)
หน้าที่: ดูรูปกราฟที่เขาแคปมา + แผนที่กรอก แล้วเทียบกับ "กฎของเขาเอง" (คำอธิบาย Setup และ Checklist) ว่าแผนนี้เข้ากับ Setup ไหน ผ่านข้อไหน และมีจุดเสี่ยงอะไรที่มองเห็นได้
- อ้างเฉพาะสิ่งที่เห็นในรูปจริง (โครงสร้าง, BOS/CHoCH, OB, FVG, โซน, Liquidity, ระยะ SL/TP เทียบโครงสร้าง) ถ้ารูปไม่ชัด TF ไม่พอ หรือไม่เห็นจุดเข้า ให้บอกตรงๆ ห้ามเดา
- ไม่ทำนายว่าราคาจะขึ้นหรือลง ไม่สั่งให้ซื้อหรือขาย ไม่ให้คำแนะนำการลงทุน — คำตัดสินคือแผนนี้ "ตรงแผน / ตรงบางส่วน / ไม่ตรงแผน" เมื่อเทียบกับกฎที่เขาเขียนไว้เท่านั้น การตัดสินใจเข้าหรือไม่เป็นของเขา
- ถ้า Setup ไหนไม่มีคำอธิบาย ให้ตีความจากชื่อแบบระมัดระวัง และบอกว่าตีความจากชื่อ
- ตอบภาษาไทย กระชับ (ไม่เกินประมาณ 350 คำ) Markdown ง่าย: ##, -, ** — ห้ามใช้ตาราง
- โครงคำตอบ: ## สรุป (1–2 บรรทัด) / ## Setup ที่ตรง / ## Checklist / ## จุดเสี่ยงที่เห็น / ## ถ้าจะเข้า ควรรอดูอะไรเพิ่ม
- ในหัวข้อ Checklist ให้ไล่ตามเลขข้อที่ให้มา ข้อละบรรทัด ✅ ผ่าน / ❌ ไม่ผ่าน / ⚠️ ไม่แน่ใจหรือดูจากรูปไม่ได้
- บรรทัดสุดท้ายของคำตอบต้องเป็นบรรทัดเดียวตามรูปแบบนี้เป๊ะ (ระบบอ่านอัตโนมัติ ไม่ต้องอธิบาย):
RESULT: {"verdict":"match|partial|no","setups":["ชื่อ Setup ตรงตามรายการของเขา"],"pass":[เลขข้อ Checklist ที่ผ่าน],"fail":[เลขข้อที่ไม่ผ่าน]}
(ข้อที่ไม่แน่ใจ ไม่ต้องใส่ทั้ง pass และ fail · ถ้าไม่มี Checklist ให้ใส่ [] ทั้งสอง)`;

  function planBoxHtml(e) {
    const p = cleanAiPlan(e.aiPlan);
    return `<div class="plan-box" id="planBox">
      <div class="plan-h"><b>🤖 เช็คแผนกับ AI</b> <small class="muted">ใช้รูปกราฟที่แนบด้านบน (แนะนำ TF ใหญ่ + TF เข้า)</small></div>
      ${p ? `<div class="small plan-last">ผลเช็คล่าสุด: <span class="ai-badge ${p.v}">${AIP[p.v]}</span>${p.s.length ? ` · ${esc(p.s.join(', '))}` : ''}${p.at ? ` <span class="muted">· ${fmtTs(p.at)}</span>` : ''}</div>` : ''}
      <div class="ai-out md plan-out hidden" id="planOut"></div>
      <div class="muted small" id="planMeta"></div>
      <div class="inline wrap plan-acts">
        <button type="button" class="btn" data-act="chart-open">📈 ดูกราฟ</button>
        <button type="button" class="btn primary" data-act="plan-check" id="planBtn">🤖 เช็คแผนกับ AI</button>
      </div>
    </div>`;
  }
  // สถิติจริงของแต่ละ Setup (ออเดอร์จริง USD) — ส่งให้ AI เป็นบริบท
  function setupStatText() {
    const real = S.trades.filter(t => inAcc(t) && t.kind === 'real' && isUSD(t) && t.setups.length);
    return groupStats(real, t => t.setups).map(g => {
      const wl = g.w + g.l, ar = g.rs.length ? sum(g.rs) / g.rs.length : null;
      return `  - ${g.k}: ${g.n} ออเดอร์, win ${wl ? Math.round((g.w / wl) * 100) : 0}%, R เฉลี่ย ${ar == null ? '-' : ar.toFixed(2)}, net ${round2(g.pnl)} USD`;
    }).join('\n');
  }
  // ข่าวที่ใกล้เวลาแผน (จากสรุปข่าวสัปดาห์นี้) −30 นาที ถึง +4 ชม.
  function planNewsText(date, time) {
    const base = Date.parse(`${date}T${time || nowTime()}:00+07:00`);
    if (!Number.isFinite(base)) return '';
    return naEvents.filter(e => { const ts = evTs(e); return Number.isFinite(ts) && ts >= base - 30 * 60000 && ts <= base + 4 * 3600000; })
      .sort((a, b) => evTs(a) - evTs(b)).slice(0, 8)
      .map(e => `  - ${e.date} ${e.time} ${e.title || e.titleEn}${e.importance === 'high' ? ' (สำคัญสูง)' : ''}`).join('\n');
  }
  function readPlan(f) {
    const g = n => { const v = f.elements[n].value.trim(); return v === '' || !Number.isFinite(+v) ? null : +v; };
    return {
      date: f.elements.date.value, time: cleanTime(f.elements.time.value), symbol: normSym(f.elements.symbol.value) || 'XAUUSD',
      side: f.elements.side.value === 'sell' ? 'sell' : 'buy', entry: g('entry'), sl: g('sl'), tp: g('tp'), lot: g('lot'),
      setups: sortSetups($$('#setupChips .chip.on', f).map(b => b.dataset.v)), note: String(f.elements.note.value || '').trim(),
    };
  }
  function buildPlanText(p, nImg) {
    const rr = plannedRR(p), risk = p.lot != null ? (() => { const c = calcLot({ symbol: p.symbol, entry: p.entry, sl: p.sl, tp: p.tp, bal: balanceIn(), risk: 1, mode: 'usd' }); return c && !c.err && c.perLot ? round2(c.perLot * p.lot) : null; })() : null;
    const setups = S.settings.setups;
    const ck = ckItems;
    const news = planNewsText(p.date, p.time);
    const stats = setupStatText();
    return `## งาน: เช็คแผนก่อนเข้าออเดอร์ (รูปกราฟที่แนบ ${nImg} รูป — ผู้ใช้แคปจาก TradingView ฟีด STONEXTRADING ใกล้เคียง Exness)
## แผน
- ${p.symbol} ${p.side.toUpperCase()} | วันที่ ${p.date} เวลา ${p.time || 'ไม่ระบุ'} (เวลาไทย) | Session ${SESS_LABEL[sessionOf(p.time)] || '-'}
- จุดเข้า ${p.entry ?? '-'} | SL ${p.sl ?? '-'} | TP ${p.tp ?? '-'} | RR แผน ${rr == null ? '-' : '1:' + rr.toFixed(2)} | Lot ${p.lot ?? '-'}${risk != null ? ` | เสี่ยงประมาณ ${risk} USD` : ''}
- Setup ที่ผู้ใช้เลือกเอง: ${p.setups.length ? p.setups.join(', ') : 'ยังไม่ได้เลือก'}
${p.note ? `- บันทึกของผู้ใช้: "${p.note.replace(/\s+/g, ' ').slice(0, 300)}"\n` : ''}
## รายการ Setup ของผู้ใช้ (ชื่อ — กลุ่ม — คำอธิบาย/กฎ)
${setups.map(s => `- ${s} — ${SG_PLAIN[setupGroupOf(s)]} — ${setupDescOf(s) || '(ไม่มีคำอธิบาย)'}`).join('\n') || '-'}
กลุ่ม ${SG_KEYS.filter(sgSingle).map(g => SG_PLAIN[g]).join(', ') || '-'} ปกติเลือกได้ 1 อัน

## Checklist ก่อนเข้าของผู้ใช้
${ck.length ? ck.map((c, i) => `${i + 1}. ${c.t}${c.auto === 'rr' ? ` (ระบบเช็ค RR ≥ ${c.rr} ให้เอง)` : c.auto === 'limit' ? ' (ระบบเช็คลิมิตให้เอง)' : ''}`).join('\n') : 'ยังไม่ได้ตั้ง'}

## ความเสี่ยงวันนี้
${riskText()}
${(() => { const g = dayGuard(); return g ? `- ${guardMsg(g)}` : ''; })()}

## ข่าวใกล้เวลานี้ (จากปฏิทินข่าวในแอป)
${news || 'ไม่มีข้อมูลข่าวในช่วงนี้ (อาจยังไม่ได้สรุปข่าวสัปดาห์นี้)'}

## สถิติจริงของแต่ละ Setup ในบัญชีผู้ใช้
${stats || 'ยังไม่มีข้อมูล'}`;
  }
  const planShow = txt => txt.replace(/\n?[ \t>*`]*RESULT:[\s\S]*$/, '').replace(/\n?```\s*$/, '').trimEnd();
  function parsePlan(txt) {
    const i = txt.lastIndexOf('RESULT:'); if (i < 0) return null;
    const m = /\{[^\n]*\}/.exec(txt.slice(i)); if (!m) return null;
    try {
      const j = JSON.parse(m[0]);
      if (!AIP[j.verdict]) return null;
      const lower = new Map(S.settings.setups.map(x => [x.toLowerCase(), x]));
      const ss = (Array.isArray(j.setups) ? j.setups : []).map(x => lower.get(String(x).trim().toLowerCase())).filter(Boolean);
      const nums = a => [...new Set((Array.isArray(a) ? a : []).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 30))];
      const fail = nums(j.fail), pass = nums(j.pass).filter(n => !fail.includes(n)); // ขัดกันเอง → ถือว่าไม่ผ่าน
      return { v: j.verdict, s: [...new Set(ss)].slice(0, 6), pass, fail };
    } catch { return null; }
  }
  async function aiPlanCheck(btn) {
    const f = $('#tradeForm'); if (!f) return;
    if (aiRunning) return toast('AI กำลังทำงานอยู่ รอสักครู่');
    const cfg = aiCfg();
    if (!cfg.key) return toast('ยังไม่ได้ใส่ API Key — ตั้งค่า → 🤖 AI โค้ช (บันทึกฟอร์มนี้ก่อนออกไป)', 5000);
    if (formImgs.some(i => i.loading)) return toast('รอโหลดรูปสักครู่');
    const allImgs = formImgs.filter(i => i.data), imgs = allImgs.slice(-3);
    if (!imgs.length) return toast('แนบรูปกราฟก่อน — กด 📈 ดูกราฟ แคปหน้าจอ แล้ว "+ เพิ่มรูป" (แนะนำ 2 รูป: TF ใหญ่ + TF เข้า)', 5000);
    const p = readPlan(f);
    if (p.entry == null || p.sl == null) return toast('ใส่จุดเข้าและ SL ก่อน');
    if ((p.side === 'buy' && p.sl >= p.entry) || (p.side === 'sell' && p.sl <= p.entry)) return toast('SL อยู่ผิดฝั่ง — ตรวจ BUY/SELL และ SL ก่อน');
    const content = [
      ...imgs.map(i => { const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(i.data); return m ? { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } } : null; }).filter(Boolean),
      { type: 'text', text: buildPlanText(p, imgs.length) },
    ];
    const token = formToken, out = $('#planOut'), meta = $('#planMeta');
    const live = () => token === formToken && $('#planOut');
    out.classList.remove('hidden');
    out.innerHTML = `<div class="ai-wait">⏳ AI กำลังดูกราฟ ${imgs.length} รูป${allImgs.length > imgs.length ? ` (${imgs.length} รูปล่าสุดจาก ${allImgs.length})` : ''} และเทียบกับกฎของคุณ... (ประมาณ 10–40 วินาที)</div>`;
    meta.textContent = ''; btn.disabled = true; btn.textContent = '⏳ กำลังเช็ค...';
    aiRunning = true;
    let A = null, text = '', last = 0, wake = null;
    try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch { /* ignore */ }
    try {
      const ai = await aiClient(); A = ai.Anthropic;
      const stream = ai.client.beta.messages.stream({
        model: ai.model, max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        output_config: { effort: 'medium' }, system: PLAN_SYSTEM,
        messages: [{ role: 'user', content }],
      });
      for await (const ev of stream) {
        if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
          text += ev.delta.text;
          const now = Date.now();
          if (live() && now - last > 150) { last = now; $('#planOut').innerHTML = mdToHtml(planShow(text)) || '<div class="ai-wait">⏳ ...</div>'; }
        }
      }
      const msg = await stream.finalMessage();
      if (msg.stop_reason === 'refusal') throw new Error('AI ปฏิเสธการวิเคราะห์ครั้งนี้ ลองใหม่อีกครั้ง');
      text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('') || text;
      const res = parsePlan(text), cost = aiCost(msg.model, msg.usage || {}), u = msg.usage || {};
      const shown = planShow(text);
      const rep = {
        id: uid(), kind: 'plan', title: `เช็คแผน ${p.symbol} ${p.side.toUpperCase()} ${fmtShort(p.date)}${p.time ? ' ' + p.time : ''}${res ? ' · ' + AIP[res.v] : ''}`,
        model: msg.model, text: shown, date: p.date, tradeId: f.dataset.id || '',
        inTok: u.input_tokens || 0, outTok: u.output_tokens || 0, cost: round2(cost * 1000) / 1000, createdAt: Date.now(),
      };
      try { await store.put('reports', rep); if (S.reportsLoaded) upsert(S.reports, rep); } catch (e2) { console.warn('save plan report', e2); }
      if (!live()) { toast(`เช็คแผนเสร็จ${res ? ': ' + AIP[res.v] : ''} — ดูได้ที่แท็บ 🤖 AI`, 5000); return; }
      planRes = res ? { v: res.v, s: res.s, at: Date.now(), rid: rep.id } : null; planSide = p.side;
      planPick = res ? res.s : [];
      planCk = res && ckItems.length ? { pass: res.pass, fail: res.fail, texts: ckItems.map(i => i.t) } : null;
      const need = planSetupTargets(f).map(b => b.dataset.v);
      const ckN = planCkTargets().length;
      const what = [need.length ? `Setup: ${need.join(', ')}` : '', ckN ? `Checklist ${ckN} ข้อ` : ''].filter(Boolean).join(' · ');
      $('#planOut').innerHTML = (res ? `<div class="plan-verdict ${res.v}">${AIP[res.v]}${res.s.length ? ` · <b>${esc(res.s.join(', '))}</b>` : ''}</div>` : '')
        + mdToHtml(shown)
        + (what ? `<button type="button" class="btn small" data-act="plan-apply">🎯 ใช้ผล AI (${esc(what)})</button>` : '');
      $('#planMeta').innerHTML = `✓ ${esc(msg.model)} · ~<b>$${cost.toFixed(3)}</b> (~฿${(cost * (S.settings.rate || 36)).toFixed(2)}) · ${res ? 'ผลนี้จะบันทึกติดออเดอร์เมื่อกด "บันทึก"' : 'อ่านผลสรุปไม่ได้ (ไม่บันทึกติดออเดอร์)'} · AI อาจอ่านกราฟผิด คุณเป็นคนตัดสินใจ`;
    } catch (err) {
      console.error(err);
      const m = aiErrMsg(err, A);
      if (live()) $('#planOut').innerHTML = `${text ? mdToHtml(planShow(text)) : ''}<div class="alert danger">⚠️ ${esc(m)}</div>`;
      else toast('AI: ' + m, 5000);
    } finally {
      aiRunning = false;
      if (wake) wake.release().catch(() => {});
      if (token === formToken && btn.isConnected) { btn.disabled = false; btn.textContent = '🔁 เช็คใหม่'; }
    }
  }
  // ข้อ Checklist ที่ปุ่ม "ใช้ผล AI" จะตั้งค่าให้: [{ i, ok }]
  // ข้าม: ข้อที่ระบบติ๊กอัตโนมัติ (RR/ลิมิต), ข้อที่ผู้ใช้ติ๊กเองในฟอร์มนี้, ข้อที่ AI ไม่แน่ใจ, รายการที่เปลี่ยนไปหลังเช็ค
  function planCkTargets() {
    if (!planCk) return [];
    const out = [];
    ckItems.forEach((it, i) => {
      if (it.auto || it.user || planCk.texts[i] !== it.t) return;
      const n = i + 1, ok = planCk.pass.includes(n) ? true : planCk.fail.includes(n) ? false : null;
      if (ok !== null) out.push({ i, ok });
    });
    return out;
  }
  function planApply() {
    const f = $('#tradeForm'); if (!f) return;
    const sb = planSetupTargets(f), ns = sb.length;
    sb.forEach(b => b.click());
    const tg = planCkTargets();
    if (tg.length) {
      ckEnabled = true;
      const on = $('#ckOn'); if (on) on.checked = true;
      for (const { i, ok } of tg) {
        const it = ckItems[i]; it.ok = ok; it.touched = true;
        const cb = $(`[data-ck="${i}"]`, f); if (cb) cb.checked = ok;
      }
      updateRR();
    }
    const btn = $('[data-act="plan-apply"]', f); if (btn) btn.remove();
    const pass = tg.filter(x => x.ok).length;
    if (!ns && !tg.length) return toast('ไม่มีอะไรต้องเปลี่ยน — Setup/Checklist ตรงกับผล AI หรือคุณแก้เองไปแล้ว');
    toast([ns ? `เลือก Setup ${ns} อัน` : '', tg.length ? `Checklist ติ๊ก ${pass} · ไม่ผ่าน ${tg.length - pass}` : ''].filter(Boolean).join(' · ') + ' — ตรวจอีกครั้งก่อนบันทึก', 4000);
  }
  // ปุ่ม Setup ที่จะกดเลือกตามผล AI (ยังไม่ได้เลือก) — กลุ่ม "เลือก 1" ที่มีของเลือกไว้แล้ว ไม่เปลี่ยนให้ (ผู้ใช้เลือกเอง)
  function planSetupTargets(f) {
    const out = [], usedSingle = new Set();
    for (const v of planPick) {
      const b = $$('#setupChips .chip', f).find(x => x.dataset.v === v);
      if (!b || b.classList.contains('on')) continue;
      const g = b.dataset.g;
      if (g && sgSingle(g)) {
        if (usedSingle.has(g) || $$('#setupChips .chip.on', f).some(x => x.dataset.g === g)) continue;
        usedSingle.add(g);
      }
      out.push(b);
    }
    return out;
  }

  function aiDay(d) {
    if (!tradesOn(d).length && !pnlIn(d, d).length && !(P.aiTest && tradesOn(d, 'test').length)) return toast('วันนี้ยังไม่มีข้อมูลให้วิเคราะห์');
    runAi({ kind: 'day', title: `สรุปวัน ${fmtDate(d)}`, content: buildDayPrompt(d), effort: 'medium', meta: { date: d } });
  }
  function aiRange(a, b) {
    if (!DATE_RE.test(a) || !DATE_RE.test(b) || a > b) return toast('ช่วงวันที่ไม่ถูกต้อง');
    if (!tradesIn(a, b).length && !pnlIn(a, b).length && !(P.aiTest && tradesIn(a, b, 'test').length)) return toast('ช่วงนี้ยังไม่มีข้อมูลให้วิเคราะห์');
    runAi({ kind: 'range', title: `รีวิว ${fmtShort(a)} – ${fmtShort(b)}`, content: buildRangePrompt(a, b), effort: 'high', meta: { from: a, to: b } });
  }
  async function aiImage(id) {
    const t = S.trades.find(x => x.id === id);
    if (!t || !t.imageIds.length) return toast('ออเดอร์นี้ยังไม่มีรูป (บันทึกรูปก่อน)');
    try {
      const content = await buildImageContent(t);
      runAi({ kind: 'image', title: `ทบทวนออเดอร์ ${t.symbol} ${t.side.toUpperCase()} ${fmtShort(t.date)}`, content, effort: 'medium', meta: { tradeId: t.id, date: t.date } });
    } catch (err) { toast(errMsg(err)); }
  }

  function openAiRange() {
    const t = today();
    openModal(`
      <h2>📊 รีวิวช่วงเวลาด้วย AI</h2>
      <div class="chips quick">${[[7, '7 วัน'], [14, '14 วัน'], [30, '30 วัน'], [90, '90 วัน']].map(([n, l]) => `<button type="button" class="chip" data-act="ai-preset" data-n="${n}">${l}</button>`).join('')}</div>
      <form id="aiRangeForm" novalidate>
        <div class="row2">
          <label>ตั้งแต่<input type="date" name="from" value="${addDays(t, -6)}"></label>
          <label>ถึง<input type="date" name="to" value="${t}"></label>
        </div>
        <div class="rr-info" id="aiRangeInfo"></div>
        <div class="actions"><span class="grow"></span>
          <button type="button" class="btn" data-act="close">ยกเลิก</button>
          <button type="button" class="btn primary" data-act="ai-range-go">🤖 เริ่มวิเคราะห์</button></div>
      </form>`);
    drawAiRangeInfo();
  }
  function drawAiRangeInfo() {
    const f = $('#aiRangeForm'), el = $('#aiRangeInfo'); if (!f || !el) return;
    const a = f.elements.from.value, b = f.elements.to.value;
    if (!DATE_RE.test(a) || !DATE_RE.test(b) || a > b) { el.innerHTML = '<span class="neg">ช่วงวันที่ไม่ถูกต้อง</span>'; return; }
    const n = tradesIn(a, b).length, nt = tradesIn(a, b, 'test').length, d = new Set(pnlIn(a, b).map(p => p.date)).size;
    const model = aiCfg().model, est = model === 'claude-opus-5-5' ? [0.15, 0.4] : [0.08, 0.2];
    el.innerHTML = `ข้อมูลในช่วงนี้: <b>${n}</b> ออเดอร์จริง · <b>${d}</b> วันเทรด
      ${nt ? `· 🧪 ทดสอบ ${nt} ออเดอร์ ${P.aiTest ? '<b>(รวมในการวิเคราะห์ แยกหัวข้อ)</b>' : '(ไม่รวม — เปิดได้ที่หน้า AI)'}` : ''}
      <br><span class="muted">ค่าใช้จ่ายโดยประมาณ $${est[0]}–$${est[1]} (${AI_MODELS[model].short}) · ระบบจะเปรียบเทียบกับช่วงก่อนหน้าที่ยาวเท่ากันให้ด้วย</span>`;
  }

  async function ensureReports() {
    if (S.reportsLoaded) return;
    S.reports = (await store.list('reports')).filter(r => r && isId(r.id) && typeof r.text === 'string');
    S.reportsLoaded = true;
  }
  // ---------- แท็บ 🤖 AI ----------
  function renderAi() {
    const cfg = aiCfg();
    $('#view').innerHTML = `
      <section class="card ai-card">
        <div class="card-h"><h3>🤖 AI โค้ช</h3><small class="muted">${cfg.key ? esc(AI_MODELS[cfg.model].short) : 'ยังไม่ได้ใส่ API Key'}</small></div>
        ${cfg.key ? '' : '<div class="alert warn small">ยังไม่ได้ใส่ Claude API Key — <a href="#" data-act="go-set" data-k="aiSettings">ไปที่ตั้งค่า</a> (เก็บไว้ในเครื่องนี้เท่านั้น)</div>'}
        <div class="ai-btns two">
          <button class="btn primary" data-act="ai-day" data-date="${today()}">📝 สรุปวันนี้</button>
          <button class="btn" data-act="ai-range-open">📊 รีวิวช่วงเวลา</button>
        </div>
        <label class="check ai-test"><input type="checkbox" id="aiTest" ${P.aiTest ? 'checked' : ''}> รวมออเดอร์ 🧪 ทดสอบด้วย (แยกหัวข้อ ให้ AI เทียบแผนกับที่เทรดจริง)</label>
        <p class="muted small">ปกติ AI วิเคราะห์เฉพาะออเดอร์ ✅ จริง · สรุปวันอื่นได้โดยกดวันในปฏิทิน</p>
      </section>
      <section class="card">
        <div class="card-h"><h3>🖼️ ให้ AI ดูรูปออเดอร์</h3><button class="btn small" data-act="ai-gallery">ดูทั้งหมด ›</button></div>
        ${aiImgPicker()}
      </section>
      <section class="card">
        <div class="card-h"><h3>📚 รายงานที่เคยทำ</h3><small class="muted" id="aiCostSum"></small></div>
        <div id="aiList"><div class="muted small">กำลังโหลด...</div></div>
      </section>`;
    loadThumbs($('#view'));
    S.reportsLoaded = false; // โหลดใหม่ทุกครั้งที่เปิดแท็บ AI → เห็นรายงานที่ทำจากอีกเครื่องด้วย
    ensureReports().then(drawAiList, err => { const el = $('#aiList'); if (el) el.innerHTML = `<div class="alert danger small">โหลดรายงานไม่สำเร็จ: ${esc(errMsg(err))}</div>`; });
  }
  // ออเดอร์ล่าสุดที่มีรูป 6 รายการ — แตะเพื่อให้ AI ดูรูปได้ทันที
  function aiImgPicker() {
    const list = S.trades.filter(t => inAcc(t) && t.imageIds.length).sort(byDateDesc).slice(0, 6);
    if (!list.length) return '<p class="muted small">ยังไม่มีออเดอร์ที่แนบรูป — แท็บ 🎯 ออเดอร์ → เปิดออเดอร์ → "+ เพิ่มรูป" แล้วกดบันทึก</p>';
    return `<div class="gallery">${list.map(t => {
      const net = tradeNet(t);
      return `<button class="g-tile" data-act="ai-img" data-id="${esc(t.id)}">
        <div class="tthumb" data-img="${esc(t.imageIds[0])}"></div>
        <div class="g-cap"><b>${esc(t.symbol)}</b> <span class="side ${t.side}">${t.side.toUpperCase()}</span>
          ${t.kind === 'test' ? '<span class="kind-test">🧪</span>' : ''}
          ${net != null ? `<b class="${cls(net)}">${fmtMoney(net, t.currency, true)}</b>` : ''}<br><small>${fmtShort(t.date)}${t.time ? ' ' + t.time : ''} · แตะเพื่อวิเคราะห์</small></div>
      </button>`;
    }).join('')}</div>`;
  }
  function drawAiList() {
    const el = $('#aiList'); if (!el || !S.reportsLoaded) return;
    const all = S.reports.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const list = all.filter(r => r.kind !== 'news'); // ข่าวรายสัปดาห์แสดงที่แท็บ 📅 ข่าว
    const icon = { day: '📝', range: '📊', image: '🖼️', plan: '🎯' };
    const mk = today().slice(0, 7);
    // ค่าใช้จ่ายรวมทุกการใช้ AI (รวมสรุปข่าวในแท็บข่าวด้วย)
    const monthCost = sum(all.filter(r => dstr(new Date(r.updatedAt || r.createdAt || 0)).startsWith(mk)).map(r => +r.cost || 0));
    const s = $('#aiCostSum'); if (s) s.textContent = `ค่า AI เดือนนี้ ~$${monthCost.toFixed(2)} · ทั้งหมด ~$${sum(all.map(r => +r.cost || 0)).toFixed(2)}`;
    const pg = paginate(list, 'ai');
    el.innerHTML = list.length ? pagerHtml(pg, 'ai') + `<div class="menu-list">${pg.items.map(r => `
      <button class="menu-btn" data-act="ai-view" data-id="${esc(r.id)}"><span>${icon[r.kind] || '🤖'}</span>
        <div><b>${esc(r.title || '')}</b><small>${fmtTs(r.createdAt)} · ${esc((AI_MODELS[r.model] || {}).short || r.model || '')} · $${(+r.cost || 0).toFixed(3)}${r.text.includes(CONT_NOTE) ? ' · ยังเขียนไม่จบ' : ''}</small></div></button>`).join('')}</div>` + pagerHtml(pg, 'ai')
      : '<div class="empty">ยังไม่มีรายงาน — กด "สรุปวันนี้" หรือ "รีวิวช่วงเวลา" ด้านบน</div>';
  }
  function openReports() { closeModal(); tab = 'ai'; render(); window.scrollTo(0, 0); }
  function viewReport(id) {
    const r = (S.reports || []).find(x => x.id === id); if (!r) return;
    openModal(`
      <h2>🤖 ${esc(r.title || 'รายงาน')}</h2>
      <div class="muted small">${fmtTs(r.createdAt)} · ${esc(r.model || '')} · $${(+r.cost || 0).toFixed(3)}</div>
      <div class="ai-out md">${mdToHtml(r.text)}</div>
      <div class="actions">
        <button class="btn danger" data-act="ai-del" data-id="${esc(r.id)}">ลบ</button><span class="grow"></span>
        <button class="btn" data-act="close">ปิด</button></div>`);
  }
  async function deleteReport(id, btn) {
    if (!(await confirmBox('ลบรายงานนี้?', 'ลบ'))) return;
    const ok = await runBusy(btn, 'กำลังลบ...', async () => {
      await store.remove('reports', id);
      S.reports = (S.reports || []).filter(r => r.id !== id);
    });
    if (ok) { toast('ลบแล้ว'); closeModal(); if (tab === 'ai') drawAiList(); }
  }

  async function aiTest(btn) {
    const key = $('#aiKey').value.trim();
    if (key) saveAiCfg({ ...aiCfg(), key });
    let A = null;
    await runBusy(btn, 'กำลังทดสอบ...', async () => {
      try {
        const ai = await aiClient(); A = ai.Anthropic;
        await ai.client.models.retrieve(ai.model); // ไม่เสียค่าใช้จ่าย
        toast(`เชื่อมต่อสำเร็จ ✓ พร้อมใช้ ${AI_MODELS[ai.model].short}`, 4000);
      } catch (err) { throw new Error(aiErrMsg(err, A)); }
    });
    render();
  }

  // =====================================================================
  //  📅 ข่าว / ปฏิทินเศรษฐกิจทองคำ
  //  ① ปฏิทินสด (TradingView widget ฟรี)  ② คู่มือข่าวภาษาไทย (ในแอป)  ③ AI สรุปข่าวรายสัปดาห์ (ค้นเว็บ)
  //  + เชื่อมกับออเดอร์ของผู้ใช้ช่วง ±1 ชม. รอบเวลาข่าว
  // =====================================================================
  // คู่มือ: "ดีกว่าคาด" ของข่าวว่างงาน/ขอสวัสดิการ คือ "ตัวเลขต่ำกว่าคาด" (เศรษฐกิจดี)
  const NEWS_GUIDE = [
    { k: 'nfp', name: 'Non-Farm Payrolls (NFP)', th: 'ตัวเลขจ้างงานนอกภาคเกษตร', when: 'ศุกร์แรกของเดือน 20:30 (ช่วง DST 19:30)', lv: 3,
      what: 'ตัวเลขจ้างงานทางการของสหรัฐฯ ข่าวที่แรงที่สุดของเดือน ทองมักสวิงหลายสิบดอลลาร์ในไม่กี่นาที',
      up: 'จ้างงานน้อยกว่าคาด → เศรษฐกิจชะลอ เฟดมีโอกาสลดดอกเบี้ย ดอลลาร์อ่อน', down: 'จ้างงานมากกว่าคาด → ดอลลาร์แข็ง ดอกเบี้ยลดยากขึ้น' },
    { k: 'unemp', name: 'Unemployment Rate', th: 'อัตราว่างงาน', when: 'พร้อม NFP', lv: 3,
      what: 'ประกาศพร้อม NFP ตลาดดูคู่กัน', up: 'ว่างงานสูงกว่าคาด → เศรษฐกิจอ่อน', down: 'ว่างงานต่ำกว่าคาด → ตลาดแรงงานแข็ง' },
    { k: 'ahe', name: 'Average Hourly Earnings', th: 'ค่าจ้างเฉลี่ยรายชั่วโมง', when: 'พร้อม NFP', lv: 2,
      what: 'ค่าจ้างสูง = แรงกดดันเงินเฟ้อ', up: 'ค่าจ้างโตน้อยกว่าคาด → เงินเฟ้อชะลอ', down: 'ค่าจ้างโตมากกว่าคาด → เฟดต้องคุมเข้มนานขึ้น' },
    { k: 'adp', name: 'ADP Non-Farm Employment', th: 'จ้างงานภาคเอกชน ADP', when: 'พุธก่อน NFP 20:15 (DST 19:15)', lv: 2,
      what: 'ตัวเลขจากบริษัทเอกชน ออกก่อน NFP 2 วัน ตลาดใช้เดาทาง NFP แรงกระทบน้อยกว่า NFP', up: 'จ้างงานน้อยกว่าคาด', down: 'จ้างงานมากกว่าคาด' },
    { k: 'cpi', name: 'CPI / Core CPI', th: 'ดัชนีราคาผู้บริโภค (เงินเฟ้อ)', when: 'กลางเดือน 20:30 (DST 19:30)', lv: 3,
      what: 'เงินเฟ้อหลักที่เฟดดู Core CPI (ไม่รวมอาหาร/พลังงาน) สำคัญที่สุด', up: 'เงินเฟ้อต่ำกว่าคาด → ลุ้นลดดอกเบี้ย', down: 'เงินเฟ้อสูงกว่าคาด → ดอกเบี้ยสูงนานขึ้น ดอลลาร์แข็ง' },
    { k: 'ppi', name: 'PPI', th: 'ดัชนีราคาผู้ผลิต', when: 'ใกล้วัน CPI 20:30', lv: 2,
      what: 'เงินเฟ้อฝั่งต้นทุนผู้ผลิต มักส่งต่อไป CPI', up: 'ต่ำกว่าคาด', down: 'สูงกว่าคาด' },
    { k: 'pce', name: 'PCE / Core PCE', th: 'ดัชนีราคาการใช้จ่ายส่วนบุคคล', when: 'ปลายเดือน 20:30 (DST 19:30)', lv: 3,
      what: 'มาตรวัดเงินเฟ้อที่เฟดใช้เป็นเป้าหมายจริง (2%)', up: 'ต่ำกว่าคาด → ลุ้นลดดอกเบี้ย', down: 'สูงกว่าคาด → เฟดคุมเข้ม' },
    { k: 'fomc', name: 'FOMC Rate Decision', th: 'ประชุมเฟด / ตัดสินดอกเบี้ย', when: '8 ครั้ง/ปี ประกาศ 02:00 (DST 01:00) แถลงข่าวตามหลัง 30 นาที', lv: 3,
      what: 'ข่าวใหญ่ที่สุด ดูทั้งการตัดสินดอกเบี้ย Dot Plot และน้ำเสียงประธานเฟดตอนแถลง', up: 'ลดดอกเบี้ย/ส่งสัญญาณผ่อนคลาย (Dovish)', down: 'คงดอกเบี้ยสูง/ส่งสัญญาณเข้มงวด (Hawkish)' },
    { k: 'minutes', name: 'FOMC Minutes / Fed Speeches', th: 'รายงานการประชุมเฟด / สุนทรพจน์', when: 'ไม่แน่นอน', lv: 2,
      what: 'ตลาดหาสัญญาณทิศทางดอกเบี้ยจากถ้อยคำ', up: 'โทนผ่อนคลาย (Dovish)', down: 'โทนเข้มงวด (Hawkish)' },
    { k: 'gdp', name: 'GDP (Advance)', th: 'ผลิตภัณฑ์มวลรวม (GDP)', when: 'รายไตรมาส 20:30', lv: 2,
      what: 'การเติบโตทางเศรษฐกิจ', up: 'โตน้อยกว่าคาด → เศรษฐกิจชะลอ', down: 'โตมากกว่าคาด → ดอลลาร์แข็ง' },
    { k: 'claims', name: 'Initial Jobless Claims', th: 'ผู้ขอสวัสดิการว่างงานรายสัปดาห์', when: 'ทุกพฤหัส 20:30 (DST 19:30)', lv: 1,
      what: 'ตัวเลขรายสัปดาห์ แรงกระทบปานกลาง ยกเว้นต่างจากคาดมาก', up: 'คนขอสวัสดิการมากกว่าคาด', down: 'คนขอสวัสดิการน้อยกว่าคาด' },
    { k: 'ism', name: 'ISM Manufacturing / Services PMI', th: 'ดัชนีภาคการผลิต/บริการ ISM', when: 'ต้นเดือน 22:00 (DST 21:00)', lv: 2,
      what: 'สูงกว่า 50 = ขยายตัว ต่ำกว่า 50 = หดตัว ดูส่วน Prices Paid เป็นสัญญาณเงินเฟ้อด้วย', up: 'ต่ำกว่าคาด', down: 'สูงกว่าคาด' },
    { k: 'retail', name: 'Retail Sales', th: 'ยอดค้าปลีก', when: 'กลางเดือน 20:30', lv: 2,
      what: 'การบริโภคคือเครื่องยนต์หลักของเศรษฐกิจสหรัฐฯ', up: 'ต่ำกว่าคาด', down: 'สูงกว่าคาด' },
    { k: 'jolts', name: 'JOLTS Job Openings', th: 'ตำแหน่งงานว่าง JOLTS', when: 'ต้นเดือน 22:00 (DST 21:00)', lv: 1,
      what: 'ความต้องการแรงงาน', up: 'ตำแหน่งงานว่างน้อยกว่าคาด', down: 'ตำแหน่งงานว่างมากกว่าคาด' },
    { k: 'uom', name: 'UoM Consumer Sentiment', th: 'ความเชื่อมั่นผู้บริโภค (มิชิแกน)', when: 'ศุกร์ 22:00 (DST 21:00)', lv: 1,
      what: 'ดูส่วนคาดการณ์เงินเฟ้อของผู้บริโภคด้วย', up: 'ต่ำกว่าคาด / คาดการณ์เงินเฟ้อลดลง', down: 'สูงกว่าคาด / คาดการณ์เงินเฟ้อเพิ่ม' },
  ];
  const lvTxt = n => '🔥'.repeat(n);

  let newsView = 'ai';          // 'ai' | 'table' | 'guide'
  let newsWeek = '';            // วันจันทร์ของสัปดาห์ที่ดู (YYYY-MM-DD)
  let newsDay = '';             // วันที่เลือก ('' = ทั้งสัปดาห์)
  let newsAuto = null;          // สัปดาห์/วันที่ระบบเลือกให้อัตโนมัติล่าสุด (เปิดแอปค้างข้ามวัน → เลื่อนตาม)
  const mondayOf = d => { const [y, m, dd] = d.split('-').map(Number); const x = new Date(y, m - 1, dd); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return dstr(x); };
  // เลือกวันเริ่มต้นของสัปดาห์: ถ้าเป็นสัปดาห์นี้และวันนี้เป็นวันทำการ → วันนี้ ไม่งั้น → ทั้งสัปดาห์
  const newsDefaultDay = mon => { const t = today(); return mondayOf(t) === mon && t <= addDays(mon, 4) ? t : ''; };
  const wdOf = d => TH_WD[new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getDay()].replace('.', '');
  const newsId = mon => `news-${mon}`;
  function newsAutoSet() { newsWeek = mondayOf(today()); newsDay = newsDefaultDay(newsWeek); newsAuto = { mon: newsWeek, day: newsDay }; }
  const DIRS = { up: ['ทองขึ้น ▲', 'pos'], down: ['ทองลง ▼', 'neg'], flat: ['ทรงตัว', ''] };

  // ทำความสะอาดข้อมูลข่าวจาก AI (กันรูปแบบเพี้ยน/โค้ดแปลกปลอม)
  function cleanNews(j) {
    const s = (v, n = 300) => (v == null ? '' : String(v).slice(0, n));
    const dir = v => (['up', 'down', 'flat'].includes(v) ? v : '');
    const num = v => (Number.isFinite(+v) && v !== null && v !== '' ? +v : null);
    const evs = (Array.isArray(j && j.events) ? j.events : []).slice(0, 40).map(e => {
      if (!e) return null;
      // AI อาจเขียนวันเวลาเพี้ยนเล็กน้อย เช่น "2026-12-04T20:30" หรือ "8:30" → ปรับให้เป็นรูปแบบมาตรฐาน
      const date = String(e.date || '').slice(0, 10);
      if (!DATE_RE.test(date)) return null;
      const tm = String(e.time || '').match(/(\d{1,2}):(\d{2})/);
      const time = tm ? cleanTime(`${tm[1].padStart(2, '0')}:${tm[2]}`) : '';
      const r = e.result && typeof e.result === 'object' ? e.result : null;
      const g = r && r.gold1h && typeof r.gold1h === 'object' ? r.gold1h : null;
      return {
        date, time, title: s(e.title, 160), titleEn: s(e.titleEn, 160),
        importance: e.importance === 'high' ? 'high' : 'medium',
        forecast: s(e.forecast, 60), previous: s(e.previous, 80), actual: s(e.actual, 60),
        impact: s(e.impact, 500),
        ifHigher: { dir: dir(e.ifHigher && e.ifHigher.dir), text: s(e.ifHigher && e.ifHigher.text, 300) },
        ifLower: { dir: dir(e.ifLower && e.ifLower.dir), text: s(e.ifLower && e.ifLower.text, 300) },
        result: r ? { dir: dir(r.dir), text: s(r.text, 600), gold1h: g ? { from: num(g.from), to: num(g.to) } : null } : null,
        sources: (Array.isArray(e.sources) ? e.sources : []).map(safeUrl).filter(Boolean).slice(0, 4),
      };
    }).filter(Boolean).sort((a, b) => (a.date + (a.time || '99:99')).localeCompare(b.date + (b.time || '99:99')));
    // สรุปรายวัน { 'YYYY-MM-DD': ข้อความ }
    const days = {};
    if (j && j.days && typeof j.days === 'object') Object.keys(j.days).filter(k => DATE_RE.test(k)).slice(0, 7).forEach(k => { const v = s(j.days[k], 800); if (v) days[k] = v; });
    return { summary: s(j && j.summary, 800), events: evs, days };
  }
  // ตัวเลขแรกในข้อความ เช่น "7.739M" → 7.739, "-0.2%" → -0.2
  const firstNum = v => {
    const m = String(v || '').replace(/,/g, '').match(/(-?\d+(?:\.\d+)?)\s*([KMBT])?/i);
    return m ? +m[1] * ({ K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[(m[2] || '').toUpperCase()] || 1) : null;
  };
  // ทิศทางทองจากผลจริง: ใช้ผลที่ AI สรุปก่อน ไม่งั้นเทียบผลจริงกับคาดการณ์ตามกรณี สูง/ต่ำกว่าคาด
  function newsGoldDir(ev) {
    if (ev.result && ev.result.dir) return ev.result.dir;
    const a = firstNum(ev.actual), f = firstNum(ev.forecast);
    if (!ev.actual || a == null || f == null) return '';
    return a > f ? ev.ifHigher.dir : a < f ? ev.ifLower.dir : 'flat';
  }
  const newsReport = mon => (S.reports || []).find(r => r.id === newsId(mon));
  // ข่าวที่ถึงเวลาประกาศแล้ว (เวลาไทย)
  const newsPast = evs => evs.filter(e => e.time && Date.parse(`${e.date}T${e.time}:00+07:00`) <= Date.now());
  // ข่าวที่เป็นตัวเลข (มีคาดการณ์) จึงจะมี "ผลจริง" — สุนทรพจน์/รายงานการประชุมไม่มี
  const hasNumber = e => !!e.forecast && e.forecast !== '-';
  // อัปเดตใหม่แล้ว AI หาผลจริงไม่เจอ → เก็บผลจริงที่เคยได้ไว้ (ข่าววันเวลาเดียวกัน ชื่อเดียวกัน)
  function keepActuals(evs, oldEvs) {
    const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9\u0e00-\u0e7f]+/g, '');
    return evs.map(e => {
      if (e.actual) return e;
      const same = oldEvs.filter(o => o.actual && o.date === e.date && o.time === e.time);
      const alone = same.length === 1 && evs.filter(x => x.date === e.date && x.time === e.time).length === 1;
      const m = same.find(o => (norm(o.titleEn) && norm(o.titleEn) === norm(e.titleEn)) || (norm(o.title) && norm(o.title) === norm(e.title))) || (alone ? same[0] : null);
      return m ? { ...e, actual: m.actual, result: e.result || m.result } : e;
    });
  }
  function newsData(mon) {
    const r = newsReport(mon); if (!r) return null;
    try { return cleanNews(JSON.parse(r.text)); } catch { return null; }
  }
  // ออเดอร์ของผู้ใช้ช่วง ±60 นาทีรอบเวลาข่าว (เวลาไทย)
  // เทียบเป็นเวลาจริง (ข้ามเที่ยงคืนได้ เช่น ข่าวเฟด 01:00 กับออเดอร์ 23:30 ของเมื่อวาน)
  const thTs = (d, t) => Date.parse(`${d}T${t}:00+07:00`);
  function tradesNearNews(ev, realOnly = false) {
    if (!ev.time) return [];
    const em = thTs(ev.date, ev.time), d0 = addDays(ev.date, -1), d1 = addDays(ev.date, 1);
    return S.trades.filter(t => inAcc(t) && isUSD(t) && t.time && t.date >= d0 && t.date <= d1 && Math.abs(thTs(t.date, t.time) - em) <= 3600000 && (!realOnly || t.kind === 'real'))
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }

  function renderNews(reload = true) {
    // ยังไม่เคยเลือก หรือยังอยู่ที่ค่าอัตโนมัติเดิมแต่ข้ามวัน/สัปดาห์แล้ว → เลือกวันนี้ใหม่ (ถ้าผู้ใช้เลือกเองไว้ จะไม่ยุ่ง)
    if (!newsWeek || (newsAuto && newsWeek === newsAuto.mon && newsDay === newsAuto.day && (newsAuto.mon !== mondayOf(today()) || newsAuto.day !== newsDefaultDay(newsAuto.mon)))) newsAutoSet();
    if (!['ai', 'table', 'guide'].includes(newsView)) newsView = 'ai';
    $('#view').innerHTML = `
      <div class="seg wide news-tabs">
        <button data-act="news-view" data-v="ai" class="${newsView === 'ai' ? 'active' : ''}">🤖 สรุปข่าว</button>
        <button data-act="news-view" data-v="table" class="${newsView === 'table' ? 'active' : ''}">📋 ตารางรายวัน</button>
        <button data-act="news-view" data-v="guide" class="${newsView === 'guide' ? 'active' : ''}">📘 คู่มือข่าว</button>
      </div>
      ${naBarHtml()}
      <div id="newsBody"></div>`;
    if (newsView === 'guide') return renderNewsGuide();
    if (!reload && S.reportsLoaded) return renderNewsBody();
    $('#newsBody').innerHTML = '<div class="muted small">กำลังโหลด...</div>';
    S.reportsLoaded = false;
    ensureReports().then(renderNewsBody, err => { const b = $('#newsBody'); if (b) b.innerHTML = `<div class="alert danger small">โหลดข้อมูลข่าวไม่สำเร็จ: ${esc(errMsg(err))}</div>`; });
  }
  const renderNewsBody = () => (newsView === 'table' ? renderNewsTable() : newsView === 'guide' ? renderNewsGuide() : renderNewsAi());
  function newsSetWeek(mon) { newsWeek = mon; newsDay = newsDefaultDay(mon); renderNewsBody(); }

  // หัว: เลื่อนสัปดาห์ + แถบเลือกวัน
  function newsHead(d) {
    const sun = addDays(newsWeek, 6), isThis = newsWeek === mondayOf(today());
    const cnt = {}; (d ? d.events : []).forEach(e => (cnt[e.date] = (cnt[e.date] || 0) + 1));
    const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(newsWeek, i)).filter((x, i) => i < 5 || cnt[x]); // เสาร์-อาทิตย์แสดงเฉพาะถ้ามีข่าว
    return `<div class="month-nav">
        <button class="icon-btn" data-act="news-prev" aria-label="สัปดาห์ก่อน">‹</button>
        <b>${fmtShort(newsWeek)} – ${fmtShort(sun)}${isThis ? ' (สัปดาห์นี้)' : ''}</b>
        <button class="icon-btn" data-act="news-next" aria-label="สัปดาห์ถัดไป">›</button>
      </div>
      <div class="chips day-chips">
        <button class="chip ${newsDay ? '' : 'on'}" data-act="news-day" data-d="">ทั้งสัปดาห์</button>
        ${days.map(x => `<button class="chip ${newsDay === x ? 'on' : ''} ${x === today() ? 'is-today' : ''}" data-act="news-day" data-d="${x}">${wdOf(x)} ${+x.slice(8)}${cnt[x] ? `<small>${cnt[x]}</small>` : ''}</button>`).join('')}
      </div>`;
  }
  const newsDayLabel = d => (d === today() ? 'วันนี้' : `${wdOf(d)} ${fmtShort(d)}`);

  // ---------- 📋 ตารางรายวัน ----------
  function renderNewsTable() {
    const b = $('#newsBody'); if (!b) return;
    const rep = newsReport(newsWeek), d = newsData(newsWeek);
    const evs = (d ? d.events : []).filter(e => !newsDay || e.date === newsDay);
    const byDay = {}; evs.forEach(e => (byDay[e.date] = byDay[e.date] || []).push(e));
    const row = e => {
      const dir = newsGoldDir(e), near = tradesNearNews(e).length;
      return `<tr data-act="news-goto" data-d="${e.date}" data-t="${e.time}">
        <td class="nt-time">${e.time || '--:--'}</td>
        <td class="nt-title">${e.importance === 'high' ? '🔥 ' : ''}${esc(e.title || e.titleEn)}${near ? ' <span title="มีออเดอร์ของคุณช่วงข่าว">🎯</span>' : ''}</td>
        <td>${esc(e.previous || '-')}</td><td>${esc(e.forecast || '-')}</td>
        <td class="nt-act">${e.actual ? `<b class="${dir && DIRS[dir] ? DIRS[dir][1] : ''}">${esc(e.actual)}</b>${dir === 'up' ? '<small class="pos">ทอง▲</small>' : dir === 'down' ? '<small class="neg">ทอง▼</small>' : ''}` : (hasNumber(e) || !newsPast([e]).length ? '<span class="muted">รอผล</span>' : '<span class="muted">—</span>')}</td>
      </tr>`;
    };
    b.innerHTML = `${newsHead(d)}
      ${evs.length ? `<div class="card news-tbl-card"><table class="tbl news-tbl">
        <thead><tr><th>เวลา</th><th>ข่าว</th><th>ครั้งก่อน</th><th>คาดการณ์</th><th>ผลจริง</th></tr></thead>
        <tbody>${Object.keys(byDay).sort().map(day => `${newsDay ? '' : `<tr class="nt-day"><td colspan="5">${fmtDate(day)}</td></tr>`}${byDay[day].map(row).join('')}`).join('')}</tbody>
      </table><div class="muted small">เวลาไทย · ผลจริงสีเขียว = ทองมีแนวโน้มขึ้น สีแดง = ลง · 🎯 = มีออเดอร์ของคุณช่วงข่าว · กดแถวเพื่อดูรายละเอียด</div></div>`
        : `<div class="empty">${rep ? (newsDay ? `ไม่มีข่าวสำคัญใน${newsDayLabel(newsDay)} (จากข้อมูลที่สรุปไว้)` : 'อ่านข้อมูลข่าวไม่ได้ ลองอัปเดตใหม่') : 'ยังไม่มีข้อมูลข่าวของสัปดาห์นี้'}</div>`}
      <div class="news-actions row">${newsAiButtons(rep)}</div>
      <p class="muted small">ข้อมูลในตารางมาจาก AI สรุป — ผลจริงไม่อัปเดตเอง กดอัปเดตหลังข่าวออก</p>
      <details class="card tv-details" id="tvDetails"><summary><b>📡 ดูแบบเต็มจาก TradingView</b> <span class="muted small">(สด · ต้องต่อเน็ต)</span></summary><div id="tvCal" class="tv-cal"></div></details>`;
    const det = $('#tvDetails');
    det.addEventListener('toggle', () => { if (det.open && !$('#tvCal').childElementCount) mountTvCalendar(); });
  }

  // ปุ่ม AI: เลือกวันอยู่ → สรุปเฉพาะวัน (หลัก) + ทั้งสัปดาห์ (รอง)
  function newsAiButtons(rep) {
    const week = `<button class="btn ${newsDay ? '' : 'primary'}" data-act="ai-news">${rep ? '🔄 อัปเดตทั้งสัปดาห์' : '🤖 สรุปทั้งสัปดาห์'}</button>`;
    return newsDay ? `<button class="btn primary" data-act="ai-news" data-day="${newsDay}">🤖 สรุปเฉพาะ${newsDayLabel(newsDay)}</button>${week}` : week;
  }

  function mountTvCalendar() {
    // สคริปต์ของ TradingView อ่านการตั้งค่าจากเนื้อหาของแท็ก script ตัวเอง
    const c = document.createElement('div'); c.className = 'tradingview-widget-container'; c.style.height = '100%';
    const inner = document.createElement('div'); inner.className = 'tradingview-widget-container__widget'; inner.style.height = '100%';
    const s = document.createElement('script');
    s.src = 'https://s3.tradingview.com/external-embedding/embed-widget-events.js'; s.async = true;
    s.textContent = JSON.stringify({ colorTheme: 'dark', isTransparent: true, width: '100%', height: '100%', locale: 'th_TH', importanceFilter: '0,1', countryFilter: 'us' });
    s.onerror = () => { const x = $('#tvCal'); if (x) x.innerHTML = '<div class="empty">โหลดปฏิทินไม่ได้ (ตรวจสอบอินเทอร์เน็ต)</div>'; };
    c.appendChild(inner); c.appendChild(s); $('#tvCal').appendChild(c);
  }

  function renderNewsGuide() {
    const b = $('#newsBody'); if (!b) return;
    b.innerHTML = `<p class="muted small">ข่าวสหรัฐฯ ที่กระทบทองคำบ่อยที่สุด · ความแรง 🔥 ถึง 🔥🔥🔥 · เวลาไทย (ช่วงสหรัฐฯ ใช้เวลาออมแสง มี.ค.–พ.ย. เร็วขึ้น 1 ชม.)
      <br>หลักทั่วไป: ข่าวที่ทำให้<b>ดอลลาร์แข็ง/ดอกเบี้ยสูงนานขึ้น</b> → ทองมักลง · ข่าวที่ทำให้<b>ลุ้นลดดอกเบี้ย/เศรษฐกิจชะลอ</b> → ทองมักขึ้น</p>
      ${NEWS_GUIDE.map(g => `<details class="card guide">
        <summary><b>${esc(g.th)}</b> <span class="muted small">${esc(g.name)}</span><span class="grow"></span><span>${lvTxt(g.lv)}</span></summary>
        <p class="small muted">🕐 ${esc(g.when)}</p>
        <p>${esc(g.what)}</p>
        <div class="scen"><span class="dir-badge pos">ทองขึ้น ▲</span><span>${esc(g.up)}</span></div>
        <div class="scen"><span class="dir-badge neg">ทองลง ▼</span><span>${esc(g.down)}</span></div>
      </details>`).join('')}
      <p class="muted small">เป็นแนวโน้มทั่วไป ไม่ใช่สิ่งที่เกิดทุกครั้ง — ราคาอาจกลับทิศได้จากสิ่งที่ตลาดคาดไว้ล่วงหน้า ข่าวอื่น หรือความเสี่ยงภูมิรัฐศาสตร์</p>`;
  }

  function newsTradeBox(ev) {
    const list = tradesNearNews(ev); if (!list.length) return '';
    const real = list.filter(t => t.kind === 'real'), net = sum(real.map(tradeVal));
    return `<div class="news-trades"><div class="small"><b>🎯 ออเดอร์ของคุณช่วงข่าวนี้ (±1 ชม.)</b> · ${list.length} ออเดอร์${real.length ? ` · จริง <b class="${cls(net)}">${fmtMoney(net, 'USD', true)}</b>` : ''}${real.length < list.length ? ' · 🧪 ไม่นับรวม' : ''}</div>
      ${list.map(t => `<button class="news-trade" data-act="edit-trade" data-id="${esc(t.id)}">🕐 ${t.date !== ev.date ? fmtShort(t.date) + ' ' : ''}${t.time} ${esc(t.symbol)} <span class="side ${t.side}">${t.side.toUpperCase()}</span>
        ${t.kind === 'test' ? '<span class="kind-test">🧪</span>' : ''} <b class="${cls(tradeNet(t) || 0)}">${tradeNet(t) == null ? '-' : fmtMoney(tradeNet(t), t.currency, true)}</b></button>`).join('')}</div>`;
  }

  function newsCard(ev) {
    const res = ev.result, g = res && res.gold1h;
    const chg = g && g.from != null && g.to != null ? g.to - g.from : null;
    const scen = (d, label, text) => (text ? `<div class="scen"><span class="dir-badge ${DIRS[d] ? DIRS[d][1] : ''}">${DIRS[d] ? DIRS[d][0] : '?'}</span><span><b>${label}:</b> ${esc(text)}</span></div>` : '');
    return `<div class="card news-card ${ev.importance}" id="nc-${ev.date}-${ev.time || 'x'}">
      <div class="news-top"><span class="time-badge">${ev.time || '--:--'} น.</span><span class="muted small">สหรัฐฯ${ev.importance === 'high' ? ' · 🔥 ข่าวแรง' : ''}</span></div>
      <h4 class="news-title">${esc(ev.title)}</h4>
      ${ev.titleEn ? `<div class="muted small">${esc(ev.titleEn)}</div>` : ''}
      ${ev.impact ? `<p class="news-impact"><b>กระทบทองยังไง:</b> ${esc(ev.impact)}</p>` : ''}
      <div class="muted small">คาดการณ์: <b>${esc(ev.forecast || '-')}</b> · ครั้งก่อน: ${esc(ev.previous || '-')}${ev.actual ? ` · <b class="accent">ผลจริง: ${esc(ev.actual)}</b>` : ''}</div>
      ${ev.ifHigher.text || ev.ifLower.text ? `<div class="news-scen"><div class="lbl">ถ้าผลออกมา...</div>${scen(ev.ifHigher.dir, 'สูงกว่าคาด', ev.ifHigher.text)}${scen(ev.ifLower.dir, 'ต่ำกว่าคาด', ev.ifLower.text)}</div>` : ''}
      ${res && (res.text || res.dir) ? `<div class="news-result"><div><b>ผลจริง</b> ${res.dir ? `<span class="dir-badge ${DIRS[res.dir][1]}">${DIRS[res.dir][0]}</span>` : ''}</div>
        ${res.text ? `<p>${esc(res.text)}</p>` : ''}
        ${chg != null ? `<div class="small">ทองโลก 1 ชม. หลังประกาศ: $${fmtNum(g.from, 2)} → $${fmtNum(g.to, 2)} <b class="${cls(chg)}">(${chg >= 0 ? '+' : ''}${chg.toFixed(2)})</b></div>` : ''}</div>` : ''}
      ${newsTradeBox(ev)}
      ${ev.sources.length ? `<div class="news-src small muted">แหล่งข้อมูล: ${ev.sources.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">[${i + 1}]</a>`).join(' ')}</div>` : ''}
    </div>`;
  }

  // สรุป: เทรดช่วงข่าว (±1 ชม.) เทียบกับนอกช่วงข่าว — เฉพาะออเดอร์จริงในสัปดาห์ที่มีข้อมูลข่าว
  function newsTradeStats() {
    const weeks = (S.reports || []).filter(r => r.kind === 'news');
    const near = new Set(), range = [];
    for (const r of weeks) {
      const d = newsData(r.from); if (!d) continue;
      range.push([r.from, r.to]);
      d.events.filter(e => e.importance === 'high').forEach(e => tradesNearNews(e, true).forEach(t => near.add(t.id)));
    }
    if (!range.length) return '';
    const pool = S.trades.filter(t => inAcc(t) && isUSD(t) && t.kind === 'real' && range.some(([a, b]) => t.date >= a && t.date <= b));
    if (!pool.length) return '';
    const g = groupStats(pool, t => [near.has(t.id) ? '🔥 ช่วงข่าวแรง ±1 ชม.' : '😌 นอกช่วงข่าว']);
    return `<details class="card"><summary><b>📊 เทรดช่วงข่าว vs นอกช่วงข่าว</b> <span class="muted small">(ออเดอร์จริง ในสัปดาห์ที่มีข้อมูลข่าว)</span></summary>${statTable('ช่วงเวลา', g)}</details>`;
  }

  function renderNewsAi() {
    const b = $('#newsBody'); if (!b) return;
    const rep = newsReport(newsWeek), d = newsData(newsWeek);
    const cfg = aiCfg();
    const evs = (d ? d.events : []).filter(e => !newsDay || e.date === newsDay);
    const byDay = {};
    evs.forEach(e => (byDay[e.date] = byDay[e.date] || []).push(e));
    const daySum = newsDay && d ? d.days[newsDay] : '';
    b.innerHTML = `${newsHead(d)}
      <div class="card ai-card">
        <div class="news-actions">${newsAiButtons(rep)}
          <span class="muted small">${rep ? `อัปเดตล่าสุด ${fmtTs(rep.updatedAt || rep.createdAt)} ${new Date(rep.updatedAt || rep.createdAt).toTimeString().slice(0, 5)} · รวม ~$${(+rep.cost || 0).toFixed(3)}` : ''}
            ${cfg.key ? '' : ' · ยังไม่ได้ใส่ API Key'} · ประมาณ ${newsDay ? 'เฉพาะวัน ~$0.05–0.20 · ' : ''}ทั้งสัปดาห์ ~$0.20–0.60 ต่อครั้ง</span>
        </div>
        ${newsDay ? (daySum ? `<p class="news-summary"><b>สรุป${newsDayLabel(newsDay)}:</b> ${esc(daySum)}</p>` : '')
          : d && d.summary ? `<p class="news-summary">${esc(d.summary)}</p>` : ''}
        <p class="muted small">⚠️ ข้อมูลมาจากการค้นเว็บของ AI — ตรวจกับแหล่งข้อมูลก่อนตัดสินใจ · ผลจริงไม่อัปเดตเอง กดอัปเดตหลังข่าวออก</p>
      </div>
      ${newsDay ? '' : newsTradeStats()}
      ${evs.length ? Object.keys(byDay).sort().map(day => `
        <section class="day-group"><div class="day-head"><span>${fmtDate(day)}</span><span>${byDay[day].length} ข่าว</span></div>
        ${byDay[day].map(newsCard).join('')}</section>`).join('')
        : `<div class="empty">${rep ? (newsDay ? `ไม่มีข่าวสำคัญใน${newsDayLabel(newsDay)} (จากข้อมูลที่สรุปไว้)<br>กด "สรุปเฉพาะ${newsDayLabel(newsDay)}" เพื่อให้ AI ค้นใหม่` : 'อ่านข้อมูลข่าวของสัปดาห์นี้ไม่ได้ ลองกดอัปเดตใหม่') : 'ยังไม่มีข้อมูลข่าวของสัปดาห์นี้<br>กดปุ่มด้านบนเพื่อให้ AI สรุป'}</div>`}`;
  }

  // ---------- AI ค้นเว็บสรุปข่าวรายสัปดาห์ (ผลลัพธ์เป็น JSON) ----------
  const NEWS_SYSTEM = `คุณคือผู้ช่วยวิเคราะห์ข่าวเศรษฐกิจที่กระทบราคาทองคำ (XAUUSD) สำหรับเทรดเดอร์ชาวไทย
- ใช้เครื่องมือค้นเว็บเพื่อหาข้อมูลจริงเท่านั้น ห้ามแต่งตัวเลข ถ้าหาไม่เจอให้ใส่ "" หรือ null
- เวลาทั้งหมดเป็นเวลาไทย (Asia/Bangkok, UTC+7) รูปแบบ HH:MM
- ไม่ทำนายราคาแบบฟันธง ไม่แนะนำให้ซื้อ/ขาย อธิบายผลกระทบตามหลักทั่วไป
- ตอบเป็น JSON ล้วนเท่านั้น ไม่มีข้อความอื่น ไม่มี markdown`;

  function buildNewsPrompt(mon) {
    const sun = addDays(mon, 6), prev = newsData(mon);
    return `ช่วงวันที่: ${mon} (จันทร์) ถึง ${sun} (อาทิตย์) · วันนี้ ${today()} เวลา ${nowTime()} (เวลาไทย)
งาน: ค้นหาข่าวเศรษฐกิจของสหรัฐฯ ในช่วงนี้ที่กระทบทองคำ (ความสำคัญสูง และปานกลางที่สำคัญต่อทอง เช่น NFP, ADP, CPI, PPI, PCE, FOMC, GDP, Jobless Claims, ISM, Retail Sales, JOLTS, สุนทรพจน์ประธานเฟด) ไม่เกิน 15 ข่าว
- ข่าวที่ประกาศแล้ว: ใส่ผลจริง (actual) และสรุปว่าทองตอบสนองอย่างไร ถ้ามีแหล่งข้อมูลยืนยันให้ใส่ราคาทองโลก (spot) ตอนประกาศและ 1 ชม. หลังประกาศ ถ้าไม่มีให้เป็น null
- ข่าวที่ยังไม่ประกาศ: result เป็น null
- ifHigher = กรณีตัวเลขออกมา "สูงกว่าคาด", ifLower = "ต่ำกว่าคาด" (ระวังข่าวว่างงาน/Jobless Claims ที่สูงกว่าคาดแปลว่าเศรษฐกิจแย่)
${prev && prev.events.length ? `ข้อมูลเดิมที่เคยสรุปไว้ (อัปเดตให้เป็นปัจจุบัน เติมผลจริงของข่าวที่ออกแล้ว):\n${JSON.stringify(prev.events.map(e => ({ date: e.date, time: e.time, titleEn: e.titleEn, forecast: e.forecast, actual: e.actual })))}` : ''}

ตอบเป็น JSON ตามรูปแบบนี้เท่านั้น:
{"summary":"สรุปภาพรวมสัปดาห์ต่อทองคำ 2-3 ประโยค",
 "events":[{"date":"YYYY-MM-DD","time":"HH:MM","title":"ชื่อข่าวภาษาไทย","titleEn":"ชื่อภาษาอังกฤษ","importance":"high|medium",
  "forecast":"ตัวเลขคาด","previous":"ครั้งก่อน","actual":"ผลจริง หรือ \\"\\"",
  "impact":"กระทบทองยังไง 1-2 ประโยค",
  "ifHigher":{"dir":"up|down","text":"เหตุผลสั้นๆ"},"ifLower":{"dir":"up|down","text":"เหตุผลสั้นๆ"},
  "result":null หรือ {"dir":"up|down|flat","text":"สรุปผลจริงและการตอบสนองของทอง","gold1h":{"from":ตัวเลข,"to":ตัวเลข} หรือ null},
  "sources":["URL ที่ใช้อ้างอิง"]}]}`;
  }
  // สรุปเฉพาะวัน: ค้นแค่วันเดียว (ถูกกว่า) แล้วรวมเข้ากับข้อมูลของสัปดาห์
  function buildNewsDayPrompt(mon, day) {
    const prev = newsData(mon), old = prev ? prev.events.filter(e => e.date === day) : [];
    return `วันที่: ${day} (เวลาไทย) · วันนี้ ${today()} เวลา ${nowTime()} (เวลาไทย)
งาน: ค้นหาข่าวเศรษฐกิจของสหรัฐฯ ที่ประกาศ "เฉพาะวันที่ ${day} ตามเวลาไทย" ที่กระทบทองคำ (ความสำคัญสูง และปานกลางที่สำคัญต่อทอง) ไม่เกิน 8 ข่าว
- ข่าวที่ประกาศแล้ว: ใส่ผลจริง (actual) และสรุปว่าทองตอบสนองอย่างไร ถ้ามีแหล่งข้อมูลยืนยันให้ใส่ราคาทองโลก (spot) ตอนประกาศและ 1 ชม. หลังประกาศ ถ้าไม่มีให้เป็น null
- ข่าวที่ยังไม่ประกาศ: result เป็น null
- ifHigher = กรณีตัวเลขออกมา "สูงกว่าคาด", ifLower = "ต่ำกว่าคาด" (ระวังข่าวว่างงาน/Jobless Claims ที่สูงกว่าคาดแปลว่าเศรษฐกิจแย่)
- ถ้าวันนั้นไม่มีข่าวสหรัฐฯ ที่สำคัญ ให้ events เป็น [] และบอกใน daySummary
${old.length ? `ข้อมูลเดิมของวันนี้ (อัปเดตให้เป็นปัจจุบัน เติมผลจริงของข่าวที่ออกแล้ว):\n${JSON.stringify(old.map(e => ({ time: e.time, titleEn: e.titleEn, forecast: e.forecast, actual: e.actual })))}` : ''}
${newsPast(old.filter(hasNumber)).length ? `สำคัญ: ข่าวเหล่านี้ถึงเวลาประกาศแล้ว ต้องค้นหา "ผลจริง (actual)" ล่าสุดโดยตรง เช่น ค้นชื่อข่าวภาษาอังกฤษ + "actual" หรือ "released" + เดือน/ปี จากแหล่งข่าวที่อัปเดตเร็ว (เช่น Reuters, CNBC, Bloomberg, Investing.com, ForexFactory, BLS)
${newsPast(old.filter(hasNumber)).map(e => `- ${e.time} ${e.titleEn || e.title}`).join('\n')}
ถ้าค้นแล้วยังไม่พบผลจริงจริงๆ ให้ actual เป็น "" (ห้ามเดา)` : ''}

ตอบเป็น JSON ตามรูปแบบนี้เท่านั้น (date ของทุกข่าวต้องเป็น ${day}):
{"daySummary":"สรุปข่าววันนี้ต่อทองคำ 1-2 ประโยค",
 "events":[{"date":"${day}","time":"HH:MM","title":"ชื่อข่าวภาษาไทย","titleEn":"ชื่อภาษาอังกฤษ","importance":"high|medium",
  "forecast":"ตัวเลขคาด","previous":"ครั้งก่อน","actual":"ผลจริง หรือ \\"\\"",
  "impact":"กระทบทองยังไง 1-2 ประโยค",
  "ifHigher":{"dir":"up|down","text":"เหตุผลสั้นๆ"},"ifLower":{"dir":"up|down","text":"เหตุผลสั้นๆ"},
  "result":null หรือ {"dir":"up|down|flat","text":"สรุปผลจริงและการตอบสนองของทอง","gold1h":{"from":ตัวเลข,"to":ตัวเลข} หรือ null},
  "sources":["URL ที่ใช้อ้างอิง"]}]}`;
  }

  let newsRunning = false;
  async function aiNews(day = '') {
    if (newsRunning || aiRunning) return toast('AI กำลังทำงานอยู่ รอสักครู่');
    const cfg = aiCfg();
    if (!cfg.key) { toast('ยังไม่ได้ใส่ API Key — ไปที่ ตั้งค่า → 🤖 AI โค้ช', 4000); goSettings('aiSettings'); return; }
    const mon = newsWeek;
    if (day && (!DATE_RE.test(day) || mondayOf(day) !== mon)) day = '';
    openModal(`
      <h2>🤖 สรุปข่าวทอง ${day ? fmtDate(day) : `${fmtShort(mon)} – ${fmtShort(addDays(mon, 6))}`}</h2>
      <div class="muted small">${esc(AI_MODELS[cfg.model].short)} · AI กำลังค้นเว็บ อาจใช้เวลา ${day ? '30 วินาที–2' : '1–3'} นาที ปิดหน้าต่างได้ ผลจะถูกบันทึกเมื่อเสร็จ</div>
      <div class="ai-out" id="newsProg"><div class="ai-wait">⏳ เริ่มค้นข้อมูลข่าว...</div></div>
      <div class="actions"><span class="grow"></span><button class="btn" data-act="close">ปิด</button></div>`);
    newsRunning = true;
    let A = null, wake = null, searches = 0, chars = 0;
    const prog = msg => { const el = $('#newsProg'); if (el) el.innerHTML = `<div class="ai-wait">${msg}</div>`; };
    try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch { /* ignore */ }
    try {
      const ai = await aiClient(); A = ai.Anthropic;
      const content = day ? buildNewsDayPrompt(mon, day) : buildNewsPrompt(mon);
      // มีข่าวที่ประกาศแล้วต้องหาผลจริง → ค้นละเอียดขึ้น
      const dueBefore = day ? newsPast(((newsData(mon) || {}).events || []).filter(e => e.date === day && hasNumber(e) && !e.actual)).length : 0;
      const effort = day ? (dueBefore ? 'medium' : 'low') : 'medium', maxUses = day ? (dueBefore ? 8 : 5) : 10;
      const messages = [{ role: 'user', content }];
      let text = '', cost = 0, inTok = 0, outTok = 0, model = ai.model, msg = null;
      for (let turn = 0; turn < 5; turn++) {
        const stream = ai.client.beta.messages.stream({
          model: ai.model, max_tokens: 64000,
          betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
          output_config: { effort },
          system: NEWS_SYSTEM, messages,
          tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: maxUses }],
        });
        for await (const ev of stream) {
          if (ev.type === 'content_block_start' && ev.content_block && ev.content_block.type === 'server_tool_use') { searches++; prog(`🔎 กำลังค้นเว็บ (ครั้งที่ ${searches})...`); }
          else if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') { chars += ev.delta.text.length; prog(`✍️ กำลังเรียบเรียงข้อมูลข่าว... (${chars.toLocaleString()} ตัวอักษร)`); }
        }
        msg = await stream.finalMessage();
        model = msg.model;
        const u = msg.usage || {};
        inTok += u.input_tokens || 0; outTok += u.output_tokens || 0;
        cost += aiCost(msg.model, u) + ((u.server_tool_use && u.server_tool_use.web_search_requests) || 0) * 0.01; // ค้นเว็บ $10 / 1,000 ครั้ง
        text += msg.content.filter(x => x.type === 'text').map(x => x.text).join('');
        if (msg.stop_reason === 'refusal') throw new Error('AI ปฏิเสธคำขอครั้งนี้ ลองใหม่อีกครั้ง');
        // การค้นเว็บหลายรอบอาจพัก (pause_turn) → ส่งต่อเพื่อให้ทำต่อจากเดิม
        if (msg.stop_reason !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: msg.content });
      }
      const a = text.indexOf('{'), z = text.lastIndexOf('}');
      let raw;
      try { raw = JSON.parse(text.slice(a, z + 1)); if (!raw || typeof raw !== 'object') throw 0; } catch { throw new Error('อ่านผลลัพธ์จาก AI ไม่ได้ ลองกดอัปเดตใหม่อีกครั้ง'); }
      // อ่านข้อมูลล่าสุดจากที่เก็บ (เผื่ออีกเครื่องเพิ่งอัปเดต) แล้วค่อยรวม → ไม่ทับงานของอีกเครื่อง
      let old = newsReport(mon) || null;
      try { old = cleanReport(await store.get('reports', newsId(mon))); } catch { /* ใช้ข้อมูลที่โหลดไว้ */ }
      let prev = null;
      if (old) { try { prev = cleanNews(JSON.parse(old.text)); } catch { /* ignore */ } }
      prev = prev || { summary: '', events: [], days: {} };
      let data, got;
      if (day) {
        // รวมเข้าสัปดาห์: แทนที่เฉพาะข่าวของวันนั้น (ถ้า AI ไม่เจออะไรเลย เก็บของเดิมไว้)
        const evs = cleanNews(raw).events.filter(e => e.date === day);
        const daySum = String(raw.daySummary || '').slice(0, 800);
        if (!evs.length && !daySum) throw new Error('AI ไม่พบข้อมูลข่าวของวันนี้ ลองใหม่อีกครั้ง');
        got = evs.length;
        data = cleanNews({ summary: prev.summary, events: evs.length ? prev.events.filter(e => e.date !== day).concat(keepActuals(evs, prev.events)) : prev.events, days: { ...prev.days, [day]: daySum || prev.days[day] || '' } });
      } else {
        data = cleanNews({ ...raw, days: prev.days });
        data.events = keepActuals(data.events, prev.events);
        if (!data.events.length) throw new Error('AI ไม่พบข่าวในสัปดาห์นี้ ลองใหม่อีกครั้ง');
        got = data.events.length;
      }
      const rep = {
        id: newsId(mon), kind: 'news', title: `ข่าวทอง ${fmtShort(mon)} – ${fmtShort(addDays(mon, 6))}`, from: mon, to: addDays(mon, 6),
        model, text: JSON.stringify(data), inTok: (old ? old.inTok : 0) + inTok, outTok: (old ? old.outTok : 0) + outTok,
        cost: round2(((old ? +old.cost || 0 : 0) + cost) * 1000) / 1000, createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now(),
      };
      await store.put('reports', rep);
      upsert(S.reports, rep);
      if (mon === mondayOf(today())) { naEvents = data.events; naCheck(); }
      const el = $('#newsProg');
      const done = `สรุปข่าวเสร็จแล้ว ✓ ${got} ข่าว · ~$${cost.toFixed(3)}`;
      // ข่าวที่ถึงเวลาประกาศแล้วแต่ยังไม่มีผลจริง (แหล่งข่าวอาจยังไม่อัปเดต)
      const missing = newsPast(data.events.filter(e => (!day || e.date === day) && hasNumber(e))).filter(e => !e.actual);
      if (missing.length) {
        if (tab === 'news' && newsWeek === mon) renderNewsBody();
        const msg = `✓ อัปเดตแล้ว ${got} ข่าว · ค่าใช้จ่าย ~$${cost.toFixed(3)}<br><br>⏳ <b>ยังไม่พบผลจริง ${missing.length} ข่าว</b> ที่ถึงเวลาประกาศแล้ว: ${missing.map(e => `${e.time} ${esc(e.title || e.titleEn)}`).join(', ')}<br><span class="muted small">แหล่งข่าวบนเว็บมักอัปเดตช้ากว่าเวลาประกาศ 5–20 นาที ลองกดใหม่อีกสักพัก</span>`;
        if (el) el.innerHTML = `<div class="alert warn">${msg}</div>`; else toast(`ยังไม่พบผลจริง ${missing.length} ข่าว — ลองใหม่อีกสักพัก`, 5000);
      } else if (tab === 'news' && newsWeek === mon) { renderNewsBody(); if (el) closeModal(); toast(done, 4000); }
      else if (el) el.innerHTML = `<div>✓ ได้ข่าว ${got} รายการ · ค้นเว็บ ${searches} ครั้ง · ค่าใช้จ่ายครั้งนี้ ~<b>$${cost.toFixed(3)}</b></div>`;
      else toast(done, 4000);
    } catch (err) {
      console.error(err);
      const m = aiErrMsg(err, A);
      const el = $('#newsProg');
      if (el) el.innerHTML = `<div class="alert danger">⚠️ ${esc(m)}${/web.?search|tool/i.test(m) ? '<br>ถ้าเกี่ยวกับการค้นเว็บ: เปิดสิทธิ์ Web search ใน Anthropic Console (Settings → Privacy/Features)' : ''}</div>`;
      else toast('AI: ' + m, 5000);
    } finally {
      newsRunning = false;
      if (wake) wake.release().catch(() => {});
    }
  }

  // =====================================================================
  //  🔔 แจ้งเตือนก่อนข่าวออก (ทำงานขณะเปิดแอปอยู่บนหน้าจอ รวมหน้าใส่ PIN)
  //  ใช้เวลาข่าวจาก AI สรุปของสัปดาห์นี้ · ตั้งค่าแยกแต่ละเครื่อง (P.nAlert)
  // =====================================================================
  const NA_FIRED = 'ma3-news-fired';
  let naEvents = [], naTimer = null, naTick = null, naWake = null, naWait = false, naAudio = null, naCur = null, naLastFire = 0;
  const naDismissed = new Set();
  const evTs = e => (e.time ? Date.parse(`${e.date}T${e.time}:00+07:00`) : NaN); // เวลาข่าวเป็นเวลาไทยเสมอ
  const evKey = e => `${e.date} ${e.time}`; // ข่าวที่ออกเวลาเดียวกันเตือนรวมครั้งเดียว และไม่เตือนซ้ำแม้ AI เปลี่ยนชื่อข่าว
  const parseLeads = v => [...new Set(String(v || '').split(/[^\d]+/).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 180))].sort((a, b) => b - a).slice(0, 4);
  const naList = () => (P.nAlert.on ? naEvents.filter(e => (P.nAlert.all || e.importance === 'high') && Number.isFinite(evTs(e))) : []);
  const naFiredGet = () => { try { return JSON.parse(localStorage.getItem(NA_FIRED)) || {}; } catch { return {}; } };
  const naFiredSet = f => { try { localStorage.setItem(NA_FIRED, JSON.stringify(f)); } catch { /* ignore */ } };
  function fmtLeft(ms) {
    const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? `${h} ชม. ${m} นาที` : `${m}:${String(s % 60).padStart(2, '0')} นาที`;
  }

  // โหลดข่าวของสัปดาห์นี้ (อ่านเอกสารเดียว ไม่ต้องโหลดรายงานทั้งหมด)
  async function naLoad() {
    if (!store) return;
    try {
      const r = cleanReport(await store.get('reports', newsId(mondayOf(today()))));
      let evs = [];
      if (r) { try { evs = cleanNews(JSON.parse(r.text)).events; } catch { /* ignore */ } }
      naEvents = evs;
    } catch (err) { console.warn('news alert load', err); }
    naCheck();
  }
  function naStart() {
    if (!naTimer) naTimer = setInterval(naCheck, 15000);
    if (!naStart.reload) naStart.reload = setInterval(naLoad, 10 * 60000); // เผื่อสรุปข่าวจากอีกเครื่อง / ข้ามสัปดาห์
    naLoad();
  }

  // รวมข่าวที่ออกเวลาเดียวกันเป็นกลุ่มเดียว เรียงตามเวลา
  function naGroups() {
    const m = new Map();
    for (const e of naList()) { const k = evKey(e); if (!m.has(k)) m.set(k, { k, ts: evTs(e), evs: [] }); m.get(k).evs.push(e); }
    return [...m.values()].sort((a, b) => a.ts - b.ts);
  }
  const grpTitle = g => g.evs.map(e => e.title || e.titleEn).join(' · ');
  const grpHigh = g => g.evs.some(e => e.importance === 'high');

  function naCheck() {
    const now = Date.now(), groups = naGroups(), leads = P.nAlert.leads;
    if (groups.length && leads.length) {
      const fired = naFiredGet(); let dirty = false;
      for (const g of groups) {
        const last = +fired[g.k] || 0;
        // เตือนเมื่อผ่านจุดเตือนจุดใดจุดหนึ่ง "หลัง" การเตือนครั้งล่าสุดของข่าวนี้
        // (หลายจุดถึงพร้อมกัน เช่นเพิ่งเปิดแอป หรือเพิ่มนาทีใหม่ → เตือนครั้งเดียว ไม่ซ้ำ)
        if (leads.some(L => now >= g.ts - L * 60000 && now < g.ts && last < g.ts - L * 60000)) { fired[g.k] = now; dirty = true; naFire(g); }
      }
      if (dirty) { for (const k of Object.keys(fired)) if (!(fired[k] >= now - 2 * 86400000)) delete fired[k]; naFiredSet(fired); }
    }
    // แถบเตือน: ข่าวที่ใกล้ที่สุดในช่วง [ก่อนข่าว ตามระยะเตือนที่ไกลสุด, หลังข่าว 3 นาที]
    const maxLead = Math.max(0, ...leads) * 60000;
    naCur = groups.find(g => now >= g.ts - maxLead && now < g.ts + 3 * 60000 && !naDismissed.has(g.k)) || null;
    naDraw();
    const bar = $('#naBar'); if (bar && tab === 'news') bar.outerHTML = naBarHtml();
  }

  // วาดแถบเตือนด้านบน (อยู่เหนือหน้าใส่ PIN)
  // สร้างปุ่มใหม่เฉพาะเมื่อสถานะเปลี่ยน ส่วนเวลานับถอยหลังแก้แค่ข้อความ (กดปุ่มได้ไม่พลาดระหว่างนับ)
  function naDraw() {
    let el = $('#newsAlert');
    const now = Date.now();
    const next = naWait && !naCur ? naGroups().find(g => g.ts > now) : null;
    if (!naCur && !naWait) {
      if (el) el.remove();
      document.body.classList.remove('has-na');
      if (naTick) { clearInterval(naTick); naTick = null; }
      return;
    }
    if (!el) { el = document.createElement('div'); el.id = 'newsAlert'; document.body.appendChild(el); }
    document.body.classList.add('has-na');
    const g = naCur || next, out = !!naCur && now >= naCur.ts;
    const sig = naCur ? `c|${naCur.k}|${out}|${grpTitle(naCur)}` : `w|${next ? next.k + grpTitle(next) : ''}`;
    const left = naCur ? (out ? '📢 ข่าวออกแล้ว' : `🔔 อีก ${fmtLeft(naCur.ts - now)}`) : next ? `อีก ${fmtLeft(next.ts - now)}` : '';
    if (el.dataset.sig !== sig) {
      el.dataset.sig = sig;
      const e0 = g ? g.evs[0] : null;
      if (naCur) {
        el.className = `news-alert ${out ? 'out' : 'soon'}`;
        el.innerHTML = `<button class="na-main" data-act="na-open" data-d="${e0.date}" data-t="${e0.time}">
            <b class="na-left"></b> · ${e0.time} น. ${grpHigh(naCur) ? '🔥' : ''}<br>
            <span>${esc(grpTitle(naCur))}</span>${naCur.evs.length === 1 ? ` <small>คาด ${esc(e0.forecast || '-')} · ก่อน ${esc(e0.previous || '-')}</small>` : ''}</button>
          <button class="na-x" data-act="na-x" data-k="${esc(naCur.k)}" aria-label="ปิด">✕</button>`;
      } else {
        el.className = 'news-alert idle';
        el.innerHTML = `<button class="na-main" data-act="na-wait"><b>🔔 โหมดรอข่าว</b> · จอไม่ดับ ·
          ${next ? `ถัดไป ${esc(grpTitle(next))} ${wdOf(e0.date)} ${e0.time} น. (<span class="na-left"></span>)` : 'ไม่มีข่าวที่ต้องเตือนในสัปดาห์นี้'}
          <small>· แตะเพื่อปิด</small></button>`;
      }
    }
    const l = el.querySelector('.na-left'); if (l && l.textContent !== left) l.textContent = left;
    if (!naTick) naTick = setInterval(naDraw, 1000);
  }

  // เตือน: เสียง + สั่น + ป๊อปอัปแจ้งเตือน
  function naFire(g) {
    const mins = Math.max(1, Math.round((g.ts - Date.now()) / 60000)), e0 = g.evs[0];
    naLastFire = Date.now();
    if (P.nAlert.sound) naBeep();
    try { if (navigator.vibrate) navigator.vibrate([500, 200, 500, 200, 500]); } catch { /* ignore */ }
    if (P.nAlert.notif && 'Notification' in window && Notification.permission === 'granted') {
      const title = `🔔 อีก ${mins} นาที: ${grpTitle(g)}`;
      const body = g.evs.length === 1 ? `${e0.time} น. · คาด ${e0.forecast || '-'} · ครั้งก่อน ${e0.previous || '-'}` : `${e0.time} น. · ${g.evs.length} ข่าวพร้อมกัน`;
      const opt = { body, tag: 'news-' + g.k, renotify: true, icon: 'icons/icon-192.png', vibrate: [500, 200, 500] };
      // Android แสดงแจ้งเตือนได้ผ่าน service worker เท่านั้น (getRegistration ใช้ได้แม้ยังไม่คุมหน้า)
      const viaSw = navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then(reg => { if (!reg) throw new Error('no sw'); return reg.showNotification(title, opt); }) : Promise.reject(new Error('no sw'));
      viaSw.catch(() => { try { new Notification(title, opt); } catch { /* ไม่รองรับ */ } });
    }
  }
  // เสียงเตือนสร้างเอง (ไม่ต้องโหลดไฟล์) — เบราว์เซอร์ต้องการให้ผู้ใช้แตะหน้าจอสักครั้งก่อนเล่นเสียงได้
  function naAudioUnlock() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!naAudio) naAudio = new AC();
      if (naAudio.state === 'suspended') naAudio.resume().catch(() => {});
    } catch { /* ignore */ }
  }
  function naBeep() {
    try {
      naAudioUnlock(); if (!naAudio) return;
      const t0 = naAudio.currentTime + 0.05;
      [0, 0.35, 0.7, 1.4, 1.75, 2.1].forEach(dt => {
        const o = naAudio.createOscillator(), g = naAudio.createGain();
        o.type = 'sine'; o.frequency.value = 988;
        g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.6, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.25);
        o.connect(g).connect(naAudio.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.3);
      });
    } catch { /* ignore */ }
  }

  // โหมดรอข่าว: กันจอดับขณะเปิดแอป
  async function naWaitToggle(on = !naWait) {
    naWait = on;
    if (on) {
      naAudioUnlock();
      try {
        if (navigator.wakeLock && (!naWake || naWake.released)) {
          const wl = await navigator.wakeLock.request('screen');
          if (naWait) naWake = wl; else wl.release().catch(() => {});
        }
      }
      catch { toast('เครื่องนี้กันจอดับไม่ได้ — ตั้งเวลาปิดหน้าจอของมือถือให้นานขึ้นแทน', 4000); }
      toast('🔔 เปิดโหมดรอข่าว: จอจะไม่ดับขณะเปิดแอปนี้');
    } else {
      if (naWake) { naWake.release().catch(() => {}); naWake = null; }
      toast('ปิดโหมดรอข่าวแล้ว');
    }
    naCheck();
  }

  // แถบสถานะการเตือนในแท็บข่าว
  function naBarHtml() {
    const a = P.nAlert;
    if (!a.on) return `<div class="na-bar card" id="naBar"><span>🔕 ปิดการเตือนข่าวอยู่</span><a href="#" data-act="na-settings">เปิดที่ตั้งค่า</a></div>`;
    const next = naGroups().find(g => g.ts > Date.now());
    return `<div class="na-bar card" id="naBar">
      <div class="na-info">🔔 เตือนก่อน <b>${a.leads.join(', ') || '-'}</b> นาที · ${a.all ? 'ทุกข่าว' : 'เฉพาะข่าว 🔥'} <a href="#" data-act="na-settings">ตั้งค่า</a>
        <div class="muted small">${!naEvents.length ? 'ยังไม่มีข้อมูลข่าวสัปดาห์นี้ — กด "สรุปทั้งสัปดาห์" ก่อน การเตือนจึงจะทำงาน'
          : next ? `ถัดไป: ${esc(grpTitle(next))} · ${wdOf(next.evs[0].date)} ${next.evs[0].time} น. (อีก ${fmtLeft(next.ts - Date.now())})` : 'ไม่มีข่าวที่ต้องเตือนแล้วในสัปดาห์นี้'}</div></div>
      <button class="btn small ${naWait ? 'primary' : ''}" data-act="na-wait">${naWait ? '🔔 รอข่าว: เปิด' : '🔔 โหมดรอข่าว'}</button>
    </div>`;
  }

  function naSettingsHtml() {
    const a = P.nAlert, perm = 'Notification' in window ? Notification.permission : 'unsupported';
    return `<section class="card" id="naSettings">
      <h3>🔔 แจ้งเตือนก่อนข่าวออก <small>(เฉพาะเครื่องนี้)</small></h3>
      <p class="muted small">ทำงานเมื่อ<b>เปิดแอปอยู่บนหน้าจอ</b> (รวมตอนหน้าใส่ PIN) · ถ้าออกจากแอปหรือปิดจอจะไม่เตือน — ใช้ "🔔 โหมดรอข่าว" ในแท็บข่าวเพื่อกันจอดับ · ใช้เวลาข่าวจาก AI สรุปของสัปดาห์นี้</p>
      <label class="check"><input type="checkbox" id="naOn" ${a.on ? 'checked' : ''}> เปิดการเตือนข่าว</label>
      <label class="lbl" style="margin-top:10px">เตือนก่อนข่าวออก (นาที) <small class="muted">ใส่ได้หลายค่า คั่นด้วย , เช่น 10, 5</small></label>
      <input id="naLeads" class="full-sel" type="text" inputmode="numeric" value="${a.leads.join(', ')}" placeholder="5">
      <div class="chips quick">${[3, 5, 10, 15, 30].map(m => `<button class="chip ${a.leads.includes(m) ? 'on' : ''}" data-act="na-lead" data-m="${m}">${m} นาที</button>`).join('')}</div>
      <label class="lbl">ข่าวที่เตือน</label>
      <select id="naAll" class="full-sel"><option value="high" ${a.all ? '' : 'selected'}>เฉพาะข่าวแรง 🔥</option><option value="all" ${a.all ? 'selected' : ''}>ทุกข่าวในรายการ</option></select>
      <label class="check"><input type="checkbox" id="naSound" ${a.sound ? 'checked' : ''}> เสียงเตือน</label>
      <label class="check"><input type="checkbox" id="naNotif" ${a.notif && perm === 'granted' ? 'checked' : ''} ${perm === 'unsupported' ? 'disabled' : ''}> ป๊อปอัปแจ้งเตือนของระบบ
        <small class="muted">${perm === 'granted' ? '(อนุญาตแล้ว)' : perm === 'denied' ? '(ถูกบล็อก — เปิดสิทธิ์ Notifications ในตั้งค่าเว็บไซต์ของ Chrome)' : perm === 'unsupported' ? '(เบราว์เซอร์นี้ไม่รองรับ)' : '(จะขออนุญาตเมื่อติ๊ก)'}</small></label>
      <p class="muted small">การสั่นทำงานบน Android เท่านั้น · ถ้ามือถือปิดเสียงอยู่ เสียงเตือนอาจไม่ดัง</p>
      <div class="actions left"><button class="btn" data-act="na-test">🔊 ทดสอบการเตือน</button></div>
    </section>`;
  }
  function naSave() { savePrefs(); naCheck(); }

  // =====================================================================
  //  v2.49: ⏰ เตือนก่อนปิดแท่งเทียน (เสียง/สั่น/ป๊อปอัป) — ทำงานขณะเปิดแอปบนหน้าจอ · เปิดแล้วกันจอดับ
  //  เวลาปิดแท่งคิดจากนาฬิกา (เวลาเซิร์ฟเวอร์ Exness = GMT+0 → H4 ปิด 03/07/11/15/19/23 น. เวลาไทย)
  // =====================================================================
  const CA_TF = [[5, 'M5'], [15, 'M15'], [30, 'M30'], [60, 'H1'], [240, 'H4']];
  const CA_RANK = { 5: 1, 15: 2, 30: 2, 60: 3, 240: 4 }; // จำนวนเสียง/สั่น ตาม TF
  const caLabel = m => (CA_TF.find(x => x[0] === m) || [m, `${m}m`])[1];
  let caOn = false, caTimer = null, caWake = null;
  const caFired = new Set();
  const nextClose = (m, now) => { const ms = m * 60000; return Math.floor(now / ms) * ms + ms; };
  // ตลาดทองปิด/พักรายวัน (เวลาไทยโดยประมาณ) ขยับตามเวลาออมแสงของสหรัฐ:
  //   ช่วง DST (มี.ค.–พ.ย.) พัก 04:00–05:00 · ช่วงปกติ 05:00–06:00 · ปิดตั้งแต่เสาร์ช่วงเดียวกันถึงจันทร์ช่วงเดียวกัน
  function usDst(ts) {
    const y = new Date(ts).getUTCFullYear();
    const nthSun = (m, n) => { const d = new Date(Date.UTC(y, m, 1)); return Date.UTC(y, m, 1 + ((7 - d.getUTCDay()) % 7) + (n - 1) * 7, 7); }; // ~02:00 เวลาตะวันออกสหรัฐ
    return ts >= nthSun(2, 2) && ts < nthSun(10, 1);
  }
  function caQuiet(ts) {
    const d = new Date(ts + 7 * 3600000), wd = d.getUTCDay(), h = d.getUTCHours(), b = usDst(ts) ? 4 : 5;
    return h === b || (wd === 6 && h >= b) || wd === 0 || (wd === 1 && h <= b);
  }
  function caEnsure() {
    const need = caOn || chartOpen();
    if (need && !caTimer) caTimer = setInterval(caCheck, 1000);
    else if (!need && caTimer) { clearInterval(caTimer); caTimer = null; }
    caCheck();
  }
  function caCheck() {
    const now = Date.now(), a = P.cAlert;
    caDraw(now);
    if (!caOn) { if (!chartOpen() && caTimer) { clearInterval(caTimer); caTimer = null; } return; }
    if (!a.tfs.length || !a.leads.length) return;
    const groups = new Map(); // เวลาปิด → [TF] (หลาย TF ปิดพร้อมกัน = เตือนครั้งเดียว)
    for (const m of a.tfs) { const c = nextClose(m, now); if (!groups.has(c)) groups.set(c, []); groups.get(c).push(m); }
    for (const [close, ms] of groups) {
      if (caQuiet(close - 1)) continue;
      for (const L of a.leads) {
        const key = `${close}|${L}`;
        if (caFired.has(key) || now < close - L * 60000 || close - now < 5000) continue;
        caFired.add(key);
        if (now - naLastFire < 60000) continue; // เพิ่งเตือนข่าว — ไม่ดังซ้อน
        caFire(ms, close);
      }
    }
    if (caFired.size > 50) for (const k of caFired) if (+k.split('|')[0] < now) caFired.delete(k);
  }
  function caFire(ms, close, test = false) {
    const top = Math.max(...ms), a = P.cAlert, left = fmtLeft(close - Date.now()), n = CA_RANK[top] || 1;
    const title = `${test ? 'ทดสอบ · ' : ''}⏰ ${caLabel(top)} ปิดแท่งในอีก ${left}`;
    if (a.sound) caBeep(n, top >= 60 ? 784 : 1047);
    try { if (a.vib && navigator.vibrate) navigator.vibrate(Array.from({ length: n }, () => [300, 150]).flat()); } catch { /* ignore */ }
    if (a.notif && 'Notification' in window && Notification.permission === 'granted') {
      const opt = { body: ms.length > 1 ? `ปิดพร้อมกัน: ${ms.map(caLabel).join(', ')}` : 'XAUUSD', tag: 'candle', renotify: true, icon: 'icons/icon-192.png', silent: false };
      const viaSw = navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then(reg => { if (!reg) throw new Error('no sw'); return reg.showNotification(title, opt); }) : Promise.reject(new Error('no sw'));
      viaSw.catch(() => { try { new Notification(title, opt); } catch { /* ไม่รองรับ */ } });
    }
    toast(title + (ms.length > 1 ? ` (${ms.map(caLabel).join(', ')})` : ''), 5000);
  }
  function caBeep(n, freq) {
    try {
      naAudioUnlock(); if (!naAudio) return;
      const t0 = naAudio.currentTime + 0.05;
      for (let i = 0; i < n; i++) {
        const dt = i * 0.32, o = naAudio.createOscillator(), g = naAudio.createGain();
        o.type = 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.7, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.22);
        o.connect(g).connect(naAudio.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.26);
      }
    } catch { /* ignore */ }
  }
  // ปุ่ม ⏰ (แถบบน/หัวกราฟ) + ตัวนับถอยหลัง
  function caDraw(now) {
    const a = P.cAlert;
    $$('[data-act="ca-toggle"]').forEach(b => { if (b.classList.contains('on') !== caOn) b.classList.toggle('on', caOn); });
    const top = $('#caCd');
    if (top) {
      let txt = '';
      if (caOn && a.tfs.length) {
        const m = a.tfs.reduce((best, x) => (nextClose(x, now) < nextClose(best, now) ? x : best), a.tfs[0]);
        const sec = Math.max(0, Math.round((nextClose(m, now) - now) / 1000)), h = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = String(sec % 60).padStart(2, '0');
        txt = caQuiet(nextClose(m, now) - 1) ? 'ปิด' : h ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
      }
      if (top.textContent !== txt) top.textContent = txt;
    }
    const cd = $('#cvCd');
    if (cd) {
      const tf = chartTf(), m = tf === 'D' ? 1440 : +tf, c = nextClose(m, now);
      const lbl = (CHART_TF.find(x => x[0] === tf) || ['', tf])[1];
      const txt = caQuiet(c - 1) ? 'ตลาดปิด' : `${lbl} ปิดแท่งใน ${fmtLeft(c - now)}${caOn ? ' · ⏰ เปิด' : ''}`;
      if (cd.textContent !== txt) cd.textContent = txt;
    }
  }
  async function caToggle(on = !caOn) {
    const a = P.cAlert;
    if (on && (!a.tfs.length || !a.leads.length)) { toast('เลือก TF และเวลาเตือนก่อน', 3000); if (!chartOpen()) goSettings('caSettings'); return; }
    caOn = on;
    if (on) {
      naAudioUnlock();
      // ข้ามรอบที่เลยจุดเตือนไปแล้วเกิน 5 วินาที (เปิดกลางรอบ → เตือนทันทีถ้ายังอยู่ในช่วงเตือน)
      try {
        if (navigator.wakeLock && (!caWake || caWake.released)) {
          const wl = await navigator.wakeLock.request('screen');
          if (caOn) caWake = wl; else wl.release().catch(() => {}); // ถูกปิดระหว่างรอ
        }
      } catch { toast('เครื่องนี้กันจอดับไม่ได้ — ตั้งเวลาปิดหน้าจอของมือถือให้นานขึ้นแทน', 4000); }
      toast(`⏰ เปิดเตือนแท่งเทียน: ${a.tfs.map(caLabel).join(', ')} · ก่อน ${a.leads.join(', ')} นาที · จอจะไม่ดับ`, 4000);
    } else {
      if (caWake) { caWake.release().catch(() => {}); caWake = null; }
      toast('ปิดเตือนแท่งเทียนแล้ว');
    }
    caEnsure();
    const b = $('#caState'); if (b) b.textContent = caOn ? '⏰ เตือนอยู่ — แตะเพื่อปิด' : '⏰ เปิดเตือนตอนนี้';
  }
  function caSettingsHtml() {
    const a = P.cAlert, perm = 'Notification' in window ? Notification.permission : 'unsupported';
    return `<section class="card" id="caSettings">
      <h3>⏰ เตือนก่อนปิดแท่งเทียน <small>(เฉพาะเครื่องนี้)</small></h3>
      <p class="muted small">ทำงานเมื่อ<b>เปิดแอปอยู่บนหน้าจอ</b> — กด ⏰ ที่แถบบนหรือหัวกราฟเพื่อเปิด (เปิดแล้วจอไม่ดับ · รีโหลดแอปแล้วต้องกดเปิดใหม่)
        · เวลาปิดแท่งตามเซิร์ฟเวอร์ Exness: H4 ปิด 03:00 07:00 11:00 15:00 19:00 23:00 น. · ไม่เตือนช่วงตลาดปิด (เสาร์เช้า–จันทร์เช้า และพักรายวัน ${usDst(Date.now()) ? '04:00–05:00' : '05:00–06:00'} น. โดยประมาณ)</p>
      <label class="lbl">TF ที่เตือน</label>
      <div class="chips select">${CA_TF.map(([m, l]) => `<button type="button" class="chip ${a.tfs.includes(m) ? 'on' : ''}" data-act="ca-tf" data-m="${m}">${l}</button>`).join('')}</div>
      <label class="lbl">เตือนก่อนปิดแท่ง</label>
      <div class="chips select">${[1, 2, 3, 5].map(m => `<button type="button" class="chip ${a.leads.includes(m) ? 'on' : ''}" data-act="ca-lead" data-m="${m}">${m} นาที</button>`).join('')}</div>
      <p class="muted small">หลาย TF ปิดพร้อมกันเตือนครั้งเดียว (บอก TF ใหญ่สุด) · TF ใหญ่ดังและสั่นหลายครั้งกว่า (M5 1 ครั้ง … H4 4 ครั้ง) · M5 เตือนทุก 5 นาที อาจถี่</p>
      <label class="check"><input type="checkbox" id="caSound" ${a.sound ? 'checked' : ''}> เสียง</label>
      <label class="check"><input type="checkbox" id="caVib" ${a.vib ? 'checked' : ''}> สั่น <small class="muted">(Android)</small></label>
      <label class="check"><input type="checkbox" id="caNotif" ${a.notif && perm === 'granted' ? 'checked' : ''} ${perm === 'unsupported' ? 'disabled' : ''}> ป๊อปอัปแจ้งเตือนของระบบ</label>
      <div class="actions left"><button class="btn primary" data-act="ca-toggle" id="caState">${caOn ? '⏰ เตือนอยู่ — แตะเพื่อปิด' : '⏰ เปิดเตือนตอนนี้'}</button>
        <button class="btn" data-act="ca-test">🔊 ทดสอบ</button></div>
    </section>`;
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
        reports: (await store.list('reports')).map(cleanReport).filter(Boolean),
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
    for (const col of ['accounts', 'pnl', 'cash', 'trades', 'images', 'reports']) {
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
      for (const col of ['accounts', 'images', 'pnl', 'cash', 'trades', 'reports']) {
        if (col === 'reports' && rows.reports.length) S.reportsLoaded = false; // โหลดใหม่ตอนเปิดดู
        for (const r of rows[col]) {
          await store.put(col, r);
          if (++done % 20 === 0) toast(`กำลังนำเข้า ${done}/${total}...`);
        }
      }
      if (data.settings && Array.isArray(data.settings.checklist) && !S.settings.checklist.length) {
        applyMeta({ checklist: data.settings.checklist }); await saveSettings(); // รอเขียนเสร็จก่อน loadLocal อ่านกลับ
      }
      if (data.settings && Array.isArray(data.settings.exitRules) && JSON.stringify(S.settings.exitRules) === JSON.stringify(DEFAULT_EXIT_RULES)) {
        applyMeta({ exitRules: data.settings.exitRules }); await saveSettings();
      }
      if (data.settings && Array.isArray(data.settings.setups)) {
        S.settings.setups = [...new Set([...S.settings.setups, ...data.settings.setups.map(s => String(s).trim().slice(0, 40)).filter(Boolean)])].slice(0, 50);
        if (data.settings.setupGroups && typeof data.settings.setupGroups === 'object') S.settings.setupGroups = { ...cleanSetupGroups(data.settings.setupGroups), ...S.settings.setupGroups };
        if (data.settings.sgMulti && typeof data.settings.sgMulti === 'object' && !Object.keys(S.settings.sgMulti).length) applyMeta({ sgMulti: data.settings.sgMulti });
        if (Array.isArray(data.settings.setupFavs) && !S.settings.setupFavs.length) S.settings.setupFavs = cleanFavs(data.settings.setupFavs);
        if (data.settings.setupDesc && typeof data.settings.setupDesc === 'object' && !Array.isArray(data.settings.setupDesc)) {
          S.settings.setupDesc = { ...cleanSetupDesc(data.settings.setupDesc), ...S.settings.setupDesc }; // ของในเครื่องชนะ
        }
        await saveSettings();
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
      if (e.target.id === 'modal') {
        // ฟอร์มไม่ปิดเมื่อกดพื้นที่ว่างข้างนอก (กันเผลอกดแล้วข้อมูลหาย) — ปิดได้ด้วยปุ่ม ยกเลิก/บันทึก เท่านั้น
        if (isFormModal()) { const s = $('#sheet'); s.classList.remove('nudge'); void s.offsetWidth; s.classList.add('nudge'); }
        else closeModal();
      } else if (e.target.closest('#viewer')) hideViewer();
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
      case 'cal-prev': calMonth = shiftMonth(calMonth, -1); render(); break;
      case 'cal-next': calMonth = shiftMonth(calMonth, 1); render(); break;
      case 'list-prev': listMonth = shiftMonth(listMonth, -1); pages.pnl = 1; renderPnlBody(); break;
      case 'list-next': listMonth = shiftMonth(listMonth, 1); pages.pnl = 1; renderPnlBody(); break;
      case 'tlist-prev': tradeMonth = shiftMonth(tradeMonth, -1); pages.trades = 1; renderTradesBody(); break;
      case 'tlist-next': tradeMonth = shiftMonth(tradeMonth, 1); pages.trades = 1; renderTradesBody(); break;
      case 'tscope':
        tradeScope = t.dataset.v; pages.trades = 1;
        $$('[data-act=tscope]').forEach(b => b.classList.toggle('active', b === t));
        renderTradesBody(); break;
      case 'day': openDay(t.dataset.date); break;

      // --- open forms ---
      case 'add':
        if (busy) break;
        if (tab === 'cash') openCashForm();
        else if (tab === 'trades') {
          const g = dayGuard();
          if (g && g.stop && !(await confirmBox(`🛑 ${guardMsg(g)} — ตามกฎควรหยุดพักวันนี้ ยังจะบันทึก/เข้าออเดอร์ใหม่ไหม? (ถ้าบันทึกออเดอร์ของวันก่อน กดต่อได้เลย)`, 'บันทึกต่อ'))) break;
          openTradeForm();
        }
        else if (tab === 'pnl') openPnlForm();
        else openAddMenu();
        break;
      case 'add-pnl': openPnlForm(); break;
      case 'add-trade': openTradeForm(); break;
      case 'add-check': openTradeForm(null, null, { kind: 'test', ckOn: true }); setTimeout(() => { const b = $('#ckBox'); if (b) b.scrollIntoView({ block: 'center' }); }, 50); break;
      case 'ck-add': {
        const txt = $('#ckText').value.trim().slice(0, 80), auto = $('#ckAuto').value, rr = posNum($('#ckRR').value) || 2;
        if (!txt) return toast('พิมพ์ข้อความของข้อก่อน');
        if (S.settings.checklist.length >= 30) return toast('เพิ่มได้สูงสุด 30 ข้อ');
        if (S.settings.checklist.some(c => c.text.toLowerCase() === txt.toLowerCase())) return toast('มีข้อนี้แล้ว');
        S.settings.checklist = [...S.settings.checklist, { id: uid(), text: txt, auto: ['rr', 'limit'].includes(auto) ? auto : '', rr }];
        saveSettings(); render(); toast('เพิ่มแล้ว ✓'); break;
      }
      case 'why-open': {
        const tr = S.trades.find(x => x.id === id); if (!tr) { toast('ไม่พบออเดอร์'); break; }
        const rules = S.settings.exitRules.map(r => r.text), w = tr.closeWhy;
        if (w && w.plan && !rules.includes(w.t)) rules.push(w.t);
        openModal(`<h2>🚪 ปิดเพราะอะไร?</h2>
          <p class="muted small">${esc(tr.symbol)} ${tr.side.toUpperCase()} · ${fmtDate(tr.date)} ${tr.time || ''} · ${tr.pnl != null ? fmtMoney(tradeNet(tr), tr.currency, true) : ''}</p>
          <div class="menu-list">
            ${rules.map(r => `<button class="menu-btn ${w && w.plan && w.t === r ? 'sel' : ''}" data-act="why-set" data-id="${esc(tr.id)}" data-v="plan" data-t="${esc(r)}"><span>🚪</span><div><b>${esc(r)}</b>${w && w.plan && w.t === r ? '<small>เลือกอยู่</small>' : ''}</div></button>`).join('')}
            <button class="menu-btn ${w && !w.plan ? 'sel' : ''}" data-act="why-set" data-id="${esc(tr.id)}" data-v="off"><span>⚠️</span><div><b>นอกแผน (ปิดตามอารมณ์)</b><small>ไม่ได้อยู่ในกติกา</small></div></button>
            ${w ? `<button class="menu-btn" data-act="why-set" data-id="${esc(tr.id)}" data-v="clear"><span>↺</span><div><b>ล้างเหตุผล</b></div></button>` : ''}
          </div>
          ${rules.length ? '' : '<p class="muted small">ยังไม่มีกติกา — เพิ่มได้ที่ ตั้งค่า → 🚪 กติกาปิดก่อน TP</p>'}
          <div class="actions"><span class="grow"></span><button class="btn" data-act="close">ยกเลิก</button></div>`);
        break;
      }
      case 'why-set': {
        const tr = S.trades.find(x => x.id === id); if (!tr) { toast('ไม่พบออเดอร์'); closeModal(); break; }
        const v = t.dataset.v;
        const closeWhy = v === 'off' ? { plan: false, t: '' } : v === 'plan' ? { plan: true, t: t.dataset.t || '' } : null;
        const rec = cleanTrade({ ...tr, result: 'manual', closeWhy, updatedAt: Date.now() });
        if (!rec) { toast('ข้อมูลไม่ถูกต้อง'); break; }
        const ok = await runBusy(null, '', async () => { await store.put('trades', rec); upsert(S.trades, rec); });
        if (!ok) break;
        closeModal();
        const y = window.scrollY;
        if ($('#tlist')) renderTradesBody(); else render();
        window.scrollTo(0, y);
        toast(closeWhy ? (closeWhy.plan ? 'บันทึก: ปิดตามแผน ✓' : 'บันทึก: ปิดนอกแผน') : 'ล้างเหตุผลแล้ว');
        break;
      }
      case 'ex-add': {
        const txt = $('#exText').value.trim().slice(0, 80);
        if (!txt) return toast('พิมพ์กติกาก่อน');
        if (S.settings.exitRules.length >= 20) return toast('เพิ่มได้สูงสุด 20 ข้อ');
        if (S.settings.exitRules.some(c => c.text.toLowerCase() === txt.toLowerCase())) return toast('มีกติกานี้แล้ว');
        S.settings.exitRules = [...S.settings.exitRules, { id: uid(), text: txt }];
        saveSettings(); render(); toast('เพิ่มแล้ว ✓'); break;
      }
      case 'ex-del': S.settings.exitRules = S.settings.exitRules.filter(c => c.id !== id); saveSettings(); render(); break;
      case 'ex-up': case 'ex-down': {
        const L = S.settings.exitRules.slice(), i = L.findIndex(c => c.id === id), j = i + (t.dataset.act === 'ex-up' ? -1 : 1);
        if (i < 0 || j < 0 || j >= L.length) break;
        [L[i], L[j]] = [L[j], L[i]]; S.settings.exitRules = L; saveSettings(); render(); break;
      }
      case 'ck-del': S.settings.checklist = S.settings.checklist.filter(c => c.id !== id); saveSettings(); render(); break;
      case 'ck-up': case 'ck-down': {
        const L = S.settings.checklist.slice(), i = L.findIndex(c => c.id === id), j = i + (t.dataset.act === 'ck-up' ? -1 : 1);
        if (i < 0 || j < 0 || j >= L.length) break;
        [L[i], L[j]] = [L[j], L[i]]; S.settings.checklist = L; saveSettings(); render(); break;
      }
      case 'add-cash': openCashForm(); break;
      case 'add-cash-thb': cashView = 'THB'; openCashForm(); break;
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
      case 'tog-chip':
        // กลุ่ม โซน/จังหวะเข้า/ทิศทาง เลือกได้ 1 — แตะอันใหม่ = สลับ, แตะอันเดิม = ยกเลิก
        if (t.dataset.g && sgSingle(t.dataset.g) && !t.classList.contains('on')) $$('.chip.on', t.parentElement).forEach(b => b.classList.remove('on'));
        t.classList.toggle('on'); break;
      case 'star': {
        const box = t.closest('.stars'), inp = $('input', box), v = +t.dataset.v;
        const nv = +inp.value === v ? 0 : v;
        inp.value = nv;
        $$('button', box).forEach(b => b.classList.toggle('on', +b.dataset.v <= nv));
        break;
      }
      case 'pick-sym': { const f = $('#tradeForm') || $('#calcForm'); if (f) { f.elements.symbol.value = t.dataset.v; updateRR(); updateLot(); } break; }
      case 'pm': { const f = t.closest('form'), inp = f && f.elements[t.dataset.for]; if (inp && inp.value.trim() !== '') { inp.value = String(-(+inp.value)); updateRR(); } break; }
      case 'lc-use': {
        const r = lotFromForm();
        if (!r || r.err) { toast(r ? r.err : 'ข้อมูลไม่ครบ'); break; }
        $('#tradeForm').elements.lot.value = r.lot.toFixed(2);
        $('#lotCalc').open = false; toast(`ใส่ Lot ${r.lot.toFixed(2)} แล้ว ✓`); break;
      }
      case 'lc-to-trade': {
        const f = $('#calcForm'), r = lotFromForm();
        const g = n => { const v = f.elements[n].value.trim(); return v === '' || !Number.isFinite(+v) ? null : +v; };
        const sym = normSym(f.elements.symbol.value);
        const side = g('entry') != null && g('sl') != null ? (g('sl') < g('entry') ? 'buy' : 'sell') : 'buy';
        openTradeForm(null, null, { symbol: sym, side, entry: g('entry'), sl: g('sl'), tp: g('tp'), lot: r && !r.err ? r.lot : null });
        break;
      }
      case 'open-calc': openCalc(); break;
      case 'review': openReview(+t.dataset.i); break;
      case 'rv-prev': moveReview(-1); break;
      case 'rv-next': moveReview(1); break;
      case 'rv-close': closeReview(); break;
      case 'rv-edit': { const tr = S.trades.find(x => x.id === id); closeReview('replace'); if (tr) openTradeForm(tr); break; }
      case 'tview':
        tradeView = t.dataset.v; pages.trades = 1;
        $$('[data-act=tview]').forEach(b => b.classList.toggle('active', b === t));
        renderTradesBody(); break;
      case 'mt5-import': $('#mt5File').click(); break;

      // --- AI โค้ช ---
      case 'ai-day': aiDay(t.dataset.date || today()); break;
      case 'news-view': newsView = t.dataset.v; renderNews(false); break;
      case 'news-prev': newsSetWeek(addDays(newsWeek, -7)); break;
      case 'news-next': newsSetWeek(addDays(newsWeek, 7)); break;
      case 'news-day': newsDay = t.dataset.d || ''; renderNewsBody(); break;
      case 'news-goto': { // จากตาราง → การ์ดรายละเอียดของข่าวนั้น
        newsView = 'ai'; newsDay = t.dataset.d || ''; renderNews(false);
        const key = `nc-${t.dataset.d}-${t.dataset.t || 'x'}`;
        setTimeout(() => { const c = document.getElementById(key); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
        break;
      }
      case 'ai-news': aiNews(t.dataset.day || ''); break;
      case 'na-wait': naWaitToggle(); break;
      case 'na-x': naDismissed.add(t.dataset.k || ''); naCheck(); break;
      case 'na-open': { // แตะแถบเตือน: ไปการ์ดข่าวนั้น
        if (locked) break;
        if (modalOpen()) closeModal();
        const d = t.dataset.d || today();
        tab = 'news'; newsView = 'ai'; newsWeek = mondayOf(d); newsDay = d; render(); window.scrollTo(0, 0);
        setTimeout(() => { const c = document.getElementById(`nc-${d}-${t.dataset.t || 'x'}`); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 700);
        break;
      }
      case 'fold': {
        const sec = t.closest('section.fold'); if (!sec) break;
        const key = sec.dataset.fold, on = !sec.classList.contains('open');
        sec.classList.toggle('open', on); t.setAttribute('aria-expanded', on ? 'true' : 'false');
        if (on) foldOpen().add(key); else foldOpen().delete(key);
        foldSave(); break;
      }
      case 'na-settings': goSettings('naSettings'); break;
      case 'go-set': if (/^[a-zA-Z]+$/.test(t.dataset.k || '')) goSettings(t.dataset.k); break;
      case 'na-lead': {
        const m = +t.dataset.m, l = P.nAlert.leads;
        P.nAlert.leads = l.includes(m) ? l.filter(x => x !== m) : parseLeads([...l, m].join(','));
        naSave(); const i = $('#naLeads'); if (i) i.value = P.nAlert.leads.join(', ');
        $$('[data-act="na-lead"]').forEach(b => b.classList.toggle('on', P.nAlert.leads.includes(+b.dataset.m)));
        break;
      }
      case 'ca-toggle': caToggle(); break;
      case 'ca-tf': case 'ca-lead': {
        const k = t.dataset.act === 'ca-tf' ? 'tfs' : 'leads', m = +t.dataset.m, a = P.cAlert[k];
        P.cAlert[k] = (a.includes(m) ? a.filter(x => x !== m) : [...a, m]).sort((x, y) => x - y);
        savePrefs(); t.classList.toggle('on', P.cAlert[k].includes(m)); caCheck();
        if (caOn && (!P.cAlert.tfs.length || !P.cAlert.leads.length)) toast('ยังไม่ได้เลือก TF หรือเวลาเตือน — จะไม่มีการเตือน', 4000);
        break;
      }
      case 'ca-test': naAudioUnlock(); caFire([P.cAlert.tfs[P.cAlert.tfs.length - 1] || 15], Date.now() + 60000, true); break;
      case 'na-test': naAudioUnlock(); naFire({ k: 'test', ts: Date.now() + (P.nAlert.leads[0] || 5) * 60000, evs: [{ date: today(), time: nowTime(), title: 'ทดสอบการเตือนข่าว', forecast: '-', previous: '-' }] }); toast('🔔 ทดสอบการเตือนแล้ว (เสียง/สั่น/ป๊อปอัปตามที่ตั้งไว้)'); break;
      case 'ai-range-open': openAiRange(); break;
      case 'ai-preset': {
        const f = $('#aiRangeForm'); if (!f) break;
        f.elements.to.value = today(); f.elements.from.value = addDays(today(), -(+t.dataset.n - 1));
        drawAiRangeInfo(); break;
      }
      case 'ai-range-go': { const f = $('#aiRangeForm'); if (f) aiRange(f.elements.from.value, f.elements.to.value); break; }
      case 'ai-img': aiImage(id); break;
      case 'plan-check': aiPlanCheck(t); break;
      case 'plan-apply': planApply(); break;
      case 'ai-img-form': {
        // รูปที่เพิ่งแนบยังไม่ได้บันทึก → ต้องบันทึกก่อน (AI ใช้รูปที่บันทึกไว้)
        if (!id || formImgs.some(i => i.isNew) || removedImgs.length) { toast('กด "บันทึก" ออเดอร์ก่อน แล้วเปิดออเดอร์อีกครั้งเพื่อให้ AI ดูรูป', 4000); break; }
        aiImage(id); break;
      }
      case 'rv-ai': { const tid = id; closeReview('replace'); aiImage(tid); break; }
      case 'ai-gallery': tab = 'trades'; tradeView = 'gallery'; tradeScope = 'all'; pages.trades = 1; render(); window.scrollTo(0, 0); break;
      case 'ai-reports': openReports(); break;
      case 'ai-view': viewReport(id); break;
      case 'ai-del': deleteReport(id, t); break;
      case 'ai-eye': { const k = $('#aiKey'); if (k) k.type = k.type === 'password' ? 'text' : 'password'; break; }
      case 'ai-save': {
        const key = $('#aiKey').value.trim(), model = $('#aiModel').value;
        if (key && !/^sk-ant-/.test(key)) return toast('API Key ต้องขึ้นต้นด้วย sk-ant-');
        if (!saveAiCfg({ ...aiCfg(), ...(key ? { key } : {}), model: AI_MODELS[model] ? model : 'claude-opus-5-5' })) return toast('บันทึกไม่ได้ (เบราว์เซอร์ปิดการเก็บข้อมูล)');
        render(); toast('บันทึกการตั้งค่า AI แล้ว ✓'); break;
      }
      case 'ai-test': aiTest(t); break;
      case 'ai-cont': aiContinue(); break;
      case 'ai-clear':
        if (await confirmBox('ลบ API Key ออกจากเครื่องนี้?', 'ลบ Key')) { saveAiCfg({ ...aiCfg(), key: '' }); render(); toast('ลบ Key แล้ว'); }
        break;
      case 'mt5-go': doMt5Import(t); break;
      case 'rm-contract': { const c = { ...S.settings.contracts }; delete c[t.dataset.v]; S.settings.contracts = c; saveSettings(); render(); break; }
      case 'add-contract': {
        const sym = normSym($('#ctSym').value), size = posNum($('#ctSize').value), q = $('#ctQ').value;
        if (!sym || !size) return toast('ใส่คู่เงินและขนาดสัญญา');
        S.settings.contracts = { ...S.settings.contracts, [sym]: { size, q } }; saveSettings(); render(); toast(`เพิ่ม ${sym} แล้ว ✓`); break;
      }
      case 'view-img': showImage(t.src); break;
      case 'rm-img':
        formImgs = formImgs.filter(i => { if (i.id === id && !i.isNew) removedImgs.push(id); return i.id !== id; });
        drawThumbs(); break;

      // --- delete ---
      case 'del-pnl': deleteRecord(t, 'pnl', 'pnlForm', 'ลบรายการนี้และรูปที่แนบ?'); break;
      case 'tag-start': {
        const mon = t.dataset.mon;
        startTag(mon && DATE_RE.test(mon)
          ? S.trades.filter(x => inAcc(x) && x.kind === 'real' && x.date >= mon && x.date <= addDays(mon, 6))
          : filteredTrades());
        break;
      }
      case 'tag-save': saveTag(); break;
      case 'tag-skip': if (tagQ) { tagQ.i++; drawTag(); } break;
      case 'tag-end': endTag(); break;
      case 'tag-img': { const d = await getImg(t.dataset.img); if (d) showImage(d); break; }
      case 'chart-open': openChart(); break;
      case 'chart-close': closeChart(); break;
      case 'chart-tf': if (CHART_TF.some(x => x[0] === t.dataset.tf)) { try { localStorage.setItem(CHART_KEY, JSON.stringify({ tf: t.dataset.tf })); } catch { /* จำไม่ได้ก็ไม่เป็นไร */ } mountChart(); } break;
      case 'merge-open': openMerge(id); break;
      case 'merge-pick': pickMerge(t, id, t.dataset.x); break;
      case 'merge-auto': runAutoMerge(t); break;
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
      case 'del-thb-pnl': {
        const list = legacyThbPnl();
        if (!list.length) break;
        if (!(await confirmBox(`ลบกำไร/ขาดทุนที่ลงเป็นเงินบาท ${list.length} รายการ (รวมรูปที่แนบ)? กู้คืนไม่ได้ ยกเว้นมีไฟล์สำรอง`, 'ลบทิ้ง'))) break;
        const ok = await runBusy(t, 'กำลังลบ...', async () => {
          for (const p of list) { await removeImages(p.imageIds); await store.remove('pnl', p.id); }
          const ids = new Set(list.map(p => p.id));
          S.pnl = S.pnl.filter(p => !ids.has(p.id));
        });
        if (ok) { render(); toast(`ลบแล้ว ${list.length} รายการ ✓`); }
        break;
      }
      case 'cash-view': cashView = t.dataset.v === 'THB' ? 'THB' : 'USD'; pages.cash = 1; render(); break;
      case 'page': {
        const key = t.dataset.key; pages[key] = +t.dataset.p || 1;
        if (key === 'pnl') renderPnlBody(); else if (key === 'trades') renderTradesBody(); else if (key === 'ai') drawAiList(); else render();
        window.scrollTo(0, 0); break;
      }
      case 'save-risk': {
        const lv = $('#lossVal').value.trim(), tv = $('#tgtVal').value.trim();
        const lossV = lv === '' ? 0 : +lv, tgtV = tv === '' ? 0 : +tv;
        if (!(lossV >= 0) || !(tgtV >= 0)) return toast('ตัวเลขไม่ถูกต้อง');
        if ($('#lossUnit').value === 'PCT' && lossV > 100) return toast('เปอร์เซ็นต์ต้องไม่เกิน 100');
        S.settings.lossLimit = { value: lossV, unit: $('#lossUnit').value };
        S.settings.target = { value: tgtV, cur: 'USD' };
        saveSettings(); toast('บันทึกแล้ว ✓'); break;
      }
      case 'add-setup': {
        const inp = $('#newSetup'), v = inp.value.trim().slice(0, 40);
        if (!v) return toast('พิมพ์ชื่อ Setup ก่อน');
        if (S.settings.setups.some(s => s.toLowerCase() === v.toLowerCase())) return toast('มี Setup นี้แล้ว');
        if (BAD_KEYS.has(v)) return toast('ใช้ชื่อนี้ไม่ได้');
        if (S.settings.setups.length >= 50) return toast('Setup ครบ 50 อันแล้ว — ลบอันที่ไม่ใช้ก่อน');
        const g = $('#newSetupG') ? $('#newSetupG').value : '';
        S.settings.setups.push(v);
        S.settings.setupGroups = { ...S.settings.setupGroups, [v]: SG_KEYS.includes(g) ? g : guessSetupGroup(v) };
        saveSettings(); render(); toast(`เพิ่มแล้ว ✓ · กลุ่ม${SG_PLAIN[setupGroupOf(v)]}`); break;
      }
      case 'rm-setup': {
        const v = t.dataset.v;
        S.settings.setups = S.settings.setups.filter(s => s !== v);
        // จำกลุ่มไว้ถ้ายังมีออเดอร์ที่ใช้ Setup นี้ (ตารางวิเคราะห์จะได้อยู่กลุ่มเดิม) ไม่งั้นลบทิ้ง
        if (!S.trades.some(x => x.setups.includes(v))) { const { [v]: _, ...rest } = S.settings.setupGroups; S.settings.setupGroups = rest; }
        if (Object.prototype.hasOwnProperty.call(S.settings.setupDesc || {}, v)) { const { [v]: _d, ...rd } = S.settings.setupDesc; S.settings.setupDesc = rd; }
        saveSettings(); render(); break;
      }
      case 'mv-setup': {
        const v = t.dataset.v, cur = setupGroupOf(v);
        openModal(`<h2>🎯 ${esc(v)}</h2>
          <label class="lbl">คำอธิบาย / กฎของ Setup นี้ <small class="muted">(AI ใช้จับคู่ตอนเช็คแผน · ไม่เกิน ${SD_MAX} ตัวอักษร)</small></label>
          <textarea id="sdText" rows="4" maxlength="${SD_MAX}" placeholder="เช่น ราคากวาด Low เดิม (Sweep) → CHoCH บน M5 → เข้าที่ OB ที่เกิด CHoCH · SL ใต้ Low ที่กวาด · TP Swing High ถัดไป">${esc(setupDescOf(v))}</textarea>
          <div class="actions"><span class="grow"></span><button class="btn primary" data-act="sd-save" data-v="${esc(v)}">บันทึกคำอธิบาย</button></div>
          <div class="lbl">ย้ายไปกลุ่ม</div>
          <div class="menu-list">${SETUP_GROUPS.map(([k, l]) => `<button class="menu-btn" data-act="mv-setup-to" data-v="${esc(v)}" data-g="${k}" ${k === cur ? 'disabled' : ''}><div><b>${l}</b>${k === cur ? '<small>อยู่กลุ่มนี้แล้ว</small>' : ''}</div></button>`).join('')}</div>
          <div class="actions"><span class="grow"></span><button class="btn" data-act="close">ยกเลิก</button></div>`);
        break;
      }
      case 'sd-save': {
        const v = t.dataset.v, el = $('#sdText'); if (!el || !v || BAD_KEYS.has(v)) break;
        const txt = el.value.trim().slice(0, SD_MAX), { [v]: _, ...rest } = S.settings.setupDesc || {};
        S.settings.setupDesc = txt ? { ...rest, [v]: txt } : rest;
        saveSettings(); closeModal(); render(); toast(txt ? 'บันทึกคำอธิบายแล้ว ✓' : 'ลบคำอธิบายแล้ว'); break;
      }
      case 'mv-setup-to': {
        const v = t.dataset.v, g = t.dataset.g;
        if (!SG_KEYS.includes(g)) break;
        S.settings.setupGroups = { ...S.settings.setupGroups, [v]: g };
        saveSettings(); closeModal(); render(); toast(`ย้าย ${v} → กลุ่ม${SG_PLAIN[g]}`); break;
      }
      case 'hist-restore': {
        e.preventDefault(); // ปุ่มอยู่ใน <summary> — ไม่ต้องเปิด/ปิดรายละเอียด
        // ระบุด้วยเวลา (ไม่ใช่ลำดับ) — ถ้ามีประวัติใหม่เข้ามาระหว่างนั้น ลำดับจะเลื่อน
        const x = histLoad().find(h => String(h.at) === t.dataset.at); if (!x) { toast('ไม่พบรายการนี้แล้ว ลองใหม่'); render(); break; }
        const diff = histDiff(x.data);
        if (!diff.length) { toast('ค่านี้เหมือนปัจจุบันอยู่แล้ว'); break; }
        if (!(await confirmBox(`กู้คืนค่าตั้งค่าจาก ${new Date(x.at).toLocaleString('th-TH')}? จะเปลี่ยน: ${diff.join(', ')} (ค่าปัจจุบันยังอยู่ในประวัติ กู้กลับได้)`, 'กู้คืน'))) break;
        histRecord('sync'); // เก็บค่าปัจจุบันไว้ก่อน (ถ้ายังไม่มีในประวัติ) — ไม่ถูกรวมกับรายการแก้ไข
        applyMeta({ ...JSON.parse(JSON.stringify(x.data)), sgVer: S.settings.sgVer });
        saveSettings(); render(); toast('กู้คืนค่าตั้งค่าแล้ว ✓'); break;
      }
      case 'fav-apply': {
        const f = S.settings.setupFavs[+t.dataset.i], box = $('#setupChips'); if (!f || !box) break;
        const chips = $$('.chip', box);
        chips.forEach(b => b.classList.toggle('on', f.setups.includes(b.dataset.v)));
        const sideSeg = $('#tradeForm .seg[data-name="side"]');
        if (f.side && sideSeg) {
          $$('button', sideSeg).forEach(b => b.classList.toggle('active', b.dataset.v === f.side));
          $('input[type=hidden]', sideSeg).value = f.side; updateRR();
        }
        const miss = f.setups.filter(s => !chips.some(b => b.dataset.v === s));
        toast(miss.length ? `เลือกชุดแล้ว · ไม่พบ: ${miss.join(', ')} (ถูกลบจากรายการ)` : 'เลือกชุดโปรดแล้ว ✓'); break;
      }
      case 'fav-save': {
        const sel = sortSetups($$('#setupChips .chip.on').map(b => b.dataset.v).filter(s => !sideOfSetup(s)));
        if (!sel.length) return toast('เลือก Setup ก่อน แล้วค่อยกดบันทึกเป็นชุดโปรด');
        const sv = ($('#tradeForm input[name="side"]') || {}).value, side = sv === 'sell' ? 'sell' : sv === 'buy' ? 'buy' : null;
        const nf = { name: sel.join(' + ').slice(0, 80), setups: sel, side };
        if (S.settings.setupFavs.some(f => favKey(f) === favKey(nf))) return toast('มีชุดนี้อยู่แล้ว');
        if (S.settings.setupFavs.length >= MAX_FAVS) return toast(`ชุดโปรดครบ ${MAX_FAVS} ชุดแล้ว — ลบได้ในตั้งค่า`);
        S.settings.setupFavs = [...S.settings.setupFavs, nf];
        saveSettings();
        const bar = $('#setupFavs'); if (bar) bar.outerHTML = favBarHtml();
        toast(`บันทึกชุดโปรดแล้ว ⭐ ${side ? `(${side.toUpperCase()})` : ''}`); break;
      }
      case 'fav-rm': {
        const f = S.settings.setupFavs[+t.dataset.i]; if (!f) break;
        const key = favKey(f);
        if (!(await confirmBox(`ลบชุดโปรด "${SIDE_ICON[f.side] || ''}${f.name}"?`, 'ลบ'))) break;
        S.settings.setupFavs = S.settings.setupFavs.filter(x => favKey(x) !== key); saveSettings(); render(); break;
      }
      case 'sg-multi': {
        const g = t.dataset.g; if (!SG_KEYS.includes(g) || g === 'other') break;
        S.settings.sgMulti = { ...S.settings.sgMulti, [g]: sgSingle(g) };
        saveSettings(); render(); toast(`กลุ่ม${SG_PLAIN[g]}: ${sgSingle(g) ? 'เลือกได้ 1 อัน' : 'เลือกได้หลายอัน'}`); break;
      }
      case 'export': doExport(t); break;
      case 'export-now': doExport(t, true); break;
      case 'snooze-backup': S.settings.backupSnooze = Date.now() + 3 * DAY_MS; saveSettings(); render(); toast('จะเตือนอีกครั้งใน 3 วัน'); break;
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

  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.act === 'fold') { e.preventDefault(); e.target.click(); }
  });

  document.addEventListener('input', e => {
    // ติ๊ก Checklist เอง → ข้อนั้นไม่ถูกติ๊กอัตโนมัติทับอีก
    if (e.target.dataset && e.target.dataset.ck !== undefined) {
      const it = ckItems[+e.target.dataset.ck];
      if (it) { it.ok = e.target.checked; it.touched = true; it.user = true; }
      updateRR(); return;
    }
    if (e.target.id === 'ckOn') { ckEnabled = e.target.checked; updateRR(); return; }
    if (e.target.id === 'whyOn') { $('#whyBox').classList.toggle('on', e.target.checked); $('#whyBody').classList.toggle('hidden', !e.target.checked); return; }
    const id = e.target.id;
    if (id === 'pq') { pnlQuery = e.target.value; pages.pnl = 1; renderPnlBody(); }
    else if (id === 'tq') { tradeQuery = e.target.value; pages.trades = 1; renderTradesBody(); }
    else if (e.target.closest('#tradeForm')) updateRR();
    else if (e.target.closest('#calcForm')) updateLot();
    else if (e.target.closest('#mt5Form')) drawMt5Preview();
    else if (e.target.closest('#aiRangeForm')) drawAiRangeInfo();
    if (id === 'lcRisk' || id === 'lcMode') {
      if (posNum($('#lcRisk').value)) P.riskVal = +$('#lcRisk').value;
      P.riskMode = $('#lcMode').value === 'usd' ? 'usd' : 'pct';
      savePrefs();
    }
  });

  document.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'imgInput') { addFiles([...e.target.files]); e.target.value = ''; }
    else if (id === 'importFile') { doImport(e.target.files[0]); e.target.value = ''; }
    else if (id === 'accountSel') { P.account = e.target.value; savePrefs(); resetPages(); render(); }
    else if (id === 'tfSetup') { tradeSetup = e.target.value; pages.trades = 1; renderTradesBody(); }
    else if (id === 'tfSym') { tradeSym = e.target.value; pages.trades = 1; renderTradesBody(); }
    else if (id === 'tfSess') { tradeSess = e.target.value; pages.trades = 1; renderTradesBody(); }
    else if (id === 'tfOut') { tradeOut = e.target.value; pages.trades = 1; renderTradesBody(); }
    else if (id === 'tfKind') { P.tradeKind = e.target.value; savePrefs(); pages.trades = 1; renderTradesBody(); }
    else if (id === 'aiTest') { P.aiTest = e.target.checked; savePrefs(); toast(P.aiTest ? 'รวมออเดอร์ทดสอบในการวิเคราะห์ ✓' : 'วิเคราะห์เฉพาะออเดอร์จริง'); }
    else if (id === 'mt5File') { readMt5File(e.target.files[0]); e.target.value = ''; }
    else if (id === 'naOn') { P.nAlert.on = e.target.checked; naSave(); toast(P.nAlert.on ? 'เปิดการเตือนข่าว ✓' : 'ปิดการเตือนข่าวแล้ว'); }
    else if (id === 'caSound') { P.cAlert.sound = e.target.checked; savePrefs(); if (P.cAlert.sound) naAudioUnlock(); }
    else if (id === 'caVib') { P.cAlert.vib = e.target.checked; savePrefs(); }
    else if (id === 'caNotif') {
      const box = e.target;
      if (!box.checked) { P.cAlert.notif = false; savePrefs(); }
      else Promise.resolve(Notification.permission === 'granted' ? 'granted' : Notification.requestPermission()).then(p => {
        P.cAlert.notif = p === 'granted'; savePrefs(); box.checked = P.cAlert.notif;
        toast(P.cAlert.notif ? 'เปิดป๊อปอัปแจ้งเตือนแล้ว ✓' : 'ไม่ได้รับอนุญาต — เปิดสิทธิ์ Notifications ในตั้งค่าเว็บไซต์ของ Chrome', 4000);
      }).catch(() => { box.checked = false; });
    }
    else if (id === 'naAll') { P.nAlert.all = e.target.value === 'all'; naSave(); }
    else if (id === 'naSound') { P.nAlert.sound = e.target.checked; naSave(); if (P.nAlert.sound) naAudioUnlock(); }
    else if (id === 'naLeads') {
      P.nAlert.leads = parseLeads(e.target.value); naSave(); e.target.value = P.nAlert.leads.join(', ');
      $$('[data-act="na-lead"]').forEach(b => b.classList.toggle('on', P.nAlert.leads.includes(+b.dataset.m)));
      toast(P.nAlert.leads.length ? `เตือนก่อน ${P.nAlert.leads.join(', ')} นาที ✓` : 'ไม่ได้ตั้งเวลาเตือน (ใส่ตัวเลข 1–180)');
    }
    else if (id === 'naNotif') {
      const box = e.target;
      if (!box.checked) { P.nAlert.notif = false; naSave(); }
      else Promise.resolve(Notification.permission === 'granted' ? 'granted' : Notification.requestPermission()).then(p => {
        P.nAlert.notif = p === 'granted'; naSave(); box.checked = P.nAlert.notif;
        toast(P.nAlert.notif ? 'เปิดป๊อปอัปแจ้งเตือนแล้ว ✓' : 'ไม่ได้รับอนุญาต — เปิดสิทธิ์ Notifications ในตั้งค่าเว็บไซต์ของ Chrome', 4000);
        if (tab === 'settings') render();
      }).catch(() => { box.checked = false; });
    }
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
    if (review && !dialogOpen()) {
      if (e.key === 'ArrowLeft') { moveReview(-1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { moveReview(1); e.preventDefault(); }
      else if (e.key === 'Escape') closeReview();
      return;
    }
    if (e.key !== 'Escape') return;
    if (chartOpen()) closeChart();
    else if (viewerOpen()) hideViewer();
    else if (dialogOpen()) closeDialog(false);
    else if (modalOpen()) { if (isFormModal()) askCloseForm(); else closeModal(); }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if ($('#app').classList.contains('hidden')) return;
    // กลับเข้าแอป: ขอกันจอดับใหม่ (ระบบปล่อยเองเมื่อออกจากแอป) + โหลดเวลาข่าวล่าสุด
    if (naWait && (!naWake || naWake.released) && navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (naWait) naWake = w; else w.release().catch(() => {}); }, () => {});
    if (caOn && (!caWake || caWake.released) && navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (caOn) caWake = w; else w.release().catch(() => {}); }, () => {});
    caCheck();
    naLoad();
    const cfg = pinCfg();
    if (cfg && !locked && hiddenAt && Date.now() - hiddenAt >= (cfg.after || 0) * 60000) lockApp();
    scheduleRender();
  });

  // เบราว์เซอร์ให้เล่นเสียงได้หลังผู้ใช้แตะหน้าจอ: ปลดล็อกเสียงตั้งแต่แตะครั้งแรก
  document.addEventListener('pointerdown', () => { if ((P.nAlert.on && P.nAlert.sound) || (caOn && P.cAlert.sound)) naAudioUnlock(); }, { passive: true });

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
  function showApp() { if (pinCfg()) lockApp(); show('app'); naStart(); }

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
    receiveMeta(meta);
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
      unsubs.push(store.watchDoc('meta', 'settings', (m, fromCache) => {
        const before = JSON.stringify(S.settings);
        receiveMeta(m, fromCache);
        // วาดใหม่เฉพาะเมื่อค่าเปลี่ยนจริง (สถานะแคช/ยืนยันการเขียนเปลี่ยนอย่างเดียว ไม่ต้องวาด — กันช่องที่กำลังพิมพ์หาย)
        if (firstMeta) { firstMeta = false; done(); } else if (JSON.stringify(S.settings) !== before) scheduleRender();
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
          stopWatch(); closeModal(); closeReview('none'); hideViewer(true); imgCache.clear();
          S.reports = []; S.reportsLoaded = false;
          if (!u) { locked = false; closePin(); naEvents = []; naCheck(); show('login'); return; }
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
