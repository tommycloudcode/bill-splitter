import { normalizeProfile } from './profile.js';

export const BACKUP_FORMAT = 'split-ledger-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_FILE_NAME = 'split-ledger-backup.json';

export function createBackupDocument({ tabs, activeTabId, profile, exportedAt = new Date().toISOString() }) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    workspace: { tabs, activeTabId },
    profile: normalizeProfile(profile),
  };
}

function invalidBackup(message = 'This Drive file is not a valid Split Ledger backup.') {
  const error = new Error(message);
  error.code = 'BACKUP_INVALID';
  return error;
}

export function parseBackupDocument(input) {
  let parsed = input;
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch (error) {
      throw invalidBackup('This Drive file is not valid JSON.');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw invalidBackup();
  }
  if (parsed.format !== BACKUP_FORMAT || parsed.version !== BACKUP_VERSION) {
    throw invalidBackup('This Drive file is not a supported Split Ledger backup.');
  }
  const workspace = parsed.workspace;
  if (
    !workspace
    || typeof workspace !== 'object'
    || !Array.isArray(workspace.tabs)
    || !workspace.tabs.length
    || typeof workspace.activeTabId !== 'string'
  ) {
    throw invalidBackup();
  }
  const tabIds = new Set();
  for (const tab of workspace.tabs) {
    if (
      !tab
      || typeof tab !== 'object'
      || typeof tab.id !== 'string'
      || !tab.id
      || tabIds.has(tab.id)
      || !tab.ledger
      || typeof tab.ledger !== 'object'
      || Array.isArray(tab.ledger)
      || !Array.isArray(tab.ledger.people)
      || !Array.isArray(tab.ledger.expenses)
      || !Array.isArray(tab.ledger.groups)
    ) {
      throw invalidBackup();
    }
    tabIds.add(tab.id);
  }
  if (!tabIds.has(workspace.activeTabId)) {
    throw invalidBackup('The backup active ledger is missing.');
  }
  if (!parsed.profile || typeof parsed.profile !== 'object' || Array.isArray(parsed.profile)) {
    throw invalidBackup('The backup is missing its profile data.');
  }
  return parsed;
}

export function summarizeBackup(payload, file = null) {
  const tabs = payload.workspace.tabs;
  const expenses = tabs.reduce((sum, tab) => (
    sum + (Array.isArray(tab.ledger?.expenses) ? tab.ledger.expenses.length : 0)
  ), 0);
  const friends = Array.isArray(payload.profile?.friends) ? payload.profile.friends.length : 0;
  return {
    ledgerTabs: tabs.length,
    expenses,
    friends,
    titles: tabs.map((tab) => tab.ledger?.title?.trim() || 'Untitled ledger'),
    exportedAt: typeof payload.exportedAt === 'string' ? payload.exportedAt : '',
    fileModifiedTime: typeof file?.modifiedTime === 'string' ? file.modifiedTime : '',
    fileName: typeof file?.name === 'string' ? file.name : BACKUP_FILE_NAME,
  };
}
