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

export function moveExpenseToPosition(expenses, expenseId, targetId, position = 'before') {
  if (expenseId === targetId) return expenses;
  const sourceIndex = expenses.findIndex((expense) => expense.id === expenseId);
  const target = expenses.find((expense) => expense.id === targetId);
  if (sourceIndex < 0 || !target) return expenses;

  const groupId = target.groupId ?? null;
  const next = [...expenses];
  const [moved] = next.splice(sourceIndex, 1);
  const movedExpense = moved.groupId === groupId ? moved : { ...moved, groupId };
  const targetIndex = next.findIndex((expense) => expense.id === targetId);
  next.splice(targetIndex + (position === 'after' ? 1 : 0), 0, movedExpense);

  if (next.every((expense, index) => expense.id === expenses[index].id
    && (expense.id !== expenseId || expense.groupId === expenses[index].groupId))) {
    return expenses;
  }
  return next;
}

export function moveExpenseToGroup(expenses, expenseId, groupId) {
  const sourceIndex = expenses.findIndex((expense) => expense.id === expenseId);
  if (sourceIndex < 0) return expenses;

  const next = [...expenses];
  const [moved] = next.splice(sourceIndex, 1);
  const movedExpense = moved.groupId === groupId ? moved : { ...moved, groupId };
  let insertIndex = -1;
  next.forEach((expense, index) => {
    if ((expense.groupId ?? null) === groupId) insertIndex = index + 1;
  });
  if (insertIndex < 0) insertIndex = next.length;
  next.splice(insertIndex, 0, movedExpense);

  if (next.every((expense, index) => expense.id === expenses[index].id
    && (expense.id !== expenseId || expense.groupId === expenses[index].groupId))) {
    return expenses;
  }
  return next;
}

export function createExpenseGroup(expenses, firstId, secondId, groupId) {
  if (firstId === secondId) return expenses;
  if (!expenses.some((expense) => expense.id === firstId)
    || !expenses.some((expense) => expense.id === secondId)) return expenses;

  return expenses.map((expense) => expense.id === firstId || expense.id === secondId
    ? { ...expense, groupId }
    : expense);
}
