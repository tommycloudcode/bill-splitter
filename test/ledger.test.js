import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateShares,
  calculateDiscountCents,
  calculateServiceChargeCents,
  calculateSettlementTransfers,
  createExpenseGroup,
  duplicateExpenseAfter,
  inferDiscountFactor,
  isValidServiceChargePercent,
  insertExpenseAtGroupPosition,
  insertPersonAtPosition,
  moveExpenseToGroup,
  moveExpenseToPosition,
  moveGroupToPosition,
  moveItemToPosition,
  movePersonToPosition,
  removeExpenseGroup,
  toCents,
} from '../src/ledger.js';

test('duplicates an expense immediately after the source without sharing split state', () => {
  const source = {
    id: 'cabin',
    section: 'trip',
    name: 'Lakeside cabin',
    amount: 1280,
    discount: 192,
    payer: 'quinn',
    ratios: { avery: 1, quinn: 2 },
  };
  const following = { id: 'groceries', name: 'Market groceries' };
  const expenses = [source, following];

  const result = duplicateExpenseAfter(expenses, 'cabin', 'cabin-copy');

  assert.deepEqual(result.map((expense) => expense.id), ['cabin', 'cabin-copy', 'groceries']);
  assert.deepEqual(result[1], { ...source, id: 'cabin-copy' });
  assert.notStrictEqual(result[1].ratios, source.ratios);
  result[1].ratios.avery = 4;
  assert.equal(source.ratios.avery, 1);
  assert.equal(expenses.length, 2);
});

test('returns the original expenses when the source row is missing', () => {
  const expenses = [{ id: 'cabin' }];
  assert.strictEqual(duplicateExpenseAfter(expenses, 'missing', 'copy'), expenses);
});

test('inserts a new expense before a group row or at the end of that group', () => {
  const expenses = [
    { id: 'trip-1', groupId: 'trip' },
    { id: 'shared-1', groupId: 'shared' },
    { id: 'trip-2', groupId: 'trip' },
    { id: 'shared-2', groupId: 'shared' },
  ];

  const inserted = insertExpenseAtGroupPosition(
    expenses,
    { id: 'trip-new', groupId: 'trip' },
    'trip-2',
  );
  const appended = insertExpenseAtGroupPosition(
    inserted,
    { id: 'trip-last', groupId: 'trip' },
  );

  assert.deepEqual(inserted.map((expense) => expense.id), [
    'trip-1',
    'shared-1',
    'trip-new',
    'trip-2',
    'shared-2',
  ]);
  assert.deepEqual(appended.map((expense) => expense.id), [
    'trip-1',
    'shared-1',
    'trip-new',
    'trip-2',
    'trip-last',
    'shared-2',
  ]);
});

test('reorders an expense before or after a target and adopts its group', () => {
  const expenses = [
    { id: 'cabin', groupId: 'trip' },
    { id: 'cafe', groupId: 'shared' },
    { id: 'market', groupId: 'trip' },
  ];

  const moved = moveExpenseToPosition(expenses, 'market', 'cafe', 'before');

  assert.deepEqual(moved.map((expense) => [expense.id, expense.groupId]), [
    ['cabin', 'trip'],
    ['market', 'shared'],
    ['cafe', 'shared'],
  ]);
  assert.deepEqual(moveExpenseToPosition(moved, 'cafe', 'market', 'after').map((expense) => expense.id), [
    'cabin',
    'market',
    'cafe',
  ]);
});

test('moves an expense to the end of a group', () => {
  const expenses = [
    { id: 'cabin', groupId: 'trip' },
    { id: 'market', groupId: 'ungrouped' },
    { id: 'cafe', groupId: 'shared' },
  ];

  const moved = moveExpenseToGroup(expenses, 'cabin', 'shared');

  assert.deepEqual(moved.map((expense) => [expense.id, expense.groupId]), [
    ['market', 'ungrouped'],
    ['cafe', 'shared'],
    ['cabin', 'shared'],
  ]);
});

test('groups two expenses without changing their order', () => {
  const expenses = [{ id: 'cabin', groupId: 'ungrouped' }, { id: 'market', groupId: 'ungrouped' }];

  const grouped = createExpenseGroup(expenses, 'market', 'cabin', 'weekend');

  assert.deepEqual(grouped.map((expense) => [expense.id, expense.groupId]), [
    ['cabin', 'weekend'],
    ['market', 'weekend'],
  ]);
  assert.deepEqual(expenses.map((expense) => expense.groupId), ['ungrouped', 'ungrouped']);
});

