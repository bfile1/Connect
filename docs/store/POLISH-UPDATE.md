# Interface polish update

Prepared 2 December 2026 on connect-ios-release. No live deployment or database
migration is required. The Cloudflare test site must be updated manually.

## iPad web beta
Download downloads/Connect-web-beta.zip from this branch. In Cloudflare open the
existing **connect-test** Worker (not the live Connect project), choose New deployment,
and upload the ZIP or its extracted contents with index.html at root. Keep the
existing address and Connect Test secrets. Reopen the iPad Home Screen app; if it
shows old controls, close it completely and reopen. No logout/data reset is required.

## Existing Mac project
Download downloads/Connect-polish-update.zip and extract it. Back up the current Mac
project folder. Copy these six files from the update into the root of the existing
Connect-connect-ios-release project, replacing matches: app.js, build.js, index.html,
polish.js, server.js, style.css. Do not replace the whole project folder.

Copy ios/App/App/ConnectViewController.swift into the matching folder too, replacing
that single file. It includes the previously prepared native safe-area correction.
The pack deliberately excludes the Xcode project, signing profiles, Info.plist,
capacitor.config.json and credentials, preserving local names and signing settings.
No npm dependency changes are needed for the UI update.

In Terminal in the existing Mac project, run:

```sh
export CONNECT_SUPABASE_URL='https://xypmgaljzhoiaselfali.supabase.co'
export CONNECT_SUPABASE_PUBLISHABLE_KEY='sb_publishable_BvVTejb1KMoAidDuDtvpiA_IBFLyrTk'
export CONNECT_PUBLIC_SITE_URL='https://connect-test.billyfilewood.workers.dev'
export CONNECT_APP_ID='com.billyfilewood.connect'
npm run ios:build
npx cap copy ios
npm run ios:open
```

Run each command only if the previous succeeded. Use cap copy, not ios:sync for this
update: the latter reconfigures Xcode build settings. In Xcode set General > Build to
3, or a higher unused build number, retaining version 0.2.0. Verify display/bundle
names still say Connect Family, and bundle ID com.billyfilewood.connect.

Test the iPhone simulator first: header, profile picker, Settings, opening/closing
panels, notes surviving Settings, scrolling, landscape and keyboard. Check the clock
and home indicator never overlap content. Then archive and upload as before. Update
through TestFlight to test real-device safe areas; these cannot be proven on Linux.

## Validation
18 automated tests and three browser suites passed using local/mock services.
Additional browser checks cover 320/390/820/1180px widths, unchanged note drafts
through Settings, and role visibility in the children's Settings menu. New screenshots
are sample-data browser renders, not Xcode or physical-device captures.
