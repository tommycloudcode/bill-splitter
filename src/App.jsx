import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  allocateShares,
  duplicateExpenseAfter,
  insertExpenseAtGroupPosition,
  insertPersonAtPosition,
  moveExpenseToGroup,
  moveExpenseToPosition,
  moveGroupToPosition,
  movePersonToPosition,
  removeExpenseGroup,
  toCents,
} from './ledger.js';

const HISTORY_LIMIT = 50;
const HISTORY_GROUP_WINDOW_MS = 750;
const GROUP_DRAG_TYPE = 'application/x-split-ledger-group';

const initialPeople = [
  { id: 'avery', name: 'Avery', color: '#6678db' },
  { id: 'jordan', name: 'Jordan', color: '#28a58d' },
  { id: 'quinn', name: 'Quinn', color: '#e3a347' },
];

const initialExpenses = [
  { id: 'cabin', groupId: 'trip', name: 'Lakeside cabin', amount: 1280, discount: 192, payer: 'quinn', ratios: { avery: 1, quinn: 1 } },
  { id: 'groceries', groupId: 'trip', name: 'Market groceries', amount: 346.80, discount: 52.02, payer: 'quinn', ratios: { avery: 1, quinn: 1 } },
  { id: 'lantern', groupId: 'trip', name: 'Solar lantern', amount: 86.50, discount: 12.98, payer: 'quinn', ratios: { avery: 1, quinn: 1 } },
  { id: 'kayak', groupId: 'trip', name: 'Kayak rental', amount: 420, discount: 63, payer: 'quinn', ratios: { avery: 1 } },
  { id: 'parking', groupId: 'trip', name: 'Parking pass', amount: 90, discount: 13.50, payer: 'quinn', ratios: { quinn: 1 } },
  { id: 'nature-walk', groupId: 'trip', name: 'Guided nature walk', amount: 540, discount: 81, payer: 'quinn', ratios: { avery: 1 } },
  { id: 'checkout', groupId: 'trip', name: 'Late checkout', amount: 180, discount: 27, payer: 'quinn', ratios: { jordan: 1 } },
  { id: 'bbq', groupId: 'shared', name: 'Campfire barbecue', amount: 268.40, discount: 0, payer: 'quinn', ratios: { avery: 1, jordan: 1, quinn: 1 } },
  { id: 'picnic', groupId: 'shared', name: 'Picnic lunch', amount: 315.60, discount: 0, payer: 'avery', ratios: { avery: 1, jordan: 1, quinn: 1 } },
  { id: 'cafe', groupId: 'shared', name: 'Cafe drinks', amount: 126, discount: 0, payer: 'jordan', ratios: { avery: 1, jordan: 1, quinn: 1 } },
  { id: 'bakery', groupId: 'shared', name: 'Local bakery treats', amount: 84, discount: 0, payer: 'avery', ratios: { avery: 1, jordan: 1, quinn: 1 } },
];

