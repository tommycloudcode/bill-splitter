import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  applySheetMerge,
  buildSheetMergePlan,
} from '../src/backup.js';

function makeTab(id, title, expenseName = 'Item') {
  return {
    id,
    ledger: {
      title,
      date: '2026-06-20',
      people: [{ id: 'a', name: 'Avery', color: '#6678db' }],
      groups: [{ id: 'g', name: 'Group', discountFactor: 1, serviceChargePercent: 0 }],
      expenses: [{
        id: `${id}-expense`,
        groupId: 'g',
        name: expenseName,
        amount: 10,
        payer: 'a',
        ratios: { a: 1 },
      }],
    },
  };
}

function makeCloudDocument(tabs, activeTabId, profile) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: '2026-12-20T00:00:00.000Z',
    workspace: { tabs, activeTabId, extraWorkspaceField: 'keep-me' },
    profile,
    extraTopLevelField: 'keep-me-too',
  };
}

const cloudProfile = {
  displayName: 'Cloud User',
  avatarColor: '#6678db',
  friends: [{ id: 'cloud-friend', name: 'Cloud Friend', color: '#5576d8' }],
};
const localProfile = {
  displayName: 'Local User',
  avatarColor: '#259f8a',
  friends: [{ id: 'local-friend', name: 'Local Friend', color: '#d66a6a' }],
};

test('merge plan classifies cloud-only, local-only, unchanged, conflicts, and duplicate titles', () => {
  const cloudTab1 = makeTab('tab-1', 'Same');
  const cloudTab2 = makeTab('tab-2', 'Cloud only');
  const cloudTab3 = makeTab('tab-3', 'Conflict');
  const cloudTab5 = makeTab('tab-5', 'Cloud title');
  const localTab1 = makeTab('tab-1', 'Same');
  const localTab3 = makeTab('tab-3', 'Conflict local', 'Local item');
  const localTab4 = makeTab('tab-4', 'Local only');
  const localTab6 = makeTab('tab-6', 'Cloud title');

  const plan = buildSheetMergePlan({
    cloudDocument: makeCloudDocument(
      [cloudTab1, cloudTab2, cloudTab3, cloudTab5],
      'tab-2',
      cloudProfile,
    ),
    localWorkspace: {
      tabs: [localTab1, localTab3, localTab4, localTab6],
      activeTabId: 'tab-4',
    },
    localProfile,
    exportedAt: '2026-12-25T00:00:00.000Z',
  });

  assert.deepEqual(plan.keptCloudOnly, [
    { id: 'tab-2', title: 'Cloud only' },
    { id: 'tab-5', title: 'Cloud title' },
  ]);
  assert.deepEqual(plan.addedLocal, [
    { id: 'tab-4', title: 'Local only' },
    { id: 'tab-6', title: 'Cloud title' },
  ]);
  assert.deepEqual(plan.unchanged, [{ id: 'tab-1', title: 'Same' }]);
  assert.deepEqual(plan.conflicts.map((conflict) => conflict.id), ['tab-3']);
  assert.equal(plan.conflicts[0].cloudTitle, 'Conflict');
  assert.equal(plan.conflicts[0].localTitle, 'Conflict local');
  assert.deepEqual(plan.duplicateTitles, ['Cloud title']);
});

test('apply merge keeps cloud-only sheets, adds local-only sheets, updates profile, and preserves cloud active tab', () => {
  const cloudTab1 = makeTab('tab-1', 'Same');
  const cloudTab2 = makeTab('tab-2', 'Cloud only');
  const cloudTab3 = makeTab('tab-3', 'Conflict cloud');
  const localTab1 = makeTab('tab-1', 'Same');
  const localTab3 = makeTab('tab-3', 'Conflict local', 'Local item');
  const localTab4 = makeTab('tab-4', 'Local only');

  const plan = buildSheetMergePlan({
    cloudDocument: makeCloudDocument([cloudTab1, cloudTab2, cloudTab3], 'tab-2', cloudProfile),
    localWorkspace: { tabs: [localTab1, localTab3, localTab4], activeTabId: 'tab-4' },
    localProfile,
    exportedAt: '2026-12-25T00:00:00.000Z',
  });
  const merged = applySheetMerge(plan);

  assert.deepEqual(merged.workspace.tabs.map((tab) => tab.id), ['tab-1', 'tab-2', 'tab-3', 'tab-4']);
  assert.equal(merged.workspace.tabs.find((tab) => tab.id === 'tab-2').ledger.title, 'Cloud only');
  assert.equal(merged.workspace.tabs.find((tab) => tab.id === 'tab-3').ledger.title, 'Conflict cloud');
  assert.equal(merged.workspace.tabs.find((tab) => tab.id === 'tab-4').ledger.title, 'Local only');
  assert.equal(merged.exportedAt, '2026-12-25T00:00:00.000Z');
  assert.equal(merged.workspace.activeTabId, 'tab-2');
  assert.equal(merged.profile.displayName, 'Local User');
  assert.deepEqual(merged.profile.friends.map((friend) => friend.name), ['Local Friend']);
  assert.equal(merged.extraTopLevelField, 'keep-me-too');
  assert.equal(merged.workspace.extraWorkspaceField, 'keep-me');
});

test('apply merge supports use-local and keep-both conflict decisions', () => {
  const cloudTab = makeTab('tab-1', 'Conflict cloud');
  const localTab = makeTab('tab-1', 'Conflict local', 'Local item');
  const plan = buildSheetMergePlan({
    cloudDocument: makeCloudDocument([cloudTab], 'tab-1', cloudProfile),
    localWorkspace: { tabs: [localTab], activeTabId: 'tab-1' },
    localProfile,
    exportedAt: '2026-12-25T00:00:00.000Z',
  });

  const useLocal = applySheetMerge(plan, { 'tab-1': 'use-local' });
  assert.equal(useLocal.workspace.tabs.length, 1);
  assert.equal(useLocal.workspace.tabs[0].ledger.title, 'Conflict local');
  assert.equal(useLocal.profile.displayName, 'Local User');

  const keepBoth = applySheetMerge(plan, { 'tab-1': 'keep-both' });
  assert.equal(keepBoth.workspace.tabs.length, 2);
  assert.equal(keepBoth.workspace.tabs[0].ledger.title, 'Conflict cloud');
  assert.equal(keepBoth.workspace.tabs[1].id, 'tab-1-copy');
  assert.equal(keepBoth.workspace.tabs[1].ledger.title, 'Conflict local (this browser)');
  assert.equal(keepBoth.workspace.tabs[1].ledger.expenses[0].name, 'Local item');
});

test('merge plan rejects invalid cloud documents and empty local workspaces', () => {
  assert.throws(() => buildSheetMergePlan({
    cloudDocument: { format: BACKUP_FORMAT, version: BACKUP_VERSION },
    localWorkspace: { tabs: [makeTab('tab-1', 'Local')], activeTabId: 'tab-1' },
    localProfile,
  }), /not a valid/);
  assert.throws(() => buildSheetMergePlan({
    cloudDocument: makeCloudDocument([makeTab('tab-1', 'Cloud')], 'tab-1', cloudProfile),
    localWorkspace: { tabs: [], activeTabId: '' },
    localProfile,
  }), /no ledgers/);
});
