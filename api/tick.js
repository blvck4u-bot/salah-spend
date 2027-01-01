import crypto from 'node:crypto';
import { redis, push } from '../lib/server.js';
const NAMES = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const WINDOW = 10; // minutes a late run may still deliver

async function times(date) {
  const cached = await redis.get(`times:${date}`);
  if (cached) return cached;
  const d = date.split('-').reverse().join('-');
  const r = await fetch(`https://api.aladhan.com/v1/timings/${d}?latitude=24.4539&longitude=54.3773&method=16&timezonestring=Asia/Dubai`);
  if (!r.ok) throw new Error('Aladhan ' + r.status);
  const t = (await r.json()).data.timings;
  const out = NAMES.map(n => { const [h, m] = t[n].split(':'); return +h * 60 + parseInt(m); });
  await redis.set(`times:${date}`, out, { ex: 172800 });
  return out;
}

export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`)
    return res.status(401).end();
  const local = new Date(Date.now() + 4 * 3600e3).toISOString(); // UAE is UTC+4, no DST
  const date = local.slice(0, 10);
  const now = +local.slice(11, 13) * 60 + +local.slice(14, 16);
  const devices = (await redis.hgetall('devices')) || {};
  let prayer = [];
  try { prayer = await times(date); } catch (e) { console.error(e); }
  let sent = 0;

  for (const [endpoint, dev] of Object.entries(devices)) {
    const s = dev.settings || {};
    const done = dev.date === date ? dev.done || [] : [];
    const events = [];
    NAMES.forEach((n, i) => {
      if (prayer[i] == null || done.includes(n)) return;
      if (s.azan) events.push([`azan-${n}`, prayer[i], n, `It's time for ${n} in Abu Dhabi.`]);
      if (s.follow) events.push([`follow-${n}`, prayer[i] + (s.delay || 15), n, `Gentle reminder: Have you prayed ${n} yet?`]);
    });
    if (s.morning) events.push(['am', 540, 'Good morning', 'A new day. Check in and plan your prayers.']);
    if (s.night) events.push(['pm', 1260, 'Good night', "Review today's prayers and log your spending."]);

    const hash = crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 20);
    for (const [id, at, title, body] of events) {
      if (now < at || now - at >= WINDOW) continue;
      const key = `sent:${date}:${hash}:${id}`;
      if (!(await redis.set(key, 1, { nx: true, ex: 172800 }))) continue;
      try { await push(dev.sub, title, body); sent++; }
      catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { await redis.hdel('devices', endpoint); break; }
        await redis.del(key); console.error(e.statusCode, e.body);
      }
    }
  }
  res.json({ ok: true, sent });
}
