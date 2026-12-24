export const HISTORY_LIMIT = 50;

export function getHistoryEntries(history) {
  const states = [...history.past, history.present, ...history.future];
  const currentIndex = history.past.length;
  const undo = [];
  for (let targetIndex = currentIndex - 1; targetIndex >= 0; targetIndex -= 1) {
    const state = states[targetIndex + 1];
    undo.push({
      targetIndex,
      description: state?.action?.description || 'Previous action',
    });
  }
  const redo = [];
  for (let targetIndex = currentIndex + 1; targetIndex < states.length; targetIndex += 1) {
    const state = states[targetIndex];
    redo.push({
      targetIndex,
      description: state?.action?.description || 'Next action',
    });
  }
  return { undo, redo };
}

export function jumpToHistory(history, targetIndex) {
  const states = [...history.past, history.present, ...history.future];
  const currentIndex = history.past.length;
  if (
    !Number.isInteger(targetIndex)
    || targetIndex < 0
    || targetIndex >= states.length
    || targetIndex === currentIndex
  ) {
    return history;
  }
  const target = states[targetIndex];
  const focusTabId = targetIndex < currentIndex
    ? states[targetIndex + 1]?.action?.tabId
    : target.action?.tabId;
  const activeTabId = target.tabs.some((tab) => tab.id === focusTabId)
    ? focusTabId
    : target.tabs.some((tab) => tab.id === target.activeTabId)
      ? target.activeTabId
      : target.tabs[0]?.id;
  return {
    present: { ...target, activeTabId },
    past: states.slice(0, targetIndex).slice(-HISTORY_LIMIT),
    future: states.slice(targetIndex + 1).slice(0, HISTORY_LIMIT),
  };
}

function valuesEqual(left, right) {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    return left.every((value, index) => valuesEqual(value, right[index]));
  }
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => (
    Object.prototype.hasOwnProperty.call(right, key)
    && valuesEqual(left[key], right[key])
  ));
}

function isValidLedger(ledger) {
  return Boolean(
    ledger
    && typeof ledger === 'object'
    && !Array.isArray(ledger)
    && Array.isArray(ledger.people)
    && Array.isArray(ledger.expenses)
    && Array.isArray(ledger.groups),
  );
}

function isValidHistoryState(state) {
  return Boolean(
    state
    && typeof state === 'object'
    && !Array.isArray(state)
    && typeof state.activeTabId === 'string'
    && Array.isArray(state.tabs)
    && state.tabs.length > 0
    && state.tabs.every((tab) => (
      tab
      && typeof tab === 'object'
      && typeof tab.id === 'string'
      && isValidLedger(tab.ledger)
    )),
  );
}

export function restorePersistedHistory(record, workspacePresent) {
  if (!record || typeof record !== 'object' || record.version !== 1) return null;
  const history = record.history;
  if (!history || typeof history !== 'object') return null;
  const { present, past, future } = history;
  if (!isValidHistoryState(present) || !isValidHistoryState(workspacePresent)) return null;
  if (!Array.isArray(past) || !Array.isArray(future)) return null;
  if (past.length + future.length > HISTORY_LIMIT) return null;
  if (!past.every(isValidHistoryState) || !future.every(isValidHistoryState)) return null;
  if (present.activeTabId !== workspacePresent.activeTabId) return null;
  if (!valuesEqual(present.tabs, workspacePresent.tabs)) return null;
  const presentAction = present.action
    && typeof present.action === 'object'
    && typeof present.action.description === 'string'
    ? present.action
    : workspacePresent.action;
  return {
    present: {
      ...present,
      activeTabId: workspacePresent.activeTabId,
      action: presentAction,
    },
    past,
    future,
  };
}
