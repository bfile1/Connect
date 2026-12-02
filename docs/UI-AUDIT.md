# Connect interface polish audit

Reviewed 2 December 2026. Scope: presentation and interaction refinements using
the current features, themes, backend and permissions. Recommendations only;
this audit does not change the app UI or deploy a release.

## Evidence and limits

Reviewed the current HTML/CSS and check-in, messages, ideas, history, profile,
family, notifications and account rendering code; inspected the screen gallery
and the owner's real-device screenshots. Re-rendered 25 sample screens at
390 × 844 with a mocked native bridge and fictional data, measuring visible
controls. No live accounts, photos or database writes were used.

Browser captures do not prove UIKit safe areas, Dynamic Type, VoiceOver, keyboard
behavior or physical-device hit targets. Native point sizing should be checked
on the iPhone/iPad. The separate safe-area patch is prepared but has not been
verified in Xcode by this audit.

## Overall recommendation

Keep the soft themes, warm language, emoji moods, optional sliders, check-in
cards, category filters, timestamps and shared-device picker. The most useful
improvement is stronger hierarchy: fewer competing controls, larger targets,
clear selected states and consistent dialog actions. A new navigation framework,
database redesign or rebranding is unnecessary for this pass.

## Priorities

| Priority | Current finding | Recommendation | Files affected |
| --- | --- | --- | --- |
| 1 | Seven equally weighted header buttons wrap across a 105px header; the buttons measure about 30px high with 11px labels. | Keep logo, current person/switcher, and one labelled Settings control in the header. Put profile, appearance, notifications, family, account and sign-out in grouped settings rows. Keep sign-out separated at the bottom. | index.html, style.css, existing event bindings |
| 1 | The first check-in card heading begins around y=597 on a 390 × 844 viewport, before any native safe-area allowance. Much of the first screen is setup chrome. | Shorten the signed-in introduction and combine the current person's identity with the switcher. Retain the fuller welcome text on sign-in. Target the mood choices appearing on the first screen at normal text size; let larger text scroll naturally. | index.html, style.css, app.js |
| 1 | Header controls, idea chips, love buttons, photo selection and dialog Done buttons fall below 44px high in browser measurements. | Use a 48px standard action height and at least a 44 × 44 CSS-pixel hit area; use 48–56px on the shared iPad where helpful. Keep small icons within larger tappable controls. Verify native point sizes on device. | style.css |
| 1 | Profile Save, password disclosure and Done sit close together. Notifications offer enable and disable together, even after success. Family labels can flow beside a preceding button. | Give dialogs one clear title row with Close, vertically spaced content, and a consistent action footer. Stack family actions in explicit rows. Show a clear notification state and only the relevant next action once confirmed. | index.html, style.css, features.js, families.js, push.js |
| 1 | Actual phone screenshots show content overlapping the clock and camera region. | Validate the prepared safe-area controller update in portrait, landscape, scrolling and keyboard states before inviting families. Treat this as a separate native packaging fix. | ios/App/App/ConnectViewController.swift |
| 2 | Section buttons are 48px high but their labels shrink to 10px and wrap. | Keep the existing section system; use shorter labels Check-in, Messages, Ideas and History, 12–14px labels and one consistent icon set. Make selected state obvious without relying on colour alone. | index.html, style.css, app.js |
| 2 | Settings titles are warm but indirect, e.g. Make yourself at home for profile editing. | Use literal settings titles: My profile, Appearance, Notifications, Family & devices, Account & data. Keep warm copy in daily family interactions. | index.html, appearance.js, features.js |
| 2 | Secondary actions mix pills, underlined text, browser-default links and rounded rectangles. Several link labels are long. | Define three treatments: filled primary, outlined/tonal secondary, and text tertiary. Use one action radius, a separate chip style and consistent link colour/focus treatment. Use short labels such as Save profile, Send message and Add photo. Keep explicit destructive labels. | style.css and existing markup |
| 2 | Unanswered sliders display a muted centred thumb that could read as a middle score. Clear controls are about 28px high. | Add visible Not answered text beside each unanswered rating; show an explicit value after interaction and give Clear a full hit area. Preserve current optional behavior and never save an untouched thumb as a score. | app.js, features.js, style.css |
| 2 | Category chips wrap and love buttons differ in width as labels change. | Use a consistent category layout, generous chip targets, a stable heart/count control with a clear selected state, and author/time metadata in a consistent row. Preserve newest-first order and existing vote logic. | app.js, style.css |
| 2 | Timestamps, helper text, category labels and navigation often use 10–12px text. Many long forms need scrolling. | Use roughly 16px input/body text, 13–14px secondary text, consistent line heights and an 8px spacing scale. Keep content legible at increased text size. Test every soft theme for contrast; muted text must not become unreadable. | style.css |
| 2 | Success sometimes appears only in a 3.5-second toast; errors expose technical messages such as refresh-token failures. | Keep save feedback near the action/entry; use Saving, Saved and Try again states, with retry close to the failed action. Explain a session problem as Please sign in again. Never report Saved before server success. | app.js, cloud.js, push.js, account.js |
| 3 | The shared picker has useful large avatars, but active identity and the reason it returns after submission could be clearer. | Show Checking in as [name], use an outline/checkmark plus colour for selection, and say Saved for [name] before returning to the child picker. Keep sibling switching and assigned-profile permissions unchanged. | app.js, style.css |
| 3 | Family/device setup mixes inviting another family with connecting this family's devices. When no child profiles exist it says all are linked. | Put Connect your family's devices first, split parent and children into separate cards, and move Invite another family below. Distinguish no children, unlinked children and already-linked children. A later Add child flow can be scoped separately if needed. | families.js, style.css |
| 3 | History's filter form and repeated metadata compete with entries. | Align date fields, use one Apply filters action with a quiet Reset, a compact result summary and clearer grouped dates. Preserve pagination, empty fields and original/updated timestamps. | history.js, style.css |

## Proposed mobile arrangement

Header: Connect logo | current profile / switch | Settings

Compact family name and daily greeting

Existing section navigation: Check-in | Messages | Ideas | History (parents)

Current screen content with its one main action

Settings groups:
- Personal: My profile, Appearance, Notifications (parents)
- Family: Family & devices (parents)
- Account: Account & data, Support, separated Sign out

On children's devices, retain the existing role-based availability. Grouping actions
must not grant access to parent controls. Opening/closing settings or changing a
section must preserve drafts and the correct selected person. Keep existing
element IDs/event handlers where practical; closing a dialog must restore focus
to its opener. Do not add swipe-only or icon-only essential actions.

## Suggested delivery

1. First polish build: header/settings grouping, concise signed-in greeting,
   button sizing, type scale, dialog spacing/footers and the native safe area.
2. Second pass: selected/loading/success/error states, photo preview/remove
   arrangement, ideas layout and compact history filters.
3. Final validation: real iPhone and web iPad, all four themes, 320/390px phones,
   portrait/landscape tablets, long names, three child profiles, keyboard open,
   increased text size, VoiceOver and visible keyboard focus. Check normal-text
   contrast at 4.5:1 and meaningful controls at 3:1 where applicable.

Acceptance: one obvious primary action per task; no clipped/wrapping control
labels at default size; touch targets at least 44px; no horizontal page overflow;
dialogs remain usable with keyboard and large text; optional fields remain
optional; saves, photos, likes, family isolation and notifications still work.

No production deployment, auth/account model changes, table migrations,
subscription work or alteration of existing entries is part of this polish scope.
