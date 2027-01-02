# Build a bill-splitting ledger application

Build a polished, interactive bill-splitting app using React and Vite. It should work entirely in the browser, save ledgers/profile automatically to `localStorage`, keep undo history in IndexedDB, and support multiple independent ledgers. An optional manual Google Drive backup/restore is available when configured; there is no app-operated server or Split Ledger account system.

## Main interface

- Show a branded header with **Undo**, **Redo**, and **History** controls, a local **Profile** button (initials/avatar, display name), and an **Add example** action.
- Display one ledger per tab. The active tab shows that ledger’s title, date, settings, groups, expense tables, and settlement summary.
- Use a clean, responsive layout with purple accents, clear drag handles, hover/focus cues for editable fields, and horizontal scrolling for wide tables on smaller screens.
- Show brief status notices for actions, validation problems, and persistence errors.
- Provide brand favicons (`favicon.svg`, `favicon.ico`, and a 120×120 PNG version).

## Ledgers and tabs

Each ledger has:
- Editable title and date.
- A currency setting: CNY, USD, HKD, EUR, or Credits. Credits displays amounts without a currency symbol.
- A list of people, groups, and expenses.
- Per-ledger switches for service charge and discount.
- Per-ledger display defaults seeded from the profile when created: date format and number/locale formatting.

Provide tab actions to:
- Add a blank ledger. Give it a unique name (e.g. “New ledger”, then “New ledger (2)”) and the current date. Seed its people with the profile user first, followed by all saved profile friends in list order; apply the profile’s new-ledger defaults (currency, settlement strategy, service-charge/discount toggles, date format, and locale).
- Add a fresh copy of the fictional example ledger using its fixed sample people and settings.
- Duplicate a ledger, inserting the copy beside the original and giving it a unique “copy” title. Duplicates keep the source ledger’s people and settings.
- Rename a tab inline. Tab titles must be unique, ignoring case.
- Remove a tab after confirmation. Keep at least one tab.
- Reorder tabs by dragging the handle. Show an amber source-tab cue and a purple before/after drop marker. Use the visible drop cue as the authoritative destination, so releasing slightly outside a tab does not lose the move.

Changing the active tab is not an undoable operation. Save the active tab with the workspace.

## Profile, friends, and new-ledger defaults

- A local-only **Profile** dialog is available from the top bar. It stores data in this browser only, with no Split Ledger account, email, password, phone, or cloud sync fields.
- Profile identity:
  - Display name, defaulting to `Local User`.
  - Automatic initials from the display name.
  - Avatar color selected from six palette colors.
  - Visible note: “Local only · stored in this browser.”
- **Friends**:
  - Add, rename, recolor, and remove friends; each friend has a name (up to 24 characters) and a color.
  - Validate non-empty names, prevent duplicate friend names (case-insensitive), and prevent a friend from using the profile display name.
  - Friends are reusable templates for new blank ledgers only. Editing or removing a friend does not alter existing ledgers.
  - Order friends by list order; after the profile user, they become the default people columns in new blank ledgers.
- **Defaults for new ledgers** (seed future ledgers only):
  - Default currency: CNY, USD, HKD, EUR, or Credits.
  - Default settlement strategy: Greedy or Hub (first person).
  - Default service-charge and discount enabled toggles.
  - Date format: long, short/medium, or ISO.
  - Number/locale formatting: English (US/UK), Deutsch, Français, Simplified/Traditional Chinese.
- Show profile local data:
  - Approximate browser storage used, using `navigator.storage.estimate()` when available and falling back to counting localStorage keys.
  - Ledger and tab counts, and last local save time.
  - “Saved automatically in this browser” status.
  - Privacy and Terms links to hosted static pages.
  - **Reset profile preferences**, which resets identity/defaults while keeping ledgers and friends.
  - Confirmed **Delete all data**, which clears local ledgers, profile/friends, last-saved timestamp, and IndexedDB history; it does not delete a Google Drive backup.

