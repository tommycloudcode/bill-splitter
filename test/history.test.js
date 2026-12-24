import assert from 'node:assert/strict';
import test from 'node:test';
import { getHistoryEntries, jumpToHistory } from '../src/history.js';

function snapshot(label, description, tabId = 'a', tabIds = ['a'], activeTabId = tabId) {
  return {
    tabs: tabIds.map((id) => ({ id, ledger: { title: label } })),
    activeTabId,
    action: { tabId, description },
  };
}

test('lists undo entries newest-first and redo entries in redo order', () => {
  const history = {
    past: [
      snapshot('Start', 'Open ledger'),
      snapshot('Renamed', 'Rename ledger to “Renamed”'),
    ],
    present: snapshot('USD', 'Change currency to USD'),
    future: [
      snapshot('EUR', 'Change currency to EUR'),
      snapshot('Added', 'Add tab “Trip”'),
    ],
  };
  assert.deepEqual(getHistoryEntries(history), {
    undo: [
      { targetIndex: 1, description: 'Change currency to USD' },
      { targetIndex: 0, description: 'Rename ledger to “Renamed”' },
    ],
    redo: [
      { targetIndex: 3, description: 'Change currency to EUR' },
      { targetIndex: 4, description: 'Add tab “Trip”' },
    ],
  });
});

test('jumps to a past state and moves skipped states into redo', () => {
  const start = snapshot('Start', 'Open ledger');
  const renamed = snapshot('Renamed', 'Rename ledger');
  const usd = snapshot('USD', 'Change currency to USD');
  const eur = snapshot('EUR', 'Change currency to EUR');
  const history = {
    past: [start, renamed],
    present: usd,
    future: [eur],
  };
  const jumped = jumpToHistory(history, 0);
  assert.equal(jumped.present.tabs[0].ledger.title, 'Start');
  assert.equal(jumped.present.activeTabId, 'a');
  assert.deepEqual(jumped.past, []);
  assert.deepEqual(jumped.future, [renamed, usd, eur]);
  assert.equal(jumped.present.action.description, 'Open ledger');
});

test('jumps forward to a redo state and clears skipped future states', () => {
  const start = snapshot('Start', 'Open ledger');
  const renamed = snapshot('Renamed', 'Rename ledger');
  const usd = snapshot('USD', 'Change currency to USD');
  const eur = snapshot('EUR', 'Change currency to EUR');
  const history = {
    past: [start, renamed],
    present: usd,
    future: [eur],
  };
  const jumped = jumpToHistory(history, 3);
  assert.equal(jumped.present.tabs[0].ledger.title, 'EUR');
  assert.deepEqual(jumped.past, [start, renamed, usd]);
  assert.deepEqual(jumped.future, []);
});

test('jumping focuses the tab involved in the next affected operation', () => {
  const open = snapshot('Open', 'Open ledger', 'a', ['a'], 'a');
  const renamed = snapshot('Renamed', 'Rename ledger', 'a', ['a'], 'a');
  const added = snapshot('Added', 'Add tab b', 'b', ['a', 'b'], 'b');
  const edited = snapshot('Edited', 'Edit b', 'b', ['a', 'b'], 'b');
  const backward = jumpToHistory({
    past: [open, renamed, added],
    present: edited,
    future: [],
  }, 0);
  assert.equal(backward.present.activeTabId, 'a');
  assert.equal(jumpToHistory({
    past: [open, renamed, added],
    present: edited,
    future: [],
  }, 2).present.activeTabId, 'b');
  const forward = jumpToHistory({
    past: [open],
    present: renamed,
    future: [added, edited],
  }, 3);
  assert.equal(forward.present.activeTabId, 'b');
});

test('ignores no-op and invalid history targets', () => {
  const history = { past: [], present: snapshot('Start', 'Open ledger'), future: [] };
  assert.equal(jumpToHistory(history, 0), history);
  assert.equal(jumpToHistory(history, -1), history);
  assert.equal(jumpToHistory(history, 99), history);
  assert.deepEqual(getHistoryEntries(history), { undo: [], redo: [] });
});
