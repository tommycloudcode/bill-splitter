import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateChargeFormula,
  isPlainChargeNumber,
  sanitizeChargeFormulaInput,
} from '../src/chargeFormula.js';

test('evaluates charge formulas with precedence, parentheses, decimals, and unary signs', () => {
  assert.deepEqual(evaluateChargeFormula('10 + 2 * 3'), { ok: true, value: 16 });
  assert.deepEqual(evaluateChargeFormula('(10 + 2) * 3'), { ok: true, value: 36 });
  assert.deepEqual(evaluateChargeFormula('100 / 4 + 2.5'), { ok: true, value: 27.5 });
  assert.deepEqual(evaluateChargeFormula('-(8 - 3) * -2'), { ok: true, value: 10 });
  assert.deepEqual(evaluateChargeFormula('.5 * 4'), { ok: true, value: 2 });
  assert.deepEqual(evaluateChargeFormula('1280 + 120 / 3'), { ok: true, value: 1320 });
});

test('rejects invalid charge formulas safely', () => {
  const cases = [
    ['', 'Enter a charge or formula.'],
    ['   ', 'Enter a charge or formula.'],
    ['10 +', 'Finish the formula with a number.'],
    ['10 / 0', 'Cannot divide by zero.'],
    ['(10 + 2', 'Close each opening parenthesis.'],
    ['10 + 2)', 'Check the parentheses in the formula.'],
    ['2(3 + 4)', 'Add an operator between numbers or parentheses.'],
    ['1 2', 'Add an operator between numbers or parentheses.'],
    ['10 % 3', 'Use only numbers, + - * / and parentheses.'],
    ['abc', 'Use only numbers, + - * / and parentheses.'],
  ];
  for (const [expression, error] of cases) {
    const result = evaluateChargeFormula(expression);
    assert.equal(result.ok, false, expression);
    assert.equal(result.error, error, expression);
  }
});

test('sanitizes charge formula input and detects plain numbers', () => {
  assert.equal(sanitizeChargeFormulaInput('12 + (3 * 4)abc%'), '12 + (3 * 4)');
  assert.equal(sanitizeChargeFormulaInput('1.5 / (2 - .5)'), '1.5 / (2 - .5)');
  assert.equal(isPlainChargeNumber('1280'), true);
  assert.equal(isPlainChargeNumber(' -12.50 '), true);
  assert.equal(isPlainChargeNumber('.5'), true);
  assert.equal(isPlainChargeNumber('1 + 2'), false);
  assert.equal(isPlainChargeNumber('(5)'), false);
  assert.equal(isPlainChargeNumber(''), false);
});
