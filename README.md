# Split Ledger

A small, interactive React + Vite bill splitter modeled on a shared-expense spreadsheet, with a fictional sample ledger.

## Run locally

```sh
npm install
npm run dev
```

Run the unit tests with:

```sh
npm test
```

## Deploy to GitHub Pages

Live app: [https://tommycloudcode.github.io/bill-splitter/](https://tommycloudcode.github.io/bill-splitter/)

Pushing to `main` runs the GitHub Actions workflow, which runs the unit tests, builds the site, and deploys it to Pages. You can also trigger the workflow manually from the Actions tab.

For the first deployment, set the repository's Pages source to **GitHub Actions** in **Settings → Pages**. The project base path is derived from `GITHUB_REPOSITORY`, so local development and the Pages deployment use the right asset paths.

## Features

- Start with an editable example ledger using fictional people and expenses; rename the main ledger title inline.
- Add items from each group header, or create groups from the ledger heading. New expenses start in the default group, initially **Trip expenses**.
- Rename, remove, and drag to reorder any group. Removing a populated group asks for confirmation and deletes its items; removing the default group selects a remaining group as the new default, creating a fresh **Ungrouped** group if needed.
- Reorder expenses with drag and drop, create groups by dropping an item onto another in the default group, and rename group headers.
- Duplicate an expense row with its payer, discount, and split ratios.
- Track the payer, charge, per-item discount, and split ratio for every expense.
- New items split equally among all current people and use the configurable default discount (15% initially); set a discount to zero for no discount.
- Add, remove, rename, and drag to reorder people. Adding a person does not alter existing splits.
- Review paid totals, cost shares, and net balances. Positive means a person is owed money; negative means they owe money.
- Review a suggested **Settle up** plan drawn as layered flat arrows between people in the **Net balance** row, showing the transfers needed to clear everyone’s balance.
- Choose the settlement strategy from the **Settle up** dropdown in the **Paid by** column of the **Net balance** row: **Greedy** or **Hub: [person]** to route transfers through that collector.
- Copy the active ledger at any time: **Copy as image** makes a rendered, read-only PNG of the ledger table (without input controls), and **Copy as text** copies a plain-text summary with items, totals, balances, and settle-up transfers. If image clipboard access is unavailable, the PNG is downloaded instead.
- Change the display currency. Edits are saved in the current browser on this device.
- Undo and redo ledger changes with the toolbar or `Ctrl/⌘ Z`, `Ctrl/⌘ Shift Z` (`Ctrl Y` also redoes on Windows/Linux).