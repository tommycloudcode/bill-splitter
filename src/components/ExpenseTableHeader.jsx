import React, { useCallback, useRef } from 'react';
import ExpenseColumns from './ExpenseColumns.jsx';
import PersonDot from './PersonDot.jsx';

export default function ExpenseTableHeader({
  ledger,
  minWidth,
  registerTableScroll,
  unregisterTableScroll,
  draggedPerson,
  setDraggedPerson,
  draggedPersonRef,
  dropTarget,
  setDropTarget,
  getPersonDropPosition,
  reorderPeople,
  clearPersonDrag,
  openAddPersonDialog,
  removePerson,
  renamePerson,
}) {
  const tableScrollRef = useRef(null);
  const setTableScrollRef = useCallback((element) => {
    if (tableScrollRef.current && tableScrollRef.current !== element) {
      unregisterTableScroll?.(tableScrollRef.current);
    }
    tableScrollRef.current = element;
    if (element) registerTableScroll?.(element);
  }, [registerTableScroll, unregisterTableScroll]);

  return (
    <div className="table-scroll" ref={setTableScrollRef}>
      <table className="expense-table" style={{ minWidth: `${minWidth}px` }}>
        <ExpenseColumns
          people={ledger.people}
          serviceChargeEnabled={ledger.serviceChargeEnabled !== false}
          discountEnabled={ledger.discountEnabled !== false}
        />
        <thead>
          <tr>
            <th className="item-heading">Item</th>
            <th>Charge</th>
            {ledger.serviceChargeEnabled !== false && (
              <>
                <th>Serv Charge</th>
                <th>Total</th>
              </>
            )}
            {ledger.discountEnabled !== false && (
              <>
                <th>Discount</th>
                <th>Discounted</th>
              </>
            )}
            <th className="payer-column-heading">Paid by</th>
            {ledger.people.map((person, personIndex) => {
              const isPersonDropTarget = dropTarget?.type === 'person'
                && dropTarget.personId === person.id;
              const personDropPosition = isPersonDropTarget ? dropTarget.position : null;
              return (
                <th
                  className={`person-heading ${draggedPerson === person.id ? 'is-dragging' : ''} ${personDropPosition ? `person-drop-${personDropPosition}` : ''}`}
                  key={person.id}
                  onDragOver={(event) => {
                    const sourcePersonId = draggedPersonRef.current || draggedPerson;
                    if (!sourcePersonId) return;
                    event.preventDefault();
                    if (sourcePersonId === person.id) {
                      setDropTarget(null);
                      return;
                    }
                    const position = getPersonDropPosition(event);
                    setDropTarget((current) => (
                      current?.type === 'person'
                        && current.personId === person.id
                        && current.position === position
                        ? current
                        : { type: 'person', personId: person.id, position }
                    ));
                  }}
                  onDrop={(event) => {
                    if (!draggedPersonRef.current && !draggedPerson) return;
                    event.preventDefault();
                    event.stopPropagation();
                    reorderPeople(person.id, getPersonDropPosition(event));
                  }}
                >
                  <button
                    className="person-insert-button person-insert-before"
                    type="button"
                    aria-label={`Add person before ${person.name}`}
                    title={`Add person before ${person.name}`}
                    onClick={() => openAddPersonDialog(person.id)}
                  >＋</button>
                  <span className="person-column-label">
                    <button
                      className="person-drag-handle"
                      type="button"
                      draggable
                      aria-label={`Drag ${person.name} column to reorder`}
                      title="Drag to reorder people"
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', person.id);
                        draggedPersonRef.current = person.id;
                        setDraggedPerson(person.id);
                        setDropTarget(null);
                      }}
                      onDragEnd={clearPersonDrag}
                    >
                      <span className="drag-grip" aria-hidden="true">⠿</span>
                    </button>
                    <PersonDot color={person.color} />
                    <span className="editable-text-wrap person-name-text-wrap">
                      <input
                        className="person-name-input"
                        aria-label="Person name"
                        value={person.name}
                        onChange={(event) => renamePerson(person.id, event.target.value)}
                      />
                      <span className="editable-pencil" aria-hidden="true">✎</span>
                    </span>
                    <button
                      className="remove-person"
                      type="button"
                      aria-label={`Remove ${person.name}`}
                      title={`Remove ${person.name}`}
                      onClick={() => removePerson(person.id)}
                    >
                      ×
                    </button>
                  </span>
                  {personIndex === ledger.people.length - 1 && (
                    <button
                      className="person-insert-button person-insert-after"
                      type="button"
                      aria-label={`Add person after ${person.name}`}
                      title={`Add person after ${person.name}`}
                      onClick={() => openAddPersonDialog()}
                    >＋</button>
                  )}
                </th>
              );
            })}
            <th className="row-action-heading" aria-label="Actions" />
          </tr>
        </thead>
      </table>
    </div>
  );
}
