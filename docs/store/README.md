# Connect iOS / TestFlight preparation

Status: source implementation and automated staging checks, **not a signed or submitted app**. The live Cloudflare branch and live Supabase project are not modified by this branch. The owner has an **individual Apple Developer Program membership**; its legal seller name and the chosen app name/identifier still need review in App Store Connect.

## Implemented

- Capacitor 8 iOS Xcode project, Swift Package Manager dependencies, app icon, safe-area styling, camera/photo picker, native invitation/data sharing, haptics, offline feedback and app-resume refresh.
- A custom Keychain plugin for native auth sessions and password-recovery verifiers. Native sessions never fall back to browser localStorage. Web beta session handling remains available separately.
- PKCE password recovery, parent signup/family-creation UI, recorded parent terms acknowledgement, and a server-side self-service admission gate which stays **off** until the operator enables it. Manual/invitation beta accounts keep working.
- In-app current-data export, account deletion and parent-authorized family deletion. Password reauthentication uses a separate Auth client from the service-role client. Storage/identity cleanup is queued, leased and retryable. Deletion clears the known migration backups and uses tombstoned non-personal profile references when necessary for other family members' messages.
- Native APNs registration/delivery alongside existing Web Push, parent/family isolation, stale-token cleanup and per-device delivery receipts. No Firebase/ads/tracking SDK was added.
- Draft privacy/parent terms/support pages, an iOS privacy manifest, public association-file generation, and release gates for operator/contact/retention/link verification values.

## What is verified

`npm test`, `npm run test:browser`, `npm run check`, `npm run build`, and an iOS web-bundle/Capacitor sync against dummy staging settings run on Linux. Tests cover the database migration, existing-data preservation, tenant separation, consent/admission gates, deletion authority and retry/lease behaviour, Keychain routing, PKCE recovery, export/deletion screens, APNs JWT cryptography and mocked web/native deliveries.

**Not verified here:** Swift compilation, Xcode signing/archive validation, real Keychain/device behaviour, physical-device permission flows, actual APNs HTTP/2 delivery in the hosted Edge runtime, real SMTP delivery, real universal-link association, or App Store review. Linux cannot perform the Xcode/device steps. Review legal/retention disclosures against the actual production setup before enabling release flags.

## Staging backend (before any production deployment)

1. Create/use a separate Supabase staging project. Use fixture families/accounts, never copy real family entries into App Store screenshots or reviewer accounts. Run the existing migrations in their documented order, then `supabase/migrations/20261129_store_readiness.sql`. Its installation creates tables/functions and gates; it does not invoke deletion or enable self-service signup. Keep current independent production backups.
2. Use the Supabase CLI, signed into your account on your own computer, to deploy the updated `push-notifications` and new `account-management` functions. Both have gateway `verify_jwt = false` in `supabase/config.toml`: user requests are verified inside each handler, while cron/webhook requests require the separate webhook secret. Shared source files under `functions/_shared` must be included; do not paste only the entrypoint into a one-file editor.
3. Keep service-role credentials in hosted function environment only. Supabase supplies its URL/service-role/anon environment variables. Do not put service-role, SMTP, webhook, APNs private keys, or signing material in app builds, GitHub or chat.
4. Configure working Auth SMTP, signup/confirmation and redirects. Email confirmation stays enabled. Do not remove the database's confirmed-user check. Test signup and PKCE reset with a non-project-team email. Internal TestFlight can stay in manual-account/invitation mode until this is ready; public signup cannot be claimed ready without mail delivery.
5. Deploy the approved privacy/support pages on the public site using the configuration below. Add the native callback (`familyconnect://auth` for development/internal tests, verified HTTPS `/auth-callback` for public release) to Supabase Auth Redirect URLs.
6. Set up a cron POST to the `account-management` function every minute, body `{"action":"drain"}`, with `Content-Type: application/json` and the existing `x-connect-webhook-secret` secret. Keep the existing push webhook/cron. Do not commit cron commands containing secret values. Test queued cleanup/retry and monitor failed/pending jobs.
7. Only after signup, consent and policy checks, enable self-service families in the **staging** SQL editor: `update public.connect_release_settings set allow_family_signup=true where id=1;`. Production stays false until its own review/activation. UI flags alone cannot bypass this gate.

### Deletion semantics and retention

Account deletion removes the requester's Auth account and authored profile data. If another parent remains, their family space and contributions stay available; the removed profile becomes a non-personal `Former member` reference. If the requester is the last parent, the whole family space is removed. Explicit family deletion removes the family data/memberships; other users' independent Auth logins are not automatically deleted without their own request. Unaffiliated accounts can use Account to delete themselves.

SQL removes access/data and prepares a private job. Storage API removal (not SQL deletion of `storage.objects`) and Auth-admin removal finish the physical cleanup. Retryable failures leave a pending job and a status receipt. Completed job records have user IDs/family IDs/paths removed and are purged after 30 days by the cron. Known old migration backup copies are included. Provider backups and administrator-exported CSV files are outside the worker: choose/enforce their real retention period and enter it in the reviewed policy. Do not promise backup erasure the configured plan cannot provide.

