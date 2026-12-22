export function toCents(amount) {
  return Math.round((Number(amount) || 0) * 100);
}

export function allocateCents(totalCents, people, ratios) {
  const selected = people
    .map((person, order) => ({ id: person.id, order, weight: Number(ratios[person.id]) || 0 }))
    .filter((entry) => entry.weight > 0);

  if (!selected.length) return {};
  const weightTotal = selected.reduce((sum, entry) => sum + entry.weight, 0);
  const shares = selected.map((entry) => {
    const exact = (totalCents * entry.weight) / weightTotal;
    return { ...entry, cents: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  let centsLeft = totalCents - shares.reduce((sum, entry) => sum + entry.cents, 0);
  const remainderOrder = [...shares].sort((a, b) => b.remainder - a.remainder || b.order - a.order);
  for (let index = 0; index < centsLeft; index += 1) {
    remainderOrder[index % remainderOrder.length].cents += 1;
  }
  return Object.fromEntries(shares.map((entry) => [entry.id, entry.cents]));
}

export function duplicateExpenseAfter(expenses, expenseId, duplicateId) {
  const sourceIndex = expenses.findIndex((expense) => expense.id === expenseId);
  if (sourceIndex < 0) return expenses;

  const source = expenses[sourceIndex];
  const duplicate = {
    ...source,
    id: duplicateId,
    ratios: { ...(source.ratios || {}) },
  };
  return [
    ...expenses.slice(0, sourceIndex + 1),
    duplicate,
    ...expenses.slice(sourceIndex + 1),
  ];
}
