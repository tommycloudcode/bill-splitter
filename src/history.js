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
