import React from 'react';

export default function ExpenseColumns({ people, serviceChargeEnabled = true, discountEnabled = true }) {
  return (
    <colgroup>
      <col className="item-column" />
      <col className="charge-column" />
      {serviceChargeEnabled && (
        <>
          <col className="service-charge-column" />
          <col className="total-column" />
        </>
      )}
      {discountEnabled && (
        <>
          <col className="discount-column" />
          <col className="discounted-column" />
        </>
      )}
      <col className="payer-column" />
      {people.map((person) => <col className="person-column" key={person.id} />)}
      <col className="action-column" />
    </colgroup>
  );
}
