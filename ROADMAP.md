# Roadmap (read this before changing the code)

## How the code is laid out
Plain JavaScript, no build step. `index.html` loads `app.js`, then `stage2.js` to `stage9.js`; later files wrap or replace earlier global functions. Add any new file to `index.html` and to `APP_FILES` in `sw.js`, and bump `CACHE_NAME`.
Supabase: new tables need RLS policies AND explicit `grant`s to `authenticated` (and `service_role` for Edge Functions).

## Done, not yet tested on an iPhone
Receipts, expense claims, hide amounts, privacy cover, Face ID, swipes, pull to refresh, keypad sheets, bill reminders, quick add on open.

## To do, in order
1. **Test the above** and fix what breaks. Check that a swipe on a bill and Face ID unlock work.
2. **Offline entry** is built (`stage9.js`), untested on a phone. Still to do: show and edit waiting entries, and cope with weak signal at app start.
3. **Log without opening the app** is built (`quick-entry` Edge Function, `quick_tokens`, `quick_entries`). Still to do: receipt photo from the Shortcut, category and account pick lists.
4. **Close the username leak:** `email_for_username` appears to return an email before sign-in. Do username sign-in inside an Edge Function, then remove public access to the lookup.
5. **Claims:** match the company's own template (columns are in `prepare()` in `stage6.js`), add invoice number and merchant, allow removing an expense from a claim. Decide whether company card spending counts in personal totals.
6. **README:** expand with setup steps, how each feature is used, database tables and Edge Functions.
7. **Tidy up:** merge stage files into feature files (bills, claims, security); test on a branch and a separate Supabase project.

Skipped on purpose: automatic receipt reading.

Home Screen web apps did not appear in the Shortcuts "Open App" list on the owner's iPhone (iOS 26.1).
