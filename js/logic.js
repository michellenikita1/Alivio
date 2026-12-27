/* Alivio: pure rules and sums. No screen or storage code here, so it can be tested on its own. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SCHEMA = 2, DEFAULT_RATE = 16.5;
  const PROJECT_STAGES = ['Idea', 'Building', 'Testing', 'Live', 'Paused'];
  const MODELS = ['One-off download', 'Subscription', 'Service', 'Other'];
  const CATEGORIES = ['Domain', 'Hosting', 'Tools/subscriptions', 'Ads', 'Design', 'Fees', 'Other'];
  const PHASES = ['Find the idea', 'Test', 'Go all in'];
  const METRICS = [['leads', 'Leads'], ['conversations', 'Conversations'], ['demos', 'Demos'], ['sales', 'Sales'], ['short', 'Short posts'], ['long', 'Long posts'], ['signups', 'Form sign-ups']];
  const CHEST = ['c', 'h', 'e', 's', 't'];

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const pad = n => String(n).padStart(2, '0');
  // Local date on purpose: toISOString() would give yesterday's date just after midnight in Johannesburg.
  const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && localDate(toDate(s)) === s;
  const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
  const lastSunday = (today = localDate()) => { const d = toDate(today); d.setDate(d.getDate() - d.getDay()); return localDate(d); };

  // Accepts "1 234,56", "1,234.56", "R399" and "16,5" (phones set to South Africa type a comma).
  function parseNum(v, commaIsDecimal) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    let s = String(v == null ? '' : v).replace(/[R$\s\u00a0]/gi, '');
    if (!s) return null;
    if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (s.includes(',')) s = !commaIsDecimal && /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
  }
  const toZAR = (amount, cur, rate) => (cur === 'USD' ? amount * rate : amount);

  function monthlyCharges(e, today) {
    const start = toDate(e.date), end = e.ended && e.ended < today ? e.ended : today, out = [];
    for (let k = 0; k < 1200; k++) {
      const y = start.getFullYear(), m = start.getMonth() + k, last = new Date(y, m + 1, 0).getDate();
      const d = localDate(new Date(y, m, Math.min(start.getDate(), last)));
      if (d > end) break;
      out.push(d);
    }
    return out;
  }
  const charges = (e, today) => (e.monthly ? monthlyCharges(e, today) : [e.date]).map(date => ({ date, zar: toZAR(e.amount, e.cur, e.rate) }));

  function money(p, today = localDate()) {
    const sum = a => a.reduce((x, y) => x + y, 0);
    const spent = sum(p.expenses.flatMap(e => charges(e, today).map(c => c.zar)));
    const running = sum(p.expenses.filter(e => e.monthly && e.date <= today && (!e.ended || e.ended >= today)).map(e => toZAR(e.amount, e.cur, e.rate)));
    const gross = sum(p.income.map(i => toZAR(i.gross, i.cur, i.rate)));
    const fees = sum(p.income.map(i => toZAR(i.fees, i.cur, i.rate)));
    const income = gross - fees;
    return { budget: p.budget, spent, left: p.budget - spent, running, gross, fees, income, profit: income - spent, sales: p.income.length };
  }
  function totals(projects, today) {
    const t = { budget: 0, spent: 0, left: 0, running: 0, gross: 0, fees: 0, income: 0, profit: 0, sales: 0 };
    projects.forEach(p => { const m = money(p, today); for (const k in t) t[k] += m[k]; });
    return t;
  }
  function byMonth(projects, today = localDate(), n = 6) {
    const now = toDate(today), out = [];
    for (let i = n - 1; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); out.push({ key: localDate(d).slice(0, 7), spent: 0, income: 0 }); }
    const at = d => out.find(m => m.key === d.slice(0, 7));
    projects.forEach(p => {
      p.expenses.forEach(e => charges(e, today).forEach(c => { const m = at(c.date); if (m) m.spent += c.zar; }));
      p.income.forEach(i => { const m = at(i.date); if (m) m.income += toZAR(i.gross - i.fees, i.cur, i.rate); });
    });
    return out;
  }

  // Weeks are steps, not deadlines. Nothing here compares a step with the calendar.
  const active = p => !p.archived && p.stage !== 'Paused';
  const thisWeek = p => p.tasks.filter(t => !t.done && t.week <= p.week);
  function stretch(p) { p.weeks = Math.max(p.weeks, p.week, ...p.tasks.map(t => t.week)); }
  function startNextWeek(p) {
    p.week++;
    p.tasks.forEach(t => { if (!t.done && t.week < p.week) { t.week = p.week; t.carried = true; } });
    stretch(p);
  }
  function pushTask(p, t) { t.week = Math.max(t.week, p.week) + 1; t.today = false; stretch(p); }
  function pushFrom(p, week) { p.tasks.forEach(t => { if (!t.done && t.week >= week) { t.week++; if (t.week > p.week) t.today = false; } }); stretch(p); }
  function moveWithin(p, id, dir, groupIds) {
    const other = groupIds[groupIds.indexOf(id) + dir];
    if (!other) return;
    const a = p.tasks.findIndex(t => t.id === id), b = p.tasks.findIndex(t => t.id === other);
    [p.tasks[a], p.tasks[b]] = [p.tasks[b], p.tasks[a]];
  }
  function progress(p) {
    const phaseOf = {}; p.stages.forEach(s => { phaseOf[s.id] = s.phase; });
    const phases = PHASES.map((name, i) => {
      const ts = p.tasks.filter(t => phaseOf[t.stageId] === i), done = ts.filter(t => t.done).length;
      return { name, total: ts.length, done, pct: ts.length ? done / ts.length : 0 };
    });
    const done = p.tasks.filter(t => t.done).length, total = p.tasks.length;
    const current = phases.findIndex(f => f.total && f.done < f.total);
    return { phases, done, total, pct: total ? done / total : 0, current };
  }

  function waitlist(w) {
    const rows = w.rows.map(r => ({ ...r, clickRate: r.visitors ? r.clicks / r.visitors : null, signRate: r.visitors ? r.signups / r.visitors : null, value: r.visitors ? r.price * r.signups / r.visitors : null }));
    const signups = rows.reduce((a, r) => a + r.signups, 0), visitors = rows.reduce((a, r) => a + r.visitors, 0);
    const best = {};
    ['USD', 'ZAR'].forEach(cur => {
      const c = rows.filter(r => r.cur === cur && r.signups > 0 && r.value != null).sort((a, b) => b.value - a.value)[0];
      if (c) best[cur] = c.id;
    });
    const verdict = signups >= w.target ? 'go' : signups >= w.stop ? 'adjust' : 'stop';
    return { rows, signups, visitors, best, verdict, pct: w.target ? Math.min(1, signups / w.target) : 0 };
  }

  function wishes(state, today) {
    const profit = totals(state.projects, today).profit;
    const spent = state.wishes.filter(w => w.got).reduce((a, w) => a + w.paid, 0);
    const pot = Math.max(0, profit) * state.settings.wishShare / 100 - spent;
    let left = Math.max(0, pot);
    const rows = state.wishes.filter(w => !w.got).map(w => {
      const cost = toZAR(w.value, w.cur, w.rate), has = Math.min(left, cost);
      left -= has;
      return { ...w, cost, has, togo: cost - has, pct: cost ? has / cost : 1 };
    });
    return { profit, pot, rows, got: state.wishes.filter(w => w.got) };
  }
  // Average kept per real sale once there are sales; until then, the planned price.
  function perSale(p, rate) {
    if (!p) return null;
    const share = 1;
    if (p.income.length) { const m = money(p); return m.income > 0 ? { zar: m.income / p.income.length * share, real: true } : null; }
    if (p.priceZAR > 0) return { zar: p.priceZAR, real: false };
    if (p.priceUSD > 0) return { zar: p.priceUSD * rate, real: false };
    return null;
  }

  // ---- Clean anything that is loaded or imported, so a damaged file can't break the app.
  const str = (v, max = 20000) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);
  const num = (v, d = 0) => { const n = parseNum(v); return n == null ? d : n; };
  const pos = (v, d = 0) => Math.max(0, num(v, d));
  const id = v => (/^[\w-]{1,60}$/.test(v) ? v : uid());
  const arr = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
  const cur = v => (v === 'USD' ? 'USD' : 'ZAR');
  const date = v => (isDate(v) ? v : localDate());
  const week = v => Math.min(520, Math.max(1, Math.round(num(v, 1))));
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const rateOf = v => { const n = num(v, 0); return n > 0 ? n : DEFAULT_RATE; };

  function cleanProject(p) {
    let stages = arr(p.stages).map(s => ({ id: id(s.id), name: str(s.name, 80) || 'Stage', phase: Math.min(2, Math.max(0, Math.round(num(s.phase)))) }));
    if (!stages.length) stages = [{ id: 's1', name: 'Steps', phase: 0 }];
    const ok = new Set(stages.map(s => s.id)), w = p.waitlist || {};
    const out = {
      id: id(p.id), name: str(p.name, 120) || 'Untitled', promise: str(p.promise, 400), buyer: str(p.buyer, 300), model: pick(p.model, MODELS, 'Other'),
      priceUSD: pos(p.priceUSD), priceZAR: pos(p.priceZAR), launchUSD: pos(p.launchUSD), launchZAR: pos(p.launchZAR),
      stage: pick(p.stage, PROJECT_STAGES, 'Idea'), next: str(p.next, 400), rules: str(p.rules, 1000), stores: str(p.stores, 300),
      discoverId: str(p.discoverId, 60), archived: !!p.archived, created: date(p.created), template: str(p.template, 30), week: week(p.week), weeks: week(p.weeks || 8), stages,
      tasks: arr(p.tasks).map(t => ({ id: id(t.id), stageId: ok.has(t.stageId) ? t.stageId : stages[0].id, title: str(t.title, 300) || 'Step', week: week(t.week), done: !!t.done, doneAt: isDate(t.doneAt) ? t.doneAt : '', today: !!t.today, carried: !!t.carried, notes: str(t.notes), learnt: str(t.learnt), g: str(t.g, 40) })),
      budget: pos(p.budget),
      expenses: arr(p.expenses).map(e => ({ id: id(e.id), date: date(e.date), item: str(e.item, 200), cat: pick(e.cat, CATEGORIES, 'Other'), amount: pos(e.amount), cur: cur(e.cur), rate: rateOf(e.rate), monthly: !!e.monthly, ended: isDate(e.ended) ? e.ended : '' })),
      income: arr(p.income).map(i => ({ id: id(i.id), date: date(i.date), store: str(i.store, 100), gross: pos(i.gross), fees: pos(i.fees), cur: cur(i.cur), rate: rateOf(i.rate), note: str(i.note, 500) })),
      waitlist: { target: pos(w.target, 150) || 150, stop: pos(w.stop, 75), rows: arr(w.rows).map(r => ({ id: id(r.id), price: pos(r.price), cur: cur(r.cur), visitors: pos(r.visitors), clicks: pos(r.clicks), signups: pos(r.signups), note: str(r.note, 300) })) },
      weekly: arr(p.weekly).map(k => { const o = { id: id(k.id), date: date(k.date), note: str(k.note, 1000) }; METRICS.forEach(([m]) => { o[m] = pos(k[m]); }); return o; })
    };
    stretch(out);
    return out;
  }
  function clean(d) {
    d = d && typeof d === 'object' ? d : {};
    const s = d.settings || {};
    return {
      schema: SCHEMA,
      settings: { name: str(s.name, 40), rate: rateOf(s.rate), rateUpdated: isDate(s.rateUpdated) ? s.rateUpdated : '', lastBackup: isDate(s.lastBackup) ? s.lastBackup : '', firstUse: date(s.firstUse), wishShare: Math.min(100, pos(s.wishShare, 100)), wishProject: str(s.wishProject, 60), chestPass: Math.min(5, Math.max(1, Math.round(num(s.chestPass, 3)))), hideInstall: !!s.hideInstall },
      projects: arr(d.projects).map(cleanProject),
      ideas: arr(d.ideas).map(i => ({ id: id(i.id), title: str(i.title, 200) || 'Idea', note: str(i.note), buyer: str(i.buyer, 300), model: pick(i.model, MODELS, 'Other'), priceUSD: pos(i.priceUSD), priceZAR: pos(i.priceZAR), discoverId: str(i.discoverId, 60), created: date(i.created), archived: !!i.archived, chest: Object.fromEntries(CHEST.map(k => { const c = (i.chest || {})[k] || {}; return [k, { on: !!c.on, text: str(c.text, 1000) }]; })) })),
      discover: arr(d.discover).map(x => ({ id: id(x.id), title: str(x.title,120), category: pick(x.category, ['Marketing','Design','Spreadsheets','Productivity','Services','Other'], 'Other'), buyer: str(x.buyer,180), problem: str(x.problem,350), workflow: str(x.workflow,350), test: str(x.test,350), model: pick(x.model, MODELS, 'Other'), source: pick(x.source, ['Starter','AI'], 'Starter'), status: pick(x.status, ['new','liked','saved','notfor'], 'new') })).filter(x => x.title),
      wishes: arr(d.wishes).map(w => ({ id: id(w.id), name: str(w.name, 200) || 'Wish', why: str(w.why, 1000), emoji: str(w.emoji, 8), value: pos(w.value), cur: cur(w.cur), rate: rateOf(w.rate), link: /^https?:\/\//i.test(w.link || '') ? str(w.link, 1000) : '', photo: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(w.photo || '') ? w.photo : '', got: !!w.got, gotAt: isDate(w.gotAt) ? w.gotAt : '', paid: pos(w.paid) })),
      guide: arr(d.guide).map(g => ({ id: id(g.id), title: str(g.title, 120) || 'Notes', text: str(g.text, 40000) }))
    };
  }
  function readFile(text) {
    let j; try { j = JSON.parse(text); } catch (e) { throw new Error("That file isn't an Alivio backup. Choose the .json file you exported."); }
    if (!j || !['alivio', 'wildly'].includes(j.app) || !j.data) throw new Error("That file isn't an Alivio backup. Choose the .json file you exported.");
    if (j.schema > SCHEMA) throw new Error('This backup comes from a newer version of Alivio. Update the app first, then try again.');
    return { data: clean(j.data), hasSettings: !!j.data.settings, kind: j.kind || 'backup' };
  }
  function merge(state, data) {
    let added = 0;
    ['projects', 'ideas', 'wishes', 'guide', 'discover'].forEach(k => { const have = new Set(state[k].map(x => x.id)); data[k].forEach(x => { if (!have.has(x.id)) { state[k].push(x); added++; } }); });
    return added;
  }
  const backupDue = (s, today = localDate()) => daysBetween(s.lastBackup || s.firstUse, today) >= 7;

  function fmtZAR(n) { const a = Math.round(Math.abs(n) * 100) / 100; return (n < 0 && a ? '-R' : 'R') + a.toLocaleString('en-US', { minimumFractionDigits: a % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function fmtUSD(n) { return '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }

  function prompt(p, t, guide, rate) {
    const st = p.stages.find(s => s.id === t.stageId), g = guide || {}, L = [];
    const price = (z, u) => [z ? fmtZAR(z) : '', u ? fmtUSD(u) : ''].filter(Boolean).join(' / ') || 'not decided yet';
    L.push("I'm building a side hustle in about 4-5 hours a week. I'm a marketer, not a developer. Please help me finish one step.", '', '## My project', `- Name: ${p.name}`);
    if (p.promise) L.push(`- Promise: ${p.promise}`);
    if (p.buyer) L.push(`- Who buys it: ${p.buyer}`);
    L.push(`- Model: ${p.model}`, `- Price: ${price(p.priceZAR, p.priceUSD)}`);
    if (p.launchZAR || p.launchUSD) L.push(`- Launch price: ${price(p.launchZAR, p.launchUSD)}`);
    if (p.stores) L.push(`- Where it sells: ${p.stores}`);
    L.push(`- Status: ${p.stage}, week ${p.week} of ${p.weeks}`);
    if (p.rules) L.push(`- Rules I must keep: ${p.rules}`);
    L.push('', '## The step', `- Stage: ${st ? st.name : ''}`, `- Step: ${t.title}`);
    if (g.why) L.push(`- Why it matters: ${g.why}`);
    if (t.notes.trim()) L.push('', '## My notes', t.notes.trim());
    if (t.learnt.trim()) L.push('', "## What I've learnt so far", t.learnt.trim());
    L.push('', '## What I need', 'Ask me up to 3 questions if something important is missing. Then give me:', '1. The simplest way to finish this step, in short numbered steps.', '2. A ready-to-use draft or example made for my project.', '3. One thing to watch out for.', '', 'Use plain English and free tools first. If a paid option is better, name it and its cost, but keep the free route as the plan.');
    return L.join('\n');
  }

  return { SCHEMA, DEFAULT_RATE, PROJECT_STAGES, MODELS, CATEGORIES, PHASES, METRICS, CHEST, uid, localDate, toDate, isDate, daysBetween, lastSunday, parseNum, toZAR, charges, money, totals, byMonth, active, thisWeek, stretch, startNextWeek, pushTask, pushFrom, moveWithin, progress, waitlist, wishes, perSale, clean, cleanProject, readFile, merge, backupDue, fmtZAR, fmtUSD, prompt };
});
