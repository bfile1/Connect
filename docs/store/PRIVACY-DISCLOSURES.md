# Draft disclosure mapping — operator review required

| Actual feature | Data to review for App Store privacy answers | Use |
|---|---|---|
| Email/password Auth | Email address, user/account identifiers | Account access and recovery |
| Family/profile setup | Names, optional ages, family relationships/identifiers | Family membership and presentation |
| Daily check-in | Emotions, wellbeing, happiness, energy and notes; assess Health/Sensitive Info categories | Parent-managed family communication |
| Messages/ideas/loves | Other user content and timestamps | Family sharing |
| Snapshot | Photos/videos and associated identifiers | Optional family sharing |
| Notifications | Device token/browser subscription identifier | Parent alerts |
| Support/hosting logs | Review provider IP/error/access-log collection and retention | Security and support |

These are linked to the family/account where the app stores them. No advertising, cross-app tracking, ad identifier, location permission, HealthKit access, purchases or analytics SDK is implemented in this branch. Do not claim that hosting providers collect no logs. The packaged iOS build removes Google Fonts requests; the existing web UI may still request them.

`PrivacyInfo.xcprivacy` declares the app functionality collection categories and app-container UserDefaults/file timestamp reasons used by its native stack. Validate the category identifiers/reasons against the final binary and Apple's current manifest requirements. The manifest does not replace App Store Connect privacy answers or a reviewed privacy policy.

The parent-managed positioning is deliberate, but it is not a determination of Kids Category eligibility or children's privacy-law compliance. The owner must choose an appropriate audience/category and review the actual consent, guardian-control, support and retention process. No unsupported claim of medical diagnosis, emergency monitoring, guaranteed confidentiality from the project administrator, or App Store approval should be made.

Authoritative references to check at submission:
- https://developer.apple.com/app-store/review/guidelines/
- https://developer.apple.com/app-store/app-privacy-details/
- https://developer.apple.com/documentation/bundleresources/privacy_manifest_files
- https://developer.apple.com/support/offering-account-deletion-in-your-app/
