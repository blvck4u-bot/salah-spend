import { redis, push } from '../lib/server.js';
export default async function handler(req, res) {
  if (req.method === 'GET') return res.json({ key: process.env.VAPID_PUBLIC_KEY });
  if (req.method !== 'POST') return res.status(405).end();
  if (!process.env.ACCESS_CODE || req.headers['x-access-code'] !== process.env.ACCESS_CODE)
    return res.status(401).json({ error: 'Wrong access code' });
  const { sub, settings, date, done, test } = req.body || {};
  if (!sub?.endpoint?.startsWith('https://')) return res.status(400).json({ error: 'No subscription' });
  try {
    await redis.hset('devices', { [sub.endpoint]: { sub, settings, date, done } });
    if (test) await push(sub, 'Test notification', 'Notifications are working.');
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
}
