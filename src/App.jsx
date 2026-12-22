import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { allocateCents, duplicateExpenseAfter, toCents } from './ledger.js';

const HISTORY_LIMIT = 50;
const HISTORY_GROUP_WINDOW_MS = 750;

const initialPeople = [
  { id: 'avery', name: 'Avery', color: '#6678db' },
  { id: 'jordan', name: 'Jordan', color: '#28a58d' },
  { id: 'quinn', name: 'Quinn', color: '#e3a347' },
];

const initialExpenses = [
  { id: 'cabin', section: 'trip', name: 'Lakeside cabin', amount: 1280, discount: 192, payer: 'quinn', ratios: { avery: 1, quinn: 1 } },
  { id: 'groceries', section: 'trip', name: 'Market groceries', amount: 346.80, discount: 52.02, payer: 'quinn', ratios: { avery: 1, quinn: 1 } },
  { id: 'lantern', section: 'trip', name: 'Solar lantern', amount: 86.50, discount: 12.98, payer: 'quinn', ratios: { avery: 1, quinn: 1 } },
  { id: 'kayak', section: 'trip', name: 'Kayak rental', amount: 420, discount: 63, payer: 'quinn', ratios: { avery: 1 } },
  { id: 'parking', section: 'trip', name: 'Parking pass', amount: 90, discount: 13.50, payer: 'quinn', ratios: { quinn: 1 } },
  { id: 'nature-walk', section: 'trip', name: 'Guided nature walk', amount: 540, discount: 81, payer: 'quinn', ratios: { avery: 1 } },
  { id: 'checkout', section: 'trip', name: 'Late checkout', amount: 180, discount: 27, payer: 'quinn', ratios: { jordan: 1 } },
  { id: 'bbq', section: 'shared', name: 'Campfire barbecue', amount: 268.40, discount: 0, payer: 'quinn', ratios: { avery: 1, jordan: 1, quinn: 1 } },
  { id: 'picnic', section: 'shared', name: 'Picnic lunch', amount: 315.60, discount: 0, payer: 'avery', ratios: { avery: 1, jordan: 1, quinn: 1 } },
  { id: 'cafe', section: 'shared', name: 'Cafe drinks', amount: 126, discount: 0, payer: 'jordan', ratios: { avery: 1, jordan: 1, quinn: 1 } },
  { id: 'bakery', section: 'shared', name: 'Local bakery treats', amount: 84, discount: 0, payer: 'avery', ratios: { avery: 1, jordan: 1, quinn: 1 } },
];

const defaultLedger = {
  people: initialPeople,
  expenses: initialExpenses,
  currency: 'CNY',
  defaultDiscount: 15,
};

const currencyOptions = [
  { code: 'CNY', label: 'CNY · RMB' },
  { code: 'USD', label: 'USD · US Dollar' },
  { code: 'HKD', label: 'HKD · Hong Kong Dollar' },
  { code: 'EUR', label: 'EUR · Euro' },
];

function readLedger() {
  let saved;
  try {
    saved = localStorage.getItem('split-ledger-v1');
  } catch (error) {
    console.error('Could not read the saved ledger; showing the example ledger instead.', error);
    return defaultLedger;
  }
  if (!saved) return defaultLedger;
  try {
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed.people) || !Array.isArray(parsed.expenses)) {
      throw new Error('Saved ledger is missing people or expenses.');
    }
    return { ...defaultLedger, ...parsed };
  } catch (error) {
    console.error('Could not load the saved ledger; showing the example ledger instead.', error);
    return defaultLedger;
  }
}

function roundMoney(amount) {
  return toCents(amount) / 100;
}

function moneyFormatter(currency) {
  const symbols = { CNY: '¥', USD: '$', HKD: 'HK$', EUR: '€' };
  return (amount) => `${symbols[currency] || currency}${(amount / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function makeId(prefix) {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() || Date.now().toString(36)}`;
}

