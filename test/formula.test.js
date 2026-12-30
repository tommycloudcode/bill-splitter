import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSumTrace,
  createFormulaTrace,
  formulaOperator,
  formulaResult,
  formulaTerm,
} from '../src/formula.js';

test('collects source cell ids from formula terms and explicit source ids', () => {
  const trace = createFormulaTrace({
    id: 'total:1',
    title: 'Item · Total',
    resultLabel: 'Total',
    resultValue: '11.00',
    sourceIds: ['extra:1'],
    expression: [
      formulaTerm('Charge', '10.00', ['charge:1', 'charge:1']),
      formulaOperator('+'),
      formulaTerm('Service', '1.00', ['serviceCharge:1']),
      formulaOperator('='),
      formulaResult('Total', '11.00'),
    ],
  });
  assert.deepEqual(trace.sourceIds, ['extra:1', 'charge:1', 'serviceCharge:1']);
  assert.deepEqual(trace.expression.map((token) => token.text || token.type), [
    'term',
    '+',
    'term',
    '=',
    'result',
  ]);
});

test('sum traces keep all source cells while shortening long expressions', () => {
  const terms = ['a', 'b', 'c', 'd', 'e'].map((name) => formulaTerm(
    `Item ${name}`,
    '1.00',
    [`cell:${name}`],
    { detailLabel: `Item ${name}`, detailMeta: 'Group A' },
  ));
  const trace = buildSumTrace({
    id: 'sum:1',
    title: 'Group total',
    resultLabel: 'Total',
    resultValue: '5.00',
    terms,
    detailsHeading: 'Items',
  });

  assert.deepEqual(trace.sourceIds, ['cell:a', 'cell:b', 'cell:c', 'cell:d', 'cell:e']);
  assert.equal(trace.expression.length, 4 + 3 + 1 + 1 + 1 + 1);
  const operators = trace.expression
    .filter((token) => token.type === 'operator')
    .map((token) => token.text);
  assert.equal(operators.filter((text) => text === '+').length, 4);
  assert.equal(operators.at(-1), '=');
  assert.ok(trace.expression.some((token) => token.type === 'term' && token.label === '1 more'));
  assert.equal(trace.details[0].rows.length, 5);
  assert.equal(trace.details[0].totalValue, '5.00');
  assert.equal(trace.details[0].rows[0].meta, 'Group A');
});

test('sum traces render an empty total cleanly', () => {
  const trace = buildSumTrace({
    id: 'paid:1',
    title: 'Paid',
    resultLabel: 'Paid',
    resultValue: '0.00',
    terms: [],
    emptyText: 'No paid items.',
  });
  assert.deepEqual(trace.sourceIds, []);
  assert.equal(trace.expression[0].label, 'No items');
  assert.equal(trace.expression.at(-1).value, '0.00');
  assert.equal(trace.details[0].rows.length, 0);
});
