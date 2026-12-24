import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

export default function ExpenseSplitPopover({
  expense,
  row,
  people,
  formatMoney,
  anchorElement,
  onTogglePerson,
  onCommitRatio,
  onApplyEqualSplit,
  onSelectAll,
  onOnlyPerson,
  onClose,
}) {
  const popoverRef = useRef(null);
  const [position, setPosition] = useState(null);
  const [ratioDrafts, setRatioDrafts] = useState(() => Object.fromEntries(
    people.map((person) => {
      const ratio = Number(expense.ratios?.[person.id]) || 0;
      return [person.id, ratio > 0 ? String(ratio) : ''];
    }),
  ));

  const expenseName = expense.name?.trim() || 'untitled item';

  useEffect(() => {
    setRatioDrafts(Object.fromEntries(
      people.map((person) => {
        const ratio = Number(expense.ratios?.[person.id]) || 0;
        return [person.id, ratio > 0 ? String(ratio) : ''];
      }),
    ));
  }, [expense.id, expense.ratios, people]);

  useLayoutEffect(() => {
    const popover = popoverRef.current;
    if (!popover) return;
    if (!anchorElement?.isConnected) {
      setPosition({
        top: 24,
        left: Math.max(12, (window.innerWidth - popover.offsetWidth) / 2),
        arrowLeft: popover.offsetWidth / 2,
        placement: 'below',
      });
      return;
    }
    const anchorBounds = anchorElement.getBoundingClientRect();
    const bounds = popover.getBoundingClientRect();
    const margin = 12;
    const gap = 8;
    let top = anchorBounds.bottom + gap;
    let placement = 'below';
    if (top + bounds.height > window.innerHeight - margin) {
      const aboveTop = anchorBounds.top - bounds.height - gap;
      if (aboveTop >= margin) {
        top = aboveTop;
        placement = 'above';
      } else {
        top = Math.max(margin, window.innerHeight - margin - bounds.height);
      }
    }
    let left = anchorBounds.right - bounds.width;
    left = Math.min(Math.max(margin, left), Math.max(margin, window.innerWidth - margin - bounds.width));
    const anchorCenter = anchorBounds.left + anchorBounds.width / 2;
    const arrowLeft = Math.min(Math.max(18, anchorCenter - left), Math.max(18, bounds.width - 18));
    setPosition({ top, left, arrowLeft, placement });
  }, [anchorElement]);

  useEffect(() => {
    popoverRef.current?.focus({ preventScroll: true });

    function handlePointerDown(event) {
      if (popoverRef.current?.contains(event.target)) return;
      if (event.target.closest?.('[data-split-trigger]')) return;
      onClose(false);
    }

    function handleKeyDown(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    }

    function handleResize() {
      onClose(false);
    }

    function handleScroll(event) {
      if (popoverRef.current?.contains(event.target)) return;
      onClose(false);
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [onClose]);

  const includedPeople = people.filter((person) => (Number(expense.ratios?.[person.id]) || 0) > 0);
  const includedCount = includedPeople.length;
  const includedWeights = includedPeople.map((person) => Number(expense.ratios?.[person.id]) || 0);
  const isEqualSplit = includedCount > 0
    && includedWeights.every((weight) => weight === includedWeights[0]);

  function handleToggle(person, checked) {
    const currentRatio = Number(expense.ratios?.[person.id]) || 0;
    setRatioDrafts((current) => ({
      ...current,
      [person.id]: checked ? String(currentRatio > 0 ? currentRatio : 1) : '',
    }));
    onTogglePerson(person.id, checked);
  }

  function handleRatioChange(personId, value) {
    setRatioDrafts((current) => ({ ...current, [personId]: value }));
  }

  function handleRatioBlur(person) {
    const draft = ratioDrafts[person.id] ?? '';
    if (onCommitRatio(person.id, draft)) return;
    const savedRatio = Number(expense.ratios?.[person.id]) || 0;
    setRatioDrafts((current) => ({
      ...current,
      [person.id]: savedRatio > 0 ? String(savedRatio) : '',
    }));
  }

  const popoverId = `split-popover-${String(expense.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const titleId = `split-popover-title-${String(expense.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`;

  return (
    <section
      className={`expense-split-popover ${position?.placement === 'above' ? 'is-above' : ''}`}
      id={popoverId}
      ref={popoverRef}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      style={position
        ? {
          top: `${position.top}px`,
          left: `${position.left}px`,
          '--split-arrow-left': `${position.arrowLeft}px`,
        }
        : { visibility: 'hidden' }}
    >
      <div className="split-popover-head">
        <div>
          <div className="split-popover-kicker">SPLIT EXPENSE</div>
          <div className="split-popover-title" id={titleId}>{expenseName}</div>
          <p className="split-popover-sub">Choose who shares it and their weight.</p>
        </div>
        <button
          className="split-popover-close"
          type="button"
          aria-label="Close split editor"
          onClick={() => onClose(true)}
        >
          ×
        </button>
      </div>

      <div className="split-popover-tools">
        <button
          className="split-popover-link"
          type="button"
          onClick={onApplyEqualSplit}
        >
          Split equally
        </button>
        <button
          className="split-popover-link is-quiet"
          type="button"
          onClick={onSelectAll}
        >
          Select all
        </button>
      </div>

      <div className="split-popover-list">
        {people.map((person) => {
          const ratio = Number(expense.ratios?.[person.id]) || 0;
          const included = ratio > 0;
          const isLastIncluded = included && includedCount <= 1;
          const isOnlyPerson = included && includedCount === 1;
          const personName = person.name || 'person';
          return (
            <div className="split-popover-person" key={person.id}>
              <span className="split-person-name">
                <span
                  className="split-person-dot"
                  style={{ background: person.color || '#7068d4' }}
                  aria-hidden="true"
                />
                {person.name || 'Unnamed'}
              </span>
              <button
                className={`split-only-button ${isOnlyPerson ? 'is-active' : ''}`}
                type="button"
                disabled={isOnlyPerson}
                aria-label={`Split ${expenseName} only with ${personName}`}
                title={isOnlyPerson ? `${personName} is the only one included` : `Split only with ${personName}`}
                onClick={() => onOnlyPerson(person.id)}
              >
                Only
              </button>
              <input
                className="split-person-check"
                type="checkbox"
                checked={included}
                disabled={isLastIncluded}
                aria-label={`Include ${person.name || 'person'} in ${expenseName} split`}
                onChange={(event) => handleToggle(person, event.target.checked)}
              />
              <input
                className="split-ratio-input"
                type="text"
                inputMode="decimal"
                value={included ? (ratioDrafts[person.id] ?? '') : '—'}
                disabled={!included}
                aria-label={`${person.name || 'Person'} split ratio`}
                title={included ? 'Share ratio (1 means one equal share)' : undefined}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => handleRatioChange(person.id, event.target.value)}
                onBlur={() => handleRatioBlur(person)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
              />
              <span className={`split-person-share ${included ? '' : 'is-blank'}`}>
                {included ? formatMoney(row.shares?.[person.id] || 0) : '—'}
              </span>
            </div>
          );
        })}
      </div>

      <div className="split-popover-footer">
        <span className="split-popover-meta">
          {includedCount} of {people.length} {people.length === 1 ? 'person' : 'people'}
          {' · '}
          {isEqualSplit ? 'equal split' : 'custom ratios'}
        </span>
        <button
          className="split-popover-done"
          type="button"
          onClick={() => onClose(true)}
        >
          Done
        </button>
      </div>
    </section>
  );
}
