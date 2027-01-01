const NAMES = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const CATS = ['Food', 'Transport', 'Shopping', 'Bills', 'Other'];
const $ = s => document.querySelector(s);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const day = (offset = 0) => new Date(Date.now() + 4 * 3600e3 + offset * 864e5).toISOString().slice(0, 10);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const aed = n => 'AED ' + n.toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

let done = load('done', {}), expenses = load('expenses', []), cache = load('times', {});
let settings = load('settings', { azan: true, follow: true, morning: true, night: true, delay: 15 });
let tab = 'prayers', cat = 'Food', editing = null, today = day(), status = '';

const count = d => (done[d] || []).length;
const total = d => expenses.filter(e => e.date === d).reduce((a, e) => a + e.amt, 0);
function streak() {
  let i = count(today) === 5 ? 0 : -1, n = 0;
  while (count(day(i)) === 5) { n++; i--; }
  return n;
}

async function getTimes() {
  for (const d of [day(), day(1)]) {
    if (cache[d]) continue;
    try {
      const r = await fetch(`https://api.aladhan.com/v1/timings/${d.split('-').reverse().join('-')}?latitude=24.4539&longitude=54.3773&method=16&timezonestring=Asia/Dubai`);
      if (!r.ok) throw 0;
      cache[d] = (await r.json()).data;
    } catch { status = 'Prayer times could not load. Check your connection and reopen.'; }
  }
  cache = Object.fromEntries(Object.entries(cache).filter(([d]) => d >= day()));
  save('times', cache); render();
}
const clock = (d, n) => cache[d]?.timings[n].slice(0, 5);
function countdown() {
  const el = $('#count'); if (!el) return;
  for (const d of [day(), day(1)]) for (const n of NAMES) {
    const t = clock(d, n); if (!t) continue;
    const s = Math.floor((new Date(`${d}T${t}:00+04:00`) - Date.now()) / 1000);
    if (s <= 0) continue;
    $('#next').textContent = `${n} at ${t}`;
    el.textContent = [s / 3600, s / 60 % 60, s % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':');
    return;
  }
}

const views = {
  prayers() {
    const h = cache[today]?.date.hijri, c = count(today);
    return `<h1>Abu Dhabi</h1><p class="dim">${h ? `${+h.day} ${h.month.en} ${h.year} AH` : 'Loading date'}</p>
    <div class="card hero"><p id="next">Next prayer</p><div class="big" id="count">--:--:--</div></div>
    <div class="card"><b>${c}/5 Completed</b> <span class="dim">, ${streak()}-day streak</span><div class="bar"><i style="width:${c * 20}%"></i></div></div>
    <div class="card">${NAMES.map(n => { const on = done[today]?.includes(n);
      return `<button class="row ${on ? 'on' : ''}" data-pray="${n}" aria-pressed="${!!on}"><span>${n}</span><span>${clock(today, n) || '--:--'}</span><span class="check">${on ? '✓' : ''}</span></button>`; }).join('')}</div>
    <p class="dim">${status}</p>`;
  },
  spend() {
    const e = expenses.find(x => x.id === editing), list = expenses.filter(x => x.date === today);
    return `<h1>Spending</h1><div class="card hero"><p class="dim">Spent today</p><div class="big" style="font-size:40px">${aed(total(today))}</div></div>
    <div class="card"><input id="amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Amount in AED" aria-label="Amount in AED" value="${e?.amt ?? ''}">
    <input id="note" maxlength="80" placeholder="Short note" aria-label="Note" value="${esc(e?.note || '')}">
    <div class="chips">${CATS.map(c => `<button data-cat="${c}" class="${c === cat ? 'sel' : ''}">${c}</button>`).join('')}</div>
    <button class="wide primary" data-act="add">${e ? 'Save changes' : 'Add expense'}</button></div>
    <div class="card">${list.map(x => `<div class="row"><span>${esc(x.note || x.cat)}<br><span class="dim">${x.cat}, ${aed(x.amt)}</span></span><button class="small" data-edit="${x.id}">Edit</button><button class="small" data-del="${x.id}">Delete</button></div>`).join('') || '<p class="dim">Nothing logged today. Add your first expense above.</p>'}</div>`;
  },
  more() {
    const toggle = (k, label) => `<label class="row"><span>${label}</span><input type="checkbox" data-set="${k}" ${settings[k] ? 'checked' : ''}></label>`;
    const dates = [...new Set([...Object.keys(done), ...expenses.map(e => e.date)])].sort().reverse().slice(0, 30);
    return `<h1>Settings</h1><h2>Notifications</h2><div class="card">
    ${toggle('azan', 'At azan time')}${toggle('follow', 'Follow-up if unchecked')}${toggle('morning', 'Good morning, 9:00 AM')}${toggle('night', 'Good night, 9:00 PM')}
    <label class="row"><span>Follow-up delay</span><select data-set="delay">${[15, 16, 17, 18, 19, 20].map(m => `<option value="${m}" ${m == settings.delay ? 'selected' : ''}>${m} min</option>`).join('')}</select></label>
    <input id="code" type="password" placeholder="Access code" aria-label="Access code" value="${esc(load('code', ''))}">
    <button class="wide primary" data-act="enable">Turn on notifications</button><button class="wide" data-act="test">Send test notification</button>
    <p class="dim" role="status">${esc(status)}</p></div>
    <h2>History</h2><div class="card">${dates.map(d => `<div class="row"><span>${d}</span><span class="dim">${count(d)}/5</span><span>${aed(total(d))}</span></div>`).join('') || '<p class="dim">Your days will appear here.</p>'}</div>`;
  }
};
function render() {
  $('#view').innerHTML = views[tab]();
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('sel', b.dataset.tab === tab));
  countdown();
}