## Groups

A ledger contains one or more groups. Each group has:
- Editable name.
- Expand/collapse control.
- Item count and discounted group total.
- Optional group-level service-charge percentage and discount factor, depending on the ledger’s feature switches.
- A remove action.

Groups can be reordered by dragging. Show the dragged group and its before/after insertion position clearly.

Synchronize horizontal scrolling across the separate header table and all group tables so narrow screens keep column headers and values aligned when scrolling left or right in any table.

Adding an expense group creates an empty group. Removing a group with items must ask whether to move the items to another group or delete them. When moving, append the items after existing items in their original order. If no destination group exists, explain that deleting the group also deletes its items. Keep at least one group; create an “Ungrouped” fallback if necessary.

## Expenses and splits

Render each group as a table with columns in this order:

1. Item
2. Charge
3. Serv Charge (only when service charge is enabled)
4. Total (only when service charge is enabled)
5. Discount (only when discount is enabled)
6. Discounted (only when discount is enabled)
7. Paid by
8. One share column per person
9. Row actions

An expense row supports:
- Editable item name and charge. Use pencil/hover/focus cues to signal editability.
- Charge accepts a number or a simple arithmetic formula containing only digits, decimal points, whitespace, `+`, `-`, `*`, `/`, and parentheses. Filter other characters as the user types.
  - Evaluate safely with normal operator precedence and parentheses; reject malformed expressions and division by zero with a notice while leaving the previous charge unchanged.
  - Store the rounded two-decimal result as the expense amount and preserve the original formula string when the input contains formula syntax.
  - In view mode show the result with two decimal places and show the original formula outside the edit control, aligned top-left in small text inside the charge cell and wrapped/clamped to at most three rows.
  - Clicking the view-mode charge enters edit mode showing the full original formula; saving an invalid formula reverts to the previous result/formula.
- A payer selector showing the current payer’s color dot beside the dropdown.
- A service-charge checkbox when that feature is enabled.
- Read-only per-person share amounts: included people show their allocated currency amount; excluded people show `—`.
- A custom ratio badge showing the actual numeric ratio beside a share only when included ratios are unequal (custom/non-equal split). Equal splits show shares without ratio badges.
- A segmented **Split** action:
  - The left **Split** button includes everyone in the current ledger and sets every ratio to 1 (equal split).
  - The right dropdown arrow opens the custom split popover.
- Duplicate and remove actions.
- A drag handle for reordering or moving the row between groups.

Provide controls to insert an expense before a row, at the end of a group, or as the first item in an empty group. A new expense has a blank name, zero charge, the first person as payer, service charge applied, and a split ratio of 1 for every current person.

### Custom split popover

- Each person row shows their color dot, name, **Only** action, include checkbox, ratio input, and allocated share.
- The popover toolbar provides **Split equally** among currently included people and **Select all**.
- **Only** makes that person the sole participant with ratio 1 and sets every other ratio to 0; it is disabled/highlighted for the current sole person.
- Checkboxes include/exclude people. The last included person’s checkbox is disabled.
- Ratios are non-negative and support up to two decimal places. A ratio of 1 represents one equal share; other positive values are weights.
- Footer shows included-person count and split type (`equal split` or `custom ratios`), plus **Done**.
- Escape or outside click closes the popover, and focus returns to its trigger.
- Split changes are undoable as one grouped ledger action.

### Split math

- Allocate each expense proportionally among people with positive ratios using `allocateShares`. Do not assign leftover cents to a particular person; retain proportional shares and format them to currency precision for display.
- At least one person must remain included for each expense.
- Zero ratios exclude people and show `—` in their share column.

### Adding and removing people

