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

export function moveGroupToPosition(groups, groupId, targetId, position = 'before') {
  if (groupId === targetId) return groups;
  const sourceIndex = groups.findIndex((group) => group.id === groupId);
  if (sourceIndex < 0 || !groups.some((group) => group.id === targetId)) return groups;

  const next = [...groups];
  const [moved] = next.splice(sourceIndex, 1);
  const targetIndex = next.findIndex((group) => group.id === targetId);
  next.splice(targetIndex + (position === 'after' ? 1 : 0), 0, moved);
  return next.every((group, index) => group.id === groups[index].id) ? groups : next;
}

export function removeExpenseGroup(groups, expenses, groupId, defaultGroupId, targetGroupId = null) {
  if (!groups.some((group) => group.id === groupId)) {
    return { groups, expenses, defaultGroupId };
  }
  const remainingGroups = groups.filter((group) => group.id !== groupId);
  if (targetGroupId && !remainingGroups.some((group) => group.id === targetGroupId)) {
    return { groups, expenses, defaultGroupId };
  }
  let remainingExpenses;
  if (targetGroupId) {
    const movedExpenses = expenses
      .filter((expense) => expense.groupId === groupId)
      .map((expense) => ({ ...expense, groupId: targetGroupId }));
    remainingExpenses = expenses.filter((expense) => expense.groupId !== groupId);
    const targetEnd = remainingExpenses.reduce(
      (lastIndex, expense, index) => expense.groupId === targetGroupId ? index + 1 : lastIndex,
      0,
    );
    remainingExpenses.splice(targetEnd, 0, ...movedExpenses);
  } else {
    remainingExpenses = expenses.filter((expense) => expense.groupId !== groupId);
  }
  return {
    groups: remainingGroups,
    expenses: remainingExpenses,
    defaultGroupId: defaultGroupId === groupId
      ? remainingGroups[0]?.id ?? null
      : defaultGroupId,
  };
}
