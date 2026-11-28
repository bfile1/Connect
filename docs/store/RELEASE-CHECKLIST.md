# Release checks

## External setup
- [ ] Individual developer membership active; seller legal name understood.
- [ ] Unique bundle ID/app listing registered; name availability checked.
- [ ] Current Xcode/SDK accepted by Apple; app archives and validates without errors.
- [ ] Staging Supabase and public preview use no real family entries.
- [ ] SMTP sends confirmation and PKCE reset emails to non-team addresses.
- [ ] Server admission gate and reviewed public config agree.
- [ ] Operator/support details, actual backup retention and data region verified.
- [ ] APNs key/topic/environment configured only on the server.
- [ ] APNs HTTP/2 transport proven on the hosted Edge runtime.
- [ ] Universal links and recovery callbacks verified on physical devices.

## Real-device testing
- [ ] iPhone + iPad, small/large text, VoiceOver, landscape and safe areas.
- [ ] Fresh signup, confirmation, parent consent, family creation without an invite.
- [ ] Manual beta accounts continue working while self-service is disabled.
- [ ] Partner invitation, individual child account and shared tablet switching.
- [ ] No cross-family reads/edits/photos/notifications.
- [ ] Skipped ratings, partial updates, history and timestamps survive app upgrades.
- [ ] Camera/library selection, permission denial, cancellation and failed uploads.
- [ ] Notification allow/deny, foreground/background/terminated delivery, sign-out and account switching.
- [ ] App-switcher preview is blurred when inactive and restores normally.
- [ ] Keychain persistence after relaunch; locked-device failure does not use browser token storage.
- [ ] Password change and code-bound reset on the requesting device; invalid/intercepted code rejected.
- [ ] Export contents/photo links match the authorized family or profile scope.
- [ ] Account deletion with another parent; last-parent deletion; explicit family deletion.
- [ ] Wrong password/name fails before any deletion; another family's data is unchanged.
- [ ] Storage/Auth failures queue cleanup; cron completes it; receipt status works after sign-out.
- [ ] In-flight submissions/photos during deletion do not leave recoverable personal data; test against hosted storage, not only database fixtures.
- [ ] New guardianship/child erasure/support requests have a verified supported process.
- [ ] Offline/error screens do not claim unsaved entries were saved.

## Store preparation
- [ ] Privacy manifest reasons/data types match the final SDK/code inventory.
- [ ] Privacy policy/support URLs are public and accurate, without draft labels.
- [ ] Age-rating and Kids Category decisions reviewed against current Apple rules.
- [ ] Screenshots come from a real iOS build and sample family only.
- [ ] Reviewer accounts can access all features without waiting for an organiser.
- [ ] Reviewer can exercise deletion on disposable data; review notes explain shared-device profiles.
- [ ] App functionality is sufficient for review; wrapping web content alone is not assumed sufficient.
- [ ] App Store Connect privacy answers, encryption/export-compliance answers and rights to assets confirmed.
- [ ] Internal TestFlight passes before external beta/public submission.
