import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateChargeFormula } from '../src/chargeFormula.js';
import { defaultLedger, initialExpenses, initialPeople } from '../src/exampleLedger.js';

test('example ledger formulas evaluate to their stored amounts', () => {
  for (const expense of initialExpenses) {
    if (!expense.amountExpression) continue;
    const result = evaluateChargeFormula(expense.amountExpression);
    assert.equal(result.ok, true, `${expense.name}: ${result.error || ''}`);
    assert.equal(
      Math.round(result.value * 100) / 100,
      expense.amount,
      expense.name,
    );
  }
});

test('example ledger demonstrates all major ledger features', () => {
  assert.deepEqual(initialPeople.map((person) => person.name), ['Avery', 'Jordan', 'Quinn']);
  assert.equal(defaultLedger.title, 'Pine Lake Weekend');
  assert.equal(defaultLedger.currency, 'CNY');
  assert.equal(defaultLedger.serviceChargeEnabled, true);
  assert.equal(defaultLedger.discountEnabled, true);

  const trip = defaultLedger.groups.find((group) => group.id === 'trip');
  const shared = defaultLedger.groups.find((group) => group.id === 'shared');
  assert.equal(trip.serviceChargePercent, 10);
  assert.equal(trip.discountFactor, 0.85);
  assert.equal(shared.serviceChargePercent, 0);
  assert.equal(shared.discountFactor, 1);

  const formulas = initialExpenses
    .map((expense) => expense.amountExpression)
    .filter(Boolean);
  for (const operator of ['+', '-', '*', '/', '(', ')']) {
    assert.ok(formulas.some((formula) => formula.includes(operator)), operator);
  }
  assert.ok(formulas.some((formula) => /\.\d/.test(formula)));
  assert.ok(formulas.some((formula) => formula.startsWith('-(')));
  assert.ok(initialExpenses.some((expense) => !expense.amountExpression && expense.id === 'kayak'));

  assert.ok(initialExpenses.some((expense) => expense.serviceChargeApplied === false));
  assert.ok(initialExpenses.some((expense) => expense.amount < 0));
  assert.ok(initialExpenses.some((expense) => {
    const included = Object.entries(expense.ratios || {})
      .filter(([, ratio]) => Number(ratio) > 0);
    return included.length === 1;
  }));
  assert.ok(initialExpenses.some((expense) => {
    const values = Object.values(expense.ratios || {})
      .map(Number)
      .filter((ratio) => ratio > 0);
    return new Set(values).size > 1;
  }));
  assert.ok(initialExpenses.some((expense) => {
    const included = Object.values(expense.ratios || {});
    return included.length < initialPeople.length;
  }));
  assert.ok(initialExpenses.some((expense) => !(Number(expense.ratios?.[expense.payer]) > 0)));
  assert.equal(new Set(initialExpenses.map((expense) => expense.payer)).size, 3);
});