async function sync(test) {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) { if (test) throw new Error('Turn on notifications first.'); return; }
  const r = await fetch('/api/sync', { method: 'POST',
    headers: { 'content-type': 'application/json', 'x-access-code': load('code', '') },
    body: JSON.stringify({ sub, settings, date: day(), done: done[day()] || [], test }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Server error ' + r.status);
}
async function enable() {
  if (!('PushManager' in window)) throw new Error('On iPhone, add this app to your Home Screen (iOS 16.4 or later), then open it from there.');
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are blocked. Allow them in iPhone Settings.');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await (await fetch('/api/sync')).json();
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  await sync();
}
const quiet = () => sync().catch(() => { status = 'Not synced. Reminders may use older settings.'; });

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const { tab: t, pray, cat: c, edit, del, act } = b.dataset;
  if (t) { tab = t; status = ''; editing = null; }
  else if (pray) {
    const set = new Set(done[today]); set.has(pray) ? set.delete(pray) : set.add(pray);
    done[today] = [...set]; save('done', done); quiet();
  }
  else if (c) { cat = c; document.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('sel', x === b)); return; }
  else if (edit) { editing = edit; cat = expenses.find(x => x.id === edit).cat; }
  else if (del) {
    if (b.textContent !== 'Confirm') { b.textContent = 'Confirm'; return; }
    expenses = expenses.filter(x => x.id !== del); editing = null; save('expenses', expenses);
  }
  else if (act === 'add') {
    const amt = Math.round(parseFloat($('#amt').value) * 100) / 100;
    if (!(amt > 0)) { $('#amt').focus(); return; }
    const data = { amt, note: $('#note').value.trim(), cat };
    if (editing) Object.assign(expenses.find(x => x.id === editing), data);
    else expenses.push({ id: Date.now().toString(36), date: day(), ...data });
    editing = null; save('expenses', expenses);
  }
  else if (act) {
    save('code', $('#code').value);
    try { act === 'enable' ? await enable() : await sync(true); status = act === 'enable' ? 'Notifications are on.' : 'Test sent.'; }
    catch (err) { status = err.message; }
  }
  render();
});
document.addEventListener('change', e => {
  const k = e.target.dataset.set; if (!k) return;
  settings[k] = k === 'delay' ? +e.target.value : e.target.checked;
  save('settings', settings); quiet();
});
function rollover() { if (day() !== today) { today = day(); editing = null; getTimes(); render(); quiet(); } }
setInterval(() => { rollover(); countdown(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rollover(); getTimes(); quiet(); } });
navigator.serviceWorker?.register('/sw.js');
render(); getTimes(); quiet();