test('reorders groups before or after a target without changing group data', () => {
  const groups = [
    { id: 'trip', name: 'Trip expenses' },
    { id: 'shared', name: 'Shared expenses' },
    { id: 'weekend', name: 'Weekend' },
  ];

  const moved = moveGroupToPosition(groups, 'weekend', 'trip', 'before');

  assert.deepEqual(moved.map((group) => group.id), ['weekend', 'trip', 'shared']);
  assert.deepEqual(moveGroupToPosition(moved, 'weekend', 'shared', 'after').map((group) => group.id), [
    'trip',
    'shared',
    'weekend',
  ]);
  assert.equal(moved[0].name, 'Weekend');
  assert.deepEqual(groups.map((group) => group.id), ['trip', 'shared', 'weekend']);
});

test('reorders ledger tabs before or after another tab', () => {
  const tabs = [{ id: 'one' }, { id: 'two' }, { id: 'three' }];

  assert.deepEqual(moveItemToPosition(tabs, 'three', 'one', 'before').map((tab) => tab.id), [
    'three',
    'one',
    'two',
  ]);
  assert.deepEqual(moveItemToPosition(tabs, 'one', 'three', 'after').map((tab) => tab.id), [
    'two',
    'three',
    'one',
  ]);
  assert.strictEqual(moveItemToPosition(tabs, 'one', 'missing'), tabs);
});

test('inserts a person before the selected column or at the end', () => {
  const people = [{ id: 'avery' }, { id: 'quinn' }];
  const inserted = insertPersonAtPosition(people, { id: 'jordan' }, 'quinn');
  const appended = insertPersonAtPosition(inserted, { id: 'casey' });

  assert.deepEqual(inserted.map((person) => person.id), ['avery', 'jordan', 'quinn']);
  assert.deepEqual(appended.map((person) => person.id), ['avery', 'jordan', 'quinn', 'casey']);
});

test('moves a person before or after the target column', () => {
  const people = [{ id: 'avery' }, { id: 'jordan' }, { id: 'quinn' }];

  assert.deepEqual(movePersonToPosition(people, 'avery', 'jordan', 'after').map((person) => person.id), [
    'jordan',
    'avery',
    'quinn',
  ]);
  assert.deepEqual(movePersonToPosition(people, 'quinn', 'avery', 'before').map((person) => person.id), [
    'quinn',
    'avery',
    'jordan',
  ]);
  assert.deepEqual(people.map((person) => person.id), ['avery', 'jordan', 'quinn']);
});

test('removing the default group deletes its expenses and selects another default', () => {
  const groups = [
    { id: 'ungrouped', name: 'Ungrouped' },
    { id: 'trip', name: 'Trip' },
    { id: 'shared', name: 'Shared' },
  ];
  const expenses = [
    { id: 'misc', groupId: 'ungrouped' },
    { id: 'cabin', groupId: 'trip' },
    { id: 'cafe', groupId: 'shared' },
  ];

  const result = removeExpenseGroup(groups, expenses, 'ungrouped', 'ungrouped');

  assert.deepEqual(result.groups, [{ id: 'trip', name: 'Trip' }, { id: 'shared', name: 'Shared' }]);
  assert.deepEqual(result.expenses, [expenses[1], expenses[2]]);
  assert.equal(result.defaultGroupId, 'trip');
});

test('moves removed-group items to the end of the chosen group in original order', () => {
  const groups = [
    { id: 'trip', name: 'Trip' },
    { id: 'shared', name: 'Shared' },
    { id: 'other', name: 'Other' },
  ];
  const expenses = [
    { id: 'trip-1', groupId: 'trip' },
    { id: 'shared-1', groupId: 'shared' },
    { id: 'other-1', groupId: 'other' },
    { id: 'trip-2', groupId: 'trip' },
    { id: 'shared-2', groupId: 'shared' },
  ];

  const result = removeExpenseGroup(groups, expenses, 'trip', 'trip', 'shared');

  assert.deepEqual(result.groups.map((group) => group.id), ['shared', 'other']);
  assert.deepEqual(result.expenses.map((expense) => [expense.id, expense.groupId]), [
    ['shared-1', 'shared'],
    ['other-1', 'other'],
    ['shared-2', 'shared'],
    ['trip-1', 'shared'],
    ['trip-2', 'shared'],
  ]);
  assert.equal(result.defaultGroupId, 'shared');
});

test('converts money to integer cents', () => {
  assert.equal(toCents(12.34), 1234);
});