JSON export includes currently visible entries/profiles and one-hour download links for associated photos. Store downloaded exports privately; photo links expire. A full revision archive, selective child-profile removal UI, member transfer, and family ownership recovery are not implemented; verified guardian requests for those operations need administrator support. Complete those workflows or document an appropriate supported process before wider public release.

## Mac/Xcode setup

Use a current Xcode version accepted by App Store Connect and Node 22+ (this branch was tested with Node 24). The project targets iOS 15+ and iPhone/iPad. Recheck Apple SDK/upload requirements when you archive.

```sh
npm ci
# Set public, non-secret staging values locally; do not paste server keys.
export CONNECT_SUPABASE_URL='https://YOUR-STAGING-PROJECT.supabase.co'
export CONNECT_SUPABASE_PUBLISHABLE_KEY='YOUR-STAGING-PUBLISHABLE-KEY'
export CONNECT_PUBLIC_SITE_URL='https://YOUR-STAGING-PREVIEW-HOST'
export CONNECT_APP_ID='YOUR-REGISTERED-REVERSE-DOMAIN-APP-ID'
export CONNECT_APPLE_TEAM_ID='YOUR10CHARTEAMID'
npm run ios:sync
npm run ios:open
```

Choose your individual developer team in Xcode, register the bundle identifier, enable Push Notifications and Associated Domains in Apple's developer portal, and let Xcode manage signing. `com.example.connectfamily` is a development placeholder, not a registered App Store identity. Never commit provisioning profiles, signing certificates or `.p8` keys. Build numbers must increase for each App Store Connect upload (`CONNECT_BUILD_NUMBER`). The script sets Debug APNs to development and Release/archive APNs to production.

### App links

The web `build` generates `.well-known/apple-app-site-association` and the content-type header when `CONNECT_APPLE_TEAM_ID` and `CONNECT_APP_ID` are set. Publish those public files on the configured HTTPS site; they contain no credentials. `configure-ios` adds its `applinks:` entitlement. Verify the domain association on a device before using `CONNECT_UNIVERSAL_LINKS_VERIFIED=true`. A custom scheme remains for development; public release uses verified HTTPS callback links. Recovery codes are bound to a locally stored PKCE verifier, so a different app/device cannot exchange an intercepted code.

### Native push

Create an APNs signing key in the Apple Developer portal. Configure these secrets in the **staging Supabase function settings**:

- `APNS_TEAM_ID`, `APNS_KEY_ID`, `APNS_TOPIC` (the registered app bundle identifier).
- `APNS_PRIVATE_KEY`: the complete private `.p8` PEM, with real newlines.
- `APNS_ENVIRONMENT`: `development` for a debug-installed build, `production` for TestFlight/App Store.

The sender enforces an HTTP/2-only Deno client and signs provider tokens using ES256. Confirm the hosted Edge runtime supports that transport; it fails closed if it does not. A mocked fetch/cryptographic test does not establish real Apple delivery. Enable on two parent devices, close both apps, submit a shared-iPad check-in, and verify only that family's parents receive it. Test expired tokens, background/terminated apps, sign-out/account switches, and notification permission denial. Never upload the `.p8` key to the browser or repository.

## Public-release gates

Internal TestFlight builds can remain `CONNECT_IOS_RELEASE` unset with manual beta accounts. For a **public-release candidate**, set `CONNECT_IOS_RELEASE=1` plus the values below. These are configuration/attestations, not proof that external tasks were completed:

- `CONNECT_APP_ID`, `CONNECT_APPLE_TEAM_ID`, `CONNECT_BUILD_NUMBER`.
- `CONNECT_SUPABASE_URL`, `CONNECT_SUPABASE_PUBLISHABLE_KEY`, `CONNECT_PUBLIC_SITE_URL`.
- `CONNECT_OPERATOR_NAME`, `CONNECT_SUPPORT_EMAIL`, `CONNECT_DATA_REGION`, `CONNECT_BACKUP_RETENTION_DAYS` (actual, finite, enforced retention).
- `CONNECT_PRIVACY_REVIEWED=true`, only after policy/manifest/App Store disclosure review.
- `CONNECT_UNIVERSAL_LINKS_VERIFIED=true`, only after on-device association testing.

The build rejects missing operator/contact/retention data, unreviewed privacy, placeholder app IDs, unverified link configuration and absent public backend settings. Native packages exclude the push-key setup page, use bundled assets/system fonts, and contain only public backend configuration. The existing live web beta stays manual until deliberately configured otherwise.

For approved public web pages/signup, configure the same legal/public values in Cloudflare build variables, `CONNECT_MANUAL_ACCOUNTS=false`, and `CONNECT_SELF_SERVICE_FAMILIES=true`, after the matching server gate/SMTP is ready. Never switch the production branch merely to bypass staging failures.

## TestFlight and submission

See `RELEASE-CHECKLIST.md`, `PRIVACY-DISCLOSURES.md`, `APP-STORE-METADATA.md` and `REVIEWER-NOTES.md`. Do not submit until the staging device, deletion and recovery checks pass. Keep a rollback deployment of the web app; do not roll back by dropping new data columns/tables. This branch alone is not an App Store submission and does not establish approval.
