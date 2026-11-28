# Connect
A family check-in app with Supabase email/password accounts, shared check-ins, messages, outing/food ideas, and per-person votes.

## Run
Requires Node.js 18+. No package installation is required.

```sh
npm start
```

Open port 3000. `PORT` can select another port. `npm run check` checks JavaScript syntax.

## Supabase setup
`config.js` contains only the project's public URL and publishable key, which are safe for the browser. Never put database passwords, secret keys, or service-role keys in these files.

1. Run `supabase/schema.sql` once in your project's SQL Editor. It creates the tables and row-level security policies in a transaction.
2. In Authentication > Users > Add user, create three email/password users, with email confirmed: one for each parent and one dedicated shared-iPad account. Keep the passwords private. The boys do not need their own email addresses. Disable public signups in Authentication settings; membership is admin-managed regardless.
3. Edit the three email placeholders in `supabase/add-family.sql` and run that file in the SQL Editor. It assigns all three accounts to one private family. It fails safely if an account is missing or already assigned.
4. Sign in on the parents' phones using their separate accounts. Sign in on the iPad with the dedicated account; it offers only the three boys' avatars and cannot submit as a parent.

All family members can read all family check-ins and messages. Recipient selection labels a message; it does not make it private. Both parents can see everything. The boys share one authenticated device identity, so avatar switching is a convenience, not isolation between siblings. Only the account's assigned profiles may submit. Anonymous clients and accounts without family membership have no family-data access.

The original local-only preview data is not uploaded automatically. New saves go to Supabase. Data refreshes every 30 seconds, at login, and after a save. Accounts/password recovery are currently managed in Supabase's dashboard.

## Cloudflare Pages
Connect this GitHub repository in Workers & Pages > Create application > Pages > Connect to Git. Select the `connect-cloudflare` branch, framework preset **None**, build command `npm run build`, and build output directory `dist`. No environment variables or package installation are required for this version. The build copies only the five public website assets; SQL files and server code are not published.

## Other hosting
Serve `index.html`, `style.css`, `app.js`, `cloud.js`, and `config.js` on an HTTPS static host. These require no build. Do not include the `supabase` directory in the website upload. The Node server is an alternative for a host with Node support. Hosting credentials are not configured in this workspace; the site has not been deployed.

The user reported successfully running both SQL files and creating the three accounts. Live authenticated multi-device validation remains pending; browser flows were checked with simulated Supabase responses.

## Phone notifications
Parent-only Web Push is implemented, including a Home Screen manifest, service worker, local key-generation page, and Supabase database/Edge Function components. **It requires dashboard activation before alerts can be delivered.** Follow [the complete activation guide](supabase/PUSH-SETUP.md), starting with the additive [notifications migration](supabase/notifications.sql). Each parent then enables alerts on their own phone; iPhones require a Home Screen installation. Alerts never include private note/message content.

Run `npm ci` then `npm test` for the database, access-control, retry, and service-worker tests. The tests use local PostgreSQL-compatible PGlite and simulated delivery, and do not send real pushes. The hosted function also needs the keys and webhook/cron setup described in the guide.

## Check-in journal
Mum and Dad have a **History** tab with member and inclusive date-range filters, daily grouping, notes, and all three wellbeing/happiness/energy scores. Results are fetched in pages of 50 with an extra row to detect the next page, so older check-ins remain accessible beyond Supabase's default API row cap. The daily screen fetches only today's check-ins. No database migration is needed: existing dated records are used. Each person has one current record per date; changing a check-in replaces that day's previous values, rather than retaining a separate revision history. History navigation is offered to parents; the existing database policy still treats check-ins as shared family data.

## Staged family interface improvements
See [the data-preserving upgrade guide](supabase/UPGRADE-20261128.md) for themes, category ideas, optional check-ins, profile editing, snapshots and love fixes. These require an additive database migration and staging validation before production deployment. Existing daily/history records remain attached to stable person IDs.

## Input timestamps and optional sliders
The wellbeing, happiness and energy controls are sliding scales again. Muted sliders are unanswered: focus alone does not select the middle value. Drag/tap or use the keyboard to answer, and use **Leave blank** to clear a rating.

Run `supabase/migrations/20261128_input_timestamps.sql` after the family upgrade to record submission and last-change times for check-ins, messages, ideas, loves and profiles. Photos also track when they were attached. The migration only adds columns and timestamp triggers, keeps existing data, and is repeatable. Existing message/idea creation times are retained. Unrecorded historical times remain blank and are labelled **time not recorded**; migration time is never substituted. Times display in the viewer's device timezone, using Australian date formatting. Check-in history still holds the latest entry per person/day, not a full revision archive. Removing a love removes its current record; this is not a historical log of removed loves.

The timestamp trigger preserves original creation time on edits, ignores client-provided timestamps by replacing them with server time, and leaves timestamps unchanged for no-op saves, so an unchanged check-in does not generate an extra push. Frontend timestamp labels tolerate missing columns until this additive migration is run.

## Separate families in the beta
See [the family-beta activation guide](supabase/FAMILY-BETA-SETUP.md). Existing parents can invite siblings to create independent family spaces, then parents can invite their partner or a shared children's device. Family creation/joining requires a valid beta/family invitation and confirmed email; family membership remains server-controlled. The additive migration and Supabase Auth signup/URL/email settings must be configured before deploying this branch. The original family's accounts and history are preserved.

The current beta uses [manually provisioned, confirmed Supabase accounts](supabase/MANUAL-BETA-ACCOUNTS.md). Invitations and private family creation work without a domain or SMTP sender. Public account signup is hidden, forgotten-password help directs users to the organiser, and signed-in parents can change their own password in My profile. Project owners must disable public signup and any unfinished SMTP configuration in Supabase settings.

## iOS / App Store preparation (not deployed)
See [the iOS/TestFlight implementation and setup guide](docs/store/README.md). This branch includes the native Capacitor/Xcode project, Keychain auth storage, native photo/share/push integration, self-service admission/consent gates, account export/deletion with retryable backend cleanup, and draft privacy/store documents. The existing live web beta stays unchanged until deliberately deployed. Signed Xcode archives, physical-device tests, SMTP/APNs credentials, verified app links and operator-reviewed policies are external prerequisites, not completed by the source build.
