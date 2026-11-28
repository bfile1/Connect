# Current beta: manually provisioned accounts

The family-beta SQL has already been run successfully in the live project, according to the project owner. No additional database migration is needed for this mode.

The website defaults to `CONNECT_CONFIG.manualAccounts: true`. Invitation links still create/join isolated family spaces, but account signup and outbound password-reset prompts are not offered. No SMTP sender or custom domain is needed. Confirmed accounts are created by the project owner in Supabase, as with the original family. The database's email-confirmation check remains in place: **Auto Confirm User** sets that account status; we do not weaken family-access rules.

## One-time Supabase settings

- Disable the unfinished **Custom SMTP** setup if it was enabled without working credentials.
- In **Authentication → Sign In / Providers**, turn **Allow new users to sign up** OFF. This prevents public API signup; it does not prevent an administrator creating users. Keep existing accounts and email/password sign-in enabled. Existing confirmed accounts remain usable.
- Do not disable RLS or change existing family memberships. Do not rerun the original family-linking SQL for new siblings.

These administrative settings cannot be changed by the public browser key or the source deployment. They must be saved in the Supabase dashboard by the project owner.

## Add a sibling

1. Supabase → Authentication → Users → Add user → Create new user.
2. Enter their email and a strong unique password; enable **Auto Confirm User**.
3. Share the login credentials privately. Do not send passwords in chat or save them in GitHub.
4. In Connect, sign in as an existing parent and select **Family → Create a beta invitation**. Send that link privately to the sibling.
5. They open the link and sign in with the account you created. They choose their own family name, parent names and children, and create their independent family.
6. They can use **My profile → Change password** while signed in. No email is sent. If Supabase requires recent authentication, sign in again first. Forgotten-password resets are performed by the project administrator in Supabase until email delivery is configured.

## Partner and shared tablet

The sibling uses their own **Family** screen to make a parent or children's invitation. The project owner manually creates a separate confirmed account for each login needed. Recipients open the matching invitation link and sign in. A parent-controlled email/alias may be used for a shared tablet, avoiding individual child email accounts.

Children's profiles do not show the account-password control. Shared-tablet passwords should be managed by the parent/project administrator, since one password belongs to that whole shared login. Existing signed-in phones/tablets, notifications, family data and history are unchanged.

## Optional future email signup

The email signup/recovery code remains tested and available behind `manualAccounts: false`. Do not enable it until SMTP delivery is configured/tested for non-team addresses, Supabase Auth signup/redirect settings are enabled, and the mode has been deliberately switched. Preview build configuration also preserves manual mode by default.
