export function toCents(amount) {
  return Math.round((Number(amount) || 0) * 100);
}

export function calculateDiscountCents(amount, discountFactor) {
  const discount = amount * (discountFactor - 1);
  const absoluteCents = Math.abs(discount) * 100;
  return Math.sign(discount) * Math.round(absoluteCents + Number.EPSILON * absoluteCents);
}

export function calculateServiceChargeCents(amount, percentage, enabled = true) {
  if (!enabled || percentage === 0) return 0;
  const serviceChargeCents = toCents(amount) * percentage / 100;
  const absoluteCents = Math.abs(serviceChargeCents);
  return Math.sign(serviceChargeCents)
    * Math.round(absoluteCents + Number.EPSILON * absoluteCents);
}

export function isValidServiceChargePercent(value) {
  return /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(String(value))
    && Number.isFinite(Number(value));
}

export function inferDiscountFactor(expenses, fallbackFactor = 1) {
  const chargeCents = expenses.reduce(
    (sum, expense) => sum + Math.max(0, toCents(expense.amount)),
    0,
  );
  if (!chargeCents) return fallbackFactor;

  const discountCents = expenses.reduce(
    (sum, expense) => sum + Math.max(0, toCents(expense.discount)),
    0,
  );
  const factor = Math.min(1, Math.max(0, 1 - discountCents / chargeCents));
  return Math.round(factor * 10000) / 10000;
}

export function allocateShares(totalCents, people, ratios) {
  const selected = people
    .map((person) => ({ id: person.id, weight: Number(ratios[person.id]) || 0 }))
    .filter((entry) => entry.weight > 0);

  if (!selected.length) return {};
  const weightTotal = selected.reduce((sum, entry) => sum + entry.weight, 0);
  return Object.fromEntries(selected.map((entry) => [
    entry.id,
    (totalCents * entry.weight) / weightTotal,
  ]));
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

export function insertExpenseAtGroupPosition(expenses, expense, beforeExpenseId = null) {
  const targetIndex = beforeExpenseId
    ? expenses.findIndex((item) => item.id === beforeExpenseId && item.groupId === expense.groupId)
    : -1;
  const lastGroupIndex = expenses.reduce(
    (lastIndex, item, index) => item.groupId === expense.groupId ? index : lastIndex,
    -1,
  );
  let insertionIndex = expenses.length;
  if (targetIndex >= 0) insertionIndex = targetIndex;
  else if (lastGroupIndex >= 0) insertionIndex = lastGroupIndex + 1;
  return [...expenses.slice(0, insertionIndex), expense, ...expenses.slice(insertionIndex)];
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

export function insertPersonAtPosition(people, person, beforePersonId = null) {
  const targetIndex = beforePersonId
    ? people.findIndex((item) => item.id === beforePersonId)
    : -1;
  const insertionIndex = targetIndex >= 0 ? targetIndex : people.length;
  return [...people.slice(0, insertionIndex), person, ...people.slice(insertionIndex)];
}

export function movePersonToPosition(people, personId, targetId, position = 'before') {
  if (personId === targetId) return people;
  const sourceIndex = people.findIndex((person) => person.id === personId);
  if (sourceIndex < 0 || !people.some((person) => person.id === targetId)) return people;

  const next = [...people];
  const [moved] = next.splice(sourceIndex, 1);
  const targetIndex = next.findIndex((person) => person.id === targetId);
  next.splice(targetIndex + (position === 'after' ? 1 : 0), 0, moved);
  return next.every((person, index) => person.id === people[index].id) ? people : next;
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
