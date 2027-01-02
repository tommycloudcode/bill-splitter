# Feature Suggestions

Ideas based on `README.md`, `docs/Story.md`, `docs/BuildFromScratch.md`, and the current implementation in `src/`. They fit the existing local-first, spreadsheet-style app.

Last reviewed: 2026-12-31. Completed suggestions have been moved to **Implemented**, and the remaining list is renumbered.

## Implemented

- **“Settle up” payment plan**
  - Net balances now have a settlement summary computed in `src/ledger.js` and drawn as layered flat arrows in the **Net balance** row.
  - The strategy can be switched in the **Settle up** dropdown: **Greedy** or **Hub: [person]**.
  - Includes unit tests in `test/ledger.test.js` and text-summary output.
- **Shareable summary**
  - **Copy as text** exports a plain-text summary with items, totals, paid/share/net balances, and settle-up transfers.
  - **Copy as image** exports a rendered read-only PNG of the ledger (or downloads it when clipboard image access is unavailable), covering the screenshot-sharing use case.
  - The image mirrors the read-only table layout, including color-coded people and custom split ratio badges only when a split is non-equal.
- **Row-level split controls**
  - Person columns show each included person's share amount, with excluded people shown as `—`; the old inline checkbox/ratio controls were removed.
  - A row **Split** button includes everyone and splits equally. Its dropdown opens the custom split popover to include/exclude people, edit ratios, **Split equally**, **Select all**, or make one person the sole participant with **Only**.
  - A custom ratio badge showing the actual ratio appears beside shares only when included ratios are unequal; equal splits show shares without ratio badges.
  - Split edits are undoable, with Escape/outside-click dismissal and focus return to the trigger.
- **Color-coded people**
  - People carry a color used consistently for dots in column headers, **Paid by** cells, split popover rows, settle-up hub controls and badges, and exported images.
- **Charge arithmetic formulas**
  - Charge cells accept safe inline arithmetic using numbers, `+ - * /`, and parentheses, with live filtering to allowed characters only.
  - View mode rounds the result to two decimals and displays the original formula outside the edit control at top-left, wrapped and clamped to three rows; clicking reveals the full formula for editing.
  - Copied images include charge formulas in their charge cells, and copied text includes `charge <result> (formula: <expression>)` for formula-backed expenses.
  - Includes parser/evaluator tests in `test/chargeFormula.test.js`.
- **Formula inspector and net balance breakdown**
  - Hovering or focusing any computed number highlights its contributing cells and shows a floating formula card with `+`, `×`, `÷`, and `=` operators, values, and source labels.
  - Clicking pins the formula card with detailed contributor lists; clicking a **Net balance** lists all expenses paid and every split share for that person, with section totals and the `Paid − Share of costs = Net balance` equation.
  - Built with a generic trace model (`src/formula.js`) and inspector (`src/components/FormulaInspector.jsx`) shared across row, subtotal, grand total, paid, and net balance values, with unit tests in `test/formula.test.js`.
- **Local profile, friends, and new-ledger defaults**
  - A top-bar profile dialog manages a local-only display name (default `Local User`) and avatar initials/color. It has no Split Ledger account, email, password, phone, or cloud sync fields.
  - Profile **Friends** stores reusable names and colors. New blank ledgers start with the profile user first, followed by all friends in list order; existing, duplicated, and example ledgers keep their own people. Profile and friend edits stay outside ledger undo history.
  - Profile defaults seed new ledgers only: currency, settlement strategy, service-charge and discount toggles, date format, and number/locale formatting.
  - The profile dialog shows approximate browser storage used (including IndexedDB history via browser storage estimate when available), ledger/tab counts, last saved time, reset preferences (keeping ledgers and friends), privacy/terms links, and the confirmed **Delete all data** action.
- **Undo/redo history panel**
  - The top-bar **History** menu lists undo operations newest-first and redo operations in redo order, with a step count and one-click jump to any history point.
  - Jumping to an earlier entry moves skipped steps into redo (and jumping forward clears skipped future steps), focusing the affected tab.
  - The panel updates while open when using undo shortcuts, closes on Escape or outside click with focus restored, and persists the last 50 steps in IndexedDB so undo/redo survives reloads. Profile and friend edits remain outside ledger history.
