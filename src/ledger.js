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

function normalizeSettlementBalances(balances) {
  const entries = balances
    .map(({ id, balance }) => ({ id, cents: Math.round(Number(balance) || 0) }))
    .filter((entry) => entry.cents !== 0);
  if (!entries.length) return [];

  // Individual balance rounding can leave a small discrepancy because split
  // shares are proportional. Absorb it in the largest debtor (or creditor when
  // nobody owes) so every creditor receives the amount shown as owed to them.
  const residual = entries.reduce((sum, entry) => sum + entry.cents, 0);
  if (residual !== 0) {
    const debtors = entries.filter((entry) => entry.cents < 0);
    const target = debtors.length
      ? debtors.reduce((most, entry) => (entry.cents < most.cents ? entry : most))
      : entries.reduce((largest, entry) => (
        Math.abs(entry.cents) > Math.abs(largest.cents) ? entry : largest
      ));
    target.cents -= residual;
  }
  return entries.filter((entry) => entry.cents !== 0);
}

function compareSettlementEntries(left, right) {
  return Math.abs(right.cents) - Math.abs(left.cents)
    || String(left.id).localeCompare(String(right.id));
}

function calculateGreedyTransfers(entries) {
  const creditors = entries
    .filter((entry) => entry.cents > 0)
    .map((entry) => ({ id: entry.id, cents: entry.cents }))
    .sort(compareSettlementEntries);
  const debtors = entries
    .filter((entry) => entry.cents < 0)
    .map((entry) => ({ id: entry.id, cents: -entry.cents }))
    .sort(compareSettlementEntries);

  const transfers = [];
  let creditorIndex = 0;
  let debtorIndex = 0;
  while (creditorIndex < creditors.length && debtorIndex < debtors.length) {
    const creditor = creditors[creditorIndex];
    const debtor = debtors[debtorIndex];
    const amountCents = Math.min(creditor.cents, debtor.cents);
    if (amountCents > 0) {
      transfers.push({
        fromId: debtor.id,
        toId: creditor.id,
        amountCents,
      });
    }
    creditor.cents -= amountCents;
    debtor.cents -= amountCents;
    if (creditor.cents === 0) creditorIndex += 1;
    if (debtor.cents === 0) debtorIndex += 1;
  }
  return transfers;
}

function calculateHubTransfers(entries, collectorId) {
  const transfers = [];
  const debtors = entries
    .filter((entry) => entry.cents < 0)
    .sort(compareSettlementEntries);
  for (const debtor of debtors) {
    if (debtor.id === collectorId) continue;
    transfers.push({
      fromId: debtor.id,
      toId: collectorId,
      amountCents: -debtor.cents,
    });
  }
  const creditors = entries
    .filter((entry) => entry.cents > 0)
    .sort(compareSettlementEntries);
  for (const creditor of creditors) {
    if (creditor.id === collectorId) continue;
    transfers.push({
      fromId: collectorId,
      toId: creditor.id,
      amountCents: creditor.cents,
    });
  }
  return transfers;
}

export function calculateSettlementTransfers(balances, options = {}) {
  const { strategy = 'greedy', collectorId = null } = options || {};
  const entries = normalizeSettlementBalances(balances);
  if (!entries.length) return [];
  if (
    strategy === 'hub'
    && collectorId
    && balances.some(({ id }) => id === collectorId)
  ) {
    return calculateHubTransfers(entries, collectorId);
  }
  return calculateGreedyTransfers(entries);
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

export function moveItemToPosition(items, itemId, targetId, position = 'before') {
  if (itemId === targetId) return items;
  const sourceIndex = items.findIndex((item) => item.id === itemId);
  if (sourceIndex < 0 || !items.some((item) => item.id === targetId)) return items;

  const next = [...items];
  const [moved] = next.splice(sourceIndex, 1);
  const targetIndex = next.findIndex((item) => item.id === targetId);
  next.splice(targetIndex + (position === 'after' ? 1 : 0), 0, moved);
  return next.every((item, index) => item.id === items[index].id) ? items : next;
}

export function moveGroupToPosition(groups, groupId, targetId, position = 'before') {
  return moveItemToPosition(groups, groupId, targetId, position);
}

export function insertPersonAtPosition(people, person, beforePersonId = null) {
  const targetIndex = beforePersonId
    ? people.findIndex((item) => item.id === beforePersonId)
    : -1;
  const insertionIndex = targetIndex >= 0 ? targetIndex : people.length;
  return [...people.slice(0, insertionIndex), person, ...people.slice(insertionIndex)];
}

export function movePersonToPosition(people, personId, targetId, position = 'before') {
  return moveItemToPosition(people, personId, targetId, position);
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