const defaultLedger = {
  title: 'Pine Lake Weekend',
  date: '2026-06-20',
  people: initialPeople,
  expenses: initialExpenses,
  groups: [
    { id: 'trip', name: 'Trip expenses' },
    { id: 'shared', name: 'Shared expenses' },
  ],
  defaultGroupId: 'trip',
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
    let groups = Array.isArray(parsed.groups) ? parsed.groups : defaultLedger.groups;
    let defaultGroupId = typeof parsed.defaultGroupId === 'string'
      && groups.some((group) => group.id === parsed.defaultGroupId)
      ? parsed.defaultGroupId
      : groups.find((group) => group.id === 'ungrouped')?.id;
    if (!defaultGroupId) {
      groups = [{ id: 'ungrouped', name: 'Ungrouped' }, ...groups];
      defaultGroupId = 'ungrouped';
    }
    const groupIds = new Set(groups.map((group) => group.id));
    const expenses = parsed.expenses.map((expense) => {
      const { section, ...rest } = expense;
      const savedGroupId = expense.groupId ?? section ?? defaultGroupId;
      return {
        ...rest,
        groupId: groupIds.has(savedGroupId) ? savedGroupId : defaultGroupId,
      };
    });
    const title = typeof parsed.title === 'string' && parsed.title.trim()
      ? parsed.title
      : defaultLedger.title;
    const date = typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
      ? parsed.date
      : defaultLedger.date;
    return { ...defaultLedger, ...parsed, title, date, groups, defaultGroupId, expenses };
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
  return (amount) => {
    const formatted = `${symbols[currency] || currency}${(Math.abs(amount) / 100).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
    return amount < 0 ? `(${formatted})` : formatted;
  };
}

function formatLedgerDate(value) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.valueOf())) return value;
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatCharge(amount) {
  const formatted = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `(${formatted})` : formatted;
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
  const datePickerRef = useRef(null);
  const [newPersonName, setNewPersonName] = useState('');
  const [addingPerson, setAddingPerson] = useState(false);
  const [personInsertionBeforeId, setPersonInsertionBeforeId] = useState(null);
  const [groupRemoval, setGroupRemoval] = useState(null);
  const [draggedPerson, setDraggedPerson] = useState(null);
  const draggedPersonRef = useRef(null);
  const [draggedExpense, setDraggedExpense] = useState(null);
  const [draggedGroup, setDraggedGroup] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const draggedGroupRef = useRef(null);
  const [editingAmount, setEditingAmount] = useState(null);
  const [editingRatio, setEditingRatio] = useState(null);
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

  function openDatePicker() {
    const input = datePickerRef.current;
    if (!input) return;
    if (typeof input.showPicker === 'function') input.showPicker();
    else input.click();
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
    const totalCents = toCents(expense.amount) - toCents(expense.discount);
    const shares = allocateShares(totalCents, ledger.people, expense.ratios || {});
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
      charge: rows.reduce((sum, row) => sum + toCents(row.amount), 0),
      discount: rows.reduce((sum, row) => sum + toCents(row.discount), 0),
    };
  }, [rows, ledger.people]);

  function updateExpense(id, updater, groupKey = null) {
    setLedger((current) => ({
      ...current,
      expenses: current.expenses.map((expense) => expense.id === id ? updater(expense) : expense),
    }), groupKey);
  }

  function updateAmount(id, value) {
    const amount = roundMoney(value);
    updateExpense(id, (expense) => ({
      ...expense,
      amount,
      discount: expense.discountMode === 'default'
        ? amount > 0 ? roundMoney(amount * ledger.defaultDiscount / 100) : 0
        : Math.min(expense.discount, Math.max(0, amount)),
    }), `amount:${id}`);
  }

  function finishAmountEdit(id) {
    const draft = editingAmount?.id === id ? editingAmount.value.trim() : '';
    setEditingAmount(null);
    if (!draft || !Number.isFinite(Number(draft))) {
      setNotice('Enter a valid charge amount.');
      return;
    }
    updateAmount(id, Number(draft));
  }

  function finishRatioEdit(expense, personId) {
    if (editingRatio?.expenseId !== expense.id || editingRatio.personId !== personId) return;
    const draft = editingRatio.value.trim();
    const ratio = draft === '' ? 0 : Number(draft);
    setEditingRatio(null);
    if (
      !Number.isFinite(ratio)
      || ratio < 0
      || (draft !== '' && !/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(draft))
    ) {
      setNotice('Enter a non-negative split ratio with no more than 2 decimal places.');
      return;
    }
    if (ratio === 0 && !ledger.people.some((person) => (
      person.id !== personId && Number(expense.ratios?.[person.id]) > 0
    ))) {
      setNotice('At least one person must remain included in the split.');
      return;
    }
    updateExpense(expense.id, (current) => ({
      ...current,
      ratios: { ...current.ratios, [personId]: ratio },
    }), `ratio:${expense.id}:${personId}`);
  }

  function updateDiscount(id, value) {
    updateExpense(id, (expense) => ({
      ...expense,
      discount: Math.min(Math.max(0, roundMoney(value)), Math.max(0, expense.amount)),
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

  function addExpense(groupId = ledger.defaultGroupId, beforeExpenseId = null) {
    const ratios = Object.fromEntries(ledger.people.map((person) => [person.id, 1]));
    const expense = {
      id: makeId('expense'),
      groupId,
      name: '',
      amount: 0,
      discount: 0,
      discountMode: 'default',
      payer: ledger.people[0]?.id || '',
      ratios,
    };
    setLedger((current) => ({
      ...current,
      expenses: insertExpenseAtGroupPosition(current.expenses, expense, beforeExpenseId),
    }));
    const groupName = ledger.groups.find((group) => group.id === groupId)?.name || 'the selected group';
    setNotice(`Expense added to ${groupName}. Enter the item details below.`);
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

  function renameGroup(groupId, name) {
    setLedger((current) => ({
      ...current,
      groups: current.groups.map((group) => group.id === groupId ? { ...group, name } : group),
    }), `group-name:${groupId}`);
  }

  function renameLedgerTitle(title) {
    setLedger((current) => current.title === title ? current : { ...current, title }, 'ledger-title');
  }

  function addGroup() {
    const group = { id: makeId('group'), name: 'New group' };
    setLedger((current) => ({ ...current, groups: [...current.groups, group] }));
  }

  function finalizeGroupRemoval(groupId, targetGroupId = null) {
    const group = ledger.groups.find((item) => item.id === groupId);
    if (!group) return;
    const groupExpenses = ledger.expenses.filter((expense) => expense.groupId === groupId);
    const targetGroup = targetGroupId
      ? ledger.groups.find((item) => item.id === targetGroupId && item.id !== groupId)
      : null;
    if (targetGroupId && !targetGroup) {
      setNotice('Choose an existing group to move the items into.');
      return;
    }

    const fallbackGroup = ledger.groups.length === 1
      ? { id: makeId('group'), name: 'Ungrouped' }
      : null;
    const newDefaultName = ledger.defaultGroupId === groupId
      ? ledger.groups.find((item) => item.id !== groupId)?.name || fallbackGroup?.name
      : null;
    setLedger((current) => {
      const updated = removeExpenseGroup(
        current.groups,
        current.expenses,
        groupId,
        current.defaultGroupId,
        targetGroupId,
      );
      if (updated.groups === current.groups) return current;
      return updated.groups.length || !fallbackGroup
        ? { ...current, ...updated }
        : { ...current, ...updated, groups: [fallbackGroup], defaultGroupId: fallbackGroup.id };
    });
    const removalNotice = targetGroup
      ? `${groupExpenses.length} item${groupExpenses.length === 1 ? '' : 's'} moved to "${targetGroup.name}".`
      : groupExpenses.length
      ? `${groupExpenses.length} item${groupExpenses.length === 1 ? '' : 's'} deleted.`
      : 'Group removed.';
    setNotice(`${removalNotice}${newDefaultName ? ` ${newDefaultName} is now the default group.` : ''}`);
    setGroupRemoval(null);
  }

  function removeGroup(groupId) {
    const group = ledger.groups.find((item) => item.id === groupId);
    if (!group) return;
    const groupExpenses = ledger.expenses.filter((expense) => expense.groupId === groupId);
    if (!groupExpenses.length) {
      finalizeGroupRemoval(groupId);
      return;
    }
    const firstDestination = ledger.groups.find((item) => item.id !== groupId);
    setGroupRemoval({
      groupId,
      targetGroupId: firstDestination?.id || '',
    });
  }

  function clearExpenseDrag() {
    setDraggedExpense(null);
    setDropTarget(null);
  }

  function clearGroupDrag() {
    draggedGroupRef.current = null;
    setDraggedGroup(null);
    setDropTarget(null);
  }

  function getDraggedGroupId(event) {
    return draggedGroupRef.current
      || event.dataTransfer.getData(GROUP_DRAG_TYPE)
      || null;
  }

  function isGroupDrag(event) {
    return Boolean(
      getDraggedGroupId(event)
      || Array.from(event.dataTransfer.types || []).includes(GROUP_DRAG_TYPE),
    );
  }

  function getExpenseDropPosition(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
  }

  function getGroupDropPosition(event) {
    const section = event.currentTarget.closest('.ledger-section') || event.currentTarget;
    const bounds = section.getBoundingClientRect();
    return event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
  }

  function handleExpenseDrop(event, targetExpense) {
    event.preventDefault();
    event.stopPropagation();
    const expenseId = draggedExpense || event.dataTransfer.getData('text/plain');
    const position = getExpenseDropPosition(event);
    clearExpenseDrag();
    if (!expenseId || expenseId === targetExpense.id) return;

    setLedger((current) => {
      const source = current.expenses.find((expense) => expense.id === expenseId);
      const target = current.expenses.find((expense) => expense.id === targetExpense.id);
      if (!source || !target) return current;
      const expenses = moveExpenseToPosition(current.expenses, expenseId, target.id, position);
      return expenses === current.expenses ? current : { ...current, expenses };
    });
  }

  function handleGroupDrop(event, groupId, allowExpenseDrop = false) {
    const sourceGroupId = getDraggedGroupId(event);
    if (!sourceGroupId && !allowExpenseDrop) return;
    event.preventDefault();
    event.stopPropagation();
    if (sourceGroupId) {
      const position = getGroupDropPosition(event);
      clearGroupDrag();
      if (sourceGroupId === groupId) return;
      setLedger((current) => {
        const groups = moveGroupToPosition(current.groups, sourceGroupId, groupId, position);
        return groups === current.groups ? current : { ...current, groups };
      });
      return;
    }
    const expenseId = draggedExpense || event.dataTransfer.getData('text/plain');
    clearExpenseDrag();
    if (!expenseId) return;
    setLedger((current) => {
      const expenses = moveExpenseToGroup(current.expenses, expenseId, groupId);
      return expenses === current.expenses ? current : { ...current, expenses };
    });
  }

  function addPerson(event) {
    event.preventDefault();
    const name = newPersonName.trim();
    if (!name) return;
    const person = { id: makeId('person'), name, color: '#8a6dd7' };
    setLedger((current) => ({
      ...current,
      people: insertPersonAtPosition(current.people, person, personInsertionBeforeId),
      expenses: current.expenses.map((expense) => ({
        ...expense,
        ratios: { ...expense.ratios, [person.id]: 0 },
      })),
    }));
    setNewPersonName('');
    setAddingPerson(false);
    setPersonInsertionBeforeId(null);
  }

  function openAddPersonDialog(beforePersonId = null) {
    setPersonInsertionBeforeId(beforePersonId);
    setAddingPerson(true);
  }

  function closeAddPersonDialog() {
    setAddingPerson(false);
    setPersonInsertionBeforeId(null);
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

  function clearPersonDrag() {
    draggedPersonRef.current = null;
    setDraggedPerson(null);
    setDropTarget(null);
  }

  function getPersonDropPosition(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return event.clientX < bounds.left + bounds.width / 2 ? 'before' : 'after';
  }

  function reorderPeople(targetId, position) {
    const personId = draggedPersonRef.current || draggedPerson;
    if (!personId) return;
    setLedger((current) => {
      const people = movePersonToPosition(current.people, personId, targetId, position);
      if (people === current.people) return current;
      return { ...current, people };
    });
    clearPersonDrag();
  }

  function resetExample() {
    setLedger({
      ...defaultLedger,
      people: defaultLedger.people.map((person) => ({ ...person })),
      groups: defaultLedger.groups.map((group) => ({ ...group })),
      expenses: defaultLedger.expenses.map((expense) => ({ ...expense, ratios: { ...expense.ratios } })),
    });
    setNotice('Example ledger restored.');
  }

  const renderExpenseRow = (expense) => {
    const row = rows.find((item) => item.id === expense.id);
    const isEditingAmount = editingAmount?.id === expense.id;
    const isDropTarget = dropTarget?.type === 'expense' && dropTarget.expenseId === expense.id;
    return (
      <tr
        key={expense.id}
        className={`expense-row ${isDropTarget ? `drop-${dropTarget.position}` : ''} ${draggedExpense === expense.id ? 'is-dragging' : ''}`}
        onDragOver={(event) => {
          if (!draggedExpense) return;
          event.preventDefault();
          if (draggedExpense === expense.id) {
            setDropTarget(null);
            return;
          }
          const position = getExpenseDropPosition(event);
          setDropTarget((current) => (
            current?.type === 'expense'
              && current.expenseId === expense.id
              && current.position === position
              ? current
              : { type: 'expense', expenseId: expense.id, groupId: expense.groupId, position }
          ));
        }}
        onDrop={(event) => {
          if (isGroupDrag(event)) return;
          handleExpenseDrop(event, expense);
        }}
      >
        <td className="item-cell">
          <button
            className="expense-drag-handle"
            type="button"
            draggable
            aria-label={`Drag ${expense.name || 'expense'} to reorder or move between groups`}
            title="Drop above or below a row to place the item there, or on a group heading to append it"
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', expense.id);
              setDraggedExpense(expense.id);
              setDropTarget(null);
            }}
            onDragEnd={clearExpenseDrag}
          >
            <span className="drag-grip" aria-hidden="true">⠿</span>
          </button>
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
            className="money-input charge-input"
            type="text"
            inputMode={isEditingAmount ? 'decimal' : 'none'}
            readOnly={!isEditingAmount}
            value={isEditingAmount ? editingAmount.value : formatCharge(expense.amount)}
            onFocus={(event) => {
              setEditingAmount({ id: expense.id, value: String(expense.amount) });
              event.currentTarget.select();
            }}
            onChange={(event) => setEditingAmount((current) => current?.id === expense.id
              ? { ...current, value: event.target.value }
              : current)}
            onBlur={() => finishAmountEdit(expense.id)}
          />
        </td>
        <td>
          <label className="sr-only" htmlFor={`discount-${expense.id}`}>Discount amount</label>
          <input
            id={`discount-${expense.id}`}
            className="money-input discount-input"
            type="number"
            min="0"
            max={Math.max(0, expense.amount)}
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
          const isEditingRatio = editingRatio?.expenseId === expense.id
            && editingRatio.personId === person.id;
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
                  min="0"
                  step="0.01"
                  value={isEditingRatio ? editingRatio.value : ratio > 0 ? ratio : ''}
                  disabled={ratio <= 0 && !isEditingRatio}
                  aria-label={`${person.name} split ratio`}
                  title="Share ratio (1 means one equal share)"
                  onFocus={() => setEditingRatio({
                    expenseId: expense.id,
                    personId: person.id,
                    value: String(ratio),
                  })}
                  onChange={(event) => setEditingRatio((current) => (
                    current?.expenseId === expense.id && current.personId === person.id
                      ? { ...current, value: event.target.value }
                      : current
                  ))}
                  onBlur={() => finishRatioEdit(expense, person.id)}
                />
                <span className="share-amount">{ratio > 0 ? formatMoney(row.shares[person.id] || 0) : '—'}</span>
              </div>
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

  const expenseTableMinWidth = Math.max(900, 614 + ledger.people.length * 130);

  const renderExpenseHeader = () => (
    <div className="table-scroll">
      <table className="expense-table" style={{ minWidth: `${expenseTableMinWidth}px` }}>
        {renderExpenseColumns()}
        <thead>
          <tr>
            <th className="item-heading">Item</th>
            <th>Charge</th>
            <th>Discount</th>
            <th>Total</th>
            <th>Paid by</th>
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
          <tr className="ratio-hint-row">
            <th colSpan={5}>Split ratio <span>· 1 = one equal share</span></th>
            <th colSpan={ledger.people.length + 1}>
              <button className="add-person-link" type="button" onClick={() => openAddPersonDialog()}>＋ Add person</button>
            </th>
          </tr>
        </thead>
      </table>
    </div>
  );

  const renderExpenseColumns = () => (
    <colgroup>
      <col className="item-column" />
      <col className="charge-column" />
      <col className="discount-column" />
      <col className="total-column" />
      <col className="payer-column" />
      {ledger.people.map((person) => <col className="person-column" key={person.id} />)}
      <col className="action-column" />
    </colgroup>
  );

  const renderGroup = (group, groupIndex) => {
    const groupId = group.id;
    const expenses = ledger.expenses.filter((expense) => expense.groupId === groupId);
    const groupRows = rows.filter((row) => row.groupId === groupId);
    const groupTotal = groupRows.reduce((sum, row) => sum + row.totalCents, 0);
    const groupCharge = expenses.reduce((sum, expense) => sum + toCents(expense.amount), 0);
    const groupDiscount = expenses.reduce((sum, expense) => sum + toCents(expense.discount), 0);
    const dropKey = `group:${groupId}`;
    const isExpenseGroupTarget = draggedExpense
      && dropTarget?.type === 'group'
      && dropTarget.groupId === groupId;
    const groupDropPosition = draggedGroup
      && dropTarget?.type === 'group'
      && dropTarget.groupId === groupId
      ? dropTarget.position
      : null;
    const groupDropAfterGrandTotal = groupDropPosition === 'after'
      && groupIndex === ledger.groups.length - 1;
    const sectionDropPosition = groupDropAfterGrandTotal ? null : groupDropPosition;
    const insertionRows = expenses.length
      ? expenses.flatMap((expense) => [
        <tr className="row-insertion-row" key={`insert-before-${expense.id}`}>
          <td className="row-insertion-cell" colSpan={ledger.people.length + 6}>
            <button
              className="row-insert-button"
              type="button"
              aria-label={`Add item to ${group.name} before ${expense.name || 'this item'}`}
              title="Add item at this position"
              onClick={() => addExpense(groupId, expense.id)}
            >＋</button>
          </td>
        </tr>,
        renderExpenseRow(expense),
      ])
      : null;
    return (
      <section
        className={`ledger-section ${draggedGroup === groupId ? 'is-dragging' : ''} ${sectionDropPosition ? `group-drop-${sectionDropPosition}` : ''}`}
        key={dropKey}
        onDragOver={(event) => {
          if (!isGroupDrag(event)) return;
          event.preventDefault();
          const sourceGroupId = getDraggedGroupId(event);
          if (sourceGroupId === groupId) {
            setDropTarget(null);
            return;
          }
          const position = getGroupDropPosition(event);
          setDropTarget((current) => (
            current?.type === 'group'
              && current.groupId === groupId
              && current.position === position
              ? current
              : { type: 'group', groupId, position }
          ));
        }}
        onDrop={(event) => handleGroupDrop(event, groupId)}
      >
        <div
          className={`section-heading group-drop-target ${isExpenseGroupTarget ? 'is-drop-target' : ''}`}
          onDragOver={(event) => {
            if (isGroupDrag(event)) return;
            event.preventDefault();
            if (!draggedExpense && !draggedGroup) return;
            const position = 'after';
            setDropTarget((current) => (
              current?.type === 'group'
                && current.groupId === groupId
                && current.position === position
                ? current
                : { type: 'group', groupId, position }
            ));
          }}
          onDrop={(event) => handleGroupDrop(event, groupId, true)}
        >
          <div>
            <div className="section-title-row">
              <button
                className="group-drag-handle"
                type="button"
                draggable
                aria-label={`Drag ${group.name} group to reorder`}
                title="Drag to reorder groups"
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData(GROUP_DRAG_TYPE, groupId);
                  event.dataTransfer.setData('text/plain', groupId);
                  draggedGroupRef.current = groupId;
                  setDraggedGroup(groupId);
                  setDropTarget(null);
                }}
                onDragEnd={clearGroupDrag}
              >
                <span className="drag-grip" aria-hidden="true">⠿</span>
              </button>
              <input
                className="group-name-input"
                aria-label="Group name"
                maxLength={32}
                value={group.name}
                onChange={(event) => renameGroup(groupId, event.target.value)}
                onBlur={(event) => {
                  if (!event.currentTarget.value.trim()) renameGroup(groupId, 'New group');
                }}
              />
              <button
                className="icon-button remove-group"
                type="button"
                aria-label={`Remove ${group.name} group`}
                title="Remove group"
                onClick={() => removeGroup(groupId)}
              >
                ×
              </button>
              <span className="row-count">{expenses.length} items</span>
              <span className="group-total">{formatMoney(groupTotal)}</span>
            </div>
            <p>Drop an item here to append it; drop a group anywhere to reorder.</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="expense-table" style={{ minWidth: `${expenseTableMinWidth}px` }}>
            {renderExpenseColumns()}
            <tbody>
              {expenses.length ? (
                <>
                  {insertionRows}
                  <tr className="row-insertion-row" key={`insert-after-${expenses[expenses.length - 1].id}`}>
                    <td className="row-insertion-cell" colSpan={ledger.people.length + 6}>
                      <button
                        className="row-insert-button"
                        type="button"
                        aria-label={`Add item to the end of ${group.name}`}
                        title="Add item at this position"
                        onClick={() => addExpense(groupId)}
                      >＋</button>
                    </td>
                  </tr>
                </>
              ) : (
                <tr className="empty-row">
                  <td colSpan={ledger.people.length + 6}>
                    No items in this group yet.
                    <button className="empty-add-row" type="button" onClick={() => addExpense(groupId)}>
                      ＋ Add first item
                    </button>
                  </td>
                </tr>
              )}
              <tr className="subtotal-row">
                <td>Subtotal</td>
                <td>{formatMoney(groupCharge)}</td>
                <td className="discount-total">−{formatMoney(groupDiscount)}</td>
                <td>{formatMoney(groupTotal)}</td>
                <td />
                {ledger.people.map((person) => {
                  const personShare = groupRows.reduce((sum, row) => sum + (row.shares[person.id] || 0), 0);
                  return <td key={person.id}>{formatMoney(personShare)}</td>;
                })}
                <td />
              </tr>
              {groupIndex === ledger.groups.length - 1 && (
                <tr className={`grand-total-row ${groupDropAfterGrandTotal ? 'group-drop-after-last' : ''}`}>
                  <td>Grand Total</td>
                  <td>{formatMoney(totals.charge)}</td>
                  <td className="discount-total">−{formatMoney(totals.discount)}</td>
                  <td>{formatMoney(totals.total)}</td>
                  <td />
                  {ledger.people.map((person) => (
                    <td key={person.id}>{formatMoney(totals.people[person.id]?.share || 0)}</td>
                  ))}
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  const groupRemovalGroup = groupRemoval
    ? ledger.groups.find((group) => group.id === groupRemoval.groupId)
    : null;
  const groupRemovalTargets = groupRemoval
    ? ledger.groups.filter((group) => group.id !== groupRemoval.groupId)
    : [];
  const groupRemovalItemCount = groupRemoval
    ? ledger.expenses.filter((expense) => expense.groupId === groupRemoval.groupId).length
    : 0;
  let dragFeedback = '';
  if (draggedPerson && dropTarget?.type === 'person') {
    const source = ledger.people.find((person) => person.id === draggedPerson);
    const targetPeople = ledger.people.filter((person) => person.id !== draggedPerson);
    const targetIndex = targetPeople.findIndex((person) => person.id === dropTarget.personId);
    if (source && targetIndex >= 0) {
      const insertionIndex = targetIndex + (dropTarget.position === 'after' ? 1 : 0);
      const previous = targetPeople[insertionIndex - 1];
      const next = targetPeople[insertionIndex];
      const location = previous && next
        ? `between "${previous.name}" and "${next.name}"`
        : next
          ? `at the start, before "${next.name}"`
          : previous
            ? `at the end, after "${previous.name}"`
            : 'as the only person';
      dragFeedback = `Drop "${source.name}" ${location} in the people columns.`;
    }
  } else if (draggedExpense && dropTarget?.type === 'expense') {
    const source = ledger.expenses.find((expense) => expense.id === draggedExpense);
    const targetGroup = ledger.groups.find((group) => group.id === dropTarget.groupId);
    const targetGroupExpenses = ledger.expenses.filter((expense) => (
      expense.groupId === dropTarget.groupId && expense.id !== draggedExpense
    ));
    const targetIndex = targetGroupExpenses.findIndex((expense) => expense.id === dropTarget.expenseId);
    if (source && targetGroup && targetIndex >= 0) {
      const insertionIndex = targetIndex + (dropTarget.position === 'after' ? 1 : 0);
      const previous = targetGroupExpenses[insertionIndex - 1];
      const next = targetGroupExpenses[insertionIndex];
      const itemName = (expense) => expense?.name?.trim() || 'unnamed item';
      const location = previous && next
        ? `between "${itemName(previous)}" and "${itemName(next)}"`
        : next
          ? `at the start, before "${itemName(next)}"`
          : previous
            ? `at the end, after "${itemName(previous)}"`
            : 'as the only item';
      dragFeedback = `Drop "${itemName(source)}" in "${targetGroup.name}" ${location}.`;
    }
  } else if (draggedExpense && dropTarget?.type === 'group') {
    const source = ledger.expenses.find((expense) => expense.id === draggedExpense);
    const targetGroup = ledger.groups.find((group) => group.id === dropTarget.groupId);
    if (source && targetGroup) {
      dragFeedback = `Drop "${source.name?.trim() || 'unnamed item'}" to append it to "${targetGroup.name}".`;
    }
  } else if (draggedGroup && dropTarget?.type === 'group' && dropTarget.position) {
    const source = ledger.groups.find((group) => group.id === draggedGroup);
    const targetGroups = ledger.groups.filter((group) => group.id !== draggedGroup);
    const targetIndex = targetGroups.findIndex((group) => group.id === dropTarget.groupId);
    if (source && targetIndex >= 0) {
      const insertionIndex = targetIndex + (dropTarget.position === 'after' ? 1 : 0);
      const previous = targetGroups[insertionIndex - 1];
      const next = targetGroups[insertionIndex];
      const location = previous && next
        ? `between "${previous.name}" and "${next.name}"`
        : next
          ? `at the start, before "${next.name}"`
          : previous
            ? `at the end, after "${previous.name}"`
            : 'as the only group';
      dragFeedback = `Drop "${source.name}" ${location}.`;
    }
  }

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
            <input
              className="ledger-title-input"
              aria-label="Ledger title"
              title="Rename ledger title"
              maxLength={64}
              value={ledger.title}
              onChange={(event) => renameLedgerTitle(event.target.value)}
              onBlur={(event) => {
                const title = event.currentTarget.value.trim();
                renameLedgerTitle(title || defaultLedger.title);
              }}
            />
            <p className="date-line">
              <span className="ledger-date-picker">
                <span className="ledger-date-label">{formatLedgerDate(ledger.date)}</span>
                <button
                  className="date-picker-trigger"
                  type="button"
                  aria-label={`Change ledger date, ${formatLedgerDate(ledger.date)}`}
                  title="Choose date"
                  onClick={openDatePicker}
                >
                  ▦
                </button>
                <input
                  className="sr-only"
                  ref={datePickerRef}
                  type="date"
                  aria-label="Ledger date"
                  tabIndex={-1}
                  value={ledger.date}
                  onChange={(event) => {
                    if (event.target.value) {
                      setLedger((current) => ({ ...current, date: event.target.value }));
                    }
                  }}
                />
              </span>
              <span className="date-divider">·</span> Your group ledger
            </p>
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

        <div className="ledger-card">
          <div className="ledger-card-heading">
            <div>
              <h2>Expense ledger</h2>
              <p>Drop rows above or below another row to reorder or move them between groups. Use Add group to create groups.</p>
            </div>
            <div className="ledger-heading-actions">
              <div className="legend"><span className="legend-check">✓</span> Included in split <span className="legend-divider" /> Adjust the ratio</div>
              <button className="button button-light add-group" type="button" onClick={addGroup}>
                <span aria-hidden="true">＋</span> Add group
              </button>
            </div>
          </div>
          {renderExpenseHeader()}
          {ledger.groups.map(renderGroup)}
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

        <footer className="page-footer">
          <span>Changes save automatically on this device.</span>
          <span>Made for sharing the math, not the stress.</span>
        </footer>
      </div>

      {dragFeedback && <div className="drag-feedback" role="status">{dragFeedback}</div>}

      {groupRemoval && groupRemovalGroup && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setGroupRemoval(null);
        }}>
          <section
            className="add-person-dialog group-removal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-group-title"
            aria-describedby="remove-group-description"
          >
            <button className="dialog-close" type="button" aria-label="Close" onClick={() => setGroupRemoval(null)}>×</button>
            <span className="dialog-kicker">REMOVE GROUP</span>
            <h2 id="remove-group-title">Remove "{groupRemovalGroup.name}"?</h2>
            <p id="remove-group-description">
              This group contains {groupRemovalItemCount} item{groupRemovalItemCount === 1 ? '' : 's'}.
              {groupRemovalTargets.length
                ? ' Move them to another group or delete them permanently.'
                : ' There are no other groups to move them to, so deleting this group will delete its items.'}
            </p>
            {groupRemovalTargets.length > 0 && (
              <>
                <label htmlFor="group-move-target">Move items to</label>
                <select
                  id="group-move-target"
                  className="group-move-select"
                  autoFocus
                  value={groupRemoval.targetGroupId}
                  onChange={(event) => setGroupRemoval((current) => (
                    current ? { ...current, targetGroupId: event.target.value } : current
                  ))}
                >
                  {groupRemovalTargets.map((group) => (
                    <option key={group.id} value={group.id}>{group.name}</option>
                  ))}
                </select>
                <p className="group-move-note">Items will be appended after existing items in their original order.</p>
              </>
            )}
            <div className="group-removal-actions">
              <button className="button button-light" type="button" onClick={() => setGroupRemoval(null)}>Cancel</button>
              <button
                className="button button-danger"
                type="button"
                onClick={() => finalizeGroupRemoval(groupRemoval.groupId)}
              >
                Delete group and items
              </button>
              {groupRemovalTargets.length > 0 && (
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => finalizeGroupRemoval(groupRemoval.groupId, groupRemoval.targetGroupId)}
                >
                  Move items
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {addingPerson && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeAddPersonDialog();
        }}>
          <form className="add-person-dialog" onSubmit={addPerson}>
            <button className="dialog-close" type="button" aria-label="Close" onClick={closeAddPersonDialog}>×</button>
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