- **Optional manual Google Drive backup**
  - Configured with a public `VITE_GOOGLE_CLIENT_ID`; no client secret or app backend. Opening the profile loads Google Identity Services when configured, and the user explicitly connects with only the `drive.file` scope so Google shows a plain approve/deny prompt instead of granular checkboxes. Account display name/email comes from the Drive API `about` endpoint.
  - **Back up to Google Drive** writes a readable `split-ledger-backup.json` containing ledgers/tabs, profile preferences, and friends; undo history stays local. If a backup already exists, the app reads it first, compares cloud vs local titles/counts and cloud modified time, and asks whether to **Merge sheets only** or **Total overwrite** (Cancel focused by default, with a fresh-browser/example-ledger warning). Both options save the local profile/defaults/friends. Merge sheets only preserves cloud-only sheets, appends local-only sheets, and resolves same-ID conflicts per sheet (Keep cloud default, Use this browser, or Keep both); total overwrite replaces everything. Existing unreadable files are flagged and disable merge before overwrite. **Restore from Google Drive** validates the file, previews titles/counts/backup time, then replaces local ledgers/profile/friends and resets undo history only after confirmation.
  - Supports **Disconnect** (clears memory session and attempts token revocation) and confirmed **Delete Google Drive backup**. Tokens stay only in memory. **Delete all data** clears local data only, not the Drive copy.
  - Production CSP allows Google sign-in/Drive endpoints, and the Pages workflow optionally receives `VITE_GOOGLE_CLIENT_ID` from a repository variable.
- **Data integrity and hosted site foundations**
  - ID generation remains unique even when `crypto.randomUUID` is unavailable; loading/restoring ledgers repairs duplicate person IDs and copies corresponding split ratios so headers remain editable/deletable.
  - Relative Vite asset paths plus `public/CNAME` support both the custom domain (`https://split.chloetang.com/`) and the legacy GitHub Pages project path (`https://tommycloudcode.github.io/bill-splitter/`); favicons (`svg`, `ico`, 120×120 PNG) match the brand mark.
  - Hosted `privacy.html` and `terms.html` are generated from `PRIVACY.md`/`TERMS.md` during `predev`/`prebuild`, avoiding duplicate Markdown/HTML maintenance. Legal content includes Google user-data access/use/sharing/protection/retention disclosures and Limited Use language.
- **Also added since the original list:** privacy/terms/third-party notices, the **Delete all data** control, production CSP injection, CI dependency audit, and Dependabot updates.

## Remaining suggestions

### Split math and expenses

1. **Alternative split modes**
   - Splits now support an equal default plus custom weighted positive ratios. Add explicit mode choices per expense: **Equally**, **By ratio** (current custom behavior), **By percentage**, and **By exact amount**.
   - Percentages must sum to 100%; exact amounts must sum to the discounted total (or normalize them). This is the most common real-world bill-splitting need beyond weights and would fit the existing split popover.

2. **Local CSV / JSON export + import**
   - Optional manual **Back up to Google Drive** / **Restore from Google Drive** is implemented for ledgers, profile/friends, and defaults. Local file-based export/import is not: export the active ledger as CSV for spreadsheets and download/import the whole workspace as a local JSON file.
   - Import a previously exported JSON workspace/ledger as new tab(s) or restore it locally without Google. Local data is already plain serializable JSON under `split-ledger-v1` plus profile/friends under `split-ledger-profile-v1` (undo history separately in IndexedDB `split-ledger-history`); a local export remains useful for offline backup or when Google Drive backup is not configured.

3. **Print-friendly view**
   - **Copy as text** and **Copy as image** already provide sharing options, but there is no print layout. Add a print stylesheet or view with ledger title, date, per-person paid/share/balance, and suggested settlements.
   - Useful for printing or saving as PDF without screenshots, and requires no backend.

