export function ledgerPersonName(ledger, personId) {
  return ledger.people.find((person) => person.id === personId)?.name || 'Unknown';
}

export function settlementStrategyLabel(ledger) {
  if (ledger.settlementStrategy !== 'hub') return 'Greedy';
  const collectorId = ledger.people.some((person) => person.id === ledger.hubCollectorId)
    ? ledger.hubCollectorId
    : ledger.people[0]?.id;
  const collectorName = collectorId ? ledgerPersonName(ledger, collectorId) : 'Collector';
  return `Hub: ${collectorName}`;
}

export function formatDiscountCell(cents) {
  if (!cents) return '—';
  return cents < 0
    ? `(${(Math.abs(cents) / 100).toFixed(2)})`
    : (cents / 100).toFixed(2);
}

export function formatSplitRatio(ratio) {
  const value = Number(ratio) || 0;
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

export function formatChargeWithFormula(expense, formatCharge) {
  const charge = formatCharge(expense.amount);
  const expression = typeof expense.amountExpression === 'string'
    ? expense.amountExpression.trim()
    : '';
  return expression ? `${charge} (formula: ${expression})` : charge;
}

function formatNetBalanceLine(signedBalance, formatMoney) {
  const rounded = Math.sign(signedBalance) * Math.round(Math.abs(signedBalance));
  if (rounded > 0) return `gets back ${formatMoney(rounded)}`;
  if (rounded < 0) return `owes ${formatMoney(Math.abs(rounded))}`;
  return 'settled';
}

export function buildLedgerTextSummary({
  ledger,
  rows,
  totals,
  formatMoney,
  formatCharge,
  formatDate,
}) {
  const serviceChargeEnabled = ledger.serviceChargeEnabled !== false;
  const discountEnabled = ledger.discountEnabled !== false;
  const lines = [];
  const title = ledger.title?.trim() || 'Untitled ledger';
  lines.push(title);
  const metadata = [];
  if (formatDate && ledger.date) metadata.push(formatDate(ledger.date));
  if (ledger.currency) metadata.push(`Currency: ${ledger.currency}`);
  if (metadata.length) lines.push(metadata.join(' · '));

  const rowById = new Map(rows.map((row) => [row.id, row]));

  ledger.groups.forEach((group, groupIndex) => {
    const groupExpenses = ledger.expenses.filter((expense) => expense.groupId === group.id);
    const groupRows = rows.filter((row) => row.groupId === group.id);
    const groupTotal = groupRows.reduce((sum, row) => sum + row.discountedCents, 0);
    const groupCharge = groupExpenses.reduce((sum, expense) => (
      sum + Math.round((Number(expense.amount) || 0) * 100)
    ), 0);
    const groupServiceCharge = groupRows.reduce((sum, row) => sum + row.serviceChargeCents, 0);
    const groupSubtotal = groupRows.reduce((sum, row) => sum + row.totalCents, 0);
    const groupDiscount = groupRows.reduce((sum, row) => sum + row.discountCents, 0);

    lines.push('');
    const groupMeta = [`${groupExpenses.length} item${groupExpenses.length === 1 ? '' : 's'}`];
    if (serviceChargeEnabled) groupMeta.push(`service charge ${group.serviceChargePercent ?? 0}%`);
    if (discountEnabled) groupMeta.push(`discount factor ${group.discountFactor ?? 1}`);
    groupMeta.push(`total ${formatMoney(groupTotal)}`);
    lines.push(`${group.name || 'Untitled group'} — ${groupMeta.join(' · ')}`);

    for (const expense of groupExpenses) {
      const row = rowById.get(expense.id);
      const details = [`charge ${formatChargeWithFormula(expense, formatCharge)}`];
      if (serviceChargeEnabled) {
        details.push(`service charge ${row.serviceChargeCents === 0
          ? '—'
          : formatCharge(row.serviceChargeCents / 100)}`);
        details.push(`total ${row.totalCents === 0 ? '—' : formatMoney(row.totalCents)}`);
      }
      if (discountEnabled) {
        details.push(`discount ${formatDiscountCell(row.discountCents)}`);
        details.push(`discounted ${row.discountedCents === 0 ? '—' : formatMoney(row.discountedCents)}`);
      }
      details.push(`paid by ${ledgerPersonName(ledger, expense.payer)}`);
      lines.push(`  - ${expense.name || 'Untitled item'} — ${details.join('; ')}`);

      const splitParts = ledger.people
        .filter((person) => (Number(expense.ratios?.[person.id]) || 0) > 0)
        .map((person) => (
          `${person.name} ${formatSplitRatio(expense.ratios[person.id])} `
          + `= ${formatMoney(row.shares[person.id] || 0)}`
        ));
      if (splitParts.length) lines.push(`    split: ${splitParts.join('; ')}`);
    }

    const subtotalDetails = [`charge ${formatMoney(groupCharge)}`];
    if (serviceChargeEnabled) {
      subtotalDetails.push(`service charge ${groupServiceCharge === 0 ? '—' : formatMoney(groupServiceCharge)}`);
      subtotalDetails.push(`total ${groupSubtotal === 0 ? '—' : formatMoney(groupSubtotal)}`);
    }
    if (discountEnabled) {
      subtotalDetails.push(`discount ${groupDiscount === 0 ? '—' : formatMoney(groupDiscount)}`);
      subtotalDetails.push(`discounted ${groupTotal === 0 ? '—' : formatMoney(groupTotal)}`);
    }
    lines.push(`  Subtotal — ${subtotalDetails.join('; ')}`);
    const shareParts = ledger.people.map((person) => {
      const share = groupRows.reduce((sum, row) => sum + (row.shares[person.id] || 0), 0);
      return `${person.name} ${formatMoney(share)}`;
    });
    lines.push(`    shares: ${shareParts.join('; ')}`);

    if (groupIndex === ledger.groups.length - 1) {
      const grandDetails = [`charge ${formatMoney(totals.charge)}`];
      if (serviceChargeEnabled) {
        grandDetails.push(`service charge ${totals.serviceCharge === 0 ? '—' : formatMoney(totals.serviceCharge)}`);
        grandDetails.push(`total ${totals.total === 0 ? '—' : formatMoney(totals.total)}`);
      }
      if (discountEnabled) {
        grandDetails.push(`discount ${totals.discount === 0 ? '—' : formatMoney(totals.discount)}`);
        grandDetails.push(`discounted ${totals.discounted === 0 ? '—' : formatMoney(totals.discounted)}`);
      }
      lines.push('');
      lines.push(`Grand Total — ${grandDetails.join('; ')}`);
      lines.push(`Paid — ${ledger.people.map((person) => (
        `${person.name} ${formatMoney(totals.people[person.id]?.paid || 0)}`
      )).join('; ')}`);
      lines.push(`Net balance — ${ledger.people.map((person) => (
        `${person.name} ${formatNetBalanceLine(totals.people[person.id]?.balance || 0, formatMoney)}`
      )).join('; ')}`);

      const strategyLabel = settlementStrategyLabel(ledger);
      if (totals.settlements.length) {
        lines.push(`Settle up (${strategyLabel}) — ${totals.settlements.map((transfer) => (
          `${ledgerPersonName(ledger, transfer.fromId)} → `
          + `${ledgerPersonName(ledger, transfer.toId)} ${formatMoney(transfer.amountCents)}`
        )).join('; ')}`);
      } else {
        lines.push(`Settle up (${strategyLabel}) — all settled`);
      }
    }
  });

  lines.push('');
  lines.push('Note — settlement suggestions are estimates; verify amounts before sending money.');
  return `${lines.join('\n')}\n`;
}
