# Roadmap (read this before changing the code)

## How the code is laid out
Plain JavaScript, no build step. `index.html` loads `app.js`, then `stage2.js` to `stage8.js`; later files wrap or replace earlier global functions. Add any new file to `index.html` and to `APP_FILES` in `sw.js`, and bump `CACHE_NAME`.
Supabase: new tables need RLS policies AND explicit `grant`s to `authenticated` (and `service_role` for Edge Functions).

## Done, not yet tested on an iPhone
Receipts, expense claims, hide amounts, privacy cover, Face ID, swipes, pull to refresh, keypad sheets, bill reminders, quick add on open.

## To do, in order
1. **Test the above** and fix what breaks. Check that a swipe on a bill and Face ID unlock work.
2. **Offline entry** (Tube, flights). `sw.js` skips cross-origin files, so the CDN libraries (Supabase, Chart.js, XLSX) are not cached and the app cannot start offline: cache or self-host them. Queue expenses and income in IndexedDB with a client-made UUID, show them as "waiting", and sync on reconnect without duplicates. Get the GBP rate and run `recalcForexMonth` at sync time, using the entry date. Do not force sign-out offline; PIN must still work.
3. **Log without opening the app** (iOS Shortcut). Ask amount, currency (GBP/INR), description, category, who pays (`funding`) and account. Post to a new Edge Function protected by a per-user revocable token. Save as pending; let the app do conversion and forex charges (that logic lives in `app.js`), and add receipt and invoice later in the app. Needs signal.
4. **Close the username leak:** `email_for_username` appears to return an email before sign-in. Do username sign-in inside an Edge Function, then remove public access to the lookup.
5. **Claims:** match the company's own template (columns are in `prepare()` in `stage6.js`), add invoice number and merchant, allow removing an expense from a claim. Decide whether company card spending counts in personal totals.
6. **README:** expand with setup steps, how each feature is used, database tables and Edge Functions.
7. **Tidy up:** merge stage files into feature files (bills, claims, security); test on a branch and a separate Supabase project.

Skipped on purpose: automatic receipt reading.