4. **Per-expense currency with exchange rate**
   - Currency is currently per ledger (with a profile default for new ledgers). Allow an expense to be entered in another currency with a conversion rate into the ledger currency (e.g. a HKD hotel billed into a CNY trip ledger).
   - Keep calculations in integer cents and store the original amount/currency for reference.

5. **Per-expense date, category, and notes**
   - The ledger has one date; each row has only name, charge, payer, and ratios.
   - Per-row date/category/notes would enable “who paid on which day” views and category subtotals. It also gives row-level data for CSV export.

6. **Receipt attachments and itemization**
   - Attach a receipt image per expense (stored as a compressed data URL, with size warnings) and/or split one receipt into line items assigned to different people.
   - Given the browser-only storage scope (IndexedDB is already used for history), consider a strict size cap or IndexedDB for receipts if images become a real feature.

7. **Recorded repayments**
   - Net balances currently treat the ledger as unsettled forever. Adding “record payment” entries (payer → recipient, amount, date) would let people mark partial settlements and reduce displayed balances without editing the original expenses.

8. **Ledger-level default group rates**
   - The profile now controls whether service charge and discount are enabled for new ledgers, but each new group still starts at service charge `0%` and discount factor `1`.
   - Add a ledger-level default percentage/factor that seeds new groups (for example, a default 15% discount) instead of relying on each group being edited individually.

9. **Implement or remove the unused “drop onto an item to create a group” flow**
   - `createExpenseGroup()` exists in `src/ledger.js` (with tests), but it is not called anywhere in `src/App.jsx`; dragging a row onto another row only reorders it.
   - Either wire up dropping an item onto another item in the default group to create a new group, or remove the unused helper/tests.

### Ledger management and UX

10. **Search, filter, and sort expenses**
    - Search by item name, filter by payer/group/person, and sort by charge or discounted total.
    - Useful once ledgers grow beyond the example’s 11 items; can remain purely view-state so it does not pollute undo history.

11. **Keyboard shortcuts and accessibility polish**
    - Undo/redo shortcuts already work. `DeleteAllDataDialog` and `ProfileDialog` trap focus and handle Escape; the history panel handles Escape and outside-click with focus return, and the split popover also supports Escape/outside-click with focus return.
    - Remaining: shortcuts for adding an expense/person/group and switching tabs, focus trap/restore and Escape handling for the Add person, Feature disable, Group removal, and Tab removal dialogs, and `aria-live` announcements for total/balance changes.

12. **Ledger templates and duplicate group**
    - Add “duplicate group” and a small library of reusable templates (e.g. “Trip”, “Household”, “Dinner”) for quick setup of new tabs.
    - Since `duplicateTab` and `cloneLedger` already exist, duplicating a group is a natural extension.

13. **Google Drive backup overwrite hardening**
    - Existing backups now require confirmation before replacement. Further hardening: compare normalized cloud/local content fingerprints and no-op when identical; store last-backed-up `fileId`/version/modifiedTime/fingerprint locally so the confirmation can be skipped only when the cloud file is unchanged since this browser last backed up; use Drive revision/ETag preconditions to catch concurrent uploads from another device.
    - Optional extras: download the existing cloud backup from the replace dialog, offer **Restore cloud backup** alongside **Replace**, or save an overwrite as a separate timestamped backup file instead of replacing.

14. **Friend-aware add-person flow**
    - Profile friends currently seed new blank ledgers only. When adding a person inside an existing ledger, offer a picker of saved friends, plus a **Save to my friends** option for newly entered names.
    - Optional follow-ups: reorder friends from the profile, and archive friends you no longer split with without deleting them from old ledgers.

## Suggested first slice

With settle-up, sharing, row-level split controls, color-coded people, local profiles/friends, hosted legal pages, and optional Google Drive backup/replace confirmation now in place, the highest-value next items are **local CSV/JSON export/import** (offline backup and spreadsheet use), **percentage/exact split modes**, **recorded repayments**, and Google Drive backup conflict hardening while staying within the app’s browser-first architecture.