- Add people using a dialog, with insertion controls before a person column or after the last column.
- A new person is available for future splits but is unchecked (ratio zero) on existing expenses.
- Allow people to be renamed, removed, and reordered by dragging their column.
- Keep at least one person. On removal, remove their ratios and reassign any expense they paid to a remaining person. If removing them leaves an expense with no selected participants, select all remaining people with equal ratios.
- Show a before/after marker and source styling while reordering people.
- Show color-coded person dots consistently in column headers, paid-by cells, split popovers, settle-up hub controls/badges, and exported images.
- Generate unique IDs even when `crypto.randomUUID` is unavailable; repair duplicate person IDs on load/restore by renaming duplicates and copying matching ratios so existing ledgers remain editable/deletable.

### Expense drag-and-drop

- Dropping a row before/after another row changes its position; if it is dropped on a row in another group, it adopts that group.
- Dropping a row on a group heading appends it to that group.
- Use visual source styling and before/after or group-target cues. Keep the UI responsive to the last displayed drop cue rather than requiring a pixel-perfect release.

## Service charge and discount calculations

### Service charge

- Configure a percentage per group, default 0%.
- Accept non-negative percentages with up to two decimal places, such as 15, 12.5, or 6.75.
- Apply the group percentage to each item by default. Each row can opt out.
- `service charge = charge × percentage / 100`, rounded to cents.
- `total = charge + service charge`.
- Negative charges should produce negative service charges.

### Discount

- Configure a factor per group, default 1.0000. Accept values from 0 to 1 with up to four decimal places.
- The discount is read-only and is calculated after service charge:
  `discount = total × (discount factor - 1)`
  `discounted = total + discount`
- For example, a factor of 0.89 means an 11% discount.
- Use signed calculations and round to cents. Display negative values in parentheses. Display zero-valued service-charge/total/discount outputs as a dash.
- Discounted is the final value used for split shares and settlement.

### Disabling optional features

- Disabling service charge hides its percentage setting, per-row checkbox, and service-charge/total columns. Confirm first; reset all group percentages to 0% and clear per-row opt-outs (items return to applied by default).
- Disabling discount hides group factors and discount/discounted columns. Confirm first; reset all group factors to 1.
- Warn that these settings are reset and will not be restored merely by re-enabling the feature.

## Totals and settlement

- Show a subtotal row for each group, including its charge, enabled service-charge values, enabled discount values, and per-person shares.
- Show grand totals across all groups.
- Show how much each person paid and their net balance:
  `balance = amount paid − allocated share`
- Positive balance means “gets back”; negative means “owes”; zero means “settled”.
- Attribute each row’s final discounted amount to its selected payer.
- Format monetary amounts to two decimal places with the selected currency symbol and ledger locale; format negative monetary values in parentheses.
- Show a suggested **Settle up** plan drawn as flat arrows in the **Net balance** row, with person badges using their color dots and labels for amounts.
- Let users choose **Greedy** or **Hub: [person]** in the settle-up strategy dropdown; Hub routes transfers through a selected collector.
- Provide a generic formula inspector for every computed number (service charge, total, discount, discounted total, shares, subtotals, grand totals, paid, share of costs, and net balance):
  - Hover/focus highlights the target value and its contributing source cells.
  - A floating formula card displays the calculation with operators (`+`, `×`, `÷`, `=`) and values, with long sums shortened and detailed contributor lists shown on click.
  - Click pins the calculation card; click outside or press Escape to close.
  - Clicking a **Net balance** opens a breakdown of the expenses paid and every split share for that person, with section totals and the final `Paid − Share of costs = Net balance` formula.
- Show the settlement disclaimer: suggestions are estimates; verify totals and amounts before sending money. Include it in the app, exported images, and exported text.

## Copy, share, and exports

- **Copy as image** renders a read-only PNG of the active ledger table without input controls. It mirrors the table layout, color-coded people, custom ratio badges only when non-equal, original charge formulas (small, up to three rows, outside the result), and settlement disclaimer. If clipboard image writing is unavailable, download the PNG instead.
- **Copy as text** copies a plain-text summary with ledger title/date/currency, groups, items, charge formulas in `charge <result> (formula: <expression>)` form when present, splits, subtotals, grand totals, paid totals, net balances, settle-up transfers, and settlement disclaimer.
- Preserve all monetary/split exports using the ledger’s currency, locale, date format, and calculation rules.

