# Invite-only family beta

**Current mode:** accounts are provisioned manually, without SMTP. Follow [Manual beta accounts](MANUAL-BETA-ACCOUNTS.md) for current setup. The email signup and SMTP steps below describe the optional future email-enabled mode; do not enable public signup merely to use manual beta invitations.

This branch adds self-service accounts/family setup to the **same Connect website**, with independent family IDs and database access rules. It does not copy the original family's names, entries, photos, or accounts into new families. The production site/database have not been changed merely by saving this branch.

## User flow

1. An existing parent signs in and opens **Family → Create a beta invitation**.
2. They copy the link and share it privately with a sibling. The one-use link expires in 14 days.
3. The sibling opens it, selects **Create account**, confirms their email, then reopens the invitation and signs in. They name their family and parent profiles, and add their children. The beta supports one or two parents and zero to twelve children, with optional ages. Each account can belong to only one family.
4. **Family** settings let the parent invite the other parent, or create a children's invitation for a shared tablet/all unlinked children or one specific child. These links expire after 7 days. The recipient creates/confirms a separate account and accepts the invitation. A parent-controlled email/alias can be used for the shared tablet; children don't need individual email addresses.
5. Parents can enable existing push notifications on their own phones. Families see only their own check-ins, messages, ideas, photos and profiles. The shared tablet switches only between its assigned profiles. All members of one family can still read that family's shared message/check-in boards.

Each participating parent can invite another family to the beta. Family settings show link status and let parents revoke unused links. Links are displayed once; only hashes are stored in the database. If a link is lost, revoke it and generate another. Accepted invitations cannot be used to add another account or change/remove an existing membership. Profiles already connected to an account should use that existing account on additional devices.

## One-time activation (project owner)

1. Keep a current private export/backup of live family data. The user has confirmed the earlier backup; this feature does not replace the backup.
2. On a test project configured with the previous migrations, apply **only** `migrations/20261128_family_beta.sql`. Use Cloudflare Preview's public test-project URL/key variables to check setup with test accounts. Existing migrations are prerequisites, not a script to rerun over the production project.
3. In Supabase **Authentication → Sign In / Providers → Email** (labels vary), enable **Allow new users to sign up** and keep **Confirm email** enabled. Anonymous sign-ins are not required. The database refuses new family creation/joining unless the account's email is confirmed.
4. In **Authentication → URL Configuration**, set **Site URL** to `https://connect-7t0.pages.dev/` and allow that URL for email confirmation/password reset redirects. Use the corresponding test URL for staging.
5. Configure/test the project's authentication email sender in **Authentication → Emails / SMTP Settings**. Supabase's default sender can restrict recipient addresses and email volume, so sending to siblings outside the project team may require custom SMTP. Enter provider credentials only in Supabase settings, never in chat, GitHub, or the browser config. A real confirmation and password-reset email to a non-team test address must work before inviting siblings. Do not disable email confirmation just to bypass a mailer problem.
6. After staging checks, run `migrations/20261128_family_beta.sql` in the production project's SQL Editor. It is repeatable and transactional. It creates RLS-protected family metadata/private invitation tables, expands the existing profile/recipient/notification checks from five profiles to fourteen, updates photo-path validation for those extra profiles, and installs protected RPC functions. Constraint replacement changes validation rules, not records. Existing member IDs, profile IDs, entries, photos, notification settings and login passwords remain untouched. No service-role key goes into the browser, and existing push functions do not need redeploying.
7. Merge this branch into `connect-cloudflare` to deploy the interface, then check the existing family still sees its history and receives notifications. Share a beta link with a sibling, have them finish setup, and confirm they see an empty family board rather than the original family's data.

Supabase can flag the `DROP CONSTRAINT` statements for review. These replace three profile/recipient validation rules and the notification actor rule with wider allowed ranges, inside one transaction. They do not drop tables, columns, or family entries. Review the whole migration before running it.

## Security and reliability

- Membership writes are blocked for browser roles. Only narrow server-side functions may create membership, after checking the authenticated/confirmed user and a valid invite. Memberships cannot be silently moved to another family.
- Enabling Auth signup allows unaffiliated accounts to be created; that alone grants no family access. Authenticated accounts without membership cannot read family data. Family metadata and existing entry/profile/photo policies are scoped to membership. Parents cannot issue invitations to another family's profiles.
- Invitation hashes are kept in private RLS tables with no anon/authenticated table grants. The raw random token is returned once to the parent. It travels in the link's fragment, which is removed from the address bar; pending invitations are held only in the current tab's session storage, not permanent local storage.
- Database locks prevent double acceptance, overlapping role claims, and multiple family creations from concurrent requests. Creation and joining are safe to retry after an ambiguous network response. Parent roles remain profile IDs 0/1; editing a child's name/icon/age cannot grant parent access.
- Beta invitations are capped at ten active links per family; family invitations at twenty. Expired/revoked/used links cannot enroll another account.
- Signup, email confirmation and password-reset screens use Supabase Auth, including a reset link opened in an already-running app. Normal email-confirmation links return to sign-in rather than silently switching an existing family session.
- Generic product text and data-driven profiles replace the original hard-coded family roster. Repeating the earlier profile upgrade no longer seeds missing original-family names into an already-configured new family.

## Validation

`npm test` runs PostgreSQL-compatible PGlite tests for atomic signup/setup, role bounds, expired/revoked/reused invitations, unconfirmed accounts, family isolation for entries/profiles/photos, access denial for child/anonymous accounts, retry safety and preservation of the original data. `npm run test:browser` covers existing features and new-family signup, partner joining, a six-child shared tablet, a one-parent family, role-based navigation, and password recovery using intercepted fixture responses.

Real hosted email delivery, hosted RPC/storage permissions, and cross-family phone checks remain outstanding until dashboard activation/staging. No live family records are used in the automated tests. Screenshots in `review/` contain only sample data. This beta does not yet provide in-app account removal, family transfers, or a third parent profile; project administrators must handle those deliberately rather than deleting existing membership/data casually.
