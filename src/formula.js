function tokenValue(value) {
  return value === null || value === undefined ? '' : String(value);
}

export function formulaTerm(label, value, cellIds = [], options = {}) {
  const normalizedCellIds = (Array.isArray(cellIds) ? cellIds : [cellIds]).filter(Boolean);
  return {
    type: 'term',
    label,
    value: tokenValue(value),
    cellIds: normalizedCellIds,
    ...options,
  };
}

export function formulaOperator(text) {
  return { type: 'operator', text: tokenValue(text) };
}

export function formulaResult(label, value) {
  return { type: 'result', label, value: tokenValue(value) };
}

export function createFormulaTrace({
  id,
  title,
  resultLabel = '',
  resultValue = '',
  expression = [],
  details = [],
  note = '',
  sourceIds = [],
}) {
  const collectedSourceIds = new Set(sourceIds);
  for (const token of expression) {
    if (token?.type !== 'term' || !Array.isArray(token.cellIds)) continue;
    for (const cellId of token.cellIds) {
      if (cellId) collectedSourceIds.add(cellId);
    }
  }
  return {
    id,
    title,
    resultLabel,
    resultValue: tokenValue(resultValue),
    expression,
    details,
    note,
    sourceIds: [...collectedSourceIds],
  };
}

export function buildSumTrace({
  id,
  title,
  resultLabel,
  resultValue,
  terms = [],
  detailsHeading = 'Contributing items',
  emptyText = 'No items contribute to this total.',
  totalLabel = resultLabel,
  maxExpressionTerms = 4,
  note = '',
}) {
  const visibleTerms = terms.length > maxExpressionTerms
    ? terms.slice(0, maxExpressionTerms)
    : terms;
  const hiddenCount = terms.length - visibleTerms.length;
  const expression = [];
  if (!visibleTerms.length) {
    expression.push(formulaTerm('No items', ''));
  } else {
    visibleTerms.forEach((term, index) => {
      if (index > 0) expression.push(formulaOperator('+'));
      expression.push(term);
    });
    if (hiddenCount > 0) {
      expression.push(formulaOperator('+'));
      expression.push(formulaTerm(`${hiddenCount} more`, ''));
    }
  }
  expression.push(formulaOperator('='));
  expression.push(formulaResult(resultLabel, resultValue));

  const allSourceIds = terms.flatMap((term) => term.cellIds || []);
  const rows = terms.map((term) => ({
    label: term.detailLabel || term.label,
    meta: term.detailMeta || '',
    value: term.value,
    color: term.dotColor || '',
  }));

  return createFormulaTrace({
    id,
    title,
    resultLabel,
    resultValue,
    expression,
    sourceIds: allSourceIds,
    note,
    details: [{
      heading: detailsHeading,
      emptyText,
      rows,
      totalLabel,
      totalValue: resultValue,
    }],
  });
}
