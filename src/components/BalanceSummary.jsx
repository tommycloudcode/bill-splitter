import React from 'react';

export default function BalanceSummary({ people, totals, formatMoney }) {
  return (
    <section className="balances-card">
      <div className="balance-heading">
        <div>
          <div className="eyebrow">SETTLEMENT</div>
          <h2>Balances</h2>
          <p>Net amount each person paid above or below their share.</p>
        </div>
        <span className="balance-note"><span className="balance-note-dot" /> Balances only · no transfers suggested</span>
      </div>
      <div className="balance-table-wrap">
        <table className="balance-table">
          <thead><tr><th>Person</th><th>Paid</th><th>Share of costs</th><th>Net balance</th></tr></thead>
          <tbody>
            {people.map((person) => {
              const rawBalance = totals.people[person.id]?.balance || 0;
              const balance = Math.sign(rawBalance) * Math.round(Math.abs(rawBalance));
              return (
                <tr key={person.id}>
                  <td><span className="person-avatar" style={{ '--avatar-color': person.color }}>{person.name.slice(0, 1).toUpperCase()}</span><strong>{person.name}</strong></td>
                  <td>{formatMoney(totals.people[person.id]?.paid || 0)}</td>
                  <td>{formatMoney(totals.people[person.id]?.share || 0)}</td>
                  <td className={balance > 0 ? 'balance-positive' : balance < 0 ? 'balance-negative' : ''}>
                    {balance > 0 ? '+' : ''}{formatMoney(balance)}
                    <span className="balance-description">{balance > 0 ? ' gets back' : balance < 0 ? ' owes' : ' settled'}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr><td>Group total</td><td>{formatMoney(totals.total)}</td><td>{formatMoney(totals.total)}</td><td>{formatMoney(0)}</td></tr></tfoot>
        </table>
      </div>
      <p className="balance-footnote">Positive balances are owed money; negative balances owe money. The group balances to zero.</p>
    </section>
  );
}
