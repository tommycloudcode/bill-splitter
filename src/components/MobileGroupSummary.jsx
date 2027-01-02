import React from 'react';
import { FormulaTarget } from './FormulaInspector.jsx';
import PersonDot from './PersonDot.jsx';

export default function MobileGroupSummary({
  groupId,
  groupName,
  expenseCount,
  groupRows,
  groupCharge,
  groupServiceCharge,
  groupSubtotal,
  groupDiscount,
  groupTotal,
  subtotalChargeTrace,
  subtotalServiceTrace,
  subtotalTotalTrace,
  subtotalDiscountTrace,
  subtotalDiscountedTrace,
  subtotalShareTraces,
  serviceChargeEnabled,
  discountEnabled,
  people,
  formatMoney,
  showGrand = false,
  grandTraces = null,
  totals = null,
  settlement = [],
  transfers = [],
  selectedHubPerson = null,
  settlementChoice = 'greedy',
  settlementSelectId = 'settlement-strategy',
  onChangeSettlementChoice,
}) {
  const personName = (personId) => (
    people.find((person) => person.id === personId)?.name || 'Unknown'
  );

  return (
    <div className="mobile-group-summary-wrap">
      <section className="mobile-summary-card" aria-label={`${groupName} subtotal`}>
        <div className="mobile-summary-head">
          <h3>{groupName} subtotal</h3>
          <span>{expenseCount} {expenseCount === 1 ? 'item' : 'items'}</span>
        </div>
        <div className="mobile-summary-grid">
          <div className="mobile-summary-metric" data-formula-cell={`subtotalCharge:${groupId}`}>
            <span>Charge</span>
            <FormulaTarget trace={subtotalChargeTrace}>
              {formatMoney(groupCharge)}
            </FormulaTarget>
          </div>
          {serviceChargeEnabled && (
            <>
              <div className="mobile-summary-metric" data-formula-cell={`subtotalService:${groupId}`}>
                <span>Service charge</span>
                <FormulaTarget trace={subtotalServiceTrace}>
                  {groupServiceCharge === 0 ? '—' : formatMoney(groupServiceCharge)}
                </FormulaTarget>
              </div>
              <div className="mobile-summary-metric" data-formula-cell={`subtotalTotal:${groupId}`}>
                <span>Total</span>
                <FormulaTarget trace={subtotalTotalTrace}>
                  {groupSubtotal === 0 ? '—' : formatMoney(groupSubtotal)}
                </FormulaTarget>
              </div>
            </>
          )}
          {discountEnabled && (
            <>
              <div className="mobile-summary-metric" data-formula-cell={`subtotalDiscount:${groupId}`}>
                <span>Discount</span>
                <FormulaTarget trace={subtotalDiscountTrace}>
                  {groupDiscount === 0 ? '—' : formatMoney(groupDiscount)}
                </FormulaTarget>
              </div>
              <div className="mobile-summary-metric is-highlight" data-formula-cell={`subtotalDiscounted:${groupId}`}>
                <span>Discounted</span>
                <FormulaTarget trace={subtotalDiscountedTrace}>
                  {groupTotal === 0 ? '—' : formatMoney(groupTotal)}
                </FormulaTarget>
              </div>
            </>
          )}
          {!discountEnabled && (
            <div className="mobile-summary-metric is-highlight">
              <span>Group total</span>
              <strong>{formatMoney(groupTotal)}</strong>
            </div>
          )}
        </div>
        <div className="mobile-summary-shares">
          <div className="mobile-summary-subheading">Shares</div>
          {people.map((person) => {
            const personShare = groupRows.reduce(
              (sum, row) => sum + (row.shares?.[person.id] || 0),
              0,
            );
            return (
              <div
                className="mobile-summary-share-row"
                data-formula-cell={`subtotalShare:${groupId}:${person.id}`}
                key={person.id}
              >
                <span className="mobile-summary-person">
                  <PersonDot color={person.color} />
                  <span>{person.name}</span>
                </span>
                <FormulaTarget trace={subtotalShareTraces.get(person.id)}>
                  {formatMoney(personShare)}
                </FormulaTarget>
              </div>
            );
          })}
        </div>
      </section>

      {showGrand && grandTraces && totals && (
        <>
          <section className="mobile-summary-card mobile-grand-card" aria-label="Grand total">
            <div className="mobile-summary-head">
              <h3>Grand total</h3>
            </div>
            <div className="mobile-summary-grid">
              <div className="mobile-summary-metric" data-formula-cell="grandCharge">
                <span>Charge</span>
                <FormulaTarget trace={grandTraces.charge}>
                  {formatMoney(totals.charge)}
                </FormulaTarget>
              </div>
              {serviceChargeEnabled && (
                <>
                  <div className="mobile-summary-metric" data-formula-cell="grandService">
                    <span>Service charge</span>
                    <FormulaTarget trace={grandTraces.service}>
                      {totals.serviceCharge === 0 ? '—' : formatMoney(totals.serviceCharge)}
                    </FormulaTarget>
                  </div>
                  <div className="mobile-summary-metric" data-formula-cell="grandTotal">
                    <span>Total</span>
                    <FormulaTarget trace={grandTraces.total}>
                      {totals.total === 0 ? '—' : formatMoney(totals.total)}
                    </FormulaTarget>
                  </div>
                </>
              )}
              {discountEnabled && (
                <>
                  <div className="mobile-summary-metric" data-formula-cell="grandDiscount">
                    <span>Discount</span>
                    <FormulaTarget trace={grandTraces.discount}>
                      {totals.discount === 0 ? '—' : formatMoney(totals.discount)}
                    </FormulaTarget>
                  </div>
                  <div className="mobile-summary-metric is-highlight" data-formula-cell="grandDiscounted">
                    <span>Discounted</span>
                    <FormulaTarget trace={grandTraces.discounted}>
                      {totals.discounted === 0 ? '—' : formatMoney(totals.discounted)}
                    </FormulaTarget>
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="mobile-people-summary" aria-label="People balances">
            <div className="mobile-summary-head">
              <h3>Who owes what</h3>
            </div>
            {settlement.map(({ person, paid, balance }) => {
              const personTotals = totals.people[person.id] || {};
              const share = personTotals.share || 0;
              const balanceText = balance > 0 ? `+${formatMoney(balance)}` : formatMoney(balance);
              return (
                <article
                  className={`mobile-person-card ${balance > 0 ? 'is-positive' : balance < 0 ? 'is-negative' : ''}`}
                  key={person.id}
                >
                  <div className="mobile-person-card-head">
                    <span className="mobile-person-card-name">
                      <PersonDot color={person.color} />
                      <strong>{person.name}</strong>
                    </span>
                    <span className="mobile-person-status">
                      {balance > 0 ? 'gets back' : balance < 0 ? 'owes' : 'settled'}
                    </span>
                  </div>
                  <div className="mobile-person-metrics">
                    <div data-formula-cell={`paid:${person.id}`}>
                      <span>Paid</span>
                      <FormulaTarget trace={grandTraces.paid.get(person.id)}>
                        {formatMoney(paid)}
                      </FormulaTarget>
                    </div>
                    <div data-formula-cell={`grandShare:${person.id}`}>
                      <span>Share of costs</span>
                      <FormulaTarget trace={grandTraces.shares.get(person.id)}>
                        {formatMoney(share)}
                      </FormulaTarget>
                    </div>
                    <div className="mobile-person-net" data-formula-cell={`net:${person.id}`}>
                      <span>Net balance</span>
                      <strong>
                        <FormulaTarget trace={grandTraces.net.get(person.id)}>
                          {balanceText}
                        </FormulaTarget>
                      </strong>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          <section className="mobile-settle-card" aria-label="Settle up">
            <div className="mobile-settle-head">
              <h3>Settle up</h3>
              <label className="mobile-settle-strategy">
                <span className="sr-only">Settlement strategy</span>
                <span className="settlement-select-control">
                  {selectedHubPerson && <PersonDot color={selectedHubPerson.color} />}
                  <select
                    id={`${settlementSelectId}-mobile`}
                    className="settlement-select"
                    aria-label="Settlement strategy"
                    value={settlementChoice}
                    onChange={(event) => onChangeSettlementChoice?.(event.target.value)}
                  >
                    <option value="greedy">Greedy</option>
                    {people.map((person) => (
                      <option key={person.id} value={`hub:${person.id}`}>
                        Hub: {person.name}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
            </div>
            {transfers.length ? (
              <ul className="mobile-transfer-list">
                {transfers.map((transfer, index) => {
                  const fromPerson = people.find((person) => person.id === transfer.fromId);
                  const toPerson = people.find((person) => person.id === transfer.toId);
                  return (
                    <li key={`${transfer.fromId}-${transfer.toId}-${index}`}>
                      <span className="mobile-transfer-people">
                        <span>
                          <PersonDot color={fromPerson?.color || '#6678db'} />
                          {personName(transfer.fromId)}
                        </span>
                        <span className="mobile-transfer-arrow" aria-hidden="true">→</span>
                        <span>
                          <PersonDot color={toPerson?.color || '#28a58d'} />
                          {personName(transfer.toId)}
                        </span>
                      </span>
                      <strong>{formatMoney(transfer.amountCents)}</strong>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mobile-all-settled">All settled.</p>
            )}
            <p className="mobile-settle-disclaimer">
              Settlement suggestions are estimates. Verify totals and amounts before sending money.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
