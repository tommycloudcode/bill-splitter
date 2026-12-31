import React from 'react';
import { toCents } from '../ledger.js';
import PersonDot from './PersonDot.jsx';
import {
  formatDiscountCell,
  formatSplitRatio,
  ledgerPersonName,
  settlementStrategyLabel,
} from '../exportLedger.js';

function netBalanceAmount(balance, formatMoney) {
  const rounded = Math.sign(balance) * Math.round(Math.abs(balance));
  return `${rounded > 0 ? '+' : ''}${formatMoney(rounded)}`;
}

function netBalanceDescription(balance) {
  const rounded = Math.sign(balance) * Math.round(Math.abs(balance));
  if (rounded > 0) return 'gets back';
  if (rounded < 0) return 'owes';
  return 'settled';
}

export default function LedgerExportView({
  ledger,
  rows,
  totals,
  formatMoney,
  formatCharge,
  formatDate,
}) {
  const serviceChargeEnabled = ledger.serviceChargeEnabled !== false;
  const discountEnabled = ledger.discountEnabled !== false;
  const settlements = totals.settlements || [];
  const strategyLabel = settlementStrategyLabel(ledger);
  const hubCollectorId = ledger.people.some((person) => person.id === ledger.hubCollectorId)
    ? ledger.hubCollectorId
    : ledger.people[0]?.id;
  const hubCollector = ledger.settlementStrategy === 'hub'
    ? ledger.people.find((person) => person.id === hubCollectorId)
    : null;
  const settlementSpacerCount = 2
    + (serviceChargeEnabled ? 2 : 0)
    + (discountEnabled ? 2 : 0);
  const tableWidth = 200 + 115
    + (serviceChargeEnabled ? 105 + 105 : 0)
    + (discountEnabled ? 105 + 110 : 0)
    + 105
    + ledger.people.length * 105;
  const width = Math.max(960, tableWidth + 56);
  const rowsById = new Map(rows.map((row) => [row.id, row]));

  return (
    <article className="ledger-export-view" style={{ width: `${width}px` }}>
      <header className="export-header">
        <div>
          <div className="export-brand">
            <span className="export-brand-mark" aria-hidden="true"><span /><span /></span>
            <span>split<span className="export-brand-light">ledger</span></span>
          </div>
          <h1>{ledger.title?.trim() || 'Untitled ledger'}</h1>
          <p>
            {formatDate ? formatDate(ledger.date) : ledger.date}
            <span aria-hidden="true"> · </span>
            {ledger.currency}
          </p>
        </div>
        <span className="export-readonly-badge">Read-only summary</span>
      </header>

      {ledger.groups.map((group, groupIndex) => {
        const groupExpenses = ledger.expenses.filter((expense) => expense.groupId === group.id);
        const groupRows = rows.filter((row) => row.groupId === group.id);
        const groupCharge = groupExpenses.reduce(
          (sum, expense) => sum + toCents(expense.amount),
          0,
        );
        const groupServiceCharge = groupRows.reduce(
          (sum, row) => sum + row.serviceChargeCents,
          0,
        );
        const groupSubtotal = groupRows.reduce((sum, row) => sum + row.totalCents, 0);
        const groupDiscount = groupRows.reduce((sum, row) => sum + row.discountCents, 0);
        const groupTotal = groupRows.reduce((sum, row) => sum + row.discountedCents, 0);
        const isLastGroup = groupIndex === ledger.groups.length - 1;
        const columnCount = ledger.people.length + 3
          + (serviceChargeEnabled ? 2 : 0)
          + (discountEnabled ? 2 : 0);

        return (
          <section className="export-group" key={group.id}>
            <div className="export-group-heading">
              <div className="export-group-title">
                <h2>{group.name || 'Untitled group'}</h2>
                <span className="export-item-count">
                  {groupExpenses.length} item{groupExpenses.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="export-group-meta">
                {serviceChargeEnabled && (
                  <span>Service charge {group.serviceChargePercent ?? 0}%</span>
                )}
                {discountEnabled && (
                  <span>Discount factor {group.discountFactor ?? 1}</span>
                )}
                <strong>{formatMoney(groupTotal)}</strong>
              </div>
            </div>

            <table className="export-table">
              <colgroup>
                <col className="export-item-column" />
                <col className="export-charge-column" />
                {serviceChargeEnabled && (
                  <>
                    <col className="export-service-column" />
                    <col className="export-total-column" />
                  </>
                )}
                {discountEnabled && (
                  <>
                    <col className="export-discount-column" />
                    <col className="export-discounted-column" />
                  </>
                )}
                <col className="export-payer-column" />
                {ledger.people.map((person) => (
                  <col className="export-person-column" key={person.id} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Charge</th>
                  {serviceChargeEnabled && (
                    <>
                      <th>Serv Charge</th>
                      <th>Total</th>
                    </>
                  )}
                  {discountEnabled && (
                    <>
                      <th>Discount</th>
                      <th>Discounted</th>
                    </>
                  )}
                  <th className="export-payer-heading">Paid by</th>
                  {ledger.people.map((person) => (
                    <th className="export-person-heading" key={person.id}>
                      <span className="export-person-label">
                        <PersonDot color={person.color} />
                        {person.name}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groupExpenses.map((expense) => {
                  const row = rowsById.get(expense.id);
                  const payerPerson = ledger.people.find((person) => person.id === expense.payer);
                  const amountExpression = typeof expense.amountExpression === 'string'
                    ? expense.amountExpression.trim()
                    : '';
                  const includedRatios = ledger.people
                    .map((person) => Number(expense.ratios?.[person.id]) || 0)
                    .filter((ratio) => ratio > 0);
                  const isCustomSplit = includedRatios.length > 0
                    && includedRatios.some((ratio) => ratio !== includedRatios[0]);
                  return (
                    <tr className="export-item-row" key={expense.id}>
                      <td className="export-item-name">{expense.name || 'Untitled item'}</td>
                      <td className={`export-charge-cell ${amountExpression ? 'has-formula' : ''}`}>
                        <span className="export-charge-content">
                          {amountExpression && (
                            <span className="export-charge-formula" title={amountExpression}>
                              {amountExpression}
                            </span>
                          )}
                          <span className="export-charge-result">{formatCharge(expense.amount)}</span>
                        </span>
                      </td>
                      {serviceChargeEnabled && (
                        <>
                          <td>{row.serviceChargeCents === 0 ? '—' : formatCharge(row.serviceChargeCents / 100)}</td>
                          <td>{row.totalCents === 0 ? '—' : formatMoney(row.totalCents)}</td>
                        </>
                      )}
                      {discountEnabled && (
                        <>
                          <td className="export-discount-value">{formatDiscountCell(row.discountCents)}</td>
                          <td className="export-discounted-value">
                            {row.discountedCents === 0 ? '—' : formatMoney(row.discountedCents)}
                          </td>
                        </>
                      )}
                      <td className="export-payer-cell">
                        <span className="export-payer-value">
                          {payerPerson && <PersonDot color={payerPerson.color} />}
                          {ledgerPersonName(ledger, expense.payer)}
                        </span>
                      </td>
                      {ledger.people.map((person) => {
                        const ratio = Number(expense.ratios?.[person.id]) || 0;
                        return (
                          <td
                            className={`export-split-cell ${ratio > 0 ? 'is-included' : ''}`}
                            key={person.id}
                          >
                            <span className="export-split-value">
                              {ratio > 0 && isCustomSplit && (
                                <span
                                  className="export-ratio-badge"
                                  title={`Custom split ratio: ${formatSplitRatio(ratio)}`}
                                >
                                  {formatSplitRatio(ratio)}
                                </span>
                              )}
                              <span className={`export-share ${ratio > 0 ? '' : 'is-excluded'}`}>
                                {ratio > 0 ? formatMoney(row.shares[person.id] || 0) : '—'}
                              </span>
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                {!groupExpenses.length && (
                  <tr className="export-empty-row">
                    <td colSpan={columnCount}>No items in this group.</td>
                  </tr>
                )}
                <tr className="export-subtotal-row">
                  <td>Subtotal</td>
                  <td>{formatMoney(groupCharge)}</td>
                  {serviceChargeEnabled && (
                    <>
                      <td>{groupServiceCharge === 0 ? '—' : formatMoney(groupServiceCharge)}</td>
                      <td>{groupSubtotal === 0 ? '—' : formatMoney(groupSubtotal)}</td>
                    </>
                  )}
                  {discountEnabled && (
                    <>
                      <td className="export-discount-value">
                        {groupDiscount === 0 ? '—' : formatMoney(groupDiscount)}
                      </td>
                      <td>{groupTotal === 0 ? '—' : formatMoney(groupTotal)}</td>
                    </>
                  )}
                  <td />
                  {ledger.people.map((person) => (
                    <td key={person.id}>
                      {formatMoney(groupRows.reduce(
                        (sum, row) => sum + (row.shares[person.id] || 0),
                        0,
                      ))}
                    </td>
                  ))}
                </tr>
                {isLastGroup && (
                  <>
                    <tr className="export-grand-row">
                      <td>Grand Total</td>
                      <td>{formatMoney(totals.charge)}</td>
                      {serviceChargeEnabled && (
                        <>
                          <td>{totals.serviceCharge === 0 ? '—' : formatMoney(totals.serviceCharge)}</td>
                          <td>{totals.total === 0 ? '—' : formatMoney(totals.total)}</td>
                        </>
                      )}
                      {discountEnabled && (
                        <>
                          <td className="export-discount-value">
                            {totals.discount === 0 ? '—' : formatMoney(totals.discount)}
                          </td>
                          <td>{totals.discounted === 0 ? '—' : formatMoney(totals.discounted)}</td>
                        </>
                      )}
                      <td className="export-payer-cell">Share of costs</td>
                      {ledger.people.map((person) => (
                        <td key={person.id}>
                          {formatMoney(totals.people[person.id]?.share || 0)}
                        </td>
                      ))}
                    </tr>
                    <tr className="export-settlement-row">
                      <td>Paid</td>
                      {Array.from(
                        { length: settlementSpacerCount },
                        (_, index) => <td key={index} />,
                      )}
                      {ledger.people.map((person) => (
                        <td key={person.id}>
                          {formatMoney(totals.people[person.id]?.paid || 0)}
                        </td>
                      ))}
                    </tr>
                    <tr className="export-net-row">
                      <td>
                        Net balance
                        <span className="export-net-hint">transfers clear these balances</span>
                      </td>
                      {Array.from(
                        { length: Math.max(0, settlementSpacerCount - 1) },
                        (_, index) => <td key={index} />,
                      )}
                      <td className="export-strategy-cell">
                        <span>Settle up</span>
                        <strong>{strategyLabel}</strong>
                      </td>
                      {ledger.people.map((person) => {
                        const balance = totals.people[person.id]?.balance || 0;
                        const rounded = Math.sign(balance) * Math.round(Math.abs(balance));
                        return (
                          <td
                            className={`export-balance-cell ${rounded > 0 ? 'is-positive' : rounded < 0 ? 'is-negative' : ''}`}
                            key={person.id}
                          >
                            <strong>{netBalanceAmount(balance, formatMoney)}</strong>
                            <span>{netBalanceDescription(balance)}</span>
                          </td>
                        );
                      })}
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </section>
        );
      })}

      <footer className="export-settle-footer">
        <div className="export-settle-heading">
          <h3>Settle up</h3>
          <span className="export-strategy-label">
            {hubCollector && <PersonDot color={hubCollector.color} />}
            {strategyLabel}
          </span>
        </div>
        {settlements.length ? (
          <ul className="export-transfer-list">
            {settlements.map((transfer, index) => {
              const fromPerson = ledger.people.find((person) => person.id === transfer.fromId);
              const toPerson = ledger.people.find((person) => person.id === transfer.toId);
              return (
                <li key={`${transfer.fromId}-${transfer.toId}-${index}`}>
                  <span className="export-transfer-route">
                    <span className="export-transfer-person">
                      {fromPerson && <PersonDot color={fromPerson.color} />}
                      {ledgerPersonName(ledger, transfer.fromId)}
                    </span>
                    <span aria-hidden="true">→</span>
                    <span className="export-transfer-person">
                      {toPerson && <PersonDot color={toPerson.color} />}
                      {ledgerPersonName(ledger, transfer.toId)}
                    </span>
                  </span>
                  <strong>{formatMoney(transfer.amountCents)}</strong>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="export-all-settled">All settled — no transfers needed.</p>
        )}
        <p className="export-accuracy-note">
          Settlement suggestions are estimates. Verify totals and amounts before sending money.
        </p>
      </footer>
    </article>
  );
}