## Undo, redo, and history

- Provide a shared undo/redo history for edits in every ledger and all tab operations: creating/duplicating/renaming/removing/reordering tabs, people/group/expense edits, split changes, and feature toggles. Profile and friend edits are outside ledger history.
- Do not add history entries for simply selecting a tab.
- Keep the latest 50 steps in memory during the session and persist history in IndexedDB database `split-ledger-history` (object store `history`) so undo/redo survives reloads. Clear history with **Delete all data** or site data clearing.
- Keep history capsules (`present`, `past`, `future`) and action descriptions per step; only restore persisted history when its present state matches the current saved workspace; otherwise discard and replace safely.
- Group rapid edits to the same field into one history step (approximately 750 ms).
- Add a top-bar **History** panel:
  - Lists undo operations newest-first and redo operations in redo order, with step count.
  - Clicking an entry jumps to that history point, moving skipped steps into redo or clearing skipped future steps, and focusing the affected tab.
  - Updates live while using undo shortcuts, closes on Escape/outside click with focus returned to the trigger.
- Undo/redo should focus the ledger affected by the operation when that tab exists. Undoing removal should restore and focus the removed tab; redoing it should select a remaining tab.
- Show the upcoming operation and ledger name in Undo/Redo tooltips on hover or keyboard focus.
- Support Ctrl/⌘+Z for undo, Ctrl+Shift+Z for redo, Ctrl+Y for redo, and handle modifier edge cases.

## Persistence, migration, and data safety

- Automatically save workspace `{ tabs, activeTabId }` to `localStorage` under `split-ledger-v1`.
- Save local profile/preferences/friends under `split-ledger-profile-v1` and last-save timestamp under `split-ledger-last-saved-v1`.
- Save undo/redo history in IndexedDB database `split-ledger-history` (key `history`/`current`), with validation and safe fallback if IndexedDB is unavailable or saves fail.
- On startup, load saved ledgers and validate/normalize their data. If no saved data exists, show the example ledger. If localStorage/IndexedDB fails, show a visible notice rather than pretending data was saved.
- Normalize legacy formats and defaults, including normalizing old single-ledger workspaces, inferring group discount factors, currency/date/number formats, and repairing duplicate person IDs.
- Prevent history persistence from blocking ledger saving; clear both local data keys and IndexedDB history with **Delete all data**.
- Show approximate storage use in the profile dialog and a visible last-saved time.

## Optional Google Drive backup

- Optional manual Google Drive backup is available only when `VITE_GOOGLE_CLIENT_ID` is configured; no client secret or app backend is used. The app uses Google Identity Services token flow with only the single `https://www.googleapis.com/auth/drive.file` scope (avoiding granular scope checkboxes), reads the account display name/email from the Drive API `about` endpoint, and stores OAuth tokens only in memory for the current tab.
- Profile dialog offers **Continue with Google**, **Disconnect**, **Back Up to Google Drive**, **Restore from Google Drive**, and confirmed **Delete Google Drive backup** actions. If configuration is missing, explain that Drive backup is not configured.
- Backups are a readable `split-ledger-backup.json` in the user’s own Google Drive containing ledgers/tabs, profile preferences, and friends; undo history stays local.
- **Back up to Google Drive** checks for an existing Drive file first:
  - If none exists, creates it directly.
  - If one exists, reads it and compares cloud and local ledger titles, ledger/expense/friend counts, and cloud modified time. Cancel is focused by default; the user then chooses **Merge sheets only** or **Total overwrite**.
  - If the local browser appears to contain only the untouched example ledger, show an extra warning recommending **Restore from Google Drive** instead.
  - Both choices save this browser’s profile, defaults, and friends to the cloud backup.
  - **Merge sheets only** matches sheets by tab ID, keeps cloud-only sheets unchanged, appends local-only sheets, leaves identical matching sheets unchanged, and shows conflicts for differing same-ID sheets with per-sheet choices: **Keep cloud version** (default), **Use this browser version**, or **Keep both** (local copy with a unique ID/title). Same-title/different-ID sheets are both kept with a duplicate-title warning. Cloud `activeTabId` is preserved when valid; local data and undo history do not change.
  - **Total overwrite** replaces all cloud sheets, profile, and friends with this browser data and cannot be undone.
  - Invalid/unreadable existing backups are identified before replacement; merge is disabled for invalid files while total overwrite remains available after warning.
