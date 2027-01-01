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
const to12 = t => { if (!t) return '--:--'; const [h, m] = t.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`; };
const since = load('since', null) || [today, ...Object.keys(done), ...expenses.map(e => e.date)].sort()[0];
save('since', since);
function countdown() {
  const el = $('#count'); if (!el) return;
  for (const d of [day(), day(1)]) for (const n of NAMES) {
    const t = clock(d, n); if (!t) continue;
    const s = Math.floor((new Date(`${d}T${t}:00+04:00`) - Date.now()) / 1000);
    if (s <= 0) continue;
    $('#next').textContent = `${n} at ${to12(t)}`;
    el.textContent = `${Math.floor(s / 3600)}h ${Math.floor(s / 60 % 60)}m ${s % 60}s`;
    return;
  }
}

const views = {
  prayers() {
    const h = cache[today]?.date.hijri, c = count(today);
    return `<h1>Abu Dhabi</h1><p class="dim">${h ? `${+h.day} ${h.month.en} ${h.year} AH` : 'Loading date'}</p>
    <div class="card hero"><p id="next">Next prayer</p><div class="big" id="count" style="font-size:44px">...</div></div>
    <div class="card"><b>${c}/5 Completed</b> <span class="dim">, ${streak()}-day streak</span><div class="bar"><i style="width:${c * 20}%"></i></div></div>
    <div class="card">${NAMES.map(n => { const on = done[today]?.includes(n);
      return `<button class="row ${on ? 'on' : ''}" data-pray="${n}" aria-pressed="${!!on}"><span>${n}</span><span>${to12(clock(today, n))}</span><span class="check">${on ? '✓' : ''}</span></button>`; }).join('')}</div>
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
  days() {
    let cards = '';
    for (let i = 0; i > -90 && day(i) >= since; i--) {
      const d = day(i), label = new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
      const marks = NAMES.map(n => {
        const yes = done[d]?.includes(n), t = clock(d, n);
        const wait = !yes && d === today && (!t || Date.parse(`${d}T${t}:00+04:00`) > Date.now());
        const mark = yes ? '✓' : wait ? '–' : '✗';
        return `<button class="${yes ? 'yes' : wait ? '' : 'no'}" data-day="${d}" data-p="${n}" aria-label="${n} ${label}: ${yes ? 'prayed' : wait ? 'not yet' : 'not checked'}"><b>${mark}</b>${n}</button>`;
      }).join('');
      cards += `<div class="card"><b>${i ? label : 'Today'}</b> <span class="dim">${count(d)}/5, ${aed(total(d))}</span><div class="marks">${marks}</div></div>`;
    }
    return `<h1>My days</h1><p class="dim">Tap a mark to correct it. Up to 90 days shown.</p>${cards}`;
  },
  more() {
    const toggle = (k, label) => `<label class="row"><span>${label}</span><input type="checkbox" data-set="${k}" ${settings[k] ? 'checked' : ''}></label>`;
    return `<h1>Settings</h1><h2>Notifications</h2><div class="card">
    ${toggle('azan', 'At azan time')}${toggle('follow', 'Follow-up if unchecked')}${toggle('morning', 'Goosemorning, 9:00 AM')}${toggle('night', 'Goosenight, 9:00 PM')}
    <label class="row"><span>Follow-up delay</span><select data-set="delay">${[15, 16, 17, 18, 19, 20].map(m => `<option value="${m}" ${m == settings.delay ? 'selected' : ''}>${m} min</option>`).join('')}</select></label>
    <input id="code" type="password" placeholder="Access code" aria-label="Access code" value="${esc(load('code', ''))}">
    <button class="wide primary" data-act="enable">Turn on notifications</button><button class="wide" data-act="test">Send test notification</button>
    <p class="dim" role="status">${esc(status)}</p></div>
    <h2>Backup</h2><div class="card"><p class="dim">Save a copy of your prayers and spending somewhere safe, such as Files.</p>
    <button class="wide primary" data-act="backup">Save backup</button>
    <label class="row"><span>Restore from a backup</span></label><input id="restore" type="file" accept=".json,application/json" aria-label="Restore from a backup"></div>`;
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
  const { tab: t, pray, cat: c, edit, del, act, day: d, p } = b.dataset;
  if (t) {
    tab = t; status = ''; editing = null; render(); scrollTo(0, 0);
    const v = $('#view'); v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); return;
  }
  else if (d) {
    const set = new Set(done[d]); set.has(p) ? set.delete(p) : set.add(p);
    done[d] = [...set]; save('done', done); quiet(); $('#view').classList.remove('enter');
  }
  else if (act === 'backup') { backup(); return; }
  else if (pray) {
    const set = new Set(done[today]); set.has(pray) ? set.delete(pray) : set.add(pray);
    done[today] = [...set]; save('done', done); quiet();
    $('#view').classList.remove('enter'); render(); $(`[data-pray="${pray}"]`).classList.add('pop'); return;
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
function backup() {
  const file = new File([JSON.stringify({ done, expenses, settings, since })], `salah-backup-${day()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
}
async function restore(file) {
  try {
    const x = JSON.parse(await file.text()), date = /^\d{4}-\d{2}-\d{2}$/;
    if (!x.done || !Array.isArray(x.expenses)) throw 0;
    const nd = Object.fromEntries(Object.entries(x.done).filter(([k, v]) => date.test(k) && Array.isArray(v)).map(([k, v]) => [k, NAMES.filter(n => v.includes(n))]));
    const ne = x.expenses.filter(e => date.test(e.date) && e.amt > 0).map(e => ({ id: String(e.id).replace(/\W/g, ''), date: e.date, amt: +e.amt, note: String(e.note || ''), cat: CATS.includes(e.cat) ? e.cat : 'Other' }));
    if (!confirm('Replace the data on this phone with this backup?')) return;
    save('done', nd); save('expenses', ne); save('settings', { ...settings, ...x.settings });
    if (date.test(x.since)) save('since', x.since);
    await sync().catch(() => {});
    location.reload();
  } catch { alert('That file is not a Salah backup. Choose a salah-backup .json file.'); }
}
document.addEventListener('change', e => {
  if (e.target.id === 'restore') { if (e.target.files[0]) restore(e.target.files[0]); return; }
  const k = e.target.dataset.set; if (!k) return;
  settings[k] = k === 'delay' ? +e.target.value : e.target.checked;
  save('settings', settings); quiet();
});
function rollover() { if (day() !== today) { today = day(); editing = null; getTimes(); render(); quiet(); } }
setInterval(() => { rollover(); countdown(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rollover(); getTimes(); quiet(); } });
navigator.serviceWorker?.register('/sw.js');
const hour = new Date(Date.now() + 4 * 3600e3).getUTCHours();
$('#hello h1').textContent = `${hour < 12 ? 'Goosemorning' : hour >= 18 ? 'Goosenight' : 'Welcome back'}, Hilal`;
$('#hello p').textContent = `${count(today)} of 5 prayers checked today`;
const dismiss = () => $('#hello').classList.add('gone');
$('#hello').addEventListener('click', dismiss);
$('#hello').addEventListener('keydown', dismiss);
setTimeout(dismiss, 2500);
$('#view').classList.add('enter');
render(); getTimes(); quiet();