function App() {
  const [history, setHistory] = useState(() => ({
    present: readLedger(),
    past: [],
    future: [],
  }));
  const ledger = history.present;
  const lastEditGroup = useRef({ key: null, timestamp: 0 });
  const [newPersonName, setNewPersonName] = useState('');
  const [addingPerson, setAddingPerson] = useState(false);
  const [draggedPerson, setDraggedPerson] = useState(null);
  const [notice, setNotice] = useState('');

  function setLedger(updater, groupKey = null) {
    const now = Date.now();
    const lastGroup = lastEditGroup.current;
    const shouldGroup = groupKey !== null
      && groupKey === lastGroup.key
      && now - lastGroup.timestamp < HISTORY_GROUP_WINDOW_MS;
    lastEditGroup.current = { key: groupKey, timestamp: now };

    setHistory((current) => {
      const next = typeof updater === 'function' ? updater(current.present) : updater;
      if (next === current.present) return current;
      return {
        present: next,
        past: shouldGroup ? current.past : [...current.past, current.present].slice(-HISTORY_LIMIT),
        future: [],
      };
    });
  }

  const undo = useCallback(() => {
    lastEditGroup.current = { key: null, timestamp: 0 };
    setHistory((current) => {
      if (!current.past.length) return current;
      const previous = current.past[current.past.length - 1];
      return {
        present: previous,
        past: current.past.slice(0, -1),
        future: [current.present, ...current.future].slice(0, HISTORY_LIMIT),
      };
    });
  }, []);

  const redo = useCallback(() => {
    lastEditGroup.current = { key: null, timestamp: 0 };
    setHistory((current) => {
      if (!current.future.length) return current;
      const [next, ...future] = current.future;
      return {
        present: next,
        past: [...current.past, current.present].slice(-HISTORY_LIMIT),
        future,
      };
    });
  }, []);

  useEffect(() => {
    function handleHistoryShortcut(event) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (key === 'y' && event.ctrlKey) {
        event.preventDefault();
        redo();
      }
    }

    window.addEventListener('keydown', handleHistoryShortcut);
    return () => window.removeEventListener('keydown', handleHistoryShortcut);
  }, [redo, undo]);

  useEffect(() => {
    try {
      localStorage.setItem('split-ledger-v1', JSON.stringify(ledger));
    } catch (error) {
      console.error('Could not save the ledger in this browser.', error);
      setNotice('Changes could not be saved in this browser.');
    }
  }, [ledger]);

  const formatMoney = useMemo(() => moneyFormatter(ledger.currency), [ledger.currency]);
  const rows = useMemo(() => ledger.expenses.map((expense) => {
    const totalCents = Math.max(0, toCents(expense.amount) - toCents(expense.discount));
    const shares = allocateCents(totalCents, ledger.people, expense.ratios || {});
    return { ...expense, totalCents, shares };
  }), [ledger.expenses, ledger.people]);

  const totals = useMemo(() => {
    const summary = Object.fromEntries(ledger.people.map((person) => [
      person.id,
      { paid: 0, share: 0, balance: 0 },
    ]));
    for (const row of rows) {
      if (summary[row.payer]) summary[row.payer].paid += row.totalCents;
      for (const person of ledger.people) {
        summary[person.id].share += row.shares[person.id] || 0;
      }
    }
    for (const person of ledger.people) {
      summary[person.id].balance = summary[person.id].paid - summary[person.id].share;
    }
    return {
      people: summary,
      total: rows.reduce((sum, row) => sum + row.totalCents, 0),
      trip: rows.filter((row) => row.section === 'trip').reduce((sum, row) => sum + row.totalCents, 0),
    };
  }, [rows, ledger.people]);

  function updateExpense(id, updater, groupKey = null) {
    setLedger((current) => ({
      ...current,
      expenses: current.expenses.map((expense) => expense.id === id ? updater(expense) : expense),
    }), groupKey);
  }

  function updateAmount(id, value) {
    const amount = Math.max(0, roundMoney(value));
    updateExpense(id, (expense) => ({
      ...expense,
      amount,
      discount: expense.discountMode === 'default'
        ? roundMoney(amount * ledger.defaultDiscount / 100)
        : Math.min(expense.discount, amount),
    }), `amount:${id}`);
  }

  function updateDiscount(id, value) {
    updateExpense(id, (expense) => ({
      ...expense,
      discount: Math.min(Math.max(0, roundMoney(value)), expense.amount),
      discountMode: 'manual',
    }), `discount:${id}`);
  }

  function updateDefaultDiscount(value) {
    const defaultDiscount = Math.min(100, Math.max(0, Number(value) || 0));
    setLedger((current) => ({
      ...current,
      defaultDiscount,
      expenses: current.expenses.map((expense) => expense.discountMode === 'default'
        ? { ...expense, discount: roundMoney(expense.amount * defaultDiscount / 100) }
        : expense),
    }), 'default-discount');
  }

  function togglePersonOnExpense(expense, personId, checked) {
    const ratios = { ...expense.ratios };
    if (checked) {
      ratios[personId] = ratios[personId] > 0 ? ratios[personId] : 1;
    } else {
      const selectedCount = ledger.people.filter((person) => (ratios[person.id] || 0) > 0).length;
      if (selectedCount <= 1) return;
      ratios[personId] = 0;
    }
    updateExpense(expense.id, (current) => ({ ...current, ratios }));
  }

  function addExpense(section) {
    const ratios = Object.fromEntries(ledger.people.map((person) => [person.id, 1]));
    const expense = {
      id: makeId('expense'),
      section,
      name: '',
      amount: 0,
      discount: 0,
      discountMode: 'default',
      payer: ledger.people[0]?.id || '',
      ratios,
    };
    setLedger((current) => ({ ...current, expenses: [...current.expenses, expense] }));
    setNotice('Expense added. Enter the item details below.');
  }

  function removeExpense(id) {
    setLedger((current) => ({
      ...current,
      expenses: current.expenses.filter((expense) => expense.id !== id),
    }));
  }

  function duplicateExpense(id) {
    const duplicateId = makeId('expense');
    setLedger((current) => ({
      ...current,
      expenses: duplicateExpenseAfter(current.expenses, id, duplicateId),
    }));
    setNotice('Expense duplicated. Edit the new row as needed.');
  }

  function addPerson(event) {
    event.preventDefault();
    const name = newPersonName.trim();
    if (!name) return;
    const person = { id: makeId('person'), name, color: '#8a6dd7' };
    setLedger((current) => ({
      ...current,
      people: [...current.people, person],
      expenses: current.expenses.map((expense) => ({
        ...expense,
        ratios: { ...expense.ratios, [person.id]: 0 },
      })),
    }));
    setNewPersonName('');
    setAddingPerson(false);
  }

  function removePerson(personId) {
    if (ledger.people.length <= 1) {
      setNotice('Keep at least one person in the ledger.');
      return;
    }
    const remainingPeople = ledger.people.filter((person) => person.id !== personId);
    const fallbackPayer = remainingPeople[0].id;
    setLedger((current) => ({
      ...current,
      people: remainingPeople,
      expenses: current.expenses.map((expense) => {
        const ratios = { ...expense.ratios };
        delete ratios[personId];
        if (!remainingPeople.some((person) => (ratios[person.id] || 0) > 0)) {
          for (const person of remainingPeople) ratios[person.id] = 1;
        }
        return {
          ...expense,
          payer: expense.payer === personId ? fallbackPayer : expense.payer,
          ratios,
        };
      }),
    }));
    setNotice('Person removed. Their expenses were reassigned to keep the ledger balanced.');
  }

  function reorderPeople(targetId) {
    if (!draggedPerson || draggedPerson === targetId) return;
    setLedger((current) => {
      const people = [...current.people];
      const from = people.findIndex((person) => person.id === draggedPerson);
      const to = people.findIndex((person) => person.id === targetId);
      if (from < 0 || to < 0) return current;
      const [moved] = people.splice(from, 1);
      people.splice(to, 0, moved);
      return { ...current, people };
    });
    setDraggedPerson(null);
  }

  function resetExample() {
    setLedger({
      ...defaultLedger,
      people: defaultLedger.people.map((person) => ({ ...person })),
      expenses: defaultLedger.expenses.map((expense) => ({ ...expense, ratios: { ...expense.ratios } })),
    });
    setNotice('Example ledger restored.');
  }

  const renderExpenseRow = (expense) => {
    const row = rows.find((item) => item.id === expense.id);
    return (
      <tr key={expense.id}>
        <td className="item-cell">
          <input
            className="text-input item-input"
            aria-label="Expense name"
            placeholder="Expense name"
            value={expense.name}
            onChange={(event) => updateExpense(
              expense.id,
              (current) => ({ ...current, name: event.target.value }),
              `expense-name:${expense.id}`,
            )}
          />
        </td>
        <td>
          <label className="sr-only" htmlFor={`amount-${expense.id}`}>Item charge</label>
          <input
            id={`amount-${expense.id}`}
            className="money-input"
            type="number"
            min="0"
            step="0.01"
            value={expense.amount}
            onChange={(event) => updateAmount(expense.id, event.target.value)}
          />
        </td>
        <td>
          <label className="sr-only" htmlFor={`discount-${expense.id}`}>Discount amount</label>
          <input
            id={`discount-${expense.id}`}
            className="money-input discount-input"
            type="number"
            min="0"
            max={expense.amount}
            step="0.01"
            value={expense.discount}
            onChange={(event) => updateDiscount(expense.id, event.target.value)}
          />
        </td>
        <td className="total-cell">{formatMoney(row.totalCents)}</td>
        <td>
          <label className="sr-only" htmlFor={`payer-${expense.id}`}>Paid by</label>
          <select
            id={`payer-${expense.id}`}
            className="payer-select"
            value={expense.payer}
            onChange={(event) => updateExpense(expense.id, (current) => ({ ...current, payer: event.target.value }))}
          >
            {ledger.people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </td>
        {ledger.people.map((person) => {
          const ratio = Number(expense.ratios?.[person.id]) || 0;
          const selectedCount = ledger.people.filter((item) => (Number(expense.ratios?.[item.id]) || 0) > 0).length;
          return (
            <td className="split-cell" key={person.id}>
              <div className={`ratio-control ${ratio > 0 ? 'is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={ratio > 0}
                  disabled={ratio > 0 && selectedCount <= 1}
                  aria-label={`Include ${person.name} in ${expense.name || 'expense'} split`}
                  onChange={(event) => togglePersonOnExpense(expense, person.id, event.target.checked)}
                />
                <input
                  className="ratio-input"
                  type="number"
                  min="0.01"
                  step="0.25"
                  value={ratio > 0 ? ratio : ''}
                  disabled={ratio <= 0}
                  aria-label={`${person.name} split ratio`}
                  title="Share ratio (1 means one equal share)"
                  onChange={(event) => {
                    const value = Math.max(0.01, Number(event.target.value) || 0);
                    updateExpense(expense.id, (current) => ({
                      ...current,
                      ratios: { ...current.ratios, [person.id]: value },
                    }), `ratio:${expense.id}:${person.id}`);
                  }}
                />
              </div>
              <span className="share-amount">{ratio > 0 ? formatMoney(row.shares[person.id] || 0) : '—'}</span>
            </td>
          );
        })}
        <td className="action-cell">
          <button
            className="icon-button duplicate-expense"
            type="button"
            aria-label={`Duplicate ${expense.name || 'expense'}`}
            title="Duplicate expense"
            onClick={() => duplicateExpense(expense.id)}
          >
            ⧉
          </button>
          <button
            className="icon-button remove-expense"
            type="button"
            aria-label={`Remove ${expense.name || 'expense'}`}
            title="Remove expense"
            onClick={() => removeExpense(expense.id)}
          >
            ×
          </button>
        </td>
      </tr>
    );
  };

  const renderSection = (section, title, caption) => {
    const expenses = ledger.expenses.filter((expense) => expense.section === section);
    const sectionTotal = rows.filter((row) => row.section === section).reduce((sum, row) => sum + row.totalCents, 0);
    const sectionCharge = expenses.reduce((sum, expense) => sum + toCents(expense.amount), 0);
    const sectionDiscount = expenses.reduce((sum, expense) => sum + toCents(expense.discount), 0);
    return (
      <section className="ledger-section" key={section}>
        <div className="section-heading">
          <div>
            <div className="section-title-row">
              <h2>{title}</h2>
              <span className="row-count">{expenses.length} items</span>
            </div>
            <p>{caption}</p>
          </div>
          <button className="button button-light add-expense" type="button" onClick={() => addExpense(section)}>
            <span aria-hidden="true">＋</span> Add item
          </button>
        </div>
        <div className="table-scroll">
          <table className="expense-table">
            <thead>
              <tr>
                <th className="item-heading">Item</th>
                <th>Charge</th>
                <th>Discount</th>
                <th>Total</th>
                <th>Paid by</th>
                {ledger.people.map((person) => (
                  <th
                    className="person-heading"
                    key={person.id}
                    draggable={section === 'trip'}
                    onDragStart={section === 'trip' ? () => setDraggedPerson(person.id) : undefined}
                    onDragOver={section === 'trip' ? (event) => event.preventDefault() : undefined}
                    onDrop={section === 'trip' ? () => reorderPeople(person.id) : undefined}
                    onDragEnd={section === 'trip' ? () => setDraggedPerson(null) : undefined}
                    title={section === 'trip' ? 'Drag to reorder people' : undefined}
                  >
                    {section === 'trip' ? (
                      <span className="person-column-label">
                        <span className="drag-grip" aria-hidden="true">⠿</span>
                        <input
                          className="person-name-input"
                          aria-label="Person name"
                          value={person.name}
                          onChange={(event) => setLedger((current) => ({
                            ...current,
                            people: current.people.map((item) => item.id === person.id
                              ? { ...item, name: event.target.value }
                              : item),
                          }), `person-name:${person.id}`)}
                        />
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
                    ) : <span className="person-name-static">{person.name}</span>}
                  </th>
                ))}
                <th className="row-action-heading" aria-label="Actions" />
              </tr>
              <tr className="ratio-hint-row">
                <th colSpan={5}>Split ratio <span>· 1 = one equal share</span></th>
                <th colSpan={ledger.people.length + 1}>
                  {section === 'trip'
                    ? <button className="add-person-link" type="button" onClick={() => setAddingPerson(true)}>＋ Add person</button>
                    : <span className="person-hint">Share amounts shown below each ratio</span>}
                </th>
              </tr>
            </thead>
            <tbody>
              {expenses.length ? expenses.map(renderExpenseRow) : (
                <tr className="empty-row">
                  <td colSpan={ledger.people.length + 6}>No items yet. Add the first expense to get started.</td>
                </tr>
              )}
              <tr className="subtotal-row">
                <td>Subtotal</td>
                <td>{formatMoney(sectionCharge)}</td>
                <td className="discount-total">−{formatMoney(sectionDiscount)}</td>
                <td>{formatMoney(sectionTotal)}</td>
                <td />
                {ledger.people.map((person) => {
                  const personShare = rows
                    .filter((row) => row.section === section)
                    .reduce((sum, row) => sum + (row.shares[person.id] || 0), 0);
                  return <td key={person.id}>{formatMoney(personShare)}</td>;
                })}
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href={import.meta.env.BASE_URL} aria-label="Split Ledger home">
          <span className="brand-mark" aria-hidden="true"><span /><span /></span>
          <span>split<span className="brand-light">ledger</span></span>
        </a>
        <div className="topbar-actions">
          <div className="history-controls" aria-label="Undo and redo">
            <button
              className="history-button"
              type="button"
              aria-label="Undo"
              title="Undo (Ctrl/⌘ Z)"
              disabled={!history.past.length}
              onClick={undo}
            >
              <span className="history-icon" aria-hidden="true">↶</span><span className="history-label">Undo</span>
            </button>
            <button
              className="history-button"
              type="button"
              aria-label="Redo"
              title="Redo (Ctrl Y / Ctrl/⌘ Shift Z)"
              disabled={!history.future.length}
              onClick={redo}
            >
              <span className="history-icon" aria-hidden="true">↷</span><span className="history-label">Redo</span>
            </button>
          </div>
          <label className="currency-control">
            <span>Currency</span>
            <select
              aria-label="Currency"
              value={ledger.currency}
              onChange={(event) => setLedger((current) => ({ ...current, currency: event.target.value }))}
            >
              {currencyOptions.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
            </select>
          </label>
          <button className="reset-button" type="button" onClick={resetExample}>Reset example</button>
        </div>
      </header>

      <div className="content">
        <section className="page-intro">
          <div className="intro-copy">
            <div className="eyebrow"><span className="status-dot" /> SHARED EXPENSES</div>
            <h1>Pine Lake Weekend</h1>
            <p className="date-line"><span aria-hidden="true">▦</span> Saturday, June 20, 2026 <span className="date-divider">·</span> Your group ledger</p>
          </div>
          <div className="discount-setting">
            <div className="discount-setting-copy">
              <span className="setting-icon" aria-hidden="true">%</span>
              <div><strong>Default discount</strong><small>Applied to new item charges</small></div>
            </div>
            <label className="percent-input">
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                aria-label="Default discount percentage"
                value={ledger.defaultDiscount}
                onChange={(event) => updateDefaultDiscount(event.target.value)}
              />
              <span>%</span>
            </label>
          </div>
        </section>

        <section className="overview-grid" aria-label="Expense overview">
          <article className="overview-card total-card">
            <div className="card-topline"><span>Total expenses</span><span className="card-icon" aria-hidden="true">↗</span></div>
            <strong className="main-total">{formatMoney(totals.total)}</strong>
            <span className="card-caption">{rows.length} expense{rows.length === 1 ? '' : 's'} across 2 sections</span>
          </article>
          <article className="overview-card">
            <div className="card-topline"><span>Trip subtotal</span><span className="mini-icon" aria-hidden="true">▤</span></div>
            <strong>{formatMoney(totals.trip)}</strong>
            <span className="card-caption">Travel costs, after discounts</span>
          </article>
          <article className="overview-card">
            <div className="card-topline"><span>People</span><span className="mini-icon" aria-hidden="true">♧</span></div>
            <strong>{ledger.people.length}</strong>
            <span className="card-caption">Drag columns to reorder</span>
          </article>
        </section>

        <div className="ledger-card">
          <div className="ledger-card-heading">
            <div>
              <h2>Expense ledger</h2>
              <p>Track who paid, apply discounts, and decide how every item is shared.</p>
            </div>
            <div className="legend"><span className="legend-check">✓</span> Included in split <span className="legend-divider" /> Adjust the ratio</div>
          </div>
          {renderSection('trip', 'Trip expenses', 'Cabin, activities, and other weekend costs.')}
          {renderSection('shared', 'Shared expenses', 'Additional group expenses, split by the selected people.')}
        </div>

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
                {ledger.people.map((person) => {
                  const balance = totals.people[person.id]?.balance || 0;
                  return (
                    <tr key={person.id}>
                      <td><span className="person-avatar" style={{ '--avatar-color': person.color }}>{person.name.slice(0, 1).toUpperCase()}</span><strong>{person.name}</strong></td>
                      <td>{formatMoney(totals.people[person.id]?.paid || 0)}</td>
                      <td>{formatMoney(totals.people[person.id]?.share || 0)}</td>
                      <td className={balance > 0 ? 'balance-positive' : balance < 0 ? 'balance-negative' : ''}>
                        {balance > 0 ? '+' : balance < 0 ? '−' : ''}{formatMoney(Math.abs(balance))}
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

        <footer className="page-footer">
          <span>Changes save automatically on this device.</span>
          <span>Made for sharing the math, not the stress.</span>
        </footer>
      </div>

      {addingPerson && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setAddingPerson(false);
        }}>
          <form className="add-person-dialog" onSubmit={addPerson}>
            <button className="dialog-close" type="button" aria-label="Close" onClick={() => setAddingPerson(false)}>×</button>
            <span className="dialog-kicker">YOUR GROUP</span>
            <h2>Add a person</h2>
            <p>They’ll be available for new splits. Existing expenses won’t change.</p>
            <label htmlFor="new-person-name">Name</label>
            <input
              id="new-person-name"
              autoFocus
              maxLength={24}
              placeholder="e.g. Alex"
              value={newPersonName}
              onChange={(event) => setNewPersonName(event.target.value)}
            />
            <button className="button button-primary dialog-submit" type="submit" disabled={!newPersonName.trim()}>Add person</button>
          </form>
        </div>
      )}
      {notice && <div className="notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}
    </main>
  );
}

export default App;