- **Restore from Google Drive** downloads and validates the file, previews titles/counts/backup time, then replaces local ledgers/profile/friends and clears undo history only after explicit confirmation.
- **Disconnect** clears the in-memory session and attempts Google token revocation. **Delete Google Drive backup** requires confirmation.
- **Delete all data** clears local browser data only and does not delete the Google Drive backup.
- CSP allows Google Identity Services and Drive API endpoints (`accounts.google.com`, `oauth2.googleapis.com`, `www.googleapis.com`).
- Document optional Google Cloud setup in README (Drive API, OAuth consent, Web client ID, authorized JavaScript origins for local/custom/legacy domains). Never expose a client secret or service-account key in frontend code.

## Hosting and legal pages

- The production build uses relative asset paths (`base: './'`) so the same build works at a custom-domain root (e.g. `https://split.chloetang.com/`) and the legacy GitHub Pages project path (`https://tommycloudcode.github.io/bill-splitter/`).
- Include `public/CNAME` for the configured custom domain; removing/overriding it allows the legacy project URL deployment.
- Hosted legal pages `privacy.html` and `terms.html` are generated from `PRIVACY.md` and `TERMS.md` by `scripts/generate-legal-pages.mjs` before dev/build, avoiding duplicated HTML/Markdown maintenance. Generated outputs are git-ignored.
- Link hosted Privacy/Terms pages from the app footer and profile using `BASE_URL` so links work under both deployment bases.
- Document Google OAuth setup, custom domain ownership/HTTPS requirements, and Cloudflare/Google verification prerequisites.

## Responsive mobile experience

- Use a phone/mobile layout below `820px` width while keeping the existing spreadsheet tables and synchronized horizontal scrolling on desktop/tablet widths at or above `820px`.
- Replace expense table rows with touch-friendly **expense cards**:
  - Cards start collapsed as compact rows showing item name, charge result/formula, payer, split mode, per-person split amounts, service charge, discount, and net total; tapping expands the full card.
  - Expanded cards show item name, charge result/formula, payer selector, Split segmented control, and per-person shares; a collapse control returns to the compact row.
  - Expandable **Calculation details** containing service-charge toggle/value, Total, Discount, and Discounted values.
  - Card overflow menu for Duplicate, Move up, Move down, Move to group, and Remove.
  - Charge editing shows the full formula with a 44px operator bar (`+ − × ÷ ( )`).
  - Repeated `data-formula-cell` ids keep tap-to-inspect formulas and source-cell highlighting working in cards.
- Mobile shell:
  - Top bar shows brand and profile avatar only.
  - Sticky mobile header contains the action bar (Undo, Redo, History, Add example) plus a summary strip with the grand total and person balance chips.
  - Tapping the total or a person chip opens the **Summary** bottom sheet with grand total breakdown, group subtotals, per-person Paid/Share/Net cards with paid/share expense breakdowns, and Settle up transfers with strategy selector.
  - Horizontally scrollable group jump chips show each group subtotal and scroll to that group.
  - Tabs become horizontally scrollable chips; inline tab icons are replaced by a mobile current-tab action row (Rename, Duplicate, Move left/right, Remove).
  - Ledger header shows a quick **Grand total** summary, compact currency/toggles, and a **Share** menu containing Copy as image / Copy as text.
  - A floating **Add expense** button fixes to the bottom-right above safe-area padding.
  - Collapsible **People** manager supports inline rename, move left/right, remove, and Add person on mobile.
