# Privacy Notice

**Effective date:** December 24, 2026

Split Ledger is a browser-based shared expense ledger and bill splitter. This notice explains what happens to information when you use the hosted app at [https://tommycloudcode.github.io/bill-splitter/](https://tommycloudcode.github.io/bill-splitter/) or run it locally.

## Summary

- Your ledger data stays in your browser.
- We do not receive, collect, sell, or share your ledger data.
- There are no accounts, cookies, analytics, ads, or third-party trackers.
- The hosting provider, GitHub, may process standard technical request logs.
- You can export your data at any time and delete all local data from the app.

## Information stored in your browser

When you use the app, it saves your data in your browser's `localStorage` under these keys:

- `split-ledger-v1` may include ledger tab names, titles, dates, active tab, people's names, group names, expense names, amounts, payers, discount and service-charge settings, split selections and ratios, currency, settlement strategy, date/number formatting, and other ledger settings.
- `split-ledger-profile-v1` may include the local profile display name, avatar color, saved friend names/colors, and new-ledger preference defaults. This local profile is not an account; the app does not request or store an email address, password, or phone number.
- `split-ledger-last-saved-v1` stores the timestamp of the last local save so the profile can show it.

It also saves recent undo/redo history in the browser's IndexedDB database `split-ledger-history` (object store `history`). This may include up to 50 earlier snapshots of ledgers, tabs, people, expenses, amounts, payers, split settings, and action descriptions so undo/redo can be restored after reload. Deleting all data or clearing site data removes this history.

This information is stored only on your device in the browser profile you use. The app does not send it to us or to any third party. There is no server-side database or account system, and we have no way to access your stored data.

The app does not use cookies, analytics, advertising identifiers, tracking pixels, remote fonts, or third-party scripts. The application code and its bundled dependencies are served as static files from the hosting provider.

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

Because no copy of your ledger data is sent to us, deletion is immediate on your device and there is no server-side copy for us to delete. Clearing data cannot be undone unless you exported a copy first.

Ledger data does not sync across browsers or devices. To move or keep a copy, use the app's export features (**Copy as image** / **Copy as text**) before clearing data or switching devices.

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
