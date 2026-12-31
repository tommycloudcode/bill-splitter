const DISALLOWED_CHARACTER = /[^0-9+\-*/().\s]/;
const DISALLOWED_CHARACTERS = /[^0-9+\-*/().\s]/g;
const PLAIN_NUMBER_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

export function sanitizeChargeFormulaInput(value) {
  return String(value ?? '').replace(DISALLOWED_CHARACTERS, '');
}

export function isPlainChargeNumber(value) {
  const trimmed = String(value ?? '').trim();
  return Boolean(trimmed) && PLAIN_NUMBER_PATTERN.test(trimmed);
}

export function evaluateChargeFormula(expression) {
  const input = String(expression ?? '');
  if (!input.trim()) {
    return { ok: false, error: 'Enter a charge or formula.' };
  }
  if (DISALLOWED_CHARACTER.test(input)) {
    return { ok: false, error: 'Use only numbers, + - * / and parentheses.' };
  }

  let position = 0;
  const fail = (message) => {
    throw new Error(message);
  };
  const skipWhitespace = () => {
    while (position < input.length && /\s/.test(input[position])) position += 1;
  };

  function parseNumber() {
    skipWhitespace();
    const match = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(input.slice(position));
    if (!match) fail('Finish the formula with a number.');
    position += match[0].length;
    const value = Number(match[0]);
    if (!Number.isFinite(value)) fail('Charge result is too large.');
    return value;
  }

  function parsePrimary() {
    skipWhitespace();
    if (input[position] === '(') {
      position += 1;
      const value = parseExpression();
      skipWhitespace();
      if (input[position] !== ')') fail('Close each opening parenthesis.');
      position += 1;
      return value;
    }
    if (input[position] === ')') fail('Check the parentheses in the formula.');
    return parseNumber();
  }

  function parseUnary() {
    skipWhitespace();
    const character = input[position];
    if (character === '+' || character === '-') {
      position += 1;
      const value = parseUnary();
      return character === '-' ? -value : value;
    }
    return parsePrimary();
  }

  function parseTerm() {
    let value = parseUnary();
    while (true) {
      skipWhitespace();
      const operator = input[position];
      if (operator !== '*' && operator !== '/') break;
      position += 1;
      const right = parseUnary();
      if (operator === '/') {
        if (right === 0) fail('Cannot divide by zero.');
        value /= right;
      } else {
        value *= right;
      }
      if (!Number.isFinite(value)) fail('Charge result is too large.');
    }
    return value;
  }

  function parseExpression() {
    let value = parseTerm();
    while (true) {
      skipWhitespace();
      const operator = input[position];
      if (operator !== '+' && operator !== '-') break;
      position += 1;
      const right = parseTerm();
      value = operator === '+' ? value + right : value - right;
      if (!Number.isFinite(value)) fail('Charge result is too large.');
    }
    return value;
  }

  try {
    const value = parseExpression();
    skipWhitespace();
    if (position < input.length) {
      const character = input[position];
      if (character === ')') fail('Check the parentheses in the formula.');
      if (/[0-9.(]/.test(character)) fail('Add an operator between numbers or parentheses.');
      fail('Use only numbers, + - * / and parentheses.');
    }
    if (!Number.isFinite(value)) fail('Charge result is too large.');
    return { ok: true, value };
  } catch (error) {
    return { ok: false, error: error.message || 'Enter a valid charge formula.' };
  }
}
