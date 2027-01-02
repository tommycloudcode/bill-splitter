# Split Ledger

A small, local-first React + Vite bill splitter modeled on a shared-expense spreadsheet, with a fictional sample ledger. It runs entirely in the browser with no app-operated server or software account; an optional manual Google Drive backup can copy your workspace to your own Drive.

## Run locally

Requires Node.js 26 or newer.

```sh
npm install
npm run dev
```

Run the unit tests with:

```sh
npm test
```

The hosted legal pages (`public/privacy.html` and `public/terms.html`) are generated from `PRIVACY.md` and `TERMS.md` automatically before `npm run dev` and `npm run build`. To regenerate them manually, run:

```sh
npm run generate:legal
```

## Deploy to GitHub Pages

Live app: [https://split.chloetang.com/](https://split.chloetang.com/)

The app uses relative asset paths and keeps a `public/CNAME` file with `split.chloetang.com`, so it works at the custom-domain root as well as the legacy GitHub Pages project path (`https://tommycloudcode.github.io/bill-splitter/`) if the custom domain/CNAME is removed.

Pushing to `main` runs the GitHub Actions workflow, which audits dependencies, runs the unit tests, builds the site, and deploys it to Pages. You can also trigger the workflow manually from the Actions tab.

For the first deployment, set the repository's Pages source to **GitHub Actions** in **Settings → Pages**. The build uses relative asset paths, so it works at either a custom-domain root or the `/bill-splitter/` project path; `public/CNAME` selects the custom domain.

## Configure optional Google Drive backup

Google Drive backup is manual and optional. It needs a public Google OAuth **Web application client ID**; no client secret or app backend is used.

1. In Google Cloud, create/select a project and enable the **Google Drive API**.
2. Configure the OAuth consent screen, including the `https://www.googleapis.com/auth/drive.file` scope. The app does not request OpenID, email, or profile OAuth scopes; it reads the connected account display name and email through the Drive API under `drive.file`. While testing, add your Google account as a test user.
3. Create an OAuth client ID of type **Web application** and add an authorized JavaScript origin for every URL you use (scheme, host, and port must match exactly). Publishing to production requires **HTTPS-only** origins; for example:
   - `http://localhost:5173` for `npm run dev` while the project is in Testing mode
   - `http://localhost:4178` for local `npm run preview` while in Testing mode
   - `https://your-machine.your-tailnet.ts.net:8443` for HTTPS Tailscale Serve local preview (used by `preview-local.sh`; override `HTTPS_PORT` if you use another port)
   - `https://split.chloetang.com` for the custom-domain production site
   - `https://tommycloudcode.github.io` for the legacy GitHub Pages URL (optional if you keep both production URLs)
4. For local development, copy `.env.example` to `.env.local` and set `VITE_GOOGLE_CLIENT_ID=<your-client-id>`.
5. For GitHub Pages, add a repository Actions **variable** named `VITE_GOOGLE_CLIENT_ID` under **Settings → Secrets and variables → Actions → Variables**. The deploy workflow passes it to the build.

If the variable is not set, the app still works locally and the profile dialog shows that Google Drive backup is not configured. Never put a Google client secret or service-account key in `VITE_*` variables.

The app requests only the single `https://www.googleapis.com/auth/drive.file` scope, so Google’s consent screen uses a plain approve/deny prompt rather than granular checkboxes that can be left unchecked. Ensure `https://www.googleapis.com/auth/drive.file` is listed under Google Auth Platform → **Data Access**. If a previous connection was partly authorized, remove the app's access at https://myaccount.google.com/permissions and connect again.

## Mobile experience

- Below **820px** wide, tables switch to touch-friendly expense cards with charge result/formula, payer, split shares, and expandable calculation details; desktop keeps the full spreadsheet layout.
- A compact mobile action bar provides Undo, Redo, History, and Add example; tabs become horizontal chips with a current-tab action row; a floating **＋ Add expense** button stays accessible.
- A sticky summary strip keeps the grand total and each person's rounded net balance visible while scrolling. Tap the total for a full **Summary** bottom sheet (group subtotals, grand total breakdown, per-person Paid/Share/Net with expense breakdown, and Settle up transfers); tap a person chip to jump straight to their balance details.
- Mobile expense cards start collapsed as compact scan-friendly cards showing the item, charge formula, payer, split mode, per-person split amounts, service charge, discount, and net total; tap to expand for full editing. Group jump chips show subtotals and scroll to each group.
- Group rates move into a **Rates** accordion, group/person/tab reorder controls use explicit move buttons, and row actions (duplicate, move up/down, move to group, remove) live in a card menu.
- Dialogs, the split editor, history panel, and formula breakdown open as bottom sheets; formula editing includes an on-screen `+ − × ÷ ( )` operator bar.
- Group subtotals, grand totals, per-person Paid/Share/Net details, and Settle up transfers live in the **Summary** bottom sheet instead of wide tables/arrows.
- Touch targets are 44px where practical, inputs use 16px text to avoid iOS zoom, and safe-area insets are respected.

## Features

### Ledgers and tabs

- Start with an editable example ledger (**Pine Lake Weekend**) using fictional people and expenses that demonstrates charge formulas, service charge and per-row opt-out, group discounts, custom/equal/Only splits, excluded people, a negative refund, multiple payers, and settle-up transfers. Rename the ledger title and change its date inline.
- Change the display currency: **CNY**, **USD**, **HKD**, **EUR**, or **Credits** (shown without a currency symbol).
- Keep multiple independent ledgers as tabs. Add a blank ledger, add a fresh copy of the example ledger with **Add example**, or duplicate an existing ledger.
- Rename tabs inline (titles stay unique, ignoring case), drag tabs to reorder them, and remove a tab after confirmation. At least one tab is always kept.
- Per-ledger **Serv Charge** and **Discount** toggles. Disabling either asks for confirmation because it hides the related columns and resets all group rates/factors (service charge to 0%, discount factor to 1) and clears per-row service-charge opt-outs; those settings are not restored by re-enabling.

### Profile and local preferences

- Open the local profile from the top bar to set a display name and avatar initials/color. The profile is stored only in this browser; it is not an account and has no email, password, phone, or sync fields.
- Maintain a local **Friends** list with names and colored dots. New blank ledgers start with you as the first person (using the profile display name and avatar color), followed by all friends in list order. Existing and duplicated ledgers keep their own people; removing or editing a friend only affects future new ledgers.
- Set defaults for new ledgers: currency, settlement strategy, service-charge and discount toggles, date format, and number/locale formatting. Existing ledgers keep their own settings.
- The profile dialog shows approximate local storage used, ledger/tab counts, the last saved time, a control to reset profile preferences while keeping ledgers, links to the privacy notice and terms, and the confirmed **Delete all data** action.

### Optional Google Drive backup

- When configured, **Profile → Google Drive backup** offers **Continue with Google**, **Back up to Google Drive**, **Restore from Google Drive**, **Disconnect**, and a confirmed **Delete Google Drive backup** action.
- Backups are a readable `split-ledger-backup.json` file created by the app in the user's own Google Drive using the narrow `drive.file` scope. The file contains ledgers/tabs, profile preferences, and friends; undo/redo history stays in local IndexedDB.
- **Back up to Google Drive** checks for an existing backup first. If none exists, it creates one directly. If one exists, the app compares the cloud backup with this browser (ledger titles, counts, and backup time) and asks whether to **Merge sheets only** or **Total overwrite**, with **Cancel** focused by default and an extra fresh-browser/example-ledger warning.
  - **Both options save this browser’s profile, defaults, and friends** to the cloud backup.
  - **Merge sheets only** keeps cloud-only sheets, adds local-only sheets, and lets you resolve same-ID differences per sheet (**Keep cloud version** default, **Use this browser version**, or **Keep both**). Cloud-only sheets are never deleted, and local data/undo history are untouched.
  - **Total overwrite** replaces all cloud sheets, profile, and friends with this browser’s data and cannot be undone.
  - Invalid/unreadable cloud backups disable merge and are flagged before total overwrite.
- **Restore from Google Drive** validates the file and shows a preview with ledger titles, counts, and backup time before replacing local ledgers, profile, and friends. Replacing local data clears undo history.
- Google access tokens are kept only in memory for the current tab and are never written to local storage. No client secret or app backend is used.

### Groups and expenses

- Add, rename, collapse/expand, drag-reorder, and remove groups. Each group shows its item count and discounted total. On narrow screens, the header table and all group tables keep their horizontal scroll positions synchronized so columns stay aligned.
- Removing a group with items asks whether to move them to another group (appended in their original order) or delete them. If it was the default group, another group becomes the default, creating a fresh **Ungrouped** group if needed.
- Configure a **service charge percentage** per group (non-negative, up to 2 decimal places) and a **discount factor** per group (0–1, up to 4 decimal places; e.g. `0.85` means 15% off).
- Add expenses with the ＋ controls before any row or at the end of a group. New expenses start blank with charge `0`, the first person as payer, service charge applied, and split ratio `1` for every current person.
- Charge cells accept numbers or simple arithmetic formulas using only `+ - * /`, decimals, and parentheses. View mode shows the result to two decimal places and the original formula outside the charge edit control, aligned top-left in small text clamped to at most three rows; clicking the charge value shows the full formula for editing. Invalid formulas such as division by zero are rejected without changing the current charge.
- Each expense row tracks item name, charge, service-charge opt-out, service charge, total, discount, discounted total, payer, and per-person split inclusion and ratios.
- Reorder expenses by dragging a row before or after another row; dropping onto a row in another group also moves it into that group. Dropping a row on a group heading appends it to that group.
- Duplicate an expense (keeping its payer, group, service-charge setting, and split ratios) or remove it.

### People and splits

- Add people using the ＋ controls before a person column or after the last one. New people are not added to existing splits.
- Rename, drag to reorder, and remove people. Removing a person reassigns any expenses they paid, repairs splits that would become empty, and keeps at least one person.
- People are color-coded with a matching dot in column headers, payer cells, split popovers, settle-up hub controls and badges, and exported images.
- Each person's share appears in their column per expense, with a badge showing their custom ratio beside shares from a custom (non-equal) ratio split. The row's **Split** button includes everyone and splits equally; its dropdown arrow opens the custom split menu to include or exclude people, edit ratios, **Split equally** among selected people, **Select all**, or use **Only** on a person to make them the sole participant. A ratio of `1` is one equal share and other positive ratios are weights. At least one person must remain selected for every expense.

### Totals and settlement

- Review per-group subtotals and grand totals for charge, service charge, total, discount, discounted total, and per-person shares.
- Review **Paid**, **Share of costs**, and **Net balance** rows. Positive means a person gets money back; negative means they owe money; zero means settled.
- Review a suggested **Settle up** plan drawn as flat arrows between people in the **Net balance** row.
- Choose the settlement strategy from the **Settle up** dropdown in the **Paid by** column of the **Net balance** row: **Greedy** or **Hub: [person]** to route transfers through that collector.
- Hover or focus any calculated number to highlight its source cells and see the formula with `+`, `×`, `÷`, and `=` operators. Click a calculated number to pin its breakdown; clicking a **Net balance** lists every expense paid and every split share that contributes to it.
- Settlement suggestions are estimates; verify totals and amounts before sending money. This disclaimer appears in the app, exported images, and exported text.

### Copy, share, and history

- **Copy as image** creates a rendered, read-only PNG of the active ledger table without input controls, including original charge formulas and the settlement disclaimer. If clipboard image writing is unavailable, the PNG is downloaded instead.
- **Copy as text** copies a plain-text summary with the ledger title/date/currency, groups, items, charge formulas, splits, subtotals, grand totals, paid totals, net balances, settle-up transfers, and the settlement disclaimer.
- Undo and redo ledger and tab changes from the toolbar or with `Ctrl/⌘ Z`, `Ctrl/⌘ Shift Z` (`Ctrl Y` also redoes on Windows/Linux). Toolbar tooltips preview the upcoming operation. The **History** menu lists undo operations newest-first and redo operations in redo order; click an entry to jump to that history point. History keeps the last 50 steps in this browser’s IndexedDB (`split-ledger-history`) so undo/redo survives reloads, and rapid edits to the same field are grouped into one step. Profile and friend edits are not part of ledger history.
- Extra keyboard shortcuts: `Alt+E` adds an expense, `Alt+P` opens Add person, `Alt+G` adds a group, and `Alt+1…9` switches tabs. Modal dialogs trap focus and close with Escape; total/net balance changes are announced through a polite live region.
- Edits save automatically in the current browser on this device, with visible notices if saving or reading local data fails.

## Privacy and data

Ledger data and settings stay in the browser by default and are stored in `localStorage` (`split-ledger-v1`); profile preferences use `split-ledger-profile-v1`, and the last local save timestamp uses `split-ledger-last-saved-v1`. Undo/redo history (up to 50 recent snapshots) is stored in this browser’s IndexedDB database `split-ledger-history`, so it survives reloads. Nothing is sent to the developer’s server. If you choose **Back up to Google Drive**, ledgers, profile, and friends are copied to a `split-ledger-backup.json` file in your own Google Drive through Google’s API. See [PRIVACY.md](PRIVACY.md) and [TERMS.md](TERMS.md) for the notices linked in the app footer.

The footer and profile dialog have a **Delete all data** control that clears all local ledgers, profile preferences, undo/redo history, and settings and resets the app to the example ledger after confirmation; it cannot be undone. It does not delete a Google Drive backup; use **Delete Google Drive backup** in the profile dialog or delete the file in Google Drive. Third-party license notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