test('calculates signed group discounts from the charge and discount factor', () => {
  assert.equal(calculateDiscountCents(100, 0.89), -1100);
  assert.equal(calculateDiscountCents(-100, 0.89), 1100);
  assert.equal(calculateDiscountCents(100, 0.8912), -1088);
  assert.equal(calculateDiscountCents(86.5, 0.89), -952);
  assert.equal(calculateDiscountCents(86.5, 0.85), -1298);
  assert.equal(calculateDiscountCents(100, 1), 0);
});

test('calculates service charges at cent precision and supports per-item opt-out', () => {
  assert.equal(calculateServiceChargeCents(100, 15), 1500);
  assert.equal(calculateServiceChargeCents(100, 12.5), 1250);
  assert.equal(calculateServiceChargeCents(100, 6.75), 675);
  assert.equal(calculateServiceChargeCents(100, 15, false), 0);
  assert.equal(calculateServiceChargeCents(-100, 15), -1500);
});

test('applies the discount factor to the amount after service charge', () => {
  const totalCents = toCents(100) + calculateServiceChargeCents(100, 15);
  const discountCents = calculateDiscountCents(totalCents / 100, 0.89);

  assert.equal(discountCents, -1265);
  assert.equal(totalCents + discountCents, 10235);
});

test('validates non-negative service charge percentages with at most 2 decimals', () => {
  assert.equal(isValidServiceChargePercent('15'), true);
  assert.equal(isValidServiceChargePercent('12.5'), true);
  assert.equal(isValidServiceChargePercent('6.75'), true);
  assert.equal(isValidServiceChargePercent('1000.12'), true);
  assert.equal(isValidServiceChargePercent('6.755'), false);
  assert.equal(isValidServiceChargePercent('-1'), false);
  assert.equal(isValidServiceChargePercent(''), false);
});

test('infers legacy group discount factors while preserving old group totals', () => {
  assert.equal(inferDiscountFactor([
    { amount: 100, discount: 15 },
    { amount: 200, discount: 30 },
  ]), 0.85);
  assert.equal(inferDiscountFactor([{ amount: 86.5, discount: 12.98 }]), 0.8499);
  assert.equal(inferDiscountFactor([{ amount: 100, discount: 12.34 }]), 0.8766);
  assert.equal(inferDiscountFactor([{ amount: 0, discount: 0 }], 0.9), 0.9);
});

test('allocates weighted fractional shares and excludes unchecked people', () => {
  const people = [{ id: 'avery' }, { id: 'jordan' }, { id: 'quinn' }];
  const shares = allocateShares(100, people, { avery: 2, jordan: 1, quinn: 0 });

  assert.ok(Math.abs(shares.avery - (200 / 3)) < 1e-10);
  assert.ok(Math.abs(shares.jordan - (100 / 3)) < 1e-10);
  assert.equal(shares.quinn, undefined);
  assert.ok(Math.abs(Object.values(shares).reduce((sum, share) => sum + share, 0) - 100) < 1e-10);
});

test('allocates hundredth-precision split ratios and excludes zero ratios', () => {
  const people = [{ id: 'avery' }, { id: 'jordan' }, { id: 'quinn' }];
  const shares = allocateShares(1000, people, { avery: 1, jordan: 0.13, quinn: 0 });

  assert.ok(Math.abs(shares.avery - (1000 / 1.13)) < 1e-10);
  assert.ok(Math.abs(shares.jordan - (130 / 1.13)) < 1e-10);
  assert.equal(shares.quinn, undefined);
});

test('allocates equal shares without assigning remainder cents', () => {
  const people = [{ id: 'avery' }, { id: 'jordan' }, { id: 'quinn' }];
  const shares = allocateShares(100, people, { avery: 1, jordan: 1, quinn: 1 });

  assert.ok(Object.values(shares).every((share) => Math.abs(share - (100 / 3)) < 1e-10));
  assert.ok(Math.abs(Object.values(shares).reduce((sum, share) => sum + share, 0) - 100) < 1e-10);
});

test('allocates negative expense shares evenly', () => {
  const people = [{ id: 'avery' }, { id: 'jordan' }, { id: 'quinn' }];

  const shares = allocateShares(-100, people, { avery: 1, jordan: 1, quinn: 1 });

  assert.ok(Object.values(shares).every((share) => Math.abs(share - (-100 / 3)) < 1e-10));
  assert.ok(Math.abs(Object.values(shares).reduce((sum, share) => sum + share, 0) + 100) < 1e-10);
});

