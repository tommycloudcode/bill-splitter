# Feature Suggestions

Ideas based on `README.md`, `docs/Story.md`, `docs/BuildFromScratch.md`, and the current implementation in `src/`. They fit the existing local-first, spreadsheet-style app.

## Highest-value additions

1. **“Settle up” payment plan**
   - The app currently shows only net balances (“gets back” / “owes”). Add a settlement summary that computes the minimum set of transfers needed to zero everyone out, e.g. “Jordan pays Quinn ¥352.40”.
   - This directly completes the story in `docs/Story.md` (“shows who should get paid back”).
   - Pure calculation in `src/ledger.js` with unit tests; no persistence changes needed.

2. **Alternative split modes**
   - Splits currently work only by checkbox and positive ratio. Add an explicit mode per expense: **Equally**, **By ratio** (current behavior), **By percentage**, and **By exact amount**.
   - Percentages must sum to 100%; exact amounts must sum to the discounted total (or normalize them). This is the most common real-world bill-splitting need after ratios and would fit the existing split cell layout.

3. **CSV / JSON export + import**
   - Export the active ledger or whole workspace as JSON for backup, and export expense rows as CSV for spreadsheets.
   - Import a previously exported JSON ledger as a new tab. Everything is already plain serializable data in `localStorage` under `split-ledger-v1`, so this is low-risk and complements the undoable tab operations.

4. **Print / shareable summary**
   - Add a print-friendly view (or “Copy summary”) with ledger title, date, per-person paid/share/balance, and suggested settlements.
   - Useful for sending the result to a group chat without screenshots, and requires no backend.

## Split math and expenses

5. **Per-expense currency with exchange rate**
   - Currency is currently per ledger. Allow an expense to be entered in another currency with a conversion rate into the ledger currency (e.g. a HKD hotel billed into a CNY trip ledger).
   - Keep calculations in integer cents and store the original amount/currency for reference.

6. **Per-expense date, category, and notes**
   - The ledger has one date; each row has only name, charge, payer, and ratios.
   - Per-row date/category/notes would enable “who paid on which day” views and category subtotals. It also gives row-level data for CSV export.

7. **Receipt attachments and itemization**
   - Attach a receipt image per expense (stored as a compressed data URL, with size warnings) and/or split one receipt into line items assigned to different people.
   - Given the localStorage-only scope, consider a strict size cap or IndexedDB if images become a real feature.

8. **Recorded repayments**
   - Net balances currently treat the ledger as unsettled forever. Adding “record payment” entries (payer → recipient, amount, date) would let people mark partial settlements and reduce displayed balances without editing the original expenses.

9. **Ledger-level default discount / service charge for new groups**
   - `README.md` mentions a “configurable default discount (15% initially)”, but the current app only sets discount per group and creates new groups at factor `1`.
   - Either add a ledger setting that seeds new expenses/groups, or adjust the README to match the current per-group behavior.

10. **Fix the unused “drop onto an item to create a group” flow**
    - `README.md` says items can create groups by dropping an item onto another in the default group, and `createExpenseGroup()` exists in `src/ledger.js` (with tests), but it is not called anywhere in `src/App.jsx`.
    - Wiring that up would make the documented drag-and-drop behavior complete.

## Ledger management and UX

11. **Search, filter, and sort expenses**
    - Search by item name, filter by payer/group/person, and sort by charge or discounted total.
    - Useful once ledgers grow beyond the example’s 11 items; can remain purely view-state so it does not pollute undo history.

12. **Undo/redo history panel**
    - The history already stores an `action.description` for each step. A small dropdown listing recent undo/redo operations with the ability to jump to a history point would make the existing 50-step in-memory history much easier to use.

13. **Keyboard shortcuts and accessibility polish**
    - In addition to undo/redo: shortcuts for adding an expense/person/group, switching tabs (`Ctrl/⌘ 1…9` or `Ctrl/⌘ [ ]`), and Escape to close dialogs.
    - Ensure dialogs trap focus and restore it on close, and consider `aria-live` announcements for total/balance changes.

14. **Color-coded people and balance breakdown**
    - People already carry a `color` field in the data model but it is not used much visually.
    - Use it for column accents and let a user click a net balance to see exactly which expenses contribute to it. This makes the “who owes what” result easier to trust and explain.

15. **Ledger templates and duplicate group**
    - Add “duplicate group” and a small library of reusable templates (e.g. “Trip”, “Household”, “Dinner”) for quick setup of new tabs.
    - Since `duplicateTab` and `cloneLedger` already exist, duplicating a group is a natural extension.

## Suggested first slice

If picking a first slice: **settle-up transfers**, **percentage/exact split modes**, and **JSON export/import** add the most practical value while staying within the app’s current browser-only architecture.
