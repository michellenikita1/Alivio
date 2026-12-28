/* Alivio: screens and actions. Anything typed by the user goes through esc() before it reaches the page. */
(function () {
'use strict';
const L = Logic, G = Guide, $ = s => document.querySelector(s);
const VERSION = '1.3.0';
Object.assign(G.items, Tiny.byKey);
G.templates.push({id:'tiny',name:'Tiny Apps',about:'11 steps from micro-behaviour to paid pilot',model:'Subscription'});
const previousStart = G.start;
G.start = id => id === 'tiny' ? Tiny.start() : previousStart(id);
let aiEndpoint = '', aiToken = '', aiBusy = false;
const stepAnswers = new Map();
let S, ui = { group: 'week', edit: false, open: {}, metric: 'leads', refQ: '', refCat: '' }, installEvt = null, timer = null;
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const Z = L.fmtZAR, amt = x => (x.cur === 'USD' ? L.fmtUSD : Z);
const pct = n => (n == null ? '–' : (n * 100).toFixed(n * 100 % 1 && n < .1 ? 1 : 0) + '%');
const niceDate = d => L.toDate(d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
const P = id => S.projects.find(p => p.id === id);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- Icons
const I = Object.fromEntries(Object.entries({
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  projects: '<rect x="4" y="4" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/>',
  ideas: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
  discover: '<circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.1 5.5-5.5 2.1 2.1-5.5z"/>',
  tiny: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  money: '<path d="M4 19h16M7 16v-4M12 16V7M17 16v-7"/>',
  wishes: '<path d="M7 18a4 4 0 0 1-.6-8 5.5 5.5 0 0 1 10.6-1A4.5 4.5 0 0 1 17 18z"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  book: '<path d="M12 6c-2-1.5-5-1.5-8-1v13c3-.5 6-.5 8 1 2-1.5 5-1.5 8-1V5c-3-.5-6-.5-8 1zM12 6v13"/>',
  back: '<path d="m14 6-6 6 6 6"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', star: '<path d="m12 4 2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z"/>',
  up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>', more: '<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>', edit: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>'
}).map(([k, v]) => [k, `<svg viewBox="0 0 24 24" aria-hidden="true">${v}</svg>`]));

// ---------- Saving
const chan = 'BroadcastChannel' in window ? new BroadcastChannel('alivio') : null;
let queue = Promise.resolve();
function save() {
  const copy = JSON.stringify(S);
  queue = queue.then(() => Store.save(JSON.parse(copy))).then(() => chan && chan.postMessage('saved')).catch(e => { console.error(e); toast("Alivio couldn't save that. Export a backup now, then check your phone's storage."); });
  return queue;
}
const later = () => { clearTimeout(timer); timer = setTimeout(() => { timer = null; save(); }, 350); };
const flush = () => { if (timer) { clearTimeout(timer); timer = null; save(); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('pagehide', flush);
if (chan) chan.onmessage = async () => { if (timer || $('#sheet').open) return; S = L.clean(await Store.load()); if (!/^(TEXTAREA|INPUT)$/.test((document.activeElement || {}).tagName)) render(); };
const commit = () => { save(); render(); };
let toastT, undoFn;
function toast(msg, undo) {
  undoFn = undo || null; clearTimeout(toastT);
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`; t.classList.add('show');
  toastT = setTimeout(() => t.classList.remove('show'), undo ? 7000 : 3800);
}
function change(msg, fn) { flush(); const before = JSON.stringify(S); fn(); commit(); toast(msg, () => { S = JSON.parse(before); commit(); toast('Undone'); }); }

// ---------- Forms (bottom sheets)
let sheetSave = null;
function sheet(o) {
  const v = o.vals || {};
  const field = f => {
    if (f.html) return f.html;
    const val = v[f.k] == null ? '' : v[f.k], a = `name="${f.k}" id="f-${f.k}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}`, hint = f.hint ? `<small>${esc(f.hint)}</small>` : '';
    if (f.t === 'check') return `<label class="ck"><input type="checkbox" ${a} ${val ? 'checked' : ''}>${esc(f.l)}</label>`;
    let inp;
    if (f.t === 'area') inp = `<textarea ${a}>${esc(val)}</textarea>`;
    else if (f.t === 'select') inp = `<select ${a}>${f.o.map(x => { const [k, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}" ${String(k) === String(val) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
    else if (f.t === 'num') inp = `<input ${a} inputmode="decimal" autocomplete="off" value="${esc(val === 0 && !f.zero ? '' : val)}">`;
    else inp = `<input ${a} type="${f.t || 'text'}" autocomplete="off" value="${esc(val)}">`;
    return `<label class="f" data-f="${f.k}">${esc(f.l)}${inp}${hint}</label>`;
  };
  const body = o.fields.map(f => (Array.isArray(f) ? `<div class="two">${f.map(field).join('')}</div>` : field(f))).join('');
  const d = $('#sheet');
  d.innerHTML = `<form novalidate><div class="sh"><h2>${esc(o.title)}</h2><button type="button" class="ico" data-act="closeSheet" aria-label="Close">${I.close}</button></div>${o.intro ? `<p class="muted" style="margin-bottom:14px">${esc(o.intro)}</p>` : ''}${body}<div class="err" role="alert"></div>${o.save ? `<button class="btn full">${esc(o.ok || 'Save')}</button>` : ''}${o.del ? `<button type="button" class="btn bad full mt" data-act="sheetDel">${esc(o.delText || 'Delete')}</button>` : ''}</form>`;
  const form = d.querySelector('form'), el = k => form.querySelector('#f-' + k), flat = o.fields.flat().filter(f => f.k);
  const read = () => { const r = {}; flat.forEach(f => { const x = el(f.k); r[f.k] = f.t === 'check' ? x.checked : f.t === 'num' ? L.parseNum(x.value, f.rate) : x.value.trim(); }); return r; };
  const sync = () => { const r = read(); flat.forEach(f => { if (f.when) { const l = form.querySelector(`[data-f="${f.k}"]`); if (l) l.hidden = !f.when(r); } }); if (o.live) o.live(r, form); };
  form.oninput = sync; sync();
  form.onsubmit = e => {
    e.preventDefault(); const r = read();
    for (const f of flat) {
      const raw = el(f.k).value, shown = !f.when || f.when(r);
      const bad = !shown ? '' : f.req && !raw.trim() ? `Please fill in "${f.l}".` : f.t === 'num' && raw.trim() && r[f.k] == null ? `"${f.l}" needs a number, such as 299 or 16,50.` : f.t === 'num' && r[f.k] < 0 ? `"${f.l}" can't be below zero.` : f.rate && !(r[f.k] > 0) ? 'Enter the exchange rate, such as 16,50.' : f.t === 'date' && raw && !L.isDate(raw) ? `"${f.l}" needs a full date.` : '';
      if (bad) { form.querySelector('.err').textContent = bad; el(f.k).focus(); return; }
      if (f.t === 'num' && r[f.k] == null) r[f.k] = 0;
    }
    const err = o.save(r); if (err) { form.querySelector('.err').textContent = err; return; }
    if (sheetSave === o) closeSheet();
  };
  sheetSave = o; if (!d.open) d.showModal(); d.scrollTop = 0;
  if (o.focus) el(o.focus).focus();
}
function closeSheet() { const d = $('#sheet'); if (d.open) d.close(); }
$('#sheet').addEventListener('close', () => { if ($('#sheet').open) return; sheetSave = null; $('#sheet').innerHTML = ''; });
$('#sheet').addEventListener('click', e => { if (e.target === $('#sheet')) closeSheet(); });
function ask(title, intro, ok, fn, bad) { sheet({ title, intro, fields: [{ html: `<button type="button" class="btn full ${bad ? 'bad' : ''}" data-act="confirmYes">${esc(ok)}</button><button type="button" class="btn alt full mt" data-act="closeSheet">Cancel</button>` }], yes: fn }); }

// ---------- Shared pieces
const header = (title, sub, o = {}) => `<header class="sky ${o.tall ? 'tall' : ''}"><div class="wrap"><div class="bar">${o.back ? `<a class="round" href="${o.back}" aria-label="Back">${I.back}</a>` : '<span class="brand">Alivio</span>'}<span class="sp"></span>${o.right || `<a class="round" href="#/guide" aria-label="Guide">${I.book}</a><a class="round" href="#/settings" aria-label="Settings">${I.gear}</a>`}</div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div></header>`;
const tile = (l, v) => `<div class="tile"><span>${l}</span><b>${v}</b></div>`;
const track = (p, c = '') => `<div class="trk ${c}"><b style="width:${Math.round(Math.min(1, Math.max(0, p)) * 100)}%"></b></div>`;
function phaseBar(p) {
  const g = L.progress(p);
  return `<div class="phases" role="img" aria-label="${g.done} of ${g.total} steps done">${g.phases.map((f, i) => `<div>${track(f.pct)}<span class="${i === g.current ? 'now' : ''}">${f.name}</span></div>`).join('')}</div><p class="sm muted">Week ${p.week} of ${p.weeks} · ${g.done} of ${plural(g.total, 'step')} done</p>`;
}
function taskRow(p, t, o = {}) {
  const st = p.stages.find(s => s.id === t.stageId), meta = [o.stage !== false && st && st.name, o.week && `Week ${t.week}`, t.carried && !t.done && 'Carried over', o.stage !== undefined && Tiny.websites(t.g,t.title).length + ' sites'].filter(Boolean).join(' · '), d = `data-p="${p.id}" data-t="${t.id}"`;
  const right = o.edit ? `<button class="ico" data-act="up" ${d} aria-label="Move up" ${o.i === 0 ? 'disabled' : ''}>${I.up}</button><button class="ico" data-act="down" ${d} aria-label="Move down" ${o.last ? 'disabled' : ''}>${I.down}</button><button class="ico" data-act="editTask" ${d} aria-label="Edit step">${I.edit}</button>` : t.done ? '' : `<button class="ico ${t.today ? 'on' : ''}" data-act="star" ${d} aria-label="${t.today ? 'Remove from today' : 'Do today'}" aria-pressed="${t.today}">${I.star}</button>`;
  return `<div class="task ${t.done ? 'done' : ''}"><button class="check" role="checkbox" aria-checked="${t.done}" aria-label="Done: ${esc(t.title)}" data-act="toggle" ${d}><i></i></button><a href="#/t/${p.id}/${t.id}"><span>${esc(t.title)}</span><span class="sm muted">${esc(meta)}</span></a>${right}</div>`;
}
function spendChart(projects, key) {
  const m = L.byMonth(projects), max = Math.max(...m.flatMap(x => [x.spent, x.income]));
  if (!max) return `<div class="card"><h2>Spend against income</h2><p class="muted">Your chart appears after your first expense or sale.</p></div>`;
  const pow = 10 ** Math.floor(Math.log10(max)), top = [1, 2, 4, 5, 10].map(k => k * pow).find(k => k >= max), H = 130, X = 44, W = 340, bw = (W - X) / 6, y = v => 12 + H - v / top * H;
  const lab = k => L.toDate(k + '-01').toLocaleDateString('en-ZA', { month: 'short' }), tick = v => (top >= 1e4 ? 'R' + v / 1000 + 'K' : Z(v));
  const bar = (x, v, c) => { if (!v) return ''; const h = Math.max(2, v / top * H), r = Math.min(4, h), b = 12 + H; return `<path fill="${c}" d="M${x} ${b}v${-(h - r)}q0 ${-r} ${r} ${-r}h${14 - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`; };
  return `<div class="card"><h2>Spend against income</h2><div class="legend"><span><i style="background:#E0701C"></i>Spend</span><span><i style="background:#6B4FC0"></i>Income after fees</span></div><svg class="chart" viewBox="0 0 ${W} 164" role="img" aria-label="Spend and income for the last 6 months">${[0, .5, 1].map(f => `<line x1="${X}" x2="${W}" y1="${y(top * f)}" y2="${y(top * f)}" stroke="#ECE2D6"/><text x="${X - 6}" y="${y(top * f) + 4}" text-anchor="end">${tick(top * f)}</text>`).join('')}${m.map((x, i) => { const cx = X + bw * i + bw / 2; return `${bar(cx - 15, x.spent, '#E0701C')}${bar(cx + 1, x.income, '#6B4FC0')}<text x="${cx}" y="160" text-anchor="middle">${lab(x.key)}</text><rect class="hit" x="${X + bw * i}" y="8" width="${bw}" height="156" rx="8" data-act="read" data-msg="${lab(x.key)}: spent ${Z(x.spent)}, earned ${Z(x.income)}"><title>${lab(x.key)}: spent ${Z(x.spent)}, earned ${Z(x.income)}</title></rect>`; }).join('')}</svg><p class="read muted">Tap a month for the amounts.</p><details class="tbl" data-k="tbl-${key}" ${ui.open['tbl-' + key] ? 'open' : ''}><summary>Show as a table</summary><table><tr><th>Month</th><th>Spend</th><th>Income</th></tr>${m.map(x => `<tr><td>${lab(x.key)}</td><td>${Z(x.spent)}</td><td>${Z(x.income)}</td></tr>`).join('')}</table></details></div>`;
}
function wishRow(w) {
  return `<button class="tap" data-act="openWish" data-id="${w.id}"><span class="wish grow">${w.photo ? `<img class="pic" src="${w.photo}" alt="">` : `<span class="pic">${esc(w.emoji || '☁️')}</span>`}<span class="grow"><strong>${esc(w.name)}</strong>${track(w.pct, 'sun')}<span class="sm muted">${w.pct >= 1 ? 'Ready to buy' : `${Z(w.has)} of ${Z(w.cost)}`}${w.pct < 1 ? salesLeft(w.togo) : ''}</span></span></span></button>`;
}
function wishProject() { return P(S.settings.wishProject) || S.projects.find(p => !p.archived && L.perSale(p, S.settings.rate)); }
function salesLeft(togo) {
  const p = wishProject(), per = L.perSale(p, S.settings.rate); if (!per || !togo || !S.settings.wishShare) return '';
  return ` · about ${plural(Math.ceil(togo / (per.zar * S.settings.wishShare / 100) - 1e-9), 'sale')} to go`;
}

// ---------- Screens
const V = {};
V.today = () => {
  const h = new Date().getHours(), hi = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening', act = S.projects.filter(L.active), out = [];
  const picks = act.flatMap(p => p.tasks.filter(t => t.today && !t.done).map(t => [p, t]));
  const top = header(hi + (S.settings.name ? ', ' + S.settings.name : ''), 'The sky is the limit. One step gets you closer.', { tall: true });
  if (!S.projects.length && !S.ideas.length) {
    return top + `<main class="wrap"><section class="card"><h2>Welcome to Alivio</h2><p>Everything you add stays on this device.</p>${iOS && !standalone() ? '<p class="mt"><strong>On iPhone, add Alivio to your Home Screen first.</strong> Tap Share, then Add to Home Screen, and open it from there. Data added in Safari doesn\'t move across.</p>' : ''}<button class="btn full mt" data-act="import">Load my plan or a backup</button><button class="btn alt full mt" data-act="newProject">Start a new project</button></section></main>`;
  }
  if (L.backupDue(S.settings)) out.push(`<section class="card peach"><h2>Time for your weekly backup</h2><p>${S.settings.lastBackup ? `Last saved ${niceDate(S.settings.lastBackup)}.` : "You haven't saved a copy yet."} It takes a few seconds.</p><button class="btn small mt" data-act="export">Back up now</button></section>`);
  if (installEvt && !standalone() && !S.settings.hideInstall) out.push(`<section class="card sky2"><h2>Put Alivio on your home screen</h2><div class="row mt"><button class="btn small" data-act="install">Install</button><button class="btn alt small" data-act="hideInstall">Not now</button></div></section>`);
  if (new Date().getDay() === 0) { const due = act.filter(p => p.template !== 'blank' && !p.weekly.some(w => w.date === L.lastSunday())); if (due.length) out.push(`<section class="card lilac"><h2>Sunday check-in</h2><p>Log this week's numbers. It takes about 5 minutes.</p><div class="chips mt">${due.map(p => `<a class="btn small alt" href="#/p/${p.id}/checkin">${esc(p.name)}</a>`).join('')}</div></section>`); }
  out.push(`<section class="card"><h2>Today</h2>${picks.length ? picks.map(([p, t]) => taskRow(p, t)).join('') : '<p class="muted">Tap a star below to choose what you\'ll do today. One to three steps is plenty.</p>'}</section>`);
  const wk = act.map(p => [p, L.thisWeek(p).filter(t => !t.today)]);
  out.push(`<div class="head"><h2>This week</h2></div>`);
  if (!act.length) out.push('<section class="card"><p class="muted">No active projects. Start one, or move a paused project back to Building.</p><a class="btn small mt" href="#/projects">Go to projects</a></section>');
  wk.forEach(([p, ts]) => {
    const key = 'wk-' + p.id, left = L.thisWeek(p).length, inner = ts.length ? ts.map(t => taskRow(p, t)).join('') : left ? '<p class="muted sm">Everything left this week is in Today.</p>' : `<p class="muted">Week ${p.week} is done.</p>${p.tasks.some(t => !t.done) ? `<button class="btn small mt" data-act="nextWeek" data-p="${p.id}">Start week ${p.week + 1}</button>` : ''}`;
    out.push(`<details class="grp" data-k="${key}" ${ui.open[key] === false ? '' : 'open'}><summary><span>${esc(p.name)}<br><span class="sm muted" style="font-weight:500">Week ${p.week} · ${plural(left, 'step')} left</span></span></summary>${inner}<a class="link" href="#/p/${p.id}/steps">Open project</a></details>`);
  });
  const w = L.wishes(S).rows[0];
  out.push(`<div class="head"><h2>What you're working towards</h2><a class="link" href="#/wishes">Wishes</a></div><section class="card">${w ? wishRow(w) : `<p>Add something you'd love to buy or do once the money comes in.</p><button class="btn sun small mt" data-act="newWish">Add a wish</button>`}</section>`);
  return top + `<main class="wrap">${out.join('')}</main>`;
};
V.projects = () => {
  const list = S.projects.filter(p => !p.archived), old = S.projects.filter(p => p.archived);
  const card = p => `<a class="card" style="display:block;color:inherit;text-decoration:none" href="#/p/${p.id}/steps"><div class="row" style="justify-content:space-between"><h2 class="grow" style="font-size:1.2rem">${esc(p.name)}</h2><span class="chip ${p.stage === 'Live' ? 'o' : p.stage === 'Paused' ? 'b' : ''}">${esc(p.stage)}</span></div>${p.promise ? `<p class="muted sm" style="margin-top:4px">${esc(p.promise)}</p>` : ''}${phaseBar(p)}${p.next ? `<p class="mt"><strong>Next:</strong> ${esc(p.next)}</p>` : ''}</a>`;
  return header('Projects', 'Find the idea, test it, then go all in.') + `<main class="wrap">${list.map(card).join('') || '<section class="card"><p class="muted">No projects yet.</p></section>'}<button class="btn full" data-act="newProject">New project</button>${old.length ? `<div class="head"><h2>Archived</h2></div>${old.map(card).join('')}` : ''}</main>`;
};
const TABS = [['steps', 'Steps'], ['money', 'Money'], ['test', 'Test'], ['checkin', 'Check-in'], ['about', 'About']];
V.p = (id, tab = 'steps') => {
  const p = P(id); if (!p) return missing('#/projects');
  return header(p.name, p.promise, { back: '#/projects', right: `<button class="round" data-act="projectMenu" data-p="${id}" aria-label="Project options">${I.more}</button>` }) + `<main class="wrap"><div class="card">${phaseBar(p)}</div><div class="seg" role="navigation" aria-label="Project">${TABS.map(([k, l]) => `<a href="#/p/${id}/${k}" data-replace class="${k === tab ? 'on' : ''}" ${k === tab ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</div>${(PT[tab] || PT.steps)(p)}</main>`;
};
const PT = {
  steps(p) {
    const byWeek = ui.group === 'week', groups = byWeek ? [...new Set([...p.tasks.map(t => t.week), p.week])].sort((a, b) => a - b).map(w => ({ k: 'w' + w, w, name: `Week ${w}`, ts: p.tasks.filter(t => t.week === w) })) : p.stages.map(s => ({ k: 's' + s.id, s, name: s.name, ts: p.tasks.filter(t => t.stageId === s.id) }));
    return `<div class="row" style="margin-bottom:12px"><div class="seg grow" style="margin:0"><button data-act="group" data-v="week" class="${byWeek ? 'on' : ''}">By week</button><button data-act="group" data-v="stage" class="${byWeek ? '' : 'on'}">By stage</button></div><button class="btn small ${ui.edit ? '' : 'alt'}" data-act="editMode">${ui.edit ? 'Finish' : 'Reorder'}</button></div>` + groups.map(g => {
      const done = g.ts.filter(t => t.done).length, key = p.id + g.k, all = g.ts.length && done === g.ts.length, open = ui.open[key] == null ? (byWeek ? g.w === p.week || (g.w > p.week && g.w <= p.week + 1) : !all) : ui.open[key];
      return `<details class="grp" data-k="${key}" ${open ? 'open' : ''}><summary><span>${esc(g.name)} <span class="sm muted" style="font-weight:500">${done}/${g.ts.length}</span></span>${byWeek && g.w === p.week ? '<span class="chip">Now</span>' : ''}</summary>${g.ts.map((t, i) => taskRow(p, t, { stage: byWeek, week: !byWeek, edit: ui.edit, i, last: i === g.ts.length - 1 })).join('') || '<p class="muted sm">No steps here yet.</p>'}<div class="row"><button class="link" data-act="newTask" data-p="${p.id}" ${byWeek ? `data-week="${g.w}"` : `data-stage="${g.s.id}"`}>Add a step</button>${byWeek && g.w >= p.week && done < g.ts.length ? `<button class="link" data-act="pushFrom" data-p="${p.id}" data-week="${g.w}">Push out from here</button>` : ''}</div>${byWeek && g.w === p.week ? `<button class="btn alt full" style="margin:4px 0 8px" data-act="nextWeek" data-p="${p.id}">Start week ${p.week + 1}</button>` : ''}</details>`;
    }).join('') + '<p class="muted sm">Weeks are steps, not deadlines. A new week starts only when you say so.</p>';
  },
  money(p) {
    const m = L.money(p), ex = [...p.expenses].sort((a, b) => b.date.localeCompare(a.date)), inc = [...p.income].sort((a, b) => b.date.localeCompare(a.date));
    const zar = (v, x) => (x.cur === 'USD' ? `<br><span class="sm muted" style="font-weight:400">${Z(v * x.rate)}</span>` : '');
    return `<div class="tiles three">${tile('Budget left', Z(m.left))}${tile('Total spent', Z(m.spent))}${tile('Monthly running costs', Z(m.running))}${tile('Income after fees', Z(m.income))}${tile('Profit', Z(m.profit))}${tile('Sales logged', m.sales)}</div><div class="row" style="margin-bottom:14px"><button class="btn small" data-act="newSale" data-p="${p.id}">Add a sale</button><button class="btn sun small" data-act="newExpense" data-p="${p.id}">Add an expense</button><button class="btn alt small" data-act="budget" data-p="${p.id}">${p.budget ? `Budget: ${Z(p.budget)}` : 'Set a budget'}</button></div>${spendChart([p], p.id)}<section class="card"><h2>Expenses</h2>${ex.map(e => `<button class="tap" data-act="editExpense" data-p="${p.id}" data-id="${e.id}"><span class="grow"><strong>${esc(e.item || e.cat)}</strong><br><span class="sm muted">${niceDate(e.date)} · ${esc(e.cat)}${e.monthly ? (e.ended ? ' · Monthly, ended' : ' · Monthly') : ''}</span></span><span class="r">${amt(e)(e.amount)}${zar(e.amount, e)}</span></button>`).join('') || '<p class="muted">Nothing spent yet.</p>'}</section><section class="card"><h2>Sales and income</h2>${inc.map(i => `<button class="tap" data-act="editSale" data-p="${p.id}" data-id="${i.id}"><span class="grow"><strong>${esc(i.store || 'Sale')}</strong><br><span class="sm muted">${niceDate(i.date)} · ${amt(i)(i.gross)} less ${amt(i)(i.fees)} fees</span></span><span class="r">${amt(i)(i.gross - i.fees)}${zar(i.gross - i.fees, i)}</span></button>`).join('') || '<p class="muted">Your first sale will show here.</p>'}</section>`;
  },
  test(p) {
    const w = L.waitlist(p.waitlist), T = p.waitlist, msg = !w.visitors && !w.signups ? ['Ready to test', 'Share your page, then tap a price below to add its numbers.'] : { go: ['Go', 'You reached your target. Launch at the price that earned most per visitor.'], adjust: ['Adjust', 'Promising, but short of your target. Launch to the waitlist only, or change the page and test another week.'], stop: ['Not yet', 'Keep sharing the page. If this is your final number, rethink the idea before you build more.'] }[w.verdict];
    return `<section class="card"><h2>Waitlist sign-ups</h2><p class="big" style="font-size:2rem;font-weight:750">${w.signups} <span class="muted" style="font-size:1.05rem">of ${T.target}</span></p><div class="mt">${track(w.pct, 'sun')}</div><p class="mt"><strong>${msg[0]}.</strong> ${msg[1]}</p><p class="sm muted mt">Go at ${T.target} or more. Adjust from ${T.stop} to ${T.target - 1}. Stop under ${T.stop}.</p><button class="link" data-act="goals" data-p="${p.id}">Change these numbers</button></section><section class="card"><h2>Price test</h2>${w.rows.length ? `<div class="scroll"><table><tr><th>Price</th><th>Visits</th><th>Clicks</th><th>Sign-ups</th></tr>${w.rows.map(r => `<tr><td><button class="link" data-act="editPrice" data-p="${p.id}" data-id="${r.id}">${amt(r)(r.price)}</button></td><td>${r.visitors}</td><td>${r.clicks}<br><span class="muted sm">${pct(r.clickRate)}</span></td><td>${r.signups}<br><span class="muted sm">${pct(r.signRate)}</span></td></tr>`).join('')}</table></div>${Object.values(w.best).map(id => { const r = w.rows.find(x => x.id === id); return `<p class="mt"><strong>${amt(r)(r.price)} is earning most per visitor</strong> in ${r.cur === 'USD' ? 'dollars' : 'rand'} so far${r.visitors < 50 ? ', but fewer than 50 people have seen it. Keep testing' : ''}.</p>`; }).join('')}<p class="sm muted mt">Tap a price to update its numbers.</p>` : '<p class="muted">Add each price you\'re testing.</p>'}<button class="btn small mt" data-act="newPrice" data-p="${p.id}">Add a price</button></section>`;
  },
  checkin(p) {
    const wk = [...p.weekly].sort((a, b) => a.date.localeCompare(b.date)), k = ui.metric, label = L.METRICS.find(m => m[0] === k)[1], last = wk.slice(-8), max = Math.max(1, ...last.map(w => w[k])), bw = 300 / 8;
    const d = x => L.toDate(x).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
    const chart = wk.length ? `<section class="card"><h2>${label} each week</h2><svg class="chart" viewBox="0 0 320 150" role="img" aria-label="${label}, last ${last.length} check-ins"><line x1="0" x2="320" y1="122" y2="122" stroke="#D9CDE4"/>${last.map((w, i) => { const h = w[k] / max * 96, x = 10 + bw * i + bw / 2 - 11, r = Math.min(4, h); return `${h ? `<path fill="#6B4FC0" d="M${x} 122v${-(h - r)}q0 ${-r} ${r} ${-r}h${22 - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : ''}<text x="${x + 11}" y="${116 - h}" text-anchor="middle">${w[k]}</text>${last.length < 6 || i % 2 === (last.length - 1) % 2 ? `<text x="${x + 11}" y="140" text-anchor="middle">${d(w.date)}</text>` : ''}`; }).join('')}</svg><div class="chips mt">${L.METRICS.map(([m, l]) => `<button class="chip ${m === k ? 'o' : ''}" data-act="metric" data-v="${m}" aria-pressed="${m === k}">${l}</button>`).join('')}</div></section>` : '';
    return `<section class="card lilac"><h2>Sunday check-in</h2><p>Count your week, then choose one thing to change.</p><button class="btn small mt" data-act="newCheckin" data-p="${p.id}">Log a week</button></section>${chart}<section class="card"><h2>Past check-ins</h2>${wk.reverse().map(w => `<button class="tap" data-act="editCheckin" data-p="${p.id}" data-id="${w.id}"><span class="grow"><strong>${niceDate(w.date)}</strong><br><span class="sm muted">${L.METRICS.filter(([m]) => w[m]).map(([m, l]) => `${l} ${w[m]}`).join(' · ') || 'All zero'}</span>${w.note ? `<br><span class="sm">${esc(w.note)}</span>` : ''}</span></button>`).join('') || '<p class="muted">No check-ins yet. Your first one starts the trend chart.</p>'}</section>`;
  },
  about(p) {
    const price = (z, u) => [z ? Z(z) : '', u ? L.fmtUSD(u) : ''].filter(Boolean).join(' / ') || 'Not decided yet', learnt = p.tasks.filter(t => t.learnt.trim());
    const rows = [['Status', p.stage], ['Who buys it', p.buyer], ['Model', p.model], ['Price', price(p.priceZAR, p.priceUSD)], (p.launchZAR || p.launchUSD) && ['Launch price', price(p.launchZAR, p.launchUSD)], ['Where it sells', p.stores], ['Next step', p.next], ['Rules to keep', p.rules]].filter(r => r && r[1]);
    return `<section class="card">${rows.map(([l, v]) => `<div style="margin-bottom:12px"><span class="sm muted">${l}</span><br>${esc(v)}</div>`).join('')}<button class="btn small" data-act="editProject" data-p="${p.id}">Edit details</button></section><section class="card"><h2>Stages</h2>${p.stages.map(s => `<button class="tap" data-act="editStage" data-p="${p.id}" data-id="${s.id}"><span class="grow">${esc(s.name)}</span><span class="sm muted">${L.PHASES[s.phase]}</span></button>`).join('')}<button class="link" data-act="editStage" data-p="${p.id}">Add a stage</button></section><section class="card"><h2>What I've learnt</h2>${learnt.map(t => `<a class="tap" href="#/t/${p.id}/${t.id}"><span><strong>${esc(t.title)}</strong><br>${esc(t.learnt)}</span></a>`).join('') || '<p class="muted">Lessons you write on your steps collect here.</p>'}</section>`;
  }
};
function websitesCard(t) {
  const ws=Tiny.websites(t.g,t.title);
  return '<section class="card"><h2>Recommended websites</h2><p class="sm muted">Start with a free option where possible. Check current fees, eligibility and terms on the provider’s site.</p>' + ws.map((w,i)=>`<div class="site-row"><div class="grow"><strong>${esc(w.name)}</strong><p class="sm muted">${esc(w.use)}</p><p class="sm">${esc(w.cost)}</p></div><a class="btn alt small" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(w.name)}">Open</a></div>`).join('') + '</section>';
}
V.t = (pid, tid) => {
  const p = P(pid), t = p && p.tasks.find(x => x.id === tid); if (!t) return missing('#/projects');
  const g = G.items[t.g], refs = Ref.forStep(g, t.title), st = p.stages.find(s => s.id === t.stageId), d = `data-p="${pid}" data-t="${tid}"`, li = a => a.map(x => `<li>${esc(x)}</li>`).join('');
  return header(t.title, '', { back: `#/p/${pid}/steps`, right: `<button class="round" data-act="editTask" ${d} aria-label="Edit step">${I.edit}</button>` }) + `<main class="wrap"><section class="card"><div class="chips"><span class="chip">${esc(p.name)}</span><span class="chip b">Week ${t.week}</span><span class="chip o">${esc(st.name)}</span></div><button class="btn full mt" data-act="toggle" ${d}>${t.done ? 'Mark as not done' : 'Mark as done'}</button>${t.done ? '' : `<div class="two mt"><button class="btn alt small" data-act="star" ${d}>${t.today ? 'Remove from today' : 'Do today'}</button><button class="btn alt small" data-act="push" ${d}>Push to next week</button></div>`}</section><section class="card lilac"><h2>Stuck, or want a first draft?</h2><button class="btn full mt" data-act="askStepAI" ${d}>Ask AI about this step</button><p class="sm muted mt">Optional live OpenAI help. You choose what to send.</p>${stepAnswers.has(pid+'/'+tid)?'<div class="step-answer mt"><strong>Latest AI answer</strong><p class="mt">'+esc(stepAnswers.get(pid+'/'+tid))+'</p><p class="sm muted mt">Verify important details before acting. This answer is kept for this session only.</p></div>':''}<p>${t.g.startsWith('tiny-') ? 'Copy a tailored prompt and open ChatGPT. Check the included information before pasting.' : 'This copies a prompt with your project, step and notes. Paste it into the Claude app.'}</p><button class="btn full mt" data-act="${t.g.startsWith('tiny-') ? 'askChat' : 'askClaude'}" ${d}>${t.g.startsWith('tiny-') ? 'Copy prompt for ChatGPT' : 'Ask Claude'}</button></section>${websitesCard(t)}${g ? `<section class="card guide"><h2 style="margin-top:0">How to do it</h2>${t.g.startsWith('tiny-')&&g.at!=null?'<a class="link" target="_blank" rel="noopener noreferrer" href="'+Tiny.source+'&t='+g.at+'s">Video segment</a>':''}<p class="why">${esc(g.why)}</p><h3>Steps</h3><ol>${li(g.steps)}</ol><h3>Example</h3><p class="quote">${esc(g.example)}</p><h3>Common mistakes</h3><ul>${li(g.mistakes)}</ul><div class="tip"><strong>Practical tip</strong><br>${esc(g.tip)}</div></section>` : ''}${refs.length ? `<section class="card"><h2>Tools and terms in this step</h2><div class="chips">${refs.map(r => `<a class="btn alt small" href="#/ref/${r.id}">${esc(r.name)}</a>`).join('')}</div></section>` : ''}<section class="card"><label class="f">Notes<textarea data-note="notes" ${d} rows="5" placeholder="Links, ideas, what you've done so far">${esc(t.notes)}</textarea></label><label class="f" style="margin:0">What I learnt<textarea data-note="learnt" ${d} rows="4" placeholder="One line you'd want to remember next time">${esc(t.learnt)}</textarea></label></section></main>`;
};
V.tiny = () => {
  const ps=S.projects.filter(p=>!p.archived&&(p.template==='tiny'||p.tasks.some(t=>t.g.startsWith('tiny-'))));
  return header('Tiny Apps','One narrow problem, one useful app.') + `<main class="wrap"><section class="card lilac"><h2>Start your next tiny app</h2><p>Research a recurring frustration, prove it, build the smallest useful workflow, and find paying users.</p><button class="btn full mt" data-act="newTiny">Create Tiny Apps project</button>${S.projects.some(p=>!p.archived&&p.template!=='tiny'&&!p.tasks.some(t=>t.g.startsWith('tiny-')))?'<button class="btn alt full mt" data-act="addTiny">Add checklist to an existing project</button>':''}</section>
  ${ps.length?'<div class="head"><h2>Your tiny apps</h2></div>'+ps.map(p=>{const tasks=p.tasks.filter(t=>t.g.startsWith('tiny-')),done=tasks.filter(t=>t.done).length;return `<a class="card tiny-project" href="#/p/${p.id}/steps"><h2>${esc(p.name)}</h2><p class="sm muted">${done} of ${tasks.length} checklist steps done</p><div class="mt">${track(tasks.length?done/tasks.length:0)}</div>${tasks.find(t=>!t.done)?'<p class="mt"><strong>Next:</strong> '+esc(tasks.find(t=>!t.done).title)+'</p>':''}</a>`}).join(''):''}
  <section class="card"><h2>The five-part method</h2>${Tiny.stages.map(([name],i)=>`<div class="site-row"><div class="grow"><strong>${i+1}. ${esc(name)}</strong><p class="sm muted">${Tiny.steps.filter(t=>t.stage===name).map(t=>esc(t.title)).join(' · ')}</p></div></div>`).join('')}<a class="link" href="${Tiny.source}" target="_blank" rel="noopener noreferrer">Watch the original video</a></section><section class="card peach"><h2>Start with proof, not a revenue promise</h2><p>At 250 paying customers and $79/month, gross recurring revenue would be $19,750/month before costs. Start with one paying pilot, then measure retention.</p></section></main>`;
};
V.discover = () => {
  const ds=S.discover.filter(x=>x.status!=='notfor'), stats=Discover.signals(S);
  const n=Object.values(stats).reduce((a,b)=>a+b.liked+b.saved+b.skipped+b.sales,0), left=Discover.bank.filter(d=>!S.discover.some(x=>x.id===d.id)).length;
  return header('Discover','Find small ideas worth testing.')+`<main class="wrap"><section class="card lilac"><h2>Find new ideas</h2><p>Suggestions favour categories you like, save and turn into real sales. Mark what does not fit to improve the next selection.</p><button class="btn full mt" data-act="starterIdeas" ${left?'':'disabled'}>${left?'Show more free ideas':'All starter ideas shown'}</button><button class="btn alt full mt" data-act="generateIdeas" ${aiBusy?'disabled':''}>${aiBusy?'Generating…':'Generate with OpenAI'}</button><p class="sm muted mt">${aiEndpoint?'AI endpoint configured for this session.':'Free ideas work offline. Live AI requires a secure endpoint and separate API billing.'}</p><button class="link" data-act="aiSetup">Configure AI</button>${n?'<p class="sm">Learning from '+n+' feedback and sales signals.</p>':''}</section>
  <a class="card tiny-project" href="#/tiny"><strong>Want to build a small app?</strong><p class="sm muted">Use the evidence-first Tiny Apps checklist.</p></a>
  ${ds.slice().reverse().map(d=>`<section class="card discover-card"><div class="chips"><span class="chip">${esc(d.category)}</span><span class="chip b">${esc(d.source)}</span></div><h2 class="mt">${esc(d.title)}</h2><p class="sm muted">${esc(d.buyer)} · ${esc(d.model)}</p><p class="mt"><strong>Problem:</strong> ${esc(d.problem)}</p><p class="mt"><strong>Smallest workflow:</strong> ${esc(d.workflow)}</p><p class="mt"><strong>First test:</strong> ${esc(d.test)}</p><div class="two mt"><button class="btn small ${d.status==='liked'?'':'alt'}" data-act="ideaFeedback" data-id="${d.id}" data-v="liked" aria-pressed="${d.status==='liked'}" ${d.status==='saved'?'disabled':''}>${d.status==='liked'?'Liked':'Useful'}</button><button class="btn alt small" data-act="ideaFeedback" data-id="${d.id}" data-v="notfor" ${d.status==='saved'?'disabled':''}>Not for me</button></div><button class="btn full mt" data-act="saveDiscover" data-id="${d.id}" ${d.status==='saved'?'disabled':''}>${d.status==='saved'?'Saved to Ideas':'Save to Ideas'}</button></section>`).join('')||'<section class="card"><p class="muted">Start with a free set of ideas.</p></section>'}</main>`;
};
V.ideas = () => {
  const list = S.ideas.filter(i => !i.archived);
  return header('Ideas', 'Catch it now. Judge it later.') + `<main class="wrap"><form class="card quick" data-form="idea"><input name="idea" aria-label="New idea" placeholder="What's the idea?" autocomplete="off" enterkeyhint="done"><button class="btn">Add</button></form>${list.map(i => { const n = L.CHEST.filter(k => i.chest[k].on).length; return `<a class="card" style="display:block;color:inherit;text-decoration:none" href="#/idea/${i.id}"><div class="row" style="justify-content:space-between"><strong class="grow">${esc(i.title)}</strong>${n ? `<span class="chip ${n >= S.settings.chestPass ? 'o' : ''}">CHEST ${n}/5</span>` : ''}</div>${i.note ? `<p class="muted sm">${esc(i.note)}</p>` : ''}</a>`; }).join('') || '<section class="card"><p class="muted">Your inbox is clear. Add an idea in a few seconds.</p></section>'}</main>`;
};
V.idea = id => {
  const i = S.ideas.find(x => x.id === id); if (!i) return missing('#/ideas');
  const n = L.CHEST.filter(k => i.chest[k].on).length, pass = S.settings.chestPass, price = [i.priceZAR ? Z(i.priceZAR) : '', i.priceUSD ? L.fmtUSD(i.priceUSD) : ''].filter(Boolean).join(' / ');
  return header(i.title, '', { back: '#/ideas', right: `<button class="round" data-act="editIdea" data-id="${id}" aria-label="Edit idea">${I.edit}</button>` }) + `<main class="wrap"><section class="card">${i.note ? `<p>${esc(i.note)}</p>` : '<p class="muted">No notes yet.</p>'}${i.buyer ? `<p class="mt"><span class="sm muted">Who buys it</span><br>${esc(i.buyer)}</p>` : ''}${price ? `<p class="mt"><span class="sm muted">Price</span><br>${price} · ${esc(i.model)}</p>` : ''}<button class="btn full mt" data-act="ideaToProject" data-id="${id}">Turn into a project</button></section><section class="card"><h2>CHEST check</h2><p class="muted">Optional. Tick each one this idea truly fits.</p>${L.CHEST.map(k => `<div class="mt"><label class="ck"><input type="checkbox" data-chest="${k}" data-id="${id}" ${i.chest[k].on ? 'checked' : ''}><span>${G.chest[k][0]}<br><span class="sm muted" style="font-weight:400">${G.chest[k][1]}</span></span></label><textarea data-chesttext="${k}" data-id="${id}" rows="2" style="min-height:60px;margin-top:0" aria-label="${G.chest[k][0]} notes">${esc(i.chest[k].text)}</textarea></div>`).join('')}<p class="quote mt"><strong>${n} of 5.</strong> ${n >= pass ? 'This one fits you. Worth testing with real buyers.' : n ? `${pass - n} more to reach your guide of ${pass}. It's a nudge, not a rule.` : 'Tick what fits to see how strong the match is.'}</p></section></main>`;
};
V.money = () => {
  const ps = S.projects, t = L.totals(ps), s = S.settings;
  return header('Money', 'All your projects together, in rand.') + `<main class="wrap"><div class="tiles three">${tile('Profit', Z(t.profit))}${tile('Income after fees', Z(t.income))}${tile('Total spent', Z(t.spent))}${tile('Monthly running costs', Z(t.running))}${tile('Budget left', Z(t.left))}${tile('Sales logged', t.sales)}</div>${spendChart(ps, 'all')}<section class="card"><h2>By project</h2>${ps.map(p => { const m = L.money(p); return `<a class="tap" href="#/p/${p.id}/money"><span class="grow"><strong>${esc(p.name)}</strong><br><span class="sm muted">Spent ${Z(m.spent)} · Earned ${Z(m.income)}</span></span><span class="r">${Z(m.profit)}</span></a>`; }).join('') || '<p class="muted">Add a project to start tracking money.</p>'}</section><section class="card sky2"><h2>Exchange rate</h2><p><strong class="big" style="font-size:1.4rem">R${s.rate.toFixed(4).replace(/0{1,2}$/, '')} = $1</strong></p><p class="sm muted">${s.rateUpdated ? `Last updated ${niceDate(s.rateUpdated)}.` : 'Starting rate.'} New dollar entries begin with this rate, and you can type the exact one each time. Saved entries keep their own rate.</p><button class="btn alt small mt" data-act="rate">Update rate</button></section></main>`;
};
V.wishes = () => {
  const w = L.wishes(S), p = wishProject(), per = L.perSale(p, S.settings.rate);
  return header('Wishes', "What you're building all this for.", { tall: true }) + `<main class="wrap"><section class="card"><span class="muted">Your wish pot</span><p class="big" style="font-size:2.2rem;font-weight:750">${Z(Math.max(0, w.pot))}</p><p class="sm muted">${S.settings.wishShare}% of your ${Z(Math.max(0, w.profit))} total profit${w.got.length ? ', less wishes you\'ve bought' : ''}.${per ? ` Each sale of ${esc(p.name)} adds about ${Z(per.zar * S.settings.wishShare / 100)}${per.real ? ', based on your real sales' : ', before store fees'}.` : ''}</p><div class="row mt"><button class="btn sun small" data-act="newWish">Add a wish</button><button class="btn alt small" data-act="wishSettings">Pot settings</button></div></section>${w.rows.length ? `<section class="card"><h2>In this order</h2>${w.rows.map(wishRow).join('')}<p class="sm muted mt">The pot fills the first wish, then the next. Open a wish to move it up.</p></section>` : '<section class="card"><p>Big or small, add what would make this worth it. A dinner, new headphones, a trip.</p></section>'}${w.got.length ? `<section class="card peach"><h2>You did it</h2>${w.got.map(x => `<button class="tap" data-act="openWish" data-id="${x.id}"><span class="grow"><strong>${esc(x.emoji || '☁️')} ${esc(x.name)}</strong><br><span class="sm muted">${x.gotAt ? niceDate(x.gotAt) : ''}</span></span><span class="r">${Z(x.paid)}</span></button>`).join('')}</section>` : ''}</main>`;
};
V.guide = i => {
  if (i == null) return header('Guide', 'Your plan and playbook, always at hand.', { back: '#/today' }) + `<main class="wrap"><a class="card sky2" style="display:block;color:inherit;text-decoration:none" href="#/ref"><h2>Tools and concepts</h2><p>Look up ${Ref.list.length} tools and terms in plain English, from Paystack and Etsy to CHEST and LAPS.</p></a><section class="card">${S.guide.map((g, n) => `<a class="tap" href="#/guide/${n}"><span class="grow">${esc(g.title)}</span></a>`).join('') || '<p class="muted">Load your starter plan in Settings to fill your guide.</p>'}</section><section class="card"><h2>Step guidance</h2>${[['Digital app', G.digital], ['Service / consulting', G.service]].map(([n, a], j) => `<details class="tbl" data-k="lib${j}" ${ui.open['lib' + j] ? 'open' : ''}><summary>${n}: ${a.length} steps</summary>${a.map(t => `<a class="tap" href="#/how/${t.key}"><span class="grow">${esc(t.title)}<br><span class="sm muted">${esc(t.stage)} · Week ${t.week}</span></span></a>`).join('')}</details>`).join('')}</section></main>`;
  const g = S.guide[i]; if (!g) return missing('#/guide');
  let html = '', list = ''; const end = () => { if (list) { html += `</${list}>`; list = ''; } };
  g.text.split('\n').forEach(l => { const b = /^- (.*)/.exec(l), n = /^\d+\. (.*)/.exec(l), k = b ? 'ul' : n ? 'ol' : ''; if (k) { if (list !== k) { end(); html += `<${k}>`; list = k; } html += `<li>${esc((b || n)[1])}</li>`; return; } end(); if (l.startsWith('## ')) html += `<h2>${esc(l.slice(3))}</h2>`; else if (l.startsWith("Claude's note:")) html += `<div class="tip"><strong>Claude's note</strong><br>${esc(l.slice(14).trim())}</div>`; else if (l.trim()) html += `<p>${esc(l)}</p>`; }); end();
  return header(g.title, '', { back: '#/guide' }) + `<main class="wrap"><section class="card guide">${html}</section></main>`;
};
const refRows = () => { const r = Ref.search(ui.refQ, ui.refCat); return r.map(x => `<a class="tap" href="#/ref/${x.id}"><span class="grow"><strong>${esc(x.name)}</strong><br><span class="sm muted">${esc(x.what)}</span></span></a>`).join('') || '<p class="muted">Nothing matches. Try a shorter word or tap All.</p>'; };
V.ref = id => {
  if (id == null) return header('Tools and concepts', 'What it is, how you\'d use it and what to watch for.', { back: '#/guide' }) + `<main class="wrap"><section class="card"><input type="search" data-ref aria-label="Search tools and concepts" placeholder="Search, such as Etsy or waitlist" autocomplete="off" value="${esc(ui.refQ)}" style="margin:0 0 12px"><div class="chips">${['', ...Ref.CATS].map(c => `<button class="chip ${c === ui.refCat ? 'o' : ''}" data-act="refCat" data-v="${c}" aria-pressed="${c === ui.refCat}">${c || 'All'}</button>`).join('')}</div></section><section class="card" id="reflist">${refRows()}</section><p class="sm muted">Prices were checked in ${Ref.CHECKED} and change often. Confirm them on each tool's own site.</p></main>`;
  const r = Object.prototype.hasOwnProperty.call(Ref.byId, id) && Ref.byId[id]; if (!r) return missing('#/ref');
  return header(r.name, '', { back: '#/ref' }) + `<main class="wrap"><section class="card guide"><span class="chip">${esc(r.cat)}</span><h3>What it is</h3><p>${esc(r.what)}</p><h3>How you'd use it</h3><p class="quote">${esc(r.use)}</p>${r.cost ? `<h3>Cost</h3><p>${esc(r.cost)}.</p><p class="sm muted">Checked in ${Ref.CHECKED}. Confirm it before you decide.</p>` : ''}<div class="tip"><strong>Watch out for</strong><br>${esc(r.watch)}</div>${r.url ? `<a class="link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Open the website</a>` : ''}</section>${r.see ? `<section class="card"><h2>Related</h2>${r.see.map(s => `<a class="tap" href="#/ref/${s}"><span class="grow">${esc(Ref.byId[s].name)}</span></a>`).join('')}</section>` : ''}</main>`;
};
V.how = k => { const g = G.items[k]; if (!g) return missing('#/guide'); const li = a => a.map(x => `<li>${esc(x)}</li>`).join(''); return header(g.title, '', { back: '#/guide' }) + `<main class="wrap"><section class="card guide"><p class="why">${esc(g.why)}</p><h3>Steps</h3><ol>${li(g.steps)}</ol><h3>Example</h3><p class="quote">${esc(g.example)}</p><h3>Common mistakes</h3><ul>${li(g.mistakes)}</ul><div class="tip"><strong>Extra tip from Claude</strong><br>${esc(g.tip)}</div></section></main>`; };
V.settings = () => {
  const s = S.settings;
  return header('Settings', '', { back: '#/today' }) + `<main class="wrap"><section class="card"><h2>Backups</h2><p>${s.lastBackup ? `Last backup: ${niceDate(s.lastBackup)}.` : 'No backup yet.'} Keep the file somewhere off this phone, such as Google Drive, iCloud or email.</p><button class="btn full mt" data-act="export">Back up now</button><button class="btn alt full mt" data-act="import">Load a plan or backup</button><button class="btn alt full mt" data-act="copies">Restore a safety copy</button><p class="sm muted mt">Alivio also keeps up to 7 recent copies on this device. They won't help if you lose the phone or clear its browser data.</p></section><section class="card"><h2>Your details</h2><button class="tap" data-act="prefs"><span class="grow">Your name<br><span class="sm muted">Used in the greeting</span></span><span class="r">${esc(s.name || 'Add')}</span></button><button class="tap" data-act="rate"><span class="grow">Exchange rate</span><span class="r">R${s.rate} = $1</span></button><button class="tap" data-act="prefs"><span class="grow">CHEST nudge</span><span class="r">${s.chestPass} of 5</span></button></section>${standalone() ? '' : `<section class="card sky2"><h2>Install on your phone</h2>${installEvt ? '<button class="btn small" data-act="install">Install Alivio</button>' : `<p><strong>Android:</strong> open this page in Chrome, tap the three dots, then Add to Home screen or Install app.</p><p class="mt"><strong>iPhone:</strong> open it in Safari, tap Share, then Add to Home Screen. Open Alivio from the new icon before you load your plan.</p>`}</section>`}<section class="card"><h2>About Alivio</h2><p>Version ${VERSION}. Core features are private and offline. Your data stays here unless you export, copy, open an external site, or explicitly request live AI.</p><p class="sm muted mt">Live Discover AI is optional and requires a private server endpoint and separate OpenAI API billing. Discover sends only category feedback totals when you approve a request. Step help sends your question and the task guidance; project notes are included only if you choose. Cloud sync is not included.</p><button class="btn bad small mt" data-act="erase">Erase everything on this device</button></section></main>`;
};
const missing = back => header('Not here any more', 'It may have been deleted or moved.', { back }) + '<main class="wrap"></main>';

// ---------- Drawing the page
let lastRoute = '';
function render() {
  const [r = 'today', ...a] = (location.hash.slice(2) || 'today').split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  const route = location.hash, name = Object.prototype.hasOwnProperty.call(V, r) ? r : 'today';
  $('#app').innerHTML = V[name](...a);
  const tab = { p: 'projects', t: 'projects', idea: 'ideas' }[name] || name;
  $('#tabs').innerHTML = [['today', 'Today'], ['projects', 'Projects'], ['ideas', 'Ideas'], ['discover', 'Discover'], ['tiny', 'Tiny Apps'], ['money', 'Money'], ['wishes', 'Wishes']].map(([k, l]) => `<a href="#/${k}" class="${k === tab ? 'on' : ''}" ${k === tab ? 'aria-current="page"' : ''}>${I[k]}${l}</a>`).join('');
  if (route !== lastRoute) { if (!(/^#\/p\//.test(route) && /^#\/p\//.test(lastRoute))) scrollTo(0, 0); ui.edit = false; lastRoute = route; }
}
addEventListener('hashchange', () => { flush(); closeSheet(); render(); });
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.k; if (k) ui.open[k] = e.target.open; }, true);

// ---------- Forms with content
const curField = { k: 'cur', l: 'Currency', t: 'select', o: [['ZAR', 'Rand (R)'], ['USD', 'US dollar ($)']] };
const rateField = { k: 'rate', l: 'Exchange rate (R per $1)', t: 'num', rate: true, when: r => r.cur === 'USD', hint: 'Starts with the last rate you used. Type the exact one for this entry.' };
const preview = { html: '<p class="quote" id="pv" hidden style="margin-bottom:14px"></p>' };
const showZAR = (get) => r => { const e = $('#pv'), v = get(r); e.hidden = !(r.cur === 'USD' && v && r.rate > 0); if (!e.hidden) e.textContent = `= ${Z(v * r.rate)} at R${r.rate} to $1`; };
function useRate(cur, rate) { if (cur === 'USD' && rate > 0) { S.settings.rate = rate; S.settings.rateUpdated = L.localDate(); } }
const remove = (arr, id) => { const i = arr.findIndex(x => x.id === id); if (i > -1) arr.splice(i, 1); };
const upsert = (arr, old, v) => { if (old) Object.assign(old, v); else arr.push({ id: L.uid(), ...v }); };

function projectForm(p, from, template) {
  const v = p || { model: 'One-off download', stage: from ? 'Idea' : 'Building', template: 'digital', ...(from && { name: from.title, buyer: from.buyer, model: from.model, priceUSD: from.priceUSD, priceZAR: from.priceZAR }) };
  if (!p && v.model === 'Service') v.template = 'service';
  if (!p && template==='tiny') {v.template='tiny';v.model='Subscription';v.stage='Idea';}
  sheet({ title: p ? 'Edit project' : 'New project', vals: v, focus: p || from ? '' : 'name', ok: p ? 'Save' : 'Create project', fields: [
    { k: 'name', l: 'Name', req: true }, ...(p ? [] : [{ k: 'template', l: 'Start from', t: 'select', o: G.templates.map(t => [t.id, `${t.name}: ${t.about}`]) }]),
    { k: 'promise', l: 'One-line promise', t: 'area', ph: 'What the buyer gets, and how fast' }, { k: 'buyer', l: 'Who buys it' }, { k: 'model', l: 'Model', t: 'select', o: L.MODELS },
    [{ k: 'priceZAR', l: 'Price (R)', t: 'num' }, { k: 'priceUSD', l: 'Price ($)', t: 'num' }], [{ k: 'launchZAR', l: 'Launch price (R)', t: 'num' }, { k: 'launchUSD', l: 'Launch price ($)', t: 'num' }],
    { k: 'stage', l: 'Status', t: 'select', o: L.PROJECT_STAGES }, { k: 'next', l: 'Next step' }, { k: 'stores', l: 'Where it sells' }, { k: 'rules', l: 'Rules to keep', t: 'area' }],
    save(r) {
      if (p) { Object.assign(p, r); commit(); return; }
      const n = L.cleanProject({ ...r, ...G.start(r.template), discoverId: from && from.discoverId, id: L.uid(), created: L.localDate(), week: 1, weeks: 8 });
      S.projects.push(n); if (from) from.archived = true; save(); location.hash = `#/p/${n.id}/steps`;
      toast(from ? 'Your idea is now a project' : 'Project created');
    } });
}
function taskForm(p, t, preset) {
  sheet({ title: t ? 'Edit step' : 'Add a step', focus: t ? '' : 'title', vals: t || { week: p.week, stageId: p.stages[0].id, ...preset }, fields: [{ k: 'title', l: 'Step', t: 'area', req: true }, [{ k: 'week', l: 'Week', t: 'select', o: Array.from({ length: Math.max(p.weeks, preset && preset.week || 0) + 4 }, (_, i) => [i + 1, `Week ${i + 1}`]) }, { k: 'stageId', l: 'Stage', t: 'select', o: p.stages.map(s => [s.id, s.name]) }]],
    save(r) { r.week = Number(r.week); if (t) Object.assign(t, r); else p.tasks.push({ id: L.uid(), done: false, doneAt: '', today: false, carried: false, notes: '', learnt: '', g: '', ...r }); L.stretch(p); commit(); },
    del: t && (() => { change('Step deleted', () => { remove(p.tasks, t.id); if (location.hash.startsWith('#/t/')) location.hash = `#/p/${p.id}/steps`; }); }) });
}
function expenseForm(p, e) {
  sheet({ title: e ? 'Edit expense' : 'Add an expense', focus: e ? '' : 'item', vals: e || { date: L.localDate(), cur: 'ZAR', rate: S.settings.rate, cat: 'Tools/subscriptions' }, live: showZAR(r => r.amount), fields: [{ k: 'item', l: 'What was it?', req: true, ph: 'Domain name' }, [{ k: 'amount', l: 'Amount', t: 'num', req: true }, curField], rateField, preview, { k: 'cat', l: 'Category', t: 'select', o: L.CATEGORIES }, { k: 'date', l: 'Date paid', t: 'date', req: true }, { k: 'monthly', l: 'This repeats every month', t: 'check' }, { k: 'ended', l: 'Last month you paid it', t: 'date', when: r => r.monthly, hint: "Leave empty while you're still paying. Each month is added for you." }],
    save(r) { if (r.monthly && r.ended && r.ended < r.date) return "The end date can't be before the first payment."; if (!r.monthly) r.ended = ''; if (r.cur !== 'USD') r.rate = e ? e.rate : S.settings.rate; if (!e) useRate(r.cur, r.rate); upsert(p.expenses, e, r); commit(); toast('Expense saved'); },
    del: e && (() => change('Expense deleted', () => remove(p.expenses, e.id))) });
}
function saleForm(p, i) {
  const last = p.income[p.income.length - 1];
  sheet({ title: i ? 'Edit sale' : 'Add a sale', vals: i || { date: L.localDate(), cur: last ? last.cur : 'ZAR', store: last ? last.store : '', rate: S.settings.rate }, live: showZAR(r => (r.gross || 0) - (r.fees || 0)), fields: [{ k: 'store', l: 'Store or client', ph: 'Payhip' }, [{ k: 'gross', l: 'Amount paid', t: 'num', req: true }, { k: 'fees', l: 'Fees taken', t: 'num' }], curField, rateField, preview, { k: 'date', l: 'Date', t: 'date', req: true }, { k: 'note', l: 'Note' }],
    save(r) { if (r.fees > r.gross) return "Fees can't be more than the amount paid."; if (r.cur !== 'USD') r.rate = i ? i.rate : S.settings.rate; const first = !i && !S.projects.some(x => x.income.length); if (!i) useRate(r.cur, r.rate); upsert(p.income, i, r); commit(); const w = L.wishes(S).rows[0]; toast(first ? 'Your first sale. This is the milestone that matters!' : !i && w ? `Sale saved. ${w.name}: ${Math.floor(w.pct * 100)}% there` : 'Sale saved'); },
    del: i && (() => change('Sale deleted', () => remove(p.income, i.id))) });
}
function priceForm(p, r0) {
  sheet({ title: r0 ? 'Update price test' : 'Add a price', vals: r0 || { cur: 'ZAR' }, intro: 'Enter the totals so far, not just this week.', fields: [[{ k: 'price', l: 'Price shown', t: 'num', req: true }, curField], { k: 'visitors', l: 'Visitors', t: 'num' }, [{ k: 'clicks', l: 'Buy clicks', t: 'num' }, { k: 'signups', l: 'Sign-ups', t: 'num' }], { k: 'note', l: 'Note' }],
    save(r) { if (r.visitors < Math.max(r.clicks, r.signups)) return 'Visitors should be at least as many as clicks and sign-ups.'; upsert(p.waitlist.rows, r0, r); commit(); }, del: r0 && (() => change('Price deleted', () => remove(p.waitlist.rows, r0.id))) });
}
function checkinForm(p, w) {
  sheet({ title: w ? 'Edit check-in' : 'Sunday check-in', vals: w || { date: L.lastSunday() }, fields: [{ k: 'date', l: 'Week ending (Sunday)', t: 'date', req: true }, [{ k: 'leads', l: 'Leads', t: 'num' }, { k: 'conversations', l: 'Conversations', t: 'num' }], [{ k: 'demos', l: 'Demos', t: 'num' }, { k: 'sales', l: 'Sales', t: 'num' }], [{ k: 'short', l: 'Short posts', t: 'num' }, { k: 'long', l: 'Long posts', t: 'num' }], { k: 'signups', l: 'Form sign-ups', t: 'num' }, { k: 'note', l: 'What worked, and one change for next week', t: 'area' }],
    save(r) { if (p.weekly.some(x => x !== w && x.date === r.date)) return "You've already logged this week. Edit that check-in instead."; upsert(p.weekly, w, r); commit(); toast('Check-in saved'); }, del: w && (() => change('Check-in deleted', () => remove(p.weekly, w.id))) });
}
let photo = '';
function wishForm(w) {
  photo = w ? w.photo : '';
  sheet({ title: w ? 'Edit wish' : 'Add a wish', focus: w ? '' : 'name', vals: w || { cur: 'ZAR', rate: S.settings.rate }, live: showZAR(r => r.value), fields: [{ k: 'name', l: 'What would you love?', req: true, ph: 'A weekend in the Drakensberg' }, [{ k: 'value', l: 'What it costs', t: 'num', req: true }, curField], rateField, preview, { k: 'why', l: 'Why it matters to you', t: 'area' }, { html: `<label class="f">Photo<input type="file" accept="image/*" data-photo><small id="phs">${photo ? 'Photo added. Choose another to replace it.' : 'Optional. It stays on this device and in your backups.'}</small></label>` }, [{ k: 'emoji', l: 'Emoji', ph: '🎧' }, { k: 'link', l: 'Web link', t: 'url' }]],
    save(r) { if (!r.value) return 'Add what it costs, so you can see how close you are.'; if (r.link && !/^https?:\/\//i.test(r.link)) r.link = 'https://' + r.link; if (r.cur !== 'USD') r.rate = w ? w.rate : S.settings.rate; if (!w) useRate(r.cur, r.rate); r.emoji = [...r.emoji].slice(0, 4).join(''); r.photo = photo; upsert(S.wishes, w, w ? r : { got: false, gotAt: '', paid: 0, ...r }); commit(); toast('Wish saved'); },
    del: w && (() => change('Wish deleted', () => remove(S.wishes, w.id))) });
}
function openWish(id) {
  const w = S.wishes.find(x => x.id === id), c = L.wishes(S).rows.find(x => x.id === id), open = S.wishes.filter(x => !x.got), i = open.indexOf(w), b = (a, l, k = 'alt') => `<button type="button" class="btn ${k} full mt" data-act="${a}" data-id="${id}">${l}</button>`;
  sheet({ title: w.name, fields: [{ html: `${w.photo ? `<img class="hero-pic" src="${w.photo}" alt="">` : ''}${w.why ? `<p style="margin-bottom:12px">${esc(w.why)}</p>` : ''}${c ? `${track(c.pct, 'sun')}<p class="mt"><strong>${Z(c.has)}</strong> of ${Z(c.cost)}${salesLeft(c.togo)}</p>` : `<p>Bought for ${Z(w.paid)}. Well earned.</p>`}${w.link ? `<a class="link" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">Open web link</a>` : ''}${c ? b('gotWish', 'I got it', c.pct >= 1 ? '' : 'sun') : b('ungetWish', 'Move back to my wishes')}${c && i > 0 ? b('wishUp', 'Move up') : ''}${c && i < open.length - 1 ? b('wishDown', 'Move down') : ''}${b('editWish', 'Edit')}` }] });
}
function shrink(file) {
  return new Promise((ok, no) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .8)); }; im.onerror = () => { URL.revokeObjectURL(u); no(); }; im.src = u; });
}

// ---------- Backup and restore
async function exportFile() {
  flush(); const today = L.localDate(), name = `alivio-backup-${today}.json`, prev = S.settings.lastBackup; S.settings.lastBackup = today;
  const file = new File([JSON.stringify({ app: 'alivio', kind: 'backup', schema: L.SCHEMA, saved: new Date().toISOString(), data: S })], name, { type: 'application/json' });
  const done = m => { S.settings.lastBackup = today; commit(); toast(m); };
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return done('Backup shared'); } catch (e) { if (e.name === 'AbortError') { S.settings.lastBackup = prev; return; } }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  done('Backup saved to your downloads');
}
async function applyData(res, replace) {
  await Store.snapshot(S, 'before');
  let msg;
  if (replace) { const keep = S.settings; S = res.data; if (!res.hasSettings) S.settings = keep; msg = 'Your data is loaded'; } else { const n = L.merge(S, res.data); msg = n ? `${plural(n, 'item')} added` : 'You already have everything in that file'; }
  ui.open = {}; closeSheet(); await save(); location.hash = '#/today'; render(); toast(msg); askPersist();
}
const hasData = () => S.projects.length + S.ideas.length + S.wishes.length + S.guide.length + S.discover.length > 0;
function loadText(text) {
  let res; try { res = L.readFile(text); } catch (e) { toast(e.message); return; }
  const c = `${plural(res.data.projects.length, 'project')}, ${plural(res.data.ideas.length, 'idea')} and ${plural(res.data.wishes.length, 'wish').replace('wishs', 'wishes')}`;
  if (!hasData()) { applyData(res, true); return; }
  sheet({ title: 'Load this file?', intro: `It holds ${c}. A safety copy of what you have now is kept either way.`, fields: [{ html: '<button type="button" class="btn full" data-act="mergeIn">Add only what\'s missing</button><button type="button" class="btn bad full mt" data-act="replaceAll">Replace everything here</button><button type="button" class="btn alt full mt" data-act="closeSheet">Cancel</button>' }], res });
}
function pickFile() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json,text/plain'; i.id = 'importer'; i.hidden = true; const old = $('#importer'); if (old) old.remove(); document.body.append(i); i.onchange = async () => { const f = i.files[0]; i.remove(); if (f) loadText(await f.text()); }; i.click(); }
const askPersist = () => { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); };

async function answerStep(payload,pid,tid) {
  if(aiBusy)return;
  aiBusy=true;toast('Asking OpenAI…');
  try {
    const res=await fetch(aiEndpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+aiToken},body:JSON.stringify(payload),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(45000)});
    if(!res.ok)throw Error('HTTP '+res.status);
    const data=await res.json();
    if(typeof data.answer!=='string'||!data.answer.trim())throw Error('No answer');
    const answer=data.answer.slice(0,10000);
    stepAnswers.set(pid+'/'+tid,answer);
    if(!$('#sheet').open&&location.hash==='#/t/'+pid+'/'+tid)render();
    toast('AI answer ready on the step');
  }catch(e){toast('Live AI unavailable. Check the endpoint and billing, or use the copy prompt option.');}
  finally{aiBusy=false;}
}
async function copyPrompt(p, t, chat=false, override=null) {
  flush(); const text = override || L.prompt(p, t, G.items[t.g], S.settings.rate); const provider=chat?'ChatGPT':'Claude', url=chat?'https://chatgpt.com':'https://claude.ai/new';
  let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { /* shown below */ }
  sheet({ title: ok ? 'Prompt copied' : 'Copy this prompt', intro: ok ? `Open ${provider}, press and hold in the message box, then tap Paste.` : "Your browser didn't allow copying. Press and hold the text, then Select all and Copy.", fields: [{ html: `<a class="btn full" href="${url}" target="_blank" rel="noopener noreferrer" style="margin-bottom:14px">Open ${provider}</a><textarea readonly rows="12" aria-label="Prompt">${esc(text)}</textarea>` }] });
  if (!ok) { // Older copy method, for browsers that refuse the first one.
    const box = $('#sheet textarea'); box.focus(); box.select();
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    if (ok) { $('#sheet h2').textContent = 'Prompt copied'; $('#sheet form>p').textContent = `Open ${provider}, press and hold in the message box, then tap Paste.`; }
  }
}

// ---------- Taps
const A = {
  undo() { if (undoFn) undoFn(); }, closeSheet, sheetDel() { const f = sheetSave.del; closeSheet(); f(); }, confirmYes() { const f = sheetSave.yes; closeSheet(); f(); },
  toggle(d) { const p = P(d.p), t = p.tasks.find(x => x.id === d.t); t.done = !t.done; t.doneAt = t.done ? L.localDate() : ''; if (t.done) t.today = false; commit(); if (t.done) { const left = L.thisWeek(p).length; toast(left ? `Done. ${plural(left, 'step')} left this week` : `Week ${p.week} is done. Look how far you've come!`, () => { t.done = false; t.doneAt = ''; const now = P(d.p); const x = now && now.tasks.find(y => y.id === d.t); if (x) { x.done = false; x.doneAt = ''; } commit(); }); } },
  star(d) { const t = P(d.p).tasks.find(x => x.id === d.t); t.today = !t.today; commit(); toast(t.today ? 'Added to Today' : 'Removed from Today'); },
  push(d) { const p = P(d.p), t = p.tasks.find(x => x.id === d.t); change(`Moved to week ${Math.max(t.week, p.week) + 1}`, () => L.pushTask(p, t)); },
  pushFrom(d) { const w = Number(d.week); ask(`Push out from week ${w}?`, `Every unfinished step from week ${w} onwards moves one week later. Finished steps stay where they are.`, 'Push out one week', () => change('Pushed out one week', () => L.pushFrom(P(d.p), w))); },
  nextWeek(d) { const p = P(d.p), n = L.thisWeek(p).length; change(n ? `Week ${p.week + 1} started. ${plural(n, 'step')} came along` : `Week ${p.week + 1} started`, () => L.startNextWeek(p)); },
  up(d) { reorder(d, -1); }, down(d) { reorder(d, 1); },
  group(d) { ui.group = d.v; render(); }, editMode() { ui.edit = !ui.edit; render(); }, metric(d) { ui.metric = d.v; render(); }, refCat(d) { ui.refCat = d.v; render(); },
  newTask(d) { const p = P(d.p); taskForm(p, null, { week: d.week ? Number(d.week) : p.week, stageId: d.stage || (p.stages[L.progress(p).current === -1 ? 0 : Math.max(0, p.stages.findIndex(s => s.phase === L.progress(p).current))] || p.stages[0]).id }); },
  editTask(d) { const p = P(d.p); taskForm(p, p.tasks.find(x => x.id === d.t)); }, askClaude(d) { const p = P(d.p); return copyPrompt(p, p.tasks.find(x => x.id === d.t)); },
  newTiny() { projectForm(null,null,'tiny'); },
  addTiny() { const ps=S.projects.filter(p=>!p.archived&&p.template!=='tiny'&&!p.tasks.some(t=>t.g.startsWith('tiny-'))); if(!ps.length)return; sheet({title:'Add Tiny Apps checklist',intro:'Adds 11 steps to the chosen project. Your existing steps, notes and progress stay as they are.',vals:{project:ps[0].id},fields:[{k:'project',l:'Choose project',t:'select',o:ps.map(p=>[p.id,p.name])}],ok:'Add checklist',save(r){const p=P(r.project);const n=Tiny.addTo(p,L.uid);L.stretch(p);commit();location.hash='#/p/'+p.id+'/steps';toast(n+' steps added');}}); },
  starterIdeas() { const rows=Discover.pick(S); if(!rows.length)return toast('All starter ideas have been shown');S.discover.push(...rows);commit();toast(rows.length+' ideas added'); },
  ideaFeedback(d) {const row=S.discover.find(x=>x.id===d.id);if(!row||row.status==='saved')return;change(d.v==='notfor'?'Preference saved':'Marked useful',()=>{row.status=row.status===d.v?'new':d.v;});},
  saveDiscover(d) {const row=S.discover.find(x=>x.id===d.id);if(!row||row.status==='saved')return;change('Saved to Ideas',()=>{const idea=L.clean({ideas:[{title:row.title,buyer:row.buyer,model:row.model,discoverId:row.id,note:[row.problem,row.workflow,'First test: '+row.test].join('\n')}]}).ideas[0];S.ideas.unshift(idea);row.status='saved';});},
  aiSetup() {sheet({title:'Configure OpenAI',intro:'Set up a protected HTTPS endpoint using the API instructions in the repository. Never enter your OpenAI API key here. Credentials are held in memory for this session only.',vals:{endpoint:aiEndpoint},fields:[{k:'endpoint',l:'Private endpoint URL',req:true,ph:'https://your-worker.workers.dev'},{k:'token',l:'Endpoint access passcode',t:'password',req:true}],ok:'Connect for this session',save(r){let u;try{u=new URL(r.endpoint);}catch{return 'Enter a valid HTTPS endpoint.'}if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return 'Use a plain HTTPS URL with no credentials or query.';aiEndpoint=u.href;aiToken=r.token;render();toast('Endpoint configured; not yet tested');}}); },
  generateIdeas() {if(aiBusy)return;if(!aiEndpoint||!aiToken){A.aiSetup();return;}ask('Generate with OpenAI?','This sends category feedback counts and linked project sales counts (no notes, names, prices or customer data) to your configured endpoint and OpenAI. API usage may cost money.','Generate ideas',async()=>{aiBusy=true;render();try{const res=await fetch(aiEndpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+aiToken},body:JSON.stringify({action:'discover',signals:Discover.signals(S)}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(45000)});if(!res.ok)throw Error('HTTP '+res.status);const payload=await res.json();const rows=Discover.AIrows(payload.ideas,L.uid,S.discover);if(!rows.length)throw Error('No valid new ideas');S.discover.push(...rows);toast(rows.length+' new ideas added');}catch(e){toast('Live AI unavailable. Check the endpoint and billing, or use free ideas.');}finally{aiBusy=false;commit();}});},
  askStepAI(d) {
    const p=P(d.p),t=p&&p.tasks.find(x=>x.id===d.t);if(!t)return;
    if(!aiEndpoint||!aiToken){A.aiSetup();return;}
    if(aiBusy)return toast('An AI request is already running');
    if($('#sheet').open)closeSheet();
    sheet({title:'Ask AI about this step',intro:'Your question, step title and built-in step guidance are sent to the configured endpoint and OpenAI. Include project context only if you choose. Avoid private customer or payment details. API usage may cost money.',fields:[{k:'question',l:'Your question',t:'area',req:true,ph:'What are you stuck on?'},{k:'include',l:'Include project name, buyer, promise and my notes for this step',t:'check'}],ok:'Send question',save(r){
      if(r.question.length>1200)return 'Keep your question under 1,200 characters.';
      const g=G.items[t.g], context=r.include?{project:p.name,buyer:p.buyer,promise:p.promise,notes:t.notes.slice(0,1800)}:{};
      const payload={action:'step',question:r.question,step:t.title,guidance:g?g.steps.join('\n').slice(0,2000):'',context};
      setTimeout(()=>answerStep(payload,p.id,t.id),0);
    }});
  },
  askChat(d) {const p=P(d.p),t=p.tasks.find(x=>x.id===d.t);const research=['tiny-behaviour','tiny-evidence','tiny-scope','tiny-prototype','tiny-build'].includes(t.g);return copyPrompt(p,t,true,research?Tiny.prompt(p,t):null);},
  newProject() { projectForm(); }, editProject(d) { projectForm(P(d.p)); }, ideaToProject(d) { projectForm(null, S.ideas.find(i => i.id === d.id)); },
  projectMenu(d) { const p = P(d.p), b = (a, l, k) => `<button type="button" class="btn ${k} full mt" data-act="${a}" data-p="${p.id}">${l}</button>`; sheet({ title: p.name, fields: [{ html: b('editProject', 'Edit details', '') + b('archive', p.archived ? 'Bring back from archive' : 'Archive', 'alt') + b('deleteProject', 'Delete project', 'bad') }] }); },
  archive(d) { closeSheet(); const p = P(d.p); change(p.archived ? 'Project is back' : 'Project archived', () => { p.archived = !p.archived; }); },
  deleteProject(d) { const p = P(d.p); ask(`Delete ${p.name}?`, 'This removes its steps, notes, money and check-ins. Archive it instead if you might want it later.', 'Delete project', () => { location.hash = '#/projects'; change('Project deleted', () => remove(S.projects, p.id)); }, true); },
  editStage(d) { const p = P(d.p), s = p.stages.find(x => x.id === d.id); sheet({ title: s ? 'Edit stage' : 'Add a stage', vals: s || { phase: 0 }, fields: [{ k: 'name', l: 'Stage name', req: true }, { k: 'phase', l: 'Part of the 8 weeks', t: 'select', o: L.PHASES.map((n, i) => [i, n]) }], save(r) { r.phase = Number(r.phase); upsert(p.stages, s, r); commit(); }, del: s && (() => { if (p.stages.length < 2 || p.tasks.some(t => t.stageId === s.id)) { toast('Move or delete the steps in this stage first'); return; } change('Stage deleted', () => remove(p.stages, s.id)); }) }); },
  newExpense(d) { expenseForm(P(d.p)); }, editExpense(d) { const p = P(d.p); expenseForm(p, p.expenses.find(x => x.id === d.id)); }, newSale(d) { saleForm(P(d.p)); }, editSale(d) { const p = P(d.p); saleForm(p, p.income.find(x => x.id === d.id)); },
  budget(d) { const p = P(d.p); sheet({ title: 'Budget', focus: 'budget', vals: p, fields: [{ k: 'budget', l: 'Total budget for this project (R)', t: 'num' }], save(r) { p.budget = r.budget; commit(); } }); },
  goals(d) { const w = P(d.p).waitlist; sheet({ title: 'Go and stop numbers', intro: 'Set these before you test, then stick to them.', vals: w, fields: [{ k: 'target', l: 'Go at this many sign-ups', t: 'num', req: true }, { k: 'stop', l: 'Stop under this many', t: 'num', zero: true }], save(r) { if (!r.target || r.stop >= r.target) return 'The go number needs to be higher than the stop number.'; Object.assign(w, r); commit(); } }); },
  newPrice(d) { priceForm(P(d.p)); }, editPrice(d) { const p = P(d.p); priceForm(p, p.waitlist.rows.find(x => x.id === d.id)); }, newCheckin(d) { checkinForm(P(d.p)); }, editCheckin(d) { const p = P(d.p); checkinForm(p, p.weekly.find(x => x.id === d.id)); },
  editIdea(d) { const i = S.ideas.find(x => x.id === d.id); sheet({ title: 'Edit idea', vals: i, fields: [{ k: 'title', l: 'Idea', req: true }, { k: 'note', l: 'Notes', t: 'area' }, { k: 'buyer', l: 'Who buys it' }, { k: 'model', l: 'Model', t: 'select', o: L.MODELS }, [{ k: 'priceZAR', l: 'Price (R)', t: 'num' }, { k: 'priceUSD', l: 'Price ($)', t: 'num' }]], save(r) { Object.assign(i, r); commit(); }, del() { location.hash = '#/ideas'; change('Idea deleted', () => remove(S.ideas, i.id)); } }); },
  rate() { sheet({ title: 'Exchange rate', focus: 'rate', intro: 'Used for new entries. Saved entries keep the rate they were made with.', vals: S.settings, fields: [{ k: 'rate', l: 'Rand for one US dollar', t: 'num', rate: true, req: true }], save(r) { useRate('USD', r.rate); commit(); toast('Rate updated'); } }); },
  prefs() { sheet({ title: 'Your details', vals: S.settings, fields: [{ k: 'name', l: 'Your name' }, { k: 'chestPass', l: 'CHEST ticks that make an idea worth testing', t: 'select', o: [1, 2, 3, 4, 5] }], save(r) { S.settings.name = r.name; S.settings.chestPass = Number(r.chestPass); commit(); } }); },
  newWish() { wishForm(); }, openWish(d) { openWish(d.id); }, editWish(d) { wishForm(S.wishes.find(w => w.id === d.id)); }, wishUp(d) { moveWish(d.id, -1); }, wishDown(d) { moveWish(d.id, 1); },
  gotWish(d) { const w = S.wishes.find(x => x.id === d.id); sheet({ title: 'You got it!', vals: { paid: Math.round(L.toZAR(w.value, w.cur, w.rate) * 100) / 100 }, fields: [{ k: 'paid', l: 'What you paid (R)', t: 'num', zero: true, hint: 'This comes out of your wish pot.' }], ok: 'Celebrate', save(r) { Object.assign(w, { got: true, gotAt: L.localDate(), paid: r.paid }); commit(); toast('Enjoy it. You earned this.'); } }); },
  ungetWish(d) { closeSheet(); const w = S.wishes.find(x => x.id === d.id); Object.assign(w, { got: false, gotAt: '', paid: 0 }); commit(); },
  wishSettings() { const ps = S.projects.filter(p => !p.archived); sheet({ title: 'Pot settings', vals: { wishShare: S.settings.wishShare, wishProject: (wishProject() || {}).id }, fields: [{ k: 'wishShare', l: 'Share of profit for wishes (%)', t: 'num', zero: true, hint: 'Lower this to keep some back for tax and savings.' }, ...(ps.length ? [{ k: 'wishProject', l: 'Count sales of', t: 'select', o: ps.map(p => [p.id, p.name]) }] : [])], save(r) { if (r.wishShare > 100) return 'Choose a share between 0 and 100.'; Object.assign(S.settings, r); commit(); } }); },
  export: exportFile, import: pickFile, mergeIn() { return applyData(sheetSave.res, false); }, replaceAll() { return applyData(sheetSave.res, true); },
  async copies() { const ks = await Store.copies(); sheet({ title: 'Safety copies', intro: ks.length ? 'Choose a copy to go back to. What you have now is saved as a copy first.' : 'No copies yet. Alivio makes one each day you use it.', fields: [{ html: ks.map(k => `<button type="button" class="tap" data-act="useCopy" data-k="${esc(k)}"><span>${niceDate(k.slice(5, 15))}${k.length > 15 ? '<br><span class="sm muted">Before a change to all your data</span>' : ''}</span></button>`).join('') || '<span></span>' }] }); },
  async useCopy(d) { const c = await Store.get(d.k); if (c) await applyData({ data: L.clean(c), hasSettings: true }, true); },
  erase() { ask('Erase everything?', "Export a backup first if you might want this again. A safety copy stays on this device until it's replaced by newer ones.", 'Erase everything', async () => { await Store.snapshot(S, 'before'); S = L.clean({}); ui.open = {}; location.hash = '#/today'; commit(); toast('Everything erased'); }, true); },
  read(d, el) { const c = el.closest('.card'); c.querySelectorAll('.hit').forEach(h => h.classList.toggle('sel', h === el)); c.querySelector('.read').textContent = d.msg; },
  async install() { if (!installEvt) return; const e = installEvt; installEvt = null; e.prompt(); await e.userChoice; render(); }, hideInstall() { S.settings.hideInstall = true; commit(); },
  update() { navigator.serviceWorker.getRegistration().then(r => { if (r && r.waiting) r.waiting.postMessage('skip'); else location.reload(); }); }
};
function moveWish(id, dir) { const open = S.wishes.filter(w => !w.got), o = open[open.findIndex(w => w.id === id) + dir]; if (!o) return; const a = S.wishes.findIndex(w => w.id === id), b = S.wishes.indexOf(o); [S.wishes[a], S.wishes[b]] = [S.wishes[b], S.wishes[a]]; closeSheet(); commit(); toast(dir < 0 ? 'Moved up' : 'Moved down'); }
function reorder(d, dir) { const p = P(d.p), t = p.tasks.find(x => x.id === d.t); L.moveWithin(p, t.id, dir, p.tasks.filter(x => (ui.group === 'week' ? x.week === t.week : x.stageId === t.stageId)).map(x => x.id)); commit(); }
document.addEventListener('click', e => {
  const r = e.target.closest('a[data-replace]'); if (r) { e.preventDefault(); flush(); history.replaceState(null, '', r.getAttribute('href')); render(); return; }
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const f = A[el.dataset.act]; if (f) { if (el.dataset.act !== 'read') e.preventDefault(); if (el.dataset.act === 'undo') $('#toast').classList.remove('show'); Promise.resolve(f(el.dataset, el)).catch(x => { console.error(x); toast('Something went wrong. Please try again.'); }); }
});
document.addEventListener('submit', e => { if (e.target.dataset.form === 'idea') { e.preventDefault(); const v = e.target.elements.idea.value.trim(); if (!v) return; S.ideas.unshift(L.clean({ ideas: [{ title: v }] }).ideas[0]); commit(); toast('Idea saved'); $('[name=idea]').focus(); } });
document.addEventListener('input', e => {
  const d = e.target.dataset;
  if ('ref' in d) { ui.refQ = e.target.value; $('#reflist').innerHTML = refRows(); }
  if (d.note) { const t = P(d.p).tasks.find(x => x.id === d.t); t[d.note] = e.target.value; later(); }
  if (d.chesttext) { S.ideas.find(i => i.id === d.id).chest[d.chesttext].text = e.target.value; later(); }
});
document.addEventListener('change', async e => {
  const d = e.target.dataset;
  if (d.chest) { S.ideas.find(i => i.id === d.id).chest[d.chest].on = e.target.checked; commit(); }
  if ('photo' in d && e.target.files[0]) { const n = $('#phs'); n.textContent = 'Adding photo...'; try { photo = await shrink(e.target.files[0]); n.textContent = 'Photo added.'; } catch (x) { n.textContent = "That photo couldn't be opened. Try a JPG or a screenshot."; } }
});

// ---------- Start
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (S && !$('#sheet').open) render(); });
addEventListener('appinstalled', () => { installEvt = null; });
function watchUpdates() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  const had = !!navigator.serviceWorker.controller; let going = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !going) { going = true; flush(); queue.then(() => location.reload()); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
    const show = () => { if (r.waiting && navigator.serviceWorker.controller) $('#update').hidden = false; };
    show(); r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', show); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(e => console.warn('Offline mode is not available', e));
}
(async () => {
  try {
    const raw = await Store.load(); S = L.clean(raw || {});
    if (!raw) await save(); else if (hasData() && !(await Store.copies()).includes('copy-' + L.localDate())) await Store.snapshot(raw);
  } catch (e) { console.error(e); S = L.clean({}); $('#app').innerHTML = '<main class="wrap" style="padding-top:60px"><section class="card"><h2>Alivio can\'t reach its storage</h2><p>Close private browsing, check that your phone has free space, then open Alivio again. Your saved data hasn\'t been changed.</p></section></main>'; return; }
  render(); watchUpdates();
})();
})();
