import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateShares,
  calculateDiscountCents,
  calculateServiceChargeCents,
  calculateSettlementTransfers,
  toCents,
} from '../src/ledger.js';
import {
  buildLedgerTextSummary,
  formatDiscountCell,
  settlementStrategyLabel,
} from '../src/exportLedger.js';

const formatMoney = (cents) => {
  const formatted = `¥${(Math.abs(cents) / 100).toFixed(2)}`;
  return cents < 0 ? `(${formatted})` : formatted;
};
const formatCharge = (amount) => `$${Math.abs(Number(amount) || 0).toFixed(2)}`;
const formatDate = () => 'Saturday, June 20, 2026';

function buildLedgerFixture() {
  const ledger = {
    title: 'Weekend',
    date: '2026-06-20',
    currency: 'CNY',
    people: [
      { id: 'avery', name: 'Avery' },
      { id: 'ben', name: 'Ben' },
    ],
    groups: [
      { id: 'trip', name: 'Trip', discountFactor: 0.9, serviceChargePercent: 10 },
    ],
    defaultGroupId: 'trip',
    expenses: [
      {
        id: 'cabin',
        groupId: 'trip',
        name: 'Cabin',
        amount: 100,
        amountExpression: '80 + 20 * 1',
        payer: 'avery',
        ratios: { avery: 1, ben: 1 },
        serviceChargeApplied: true,
      },
    ],
    serviceChargeEnabled: true,
    discountEnabled: true,
    settlementStrategy: 'greedy',
    hubCollectorId: null,
  };

  const rows = ledger.expenses.map((expense) => {
    const group = ledger.groups.find((item) => item.id === expense.groupId);
    const serviceChargeCents = calculateServiceChargeCents(
      expense.amount,
      group.serviceChargePercent,
      expense.serviceChargeApplied,
    );
    const totalCents = toCents(expense.amount) + serviceChargeCents;
    const discountCents = calculateDiscountCents(totalCents / 100, group.discountFactor);
    const discountedCents = totalCents + discountCents;
    return {
      ...expense,
      serviceChargeCents,
      totalCents,
      discountCents,
      discountedCents,
      shares: allocateShares(discountedCents, ledger.people, expense.ratios),
    };
  });

  const people = Object.fromEntries(ledger.people.map((person) => [
    person.id,
    { paid: 0, share: 0, balance: 0 },
  ]));
  for (const row of rows) {
    people[row.payer].paid += row.discountedCents;
    for (const person of ledger.people) {
      people[person.id].share += row.shares[person.id] || 0;
    }
  }
  for (const person of ledger.people) {
    people[person.id].balance = people[person.id].paid - people[person.id].share;
  }
  const settlements = calculateSettlementTransfers(ledger.people.map((person) => ({
    id: person.id,
    balance: people[person.id].balance,
  })));
  const totals = {
    people,
    settlements,
    charge: rows.reduce((sum, row) => sum + toCents(row.amount), 0),
    serviceCharge: rows.reduce((sum, row) => sum + row.serviceChargeCents, 0),
    total: rows.reduce((sum, row) => sum + row.totalCents, 0),
    discount: rows.reduce((sum, row) => sum + row.discountCents, 0),
    discounted: rows.reduce((sum, row) => sum + row.discountedCents, 0),
  };
  return { ledger, rows, totals };
}

test('formats the expense discount cell with parentheses when negative', () => {
  assert.equal(formatDiscountCell(0), '—');
  assert.equal(formatDiscountCell(-1100), '(11.00)');
  assert.equal(formatDiscountCell(250), '2.50');
});

test('labels the settlement strategy including the hub collector', () => {
  const ledger = {
    people: [{ id: 'avery', name: 'Avery' }, { id: 'ben', name: 'Ben' }],
    settlementStrategy: 'greedy',
    hubCollectorId: null,
  };
  assert.equal(settlementStrategyLabel(ledger), 'Greedy');
  assert.equal(
    settlementStrategyLabel({ ...ledger, settlementStrategy: 'hub', hubCollectorId: 'ben' }),
    'Hub: Ben',
  );
});

test('builds a readable plain-text summary of the active ledger', () => {
  const { ledger, rows, totals } = buildLedgerFixture();
  const summary = buildLedgerTextSummary({
    ledger,
    rows,
    totals,
    formatMoney,
    formatCharge,
    formatDate,
  });

  assert.equal(summary, [
    'Weekend',
    'Saturday, June 20, 2026 · Currency: CNY',
    '',
    'Trip — 1 item · service charge 10% · discount factor 0.9 · total ¥99.00',
    '  - Cabin — charge $100.00 (formula: 80 + 20 * 1); service charge $10.00; total ¥110.00; discount (11.00); discounted ¥99.00; paid by Avery',
    '    split: Avery 1 = ¥49.50; Ben 1 = ¥49.50',
    '  Subtotal — charge ¥100.00; service charge ¥10.00; total ¥110.00; discount (¥11.00); discounted ¥99.00',
    '    shares: Avery ¥49.50; Ben ¥49.50',
    '',
    'Grand Total — charge ¥100.00; service charge ¥10.00; total ¥110.00; discount (¥11.00); discounted ¥99.00',
    'Paid — Avery ¥99.00; Ben ¥0.00',
    'Net balance — Avery gets back ¥49.50; Ben owes ¥49.50',
    'Settle up (Greedy) — Ben → Avery ¥49.50',
    '',
    'Note — settlement suggestions are estimates; verify amounts before sending money.',
    '',
  ].join('\n'));
});

test('text summary handles settled ledgers and optional columns', () => {
  const ledger = {
    title: 'Solo',
    date: '2026-06-21',
    currency: 'USD',
    people: [{ id: 'avery', name: 'Avery' }],
    groups: [{ id: 'g', name: 'Everything', discountFactor: 1, serviceChargePercent: 0 }],
    defaultGroupId: 'g',
    expenses: [],
    serviceChargeEnabled: false,
    discountEnabled: false,
    settlementStrategy: 'hub',
    hubCollectorId: 'avery',
  };
  const totals = {
    people: { avery: { paid: 0, share: 0, balance: 0 } },
    settlements: [],
    charge: 0,
    serviceCharge: 0,
    total: 0,
    discount: 0,
    discounted: 0,
  };
  const summary = buildLedgerTextSummary({
    ledger,
    rows: [],
    totals,
    formatMoney,
    formatCharge,
    formatDate: () => 'Sunday, June 21, 2026',
  });

  assert.match(summary, /^Solo\nSunday, June 21, 2026 · Currency: USD/);
  assert.match(summary, /Everything — 0 items · total ¥0\.00/);
  assert.match(summary, /Grand Total — charge ¥0\.00/);
  assert.match(summary, /Net balance — Avery settled/);
  assert.match(summary, /Settle up \(Hub: Avery\) — all settled/);
  assert.match(summary, /Note — settlement suggestions are estimates; verify amounts before sending money\./);
  assert.doesNotMatch(summary, /service charge|discount/i);
});
