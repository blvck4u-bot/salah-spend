# Salah & Spend

Static PWA (`public/`) plus two Vercel functions (`api/`). No build step.

## 1. Keys
    npm install
    npx web-push generate-vapid-keys
    openssl rand -hex 24      # use for CRON_SECRET

## 2. Deploy
1. Push this folder to GitHub and import it at vercel.com/new (Framework preset: Other, no build command).
2. In the project's Storage / Marketplace tab, add Upstash Redis. It sets the Redis variables for you.
3. Add the other variables from `.env.example` under Settings > Environment Variables.
4. Redeploy.

## 3. Scheduler (required for reminders)
Something must call `/api/tick` **every minute**. Vercel Hobby cron runs only once a day, so use one of:
- **cron-job.org (free):** URL `https://YOUR-APP.vercel.app/api/tick`, every minute, header `Authorization: Bearer YOUR_CRON_SECRET`.
- **Upstash QStash:** create a schedule with cron `* * * * *`, method GET, and forward the same Authorization header. This is 1,440 messages a day; check your plan's quota.
- **Vercel Pro:** add `vercel.json` containing `{"crons":[{"path":"/api/tick","schedule":"* * * * *"}]}`. Vercel sends CRON_SECRET automatically.

## 4. iPhone
Open the site in Safari, tap Share > Add to Home Screen, and open it from the icon (iOS 16.4+).
In Settings, enter your ACCESS_CODE, turn on notifications, then send a test.

## Good to know
- Times use Aladhan method 16 (Dubai) at Abu Dhabi coordinates. Compare with the official Awqaf timetable; to change method, edit the URL in `api/tick.js` and `public/app.js`.
- A checked prayer gets no further alerts, once the check has synced (needs a connection).
- Checklist and expenses live in this phone's localStorage. Deleting the app or clearing site data erases them. Expense database sync is not included.
- Days reset at midnight UAE time. A streak counts consecutive days with all five checked.
- Delivery depends on the scheduler, Apple's push service and your Focus settings. Runs up to 10 minutes late still deliver.
