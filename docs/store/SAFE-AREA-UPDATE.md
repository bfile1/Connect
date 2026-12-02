# Native safe-area fix (build 3)

Replace `ios/App/App/ConnectViewController.swift` in the existing Mac checkout
with this branch's version. This preserves the local signing profile, app identifier,
display names, and test Supabase configuration. No backend changes or ios:sync
are required for this Swift-only update.

In Xcode, set the App target's General > Build to 3 (or a larger unused number).
Run on an iPhone simulator and check login, check-in, scrolling, dialogs and keyboard
in portrait and landscape. The entire web viewport should stay inside the safe area.
Check the shared-iPad simulator too. Then archive and upload the new build to the
same App Store Connect app and internal testing group. Update through TestFlight
on the phone and confirm the clock, camera cutout and home indicator do not overlap
content, including when scrolled or opening a dialog.

The cloud workspace cannot compile Swift/UIKit or run Xcode. Browser viewport
screenshots do not validate native safe-area behavior; Mac/iPhone verification is required.
The separate web beta is unaffected by this native controller change.
