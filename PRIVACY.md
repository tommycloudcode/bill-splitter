# Privacy Policy

**Effective date:** January 2, 2027

Split Ledger is a browser-based shared expense ledger and bill splitter. This Privacy Policy explains how the Split Ledger application and website at [https://split.chloetang.com/](https://split.chloetang.com/) (and copies run locally, self-hosted, or at legacy GitHub Pages URLs) access, collect, use, store, share, retain, protect, and delete information, including Google user data. The policy applies to the Split Ledger application and is maintained by the Split Ledger project at [https://github.com/tommycloudcode/bill-splitter](https://github.com/tommycloudcode/bill-splitter).

## Summary

- Split Ledger does not require a Split Ledger account or login. Your ledger data is stored in your browser unless you choose to connect the optional Google Drive backup.
- We do not operate a server that receives your ledger data. We do not sell, rent, trade, or share your data for advertising or marketing.
- Google Drive backup is optional and user-initiated. It uses the narrow `drive.file` scope and accesses only the single backup file this app creates in your own Google Drive, plus your Drive account name/email to show which account is connected.
- We do not use Google user data for advertising, profiling, sale, creditworthiness, lending, data-broker services, or training AI or machine-learning models.
- You can disconnect Google, delete the cloud backup, delete local data, or clear site data at any time.
- We do not use cookies, analytics, advertising identifiers, tracking pixels, or remote fonts.

## Information we collect and store locally

Split Ledger automatically saves your working data in your browser's local storage so your work remains available when you reload or reopen the app on the same browser and device.

- `split-ledger-v1` in `localStorage` — ledger tab names, titles, dates, active tab, people's names and colors, group names, expense names, amounts, payers, service-charge and discount settings, split selections and ratios, currency, settlement strategy, date/number formatting, and other ledger settings.
- `split-ledger-profile-v1` in `localStorage` — optional local profile display name, avatar color, saved friend names/colors, and defaults for new ledgers. This local profile is not a Split Ledger account.
- `split-ledger-last-saved-v1` in `localStorage` — timestamp of the last local save shown in the profile dialog.
- `split-ledger-history` in IndexedDB (object store `history`) — up to 50 recent undo/redo snapshots of ledgers, tabs, people, expenses, amounts, payers, split settings, and action descriptions so undo/redo can be restored after reload.

This browser data is stored only on your device in the browser profile you use. It is not transmitted to us. The app does not request or store a password, phone number, or payment card information for local use, and there is no Split Ledger account system.

## Cookies, analytics, and tracking

Other than the optional Google Identity Services script loaded for Google Drive backup when that feature is configured, the app does not use cookies, analytics, advertising identifiers, tracking pixels, remote fonts, or third-party scripts. The application code and its bundled dependencies are served as static files from the hosting provider.

## How we use information

Information entered into Split Ledger is used solely to provide and improve the app's user-facing features:

- displaying ledgers and expense rows;
- calculating service charges, discounts, shares, net balances, and suggested settlement transfers;
- storing local profile, friend-list, and new-ledger preferences;
- providing undo/redo history in the browser;
- creating image or text summaries when you choose Copy as image / Copy as text; and
- creating, restoring, or deleting an optional backup when you explicitly choose a Google Drive action.

We do not use your information for advertising, profiling, sale, creditworthiness, lending, or automated decision-making. We do not use your information or Google user data to train or improve generalized AI or machine-learning models.

## Optional Google Drive backup: Google user data

Google Drive backup is optional and off unless you choose **Continue with Google** in the profile dialog. If the feature is configured in the copy of the app you use, opening the profile dialog loads Google Identity Services from `accounts.google.com`; no ledger data is sent to Google until you connect and choose a Drive action.

### What Google user data we access

When you choose to connect Google Drive backup, Split Ledger accesses only the following Google user data that you explicitly authorize:

- **Google account display information** — your Google account name and email address, read through the Google Drive API under the `https://www.googleapis.com/auth/drive.file` scope. This is used only to show the signed-in account in the profile dialog; the app does not request separate `openid`, `email`, or `profile` OAuth scopes.
- **Google Drive backup file** — files this app creates in your Google Drive, through the `https://www.googleapis.com/auth/drive.file` scope. Split Ledger creates and uses one file named `split-ledger-backup.json`. The file contains your ledgers/tabs, local profile preferences, and friend list. Undo/redo history is not uploaded.
- **Google OAuth access token** — a short-lived access token used to make the Drive API requests you initiate.

Split Ledger does not request access to all files in Google Drive, does not access pre-existing Drive files that were not created by this app, and does not access Gmail, Google Contacts, Calendar, Photos, or other Google services.

### How we use Google user data

We use the Google user data described above only to provide and improve the app's user-facing Google Drive backup features that you request:

- showing which Google account is connected in the profile dialog;
- listing and locating the app-created `split-ledger-backup.json` file;
- creating or updating that backup file when you choose **Back up to Google Drive**; this includes total overwrite, or merging sheets only while saving your local profile, defaults, and friends and preserving cloud-only sheets;
- downloading and validating that file when you choose **Restore from Google Drive**; and
- deleting that file when you choose **Delete Google Drive backup** or delete it directly in Google Drive.

We do not sell Google user data. We do not use Google user data for targeted or personalized advertising, retargeting, data-broker services, creditworthiness, lending, user profiles unrelated to the backup feature, or training generalized AI or machine-learning models. We do not allow humans to read Google user data unless necessary for security purposes, to comply with applicable law, or with your explicit consent.

### How we share, transfer, or disclose Google user data

- We do not sell, rent, trade, or share Google user data with third parties.
- We do not transfer Google user data to third parties except as necessary to provide the user-facing Drive backup feature through Google APIs, to comply with applicable law, or as part of a merger, acquisition, or sale of assets with appropriate confidentiality protections.
- The app communicates directly from your browser to Google APIs. We do not operate a server that receives or stores your Google account details, OAuth token, or backup contents.
- Your Google account profile details are displayed only in the profile dialog in the current browser tab and are not written to local storage.
- Your Google OAuth access token is held only in memory for the current browser tab. It is not written to local storage or IndexedDB, not included in the backup file, and not sent to us.
- Google processes the sign-in and Google Drive data under [Google's Privacy Policy](https://policies.google.com/privacy) and Google's terms. We do not control Google Drive availability, retention, access controls, or Google account settings.

### How we protect Google user data

- Split Ledger uses HTTPS for the hosted site and requests only the least-privilege `drive.file` OAuth scope required for its single backup file.
- OAuth access tokens are kept in memory only and are cleared when you disconnect, when the token expires, or when the page is closed.
- We do not store Google user data on any developer-operated server or database, reducing the risk of a centralized data breach.
- The app uses a restrictive Content Security Policy, does not include analytics or advertising scripts, and does not load third-party scripts other than the optional Google Identity Services script.
- Backup contents remain in your Google Drive, subject to Google's security controls, including Google's encryption of data in transit and at rest. Split Ledger does not add separate encryption to the backup file; anyone with access to your Google account or Drive under Google's controls may be able to view it.
- Local browser storage is not encrypted by Split Ledger; anyone with access to your device or browser profile may be able to view local data. Protect your device and Google account with a strong password, multi-factor authentication, and appropriate access controls.
- We cannot guarantee absolute security of any storage system, and the app is provided on an "as is" basis as described in our Terms of Use.

### How long we retain Google user data and how to delete it

We retain Google user data only for as long as needed to provide the optional backup feature and as described below:

- **OAuth access token and Google account display:** kept in memory only until you disconnect, the token expires, or you close/reload the tab. We do not retain them on a server.
- **Google Drive backup file:** retained in your own Google Drive until you delete it. Use **Delete Google Drive backup** in the profile dialog, delete `split-ledger-backup.json` in Google Drive, or revoke the app's access in your Google Account.
- **Disconnect and revoke:** use **Disconnect** in the profile dialog to clear the in-memory session and attempt to revoke the Google token; you can also revoke access at [https://myaccount.google.com/permissions](https://myaccount.google.com/permissions).
- **Local data:** retained in your browser until you use **Delete all data**, clear site data, or use a private/incognito window. Deleting local data does not delete the Google Drive backup.

### Google API Services User Data Policy — Limited Use disclosure

**Limited Use disclosure:** Split Ledger's use and transfer to any other app of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements. We do not sell Google user data, use it for advertising, use it for unrelated purposes, transfer it except as permitted by that policy, or allow humans to read it except as necessary for security, legal compliance, or with your explicit consent. We do not use Google Workspace APIs or Google user data to develop, improve, or train non-personalized or generalized AI or machine-learning models.

## Sharing and sale of ledger data

- We do not sell, rent, trade, or share your ledger data.
- We do not share data with advertisers, data brokers, or analytics providers.
- Data is sent to Google only when you choose the optional Google Drive backup actions and connect your Google account.
- Exports are placed on your clipboard or downloads only when you choose them.
- We may disclose information if required by applicable law or to protect rights, safety, and security, to the extent we hold any such information (we do not hold server-side copies of your ledgers).

## Security and retention of local data

Ledger data remains in your browser until you delete it, clear site data, or (for history) it is overwritten as part of normal history limits. See "How we protect Google user data" above for the measures applied to the optional Google Drive backup. Local browser storage is not encrypted by Split Ledger; anyone with access to your device or browser profile may be able to view it.

## Clipboard, image, and text exports

**Copy as image**, **Copy as text**, and PNG download are actions you initiate. They place ledger content — which may include people's names and amounts — on your operating-system clipboard or in your downloads folder. Operating-system clipboard features such as Universal Clipboard, clipboard history, cloud clipboard sync, or third-party clipboard managers may copy that content to other devices or apps outside our control. Be mindful when using a shared device or sharing exported files.

## Hosting provider

The app is hosted on GitHub Pages. When you visit the hosted site, GitHub may process standard technical information such as your IP address, browser user agent, requested URL, and timestamps for security, reliability, and abuse-prevention purposes. This processing is governed by [GitHub's General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) and GitHub's terms. We do not receive or store those hosting logs. If you run the app locally or self-host it, your local or hosting environment's own logs and policies apply.

## Deleting your data and your choices

You can delete all local app data at any time by:

- using the **Delete all data** control in the app, which clears the app's local storage and IndexedDB history and resets it to the example ledger; or
- clearing site data or local storage for this site in your browser settings; or
- using a private/incognito window, which discards storage when you close it.

These local deletion actions do not remove an optional Google Drive backup. To delete the cloud copy, use **Delete Google Drive backup** in the profile dialog, delete `split-ledger-backup.json` in Google Drive, or revoke the app's access in your Google Account. Because no copy of your ledger data is sent to us, deletion is immediate on your device and there is no server-side copy held by us. Clearing local data cannot be undone unless you exported a copy or saved a Google Drive backup first. Ledger data does not sync automatically across browsers or devices; you can move a copy manually using the export features or optional Google Drive backup/restore actions.

## Your rights

We do not maintain server-side personal data about you. You can access, export, and delete your ledger data directly through the app and your browser. If you contact us through GitHub Issues, your GitHub username and anything you post are processed by GitHub and are publicly visible. Do not include sensitive personal or financial information in issues.

Depending on where you live (for example, under the GDPR, UK GDPR, Hong Kong PDPO, or California privacy law), you may have rights regarding personal data, such as access, correction, deletion, restriction, portability, or objection. Because we do not hold personal data about you on a server, you can exercise access, portability, and deletion directly using the app's export and delete controls and your Google Account settings.

## Children's privacy

The app is not directed to children under 13 (or the applicable age of digital consent in your jurisdiction). We do not knowingly collect personal information from children. The app has no Split Ledger accounts and does not collect personal information on a developer server.

## Changes to this policy

We may update this Privacy Policy from time to time. Changes will be reflected on this page with a new effective/last-updated date. Material changes will be posted in the repository before they take effect for future versions of the app. If changes affect how the app uses Google user data, we will update this policy and comply with applicable Google API Services User Data Policy requirements.

## Contact

Questions or concerns about this Privacy Policy, including requests relating to Google user data, can be raised at [https://github.com/tommycloudcode/bill-splitter/issues](https://github.com/tommycloudcode/bill-splitter/issues). Please do not post sensitive personal or financial details in a public issue.
