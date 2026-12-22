import React from 'react';

export default function ExpenseColumns({ people }) {
  return (
    <colgroup>
      <col className="item-column" />
      <col className="charge-column" />
      <col className="discount-column" />
      <col className="total-column" />
      <col className="payer-column" />
      {people.map((person) => <col className="person-column" key={person.id} />)}
      <col className="action-column" />
    </colgroup>
  );
}
