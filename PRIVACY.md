# Privacy Notice

**Effective date:** December 28, 2026

Split Ledger is a browser-based shared expense ledger and bill splitter. This notice explains what happens to information when you use the hosted app at [https://tommycloudcode.github.io/bill-splitter/](https://tommycloudcode.github.io/bill-splitter/) or run it locally.

## Summary

- Your ledger data stays in your browser unless you choose the optional Google Drive backup.
- We do not receive, collect, sell, or share your ledger data.
- There are no Split Ledger accounts, cookies, analytics, ads, or third-party trackers. Optional Google Drive backup uses Google Sign-In and stores a backup in your own Google Drive.
- The hosting provider, GitHub, may process standard technical request logs.
- You can export your data at any time, delete local data in the app, and separately delete the Google Drive backup.

## Information stored in your browser

When you use the app, it saves your data in your browser's `localStorage` under these keys:

- `split-ledger-v1` may include ledger tab names, titles, dates, active tab, people's names, group names, expense names, amounts, payers, discount and service-charge settings, split selections and ratios, currency, settlement strategy, date/number formatting, and other ledger settings.
- `split-ledger-profile-v1` may include the local profile display name, avatar color, saved friend names/colors, and new-ledger preference defaults. This local profile is not an account; the app does not request or store an email address, password, or phone number.
- `split-ledger-last-saved-v1` stores the timestamp of the last local save so the profile can show it.

It also saves recent undo/redo history in the browser's IndexedDB database `split-ledger-history` (object store `history`). This may include up to 50 earlier snapshots of ledgers, tabs, people, expenses, amounts, payers, split settings, and action descriptions so undo/redo can be restored after reload. Deleting all data or clearing site data removes this history.

Apart from the optional Google Drive backup described below, this information is stored only on your device in the browser profile you use. The app does not send it to us or to any third party, there is no app-operated server-side database or account system, and we have no way to access your stored data.

## Cookies, analytics, and tracking

Other than the optional Google Identity Services script loaded for Google Drive backup when that feature is configured, the app does not use cookies, analytics, advertising identifiers, tracking pixels, remote fonts, or third-party scripts. The application code and its bundled dependencies are served as static files from the hosting provider.

## How we use information

Information entered into Split Ledger is used solely to provide the app's features:

- displaying ledgers and expense rows;
- calculating service charges, discounts, shares, net balances, and suggested settlement transfers;
- storing local profile, friend-list, and new-ledger preferences;
- providing undo/redo history in the browser;
- creating image or text summaries when you choose Copy as image / Copy as text; and
- creating, restoring, or deleting an optional backup when you explicitly choose a Google Drive action.

We do not use your information for advertising, profiling, sale, or automated decision-making, and we do not use your information or Google user data to train or improve generalized AI or machine-learning models.

## Sharing and sale of data

- We do not sell, rent, trade, or share your ledger data.
- We do not share data with advertisers, data brokers, or analytics providers.
- Data is sent to Google only when you choose the optional Google Drive backup actions and connect your Google account.
- Exports are placed on your clipboard/downloads only when you choose them.
- We may disclose information if required by applicable law or to protect rights, safety, and security, to the extent we hold any such information (we do not hold server-side copies of your ledgers).

## Security and retention

Ledger data remains in your browser until you delete it, clear site data, or (for history) it is overwritten as part of normal history limits. Local browser storage is not encrypted by Split Ledger; anyone with access to your device or browser profile may be able to view it. Take appropriate care on shared devices and keep backups of anything important. We cannot guarantee absolute security of any storage system, and the app is provided on an "as is" basis as described in our Terms of Use.

## Optional Google Drive backup

Google Drive backup is off unless you connect it. If the feature is configured and you open the profile dialog, the app loads Google Identity Services from `accounts.google.com`; no ledger data is sent until you choose a Google Drive action.

- When you choose **Continue with Google**, Google asks you to authorize the `openid`, `email`, and `profile` scopes (for your Google account name/email shown in the profile dialog) and the `https://www.googleapis.com/auth/drive.file` scope.
- `drive.file` lets this app create, read, update, and delete only files that it creates in your Google Drive. The app creates/updates one file named `split-ledger-backup.json` in your Drive.
- **Back up to Google Drive** sends the contents of your ledgers/tabs, local profile preferences, and friend list to Google and stores them in that backup file in your Google Drive. Undo/redo history is not uploaded.
- **Restore from Google Drive** downloads that backup file to your browser.
- Your Google OAuth access token is held only in memory for the current browser tab. It is not written to local storage, and tokens are not saved in the backup file. The developer does not receive your token, Google account details, or backup contents; the app talks directly to Google APIs from your browser.
- Google processes the sign-in and Drive data under Google's own terms and privacy policy. We do not control Google Drive availability, retention, access controls, or Google account settings.
- The backup file is not encrypted by Split Ledger. Its contents may be available to anyone with access to your Google account or Drive, subject to Google's security controls.
- **Limited Use disclosure:** Split Ledger's use and transfer to any other app of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements. We do not sell Google user data, use it for advertising, use it for unrelated purposes, or allow humans to read it except as necessary for security, legal compliance, or with your explicit consent.

You can disconnect at any time with **Disconnect**, which clears the in-memory session and attempts to revoke the Google token. You can delete the cloud copy with **Delete Google Drive backup** in the profile dialog or by deleting `split-ledger-backup.json` in Google Drive. Revoking the app in your Google Account settings also removes its access. **Delete all data** clears only this browser's local data and IndexedDB history; it does not delete the Google Drive backup.

## Clipboard and downloads

**Copy as image**, **Copy as text**, and PNG download are actions you initiate. They place ledger content — which may include people's names and amounts — on your operating system clipboard or in your downloads folder.

Operating-system clipboard features such as Universal Clipboard, clipboard history, cloud clipboard sync, or third-party clipboard managers may copy that content to other devices or apps outside our control. Be mindful when using the app on shared devices or when sharing exported files.

## Hosting provider

The app is hosted on GitHub Pages. When you visit the site, GitHub may process standard technical information such as your IP address, browser user agent, requested URL, and timestamps for security, reliability, and abuse-prevention purposes. This processing is governed by [GitHub's General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) and GitHub's terms. We do not receive or store those hosting logs.

If you run the app locally or self-host it, your local or hosting environment's own logs and policies apply.

## Deleting your data and your choices

You can delete all local app data at any time by:

- using the **Delete all data** control in the app, which clears the app's local storage, IndexedDB history, and resets it to the example ledger; or
- clearing site data or local storage for this site in your browser settings; or
- using a private/incognito window, which discards storage when you close it.

These local deletion actions do not remove an optional Google Drive backup. To delete the cloud copy, use **Delete Google Drive backup** in the profile dialog, delete `split-ledger-backup.json` in Google Drive, or revoke the app's access in your Google Account.

Because no copy of your ledger data is sent to us, deletion is immediate on your device and there is no server-side copy held by us. Clearing local data cannot be undone unless you exported a copy or saved a Google Drive backup first.

Ledger data does not sync automatically across browsers or devices. You can move a copy manually using the export features (**Copy as image** / **Copy as text**) or the optional **Back up to Google Drive** / **Restore from Google Drive** actions. Google Drive backup is manual only and does not provide real-time sync or merge conflict resolution.

## Your rights

We do not maintain server-side personal data about you. You can access, export, and delete your ledger data directly through the app and your browser.

If you contact us through GitHub Issues, your GitHub username and anything you post are processed by GitHub and are publicly visible. Do not include sensitive personal or financial information in issues. For privacy questions or requests, open an issue at [https://github.com/tommycloudcode/bill-splitter/issues](https://github.com/tommycloudcode/bill-splitter/issues).

Depending on where you live (for example, under the GDPR, UK GDPR, Hong Kong PDPO, or California privacy law), you may have rights regarding personal data, such as access, correction, deletion, restriction, portability, or objection. Because we do not hold personal data about you on a server, you can exercise access, portability, and deletion directly using the app's export and delete controls.

## Children's privacy

The app is not directed to children under 13 (or the applicable age of digital consent in your jurisdiction). We do not knowingly collect personal information from children. The app has no accounts and does not collect personal information on a server. If you believe a child has posted personal information in a GitHub Issue, contact us there and we will remove it.

## Changes to this notice

We may update this notice from time to time. Changes will be reflected in this file with a new effective date. Material changes will be posted in the repository before they take effect for future versions of the app.

## Contact

Questions or concerns about this notice can be raised at [https://github.com/tommycloudcode/bill-splitter/issues](https://github.com/tommycloudcode/bill-splitter/issues). Please do not post sensitive personal or financial details in a public issue.