test('suggests transfers from debtors to creditors to clear balances', () => {
  const transfers = calculateSettlementTransfers([
    { id: 'avery', balance: -500 },
    { id: 'jordan', balance: -300 },
    { id: 'quinn', balance: 800 },
  ]);

  assert.deepEqual(transfers, [
    { fromId: 'avery', toId: 'quinn', amountCents: 500 },
    { fromId: 'jordan', toId: 'quinn', amountCents: 300 },
  ]);
});

test('matches largest debts against largest credits and ignores settled people', () => {
  const transfers = calculateSettlementTransfers([
    { id: 'avery', balance: -500 },
    { id: 'jordan', balance: -300 },
    { id: 'quinn', balance: 450 },
    { id: 'riley', balance: 350 },
    { id: 'sam', balance: 0 },
  ]);

  assert.deepEqual(transfers, [
    { fromId: 'avery', toId: 'quinn', amountCents: 450 },
    { fromId: 'avery', toId: 'riley', amountCents: 50 },
    { fromId: 'jordan', toId: 'riley', amountCents: 300 },
  ]);
});

test('returns no transfers when everyone is settled', () => {
  assert.deepEqual(calculateSettlementTransfers([
    { id: 'avery', balance: 0 },
    { id: 'jordan', balance: 0 },
  ]), []);
  assert.deepEqual(calculateSettlementTransfers([]), []);
});

test('reconciles fractional-cent rounding so creditors receive their rounded balance', () => {
  const transfers = calculateSettlementTransfers([
    { id: 'avery', balance: -140921.6667 },
    { id: 'jordan', balance: -29166.6667 },
    { id: 'quinn', balance: 170088.3333 },
  ]);

  assert.deepEqual(transfers, [
    { fromId: 'avery', toId: 'quinn', amountCents: 140921 },
    { fromId: 'jordan', toId: 'quinn', amountCents: 29167 },
  ]);
  assert.equal(
    transfers.reduce((sum, transfer) => sum + transfer.amountCents, 0),
    170088,
  );
});

test('hub-and-spoke routes debtor payments through a creditor collector', () => {
  const transfers = calculateSettlementTransfers([
    { id: 'avery', balance: -500 },
    { id: 'jordan', balance: -300 },
    { id: 'quinn', balance: 800 },
  ], { strategy: 'hub', collectorId: 'quinn' });

  assert.deepEqual(transfers, [
    { fromId: 'avery', toId: 'quinn', amountCents: 500 },
    { fromId: 'jordan', toId: 'quinn', amountCents: 300 },
  ]);
});

test('hub-and-spoke supports a debtor collector who forwards payments', () => {
  const transfers = calculateSettlementTransfers([
    { id: 'avery', balance: -500 },
    { id: 'jordan', balance: -300 },
    { id: 'quinn', balance: 800 },
  ], { strategy: 'hub', collectorId: 'avery' });

  assert.deepEqual(transfers, [
    { fromId: 'jordan', toId: 'avery', amountCents: 300 },
    { fromId: 'avery', toId: 'quinn', amountCents: 800 },
  ]);
});

test('hub-and-spoke supports a settled collector and multiple creditors', () => {
  const transfers = calculateSettlementTransfers([
    { id: 'avery', balance: -500 },
    { id: 'jordan', balance: -300 },
    { id: 'quinn', balance: 450 },
    { id: 'riley', balance: 350 },
    { id: 'sam', balance: 0 },
  ], { strategy: 'hub', collectorId: 'sam' });

  assert.deepEqual(transfers, [
    { fromId: 'avery', toId: 'sam', amountCents: 500 },
    { fromId: 'jordan', toId: 'sam', amountCents: 300 },
    { fromId: 'sam', toId: 'quinn', amountCents: 450 },
    { fromId: 'sam', toId: 'riley', amountCents: 350 },
  ]);
});

test('hub-and-spoke falls back to greedy when the collector is missing', () => {
  const transfers = calculateSettlementTransfers([
    { id: 'avery', balance: -500 },
    { id: 'jordan', balance: -300 },
    { id: 'quinn', balance: 450 },
    { id: 'riley', balance: 350 },
  ], { strategy: 'hub', collectorId: 'missing' });

  assert.deepEqual(transfers, [
    { fromId: 'avery', toId: 'quinn', amountCents: 450 },
    { fromId: 'avery', toId: 'riley', amountCents: 50 },
    { fromId: 'jordan', toId: 'riley', amountCents: 300 },
  ]);
});