- Groups on mobile:
  - Group heading keeps collapse, editable name, item count, and tappable total.
  - Group move up/down and remove actions are explicit buttons.
  - Service charge/discount inputs live in a **Rates** accordion.
  - Group expense list includes an Add item button and empty-group Add first item action.
  - Big-picture totals (group subtotals, grand total, people balances, Settle up) move out of the long scroll into the sticky summary strip and Summary bottom sheet; the mobile group section itself keeps only the compact expense cards.
- All dialogs, profile dialog, split editor, history panel, and formula breakdown become bottom sheets on mobile with safe-area padding; close controls are 40–44px and inputs use 16px text to prevent iOS zoom.
- Add focus-trap/Escape handling for Add person, Feature disable, Group removal, and Tab removal dialogs; retain existing traps for Profile and Delete all data.
- Keyboard shortcuts:
  - `Ctrl/⌘+Z`, `Ctrl/⌘+Shift+Z`, `Ctrl+Y` continue undo/redo.
  - `Alt+E` adds an expense, `Alt+P` opens Add person, `Alt+G` adds a group, `Alt+1…9` switches tabs; shortcuts are ignored while typing or while a modal is open.
- Add a polite `aria-live` status region announcing the grand total and each person’s net balance after changes.
- Use `100dvh`-safe layout, `env(safe-area-inset-bottom)`, 44px touch targets where practical, and prevent page-level horizontal overflow.

## Example starting ledger

Seed the first run with:
- Title: “Pine Lake Weekend”; date: 2026-06-20; currency: CNY.
- People: Avery, Jordan, Quinn.
- Groups: “Trip expenses” (10% service charge, discount factor 0.85) and “Shared expenses” (0% service charge, factor 1.0).
- Trip expenses:
  - Lakeside cabin — formula `1200 + 80` = 1280, paid by Quinn, split Avery 1 / Quinn 2; Jordan excluded (custom ratios and excluded person).
  - Market groceries — formula `(120 + 80) + (50 + 16.80) + (40 + 40)` = 346.80, paid by Avery, split Avery/Quinn equally; Jordan excluded (long formula wrapping).
  - Solar lantern — formula `2 * 43.25` = 86.50, paid by Quinn, split Avery/Quinn.
  - Kayak rental — plain number 420, paid by Avery, split Only Avery (single-person split and no formula text).
  - Parking pass — formula `180 / 2` = 90, paid by Quinn, split Only Quinn, service charge opted out (unchecked row checkbox).
  - Guided nature walk — formula `600 - 60` = 540, paid by Jordan, split Avery/Quinn (payer not in the split).
  - Late checkout — formula `2 * 90` = 180, paid by Quinn, split Only Jordan.
- Shared expenses:
  - Campfire barbecue — formula `4 * 67.10` = 268.40, paid by Quinn, split equally among all.
  - Picnic lunch — formula `3 * 105.20` = 315.60, paid by Avery, split equally among all.
  - Cafe drinks — formula `(12 + 9) * 6` = 126, paid by Jordan, split equally among all.
  - Local bakery treats — formula `7 * 12` = 84, paid by Avery, split Avery 1 / Jordan 1 / Quinn 2 (custom ratio badges in shared group).
  - Reservation refund — formula `-(10 * 3)` = -30, paid by Quinn, split equally among all (negative formula result and negative charge).
- Together the example demonstrates all charge formula operators/parentheses, service charge and row-level opt-out, group discounts, custom/equal/Only splits, excluded people, multiple payers, a negative refund, formula wrapping, copies with formulas, and nonzero settle-up transfers.

## Scope

This is a browser-first application with no app-operated server, no Split Ledger accounts, no automatic cloud sync, and no external database. Local ledgers/profile use `localStorage`, undo history uses IndexedDB, and optional manual Google Drive backup/restore uses the user’s own Google Drive when configured.
