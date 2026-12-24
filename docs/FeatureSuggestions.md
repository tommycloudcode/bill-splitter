# Feature Suggestions

Ideas based on `README.md`, `docs/Story.md`, `docs/BuildFromScratch.md`, and the current implementation in `src/`. They fit the existing local-first, spreadsheet-style app.

Last reviewed: 2026-12-24. Completed suggestions have been moved to **Implemented**, and the remaining list is renumbered.

## Implemented

- **“Settle up” payment plan**
  - Net balances now have a settlement summary computed in `src/ledger.js` and drawn as layered flat arrows in the **Net balance** row.
  - The strategy can be switched in the **Settle up** dropdown: **Greedy** or **Hub: [person]**.
  - Includes unit tests in `test/ledger.test.js` and text-summary output.
- **Shareable summary**
  - **Copy as text** exports a plain-text summary with items, totals, paid/share/net balances, and settle-up transfers.
  - **Copy as image** exports a rendered read-only PNG of the ledger (or downloads it when clipboard image access is unavailable), covering the screenshot-sharing use case.
  - A dedicated print-friendly stylesheet/view is still optional and is listed below.
- **Also added since the original list:** privacy/terms/third-party notices, the **Delete all data** control, production CSP injection, CI dependency audit, and Dependabot updates.

## Remaining suggestions

### Split math and expenses

1. **Alternative split modes**
   - Splits currently work only by checkbox and positive ratio. Add an explicit mode per expense: **Equally**, **By ratio** (current behavior), **By percentage**, and **By exact amount**.
   - Percentages must sum to 100%; exact amounts must sum to the discounted total (or normalize them). This is the most common real-world bill-splitting need after ratios and would fit the existing split cell layout.

2. **CSV / JSON export + import**
   - Copy as image/text is implemented, but file-based export/import is not. Export the active ledger or whole workspace as JSON for backup, and export expense rows as CSV for spreadsheets.
   - Import a previously exported JSON ledger as a new tab. Everything is already plain serializable data in `localStorage` under `split-ledger-v1`, so this is low-risk and complements the undoable tab operations.

3. **Print-friendly view**
   - **Copy as text** already provides the quick text summary, but there is no print layout. Add a print stylesheet or view with ledger title, date, per-person paid/share/balance, and suggested settlements.
   - Useful for printing or saving as PDF without screenshots, and requires no backend.

4. **Per-expense currency with exchange rate**
   - Currency is currently per ledger. Allow an expense to be entered in another currency with a conversion rate into the ledger currency (e.g. a HKD hotel billed into a CNY trip ledger).
   - Keep calculations in integer cents and store the original amount/currency for reference.

5. **Per-expense date, category, and notes**
   - The ledger has one date; each row has only name, charge, payer, and ratios.
   - Per-row date/category/notes would enable “who paid on which day” views and category subtotals. It also gives row-level data for CSV export.

6. **Receipt attachments and itemization**
   - Attach a receipt image per expense (stored as a compressed data URL, with size warnings) and/or split one receipt into line items assigned to different people.
   - Given the localStorage-only scope, consider a strict size cap or IndexedDB if images become a real feature.

7. **Recorded repayments**
   - Net balances currently treat the ledger as unsettled forever. Adding “record payment” entries (payer → recipient, amount, date) would let people mark partial settlements and reduce displayed balances without editing the original expenses.

8. **Ledger-level default discount / service charge for new groups**
   - The app currently sets discount and service charge per group; new groups always start at factor `1` and `0%`.
   - Add a ledger setting that seeds new groups (for example, a default 15% discount) instead of relying on each group being edited individually.

9. **Implement or remove the unused “drop onto an item to create a group” flow**
   - `createExpenseGroup()` exists in `src/ledger.js` (with tests), but it is not called anywhere in `src/App.jsx`; dragging a row onto another row only reorders it.
   - Either wire up dropping an item onto another item in the default group to create a new group, or remove the unused helper/tests.

### Ledger management and UX

10. **Search, filter, and sort expenses**
    - Search by item name, filter by payer/group/person, and sort by charge or discounted total.
    - Useful once ledgers grow beyond the example’s 11 items; can remain purely view-state so it does not pollute undo history.

11. **Undo/redo history panel**
    - The history already stores an `action.description` for each step. A small dropdown listing recent undo/redo operations with the ability to jump to a history point would make the existing 50-step in-memory history much easier to use.

12. **Keyboard shortcuts and accessibility polish**
    - Undo/redo shortcuts already work, and `DeleteAllDataDialog` traps focus and handles Escape. Remaining: shortcuts for adding an expense/person/group and switching tabs, Escape and focus trap/restore for the other dialogs, and `aria-live` announcements for total/balance changes.

13. **Color-coded people and balance breakdown**
    - People already carry a `color` field in the data model and use it in settlement badges, but not consistently across the ledger.
    - Use it for column accents and let a user click a net balance to see exactly which expenses contribute to it. This makes the “who owes what” result easier to trust and explain.

14. **Ledger templates and duplicate group**
    - Add “duplicate group” and a small library of reusable templates (e.g. “Trip”, “Household”, “Dinner”) for quick setup of new tabs.
    - Since `duplicateTab` and `cloneLedger` already exist, duplicating a group is a natural extension.

## Suggested first slice

With settle-up and sharing already in place, the highest-value next items are **percentage/exact split modes**, **JSON export/import**, and **recorded repayments** while staying within the app’s current browser-only architecture.
