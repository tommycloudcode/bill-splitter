import assert from 'node:assert/strict';
import test from 'node:test';
import { BACKUP_FILE_NAME, BACKUP_FORMAT, BACKUP_VERSION, createBackupDocument, parseBackupDocument, summarizeBackup } from '../src/backup.js';

const sampleTabs = [{
  id: 'tab-1',
  ledger: {
    title: 'Trip',
    date: '2026-06-20',
    people: [{ id: 'a', name: 'Avery', color: '#6678db' }],
    groups: [{ id: 'g', name: 'Trip', discountFactor: 1, serviceChargePercent: 0 }],
    expenses: [{ id: 'e', groupId: 'g', name: 'Cabin', amount: 100, payer: 'a', ratios: { a: 1 } }],
  },
}];

test('creates a readable backup document with normalized profile and friend list', () => {
  const doc = createBackupDocument({
    tabs: sampleTabs,
    activeTabId: 'tab-1',
    profile: {
      displayName: '  Alex  ',
      avatarColor: '#259f8a',
      friends: [{ id: 'f1', name: 'Jordan', color: '#5576d8' }],
    },
    exportedAt: '2026-12-25T00:00:00.000Z',
  });
  assert.equal(doc.format, BACKUP_FORMAT);
  assert.equal(doc.version, BACKUP_VERSION);
  assert.equal(doc.exportedAt, '2026-12-25T00:00:00.000Z');
  assert.equal(doc.workspace.tabs[0].ledger.title, 'Trip');
  assert.equal(doc.profile.displayName, 'Alex');
  assert.deepEqual(doc.profile.friends, [{ id: 'f1', name: 'Jordan', color: '#5576d8' }]);
});

test('parses and summarizes valid backup documents', () => {
  const doc = createBackupDocument({
    tabs: sampleTabs,
    activeTabId: 'tab-1',
    profile: { friends: [{ name: 'Jordan', color: '#5576d8' }] },
    exportedAt: '2026-12-25T00:00:00.000Z',
  });
  const parsed = parseBackupDocument(JSON.stringify(doc));
  assert.equal(parsed.format, BACKUP_FORMAT);
  const summary = summarizeBackup(parsed, { name: BACKUP_FILE_NAME, modifiedTime: '2026-12-25T01:02:00.000Z' });
  assert.deepEqual(summary, {
    ledgerTabs: 1,
    expenses: 1,
    friends: 1,
    titles: ['Trip'],
    exportedAt: '2026-12-25T00:00:00.000Z',
    fileModifiedTime: '2026-12-25T01:02:00.000Z',
    fileName: BACKUP_FILE_NAME,
  });
});

test('rejects malformed, unsupported, or incomplete backups', () => {
  assert.throws(() => parseBackupDocument('not json'), /not valid JSON/);
  assert.throws(() => parseBackupDocument({ format: 'other', version: 1 }), /not a supported/);
  assert.throws(() => parseBackupDocument({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    workspace: { tabs: [], activeTabId: 'x' },
    profile: {},
  }), /not a valid/);
  assert.throws(() => parseBackupDocument({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    workspace: { tabs: sampleTabs, activeTabId: 'missing' },
    profile: {},
  }), /active ledger is missing/);
  assert.throws(() => parseBackupDocument({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    workspace: { tabs: [{ ...sampleTabs[0], id: 'dup' }, { ...sampleTabs[0], id: 'dup' }], activeTabId: 'dup' },
    profile: {},
  }), /not a valid/);
  assert.throws(() => parseBackupDocument({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    workspace: { tabs: sampleTabs, activeTabId: 'tab-1' },
    profile: null,
  }), /missing its profile/);
});
