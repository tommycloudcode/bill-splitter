# Build a bill-splitting ledger application

Build a polished, interactive bill-splitting app using React and Vite. It should work entirely in the browser, save automatically to localStorage, and support multiple independent ledgers.

## Main interface

- Show a branded header with Undo and Redo controls and an “Add example” action.
- Display one ledger per tab. The active tab shows that ledger’s title, date, settings, groups, expense tables, and settlement summary.
- Use a clean, responsive layout with purple accents, clear drag handles, hover/focus cues for editable fields, and horizontal scrolling for wide tables on smaller screens.
- Show brief status notices for actions, validation problems, and persistence errors.

## Ledgers and tabs

Each ledger has:
- Editable title and date.
- A currency setting: CNY, USD, HKD, EUR, or Credits. Credits displays amounts without a currency symbol.
- A list of people, groups, and expenses.
- Per-ledger switches for service charge and discount.

Provide tab actions to:
- Add a blank ledger. Give it a unique name (e.g. “New ledger”, then “New ledger (2)”) and the current date.
- Add a fresh copy of the example ledger.
- Duplicate a ledger, inserting the copy beside the original and giving it a unique “copy” title.
- Rename a tab inline. Tab titles must be unique, ignoring case.
- Remove a tab after confirmation. Keep at least one tab.
- Reorder tabs by dragging the handle. Show an amber source-tab cue and a purple before/after drop marker. Use the visible drop cue as the authoritative destination, so releasing slightly outside a tab does not lose the move.

Changing the active tab is not an undoable operation. Save the active tab with the workspace.

## Groups

A ledger contains one or more groups. Each group has:
- Editable name.
- Expand/collapse control.
- Item count and discounted group total.
- Optional group-level service-charge percentage and discount factor, depending on the ledger’s feature switches.
- A remove action.

Groups can be reordered by dragging. Show the dragged group and its before/after insertion position clearly.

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
8. One split column per person
9. Row actions

An expense row supports:
- Editable item name and charge. Use pencil/hover/focus cues to signal editability.
- A payer selector.
- A service-charge checkbox when that feature is enabled.
- Per-person split inclusion and ratio controls.
- Duplicate and remove actions.
- A drag handle for reordering or moving the row between groups.

Provide controls to insert an expense before a row, at the end of a group, or as the first item in an empty group. A new expense has a blank name, zero charge, the first person as payer, service charge applied, and a split ratio of 1 for every current person.

### Split ratios

- A checked person participates in the split; an unchecked person has ratio zero.
- Ratios are non-negative and support up to two decimal places. A ratio of 1 represents one equal share; other values are weights.
- Allocate each expense proportionally among people with positive ratios. Do not assign leftover cents to a particular person; retain proportional shares and format them to currency precision for display.
- At least one person must remain selected for each expense. Disable the checkbox for the last selected person.
- Show each selected person’s allocated share in their split cell.

### Adding and removing people

- Add people using a dialog, with insertion controls before a person column or after the last column.
- A new person is available for future splits but is unchecked (ratio zero) on existing expenses.
- Allow people to be renamed, removed, and reordered by dragging their column.
- Keep at least one person. On removal, remove their ratios and reassign any expense they paid to a remaining person. If removing them leaves an expense with no selected participants, select all remaining people with equal ratios.
- Show a before/after marker and source styling while reordering people.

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
- Format monetary amounts to two decimal places with the selected currency symbol; format negative monetary values in parentheses.

## Undo and redo

- Provide a shared undo/redo history for edits in every ledger and all tab operations: creating, duplicating, renaming, removing, and reordering tabs.
- Do not add history entries for simply selecting a tab.
- Keep history in memory during the session and persist the latest 50 steps in IndexedDB so undo/redo survives reloads; clear it with **Delete all data**.
- Group rapid edits to the same field into one history step (approximately 750 ms).
- Undo/redo should focus the ledger affected by the operation when that tab exists. Undoing removal should restore and focus the removed tab; redoing it should select a remaining tab.
- Show the upcoming operation and ledger name in the Undo/Redo button tooltip on hover or keyboard focus.
- Support Ctrl/⌘+Z for undo, Ctrl+Y for redo, and Ctrl/⌘+Shift+Z for redo.

## Persistence and migration

- Automatically save `{ tabs, activeTabId }` to browser localStorage after changes.
- Use the key `split-ledger-v1`.
- On startup, load saved ledgers and validate/normalize their data. If no saved data exists, show the example ledger.
- Migrate the earlier single-ledger format into a one-tab workspace. Preserve legacy expense/group data where possible, including inferring group discount factors from old discount amounts.
- Handle localStorage/IndexedDB read/write failures with a visible notice rather than silently pretending data was saved.
- Optional manual Google Drive backup is available when `VITE_GOOGLE_CLIENT_ID` is configured; it is not automatic cloud sync and stores backups only in the user's own Drive.

## Example starting ledger

Seed the first run with:
- Title: “Pine Lake Weekend”; date: 2026-06-20; currency: CNY.
- People: Avery, Jordan, Quinn.
- Groups: “Trip expenses” (discount factor 0.85) and “Shared expenses” (factor 1.0). Both have 0% service charge.
- Trip expenses:
  - Lakeside cabin — 1280, paid by Quinn, split Avery/Quinn.
  - Market groceries — 346.80, paid by Quinn, split Avery/Quinn.
  - Solar lantern — 86.50, paid by Quinn, split Avery/Quinn.
  - Kayak rental — 420, paid by Quinn, split Avery.
  - Parking pass — 90, paid by Quinn, split Quinn.
  - Guided nature walk — 540, paid by Quinn, split Avery.
  - Late checkout — 180, paid by Quinn, split Jordan.
- Shared expenses:
  - Campfire barbecue — 268.40, paid by Quinn, split equally among all.
  - Picnic lunch — 315.60, paid by Avery, split equally among all.
  - Cafe drinks — 126, paid by Jordan, split equally among all.
  - Local bakery treats — 84, paid by Avery, split equally among all.

## Scope

This is a browser-only application: no login, server, cloud sync, or external database. Persist ledgers on the current device using localStorage.