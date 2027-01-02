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

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .filter((key) => value[key] !== undefined)
        .map((key) => [key, canonicalize(value[key])]),
    );
  }
  return value;
}

function sameTab(left, right) {
  return JSON.stringify(canonicalize(left)) === JSON.stringify(canonicalize(right));
}

function tabTitle(tab) {
  return tab?.ledger?.title?.trim() || 'Untitled ledger';
}

function normalizedTitle(title) {
  return String(title).trim().toLowerCase();
}

function uniqueCopyTitle(baseTitle, usedTitles) {
  const used = new Set(usedTitles.map(normalizedTitle));
  if (!used.has(normalizedTitle(baseTitle))) return baseTitle;
  let suffix = 2;
  let candidate = `${baseTitle} ${suffix}`;
  while (used.has(normalizedTitle(candidate))) {
    suffix += 1;
    candidate = `${baseTitle} ${suffix}`;
  }
  return candidate;
}

function uniqueTabId(baseId, usedIds) {
  let suffix = 2;
  let candidate = `${baseId}-copy`;
  while (usedIds.has(candidate)) {
    suffix += 1;
    candidate = `${baseId}-copy-${suffix}`;
  }
  return candidate;
}

export function buildSheetMergePlan({
  cloudDocument,
  localWorkspace,
  localProfile,
  exportedAt = new Date().toISOString(),
}) {
  const parsedCloud = parseBackupDocument(cloudDocument);
  if (!localWorkspace || !Array.isArray(localWorkspace.tabs) || !localWorkspace.tabs.length) {
    throw new Error('Local workspace has no ledgers to sync.');
  }

  const cloudTabs = parsedCloud.workspace.tabs;
  const localTabs = localWorkspace.tabs;
  const localById = new Map(localTabs.map((tab) => [tab.id, tab]));
  const cloudIds = new Set(cloudTabs.map((tab) => tab.id));
  const keptCloudOnly = [];
  const addedLocal = [];
  const unchanged = [];
  const conflicts = [];

  for (const cloudTab of cloudTabs) {
    const localTab = localById.get(cloudTab.id);
    if (!localTab) {
      keptCloudOnly.push({ id: cloudTab.id, title: tabTitle(cloudTab) });
    } else if (sameTab(cloudTab, localTab)) {
      unchanged.push({ id: cloudTab.id, title: tabTitle(cloudTab) });
    } else {
      conflicts.push({
        id: cloudTab.id,
        title: tabTitle(localTab),
        cloudTitle: tabTitle(cloudTab),
        localTitle: tabTitle(localTab),
        cloudTab,
        localTab,
      });
    }
  }

  for (const localTab of localTabs) {
    if (!cloudIds.has(localTab.id)) {
      addedLocal.push({ id: localTab.id, title: tabTitle(localTab) });
    }
  }

  const cloudTitleIds = new Map(
    cloudTabs.map((tab) => [normalizedTitle(tabTitle(tab)), tab.id]),
  );
  const duplicateTitles = new Set();
  for (const localTab of localTabs) {
    const title = tabTitle(localTab);
    const cloudId = cloudTitleIds.get(normalizedTitle(title));
    if (cloudId && cloudId !== localTab.id) duplicateTitles.add(title);
  }

  return {
    cloudDocument: parsedCloud,
    localWorkspace,
    localProfile,
    exportedAt,
    keptCloudOnly,
    addedLocal,
    unchanged,
    conflicts,
    duplicateTitles: [...duplicateTitles],
  };
}

export function applySheetMerge(plan, decisions = {}) {
  if (!plan?.cloudDocument?.workspace || !Array.isArray(plan.cloudDocument.workspace.tabs)) {
    throw invalidBackup();
  }
  const cloudTabs = plan.cloudDocument.workspace.tabs;
  const localTabs = plan.localWorkspace?.tabs || [];
  const localById = new Map(localTabs.map((tab) => [tab.id, tab]));
  const conflictsById = new Map((plan.conflicts || []).map((conflict) => [conflict.id, conflict]));
  const usedIds = new Set([...cloudTabs.map((tab) => tab.id), ...localTabs.map((tab) => tab.id)]);
  const usedTitles = [
    ...cloudTabs.map((tab) => tabTitle(tab)),
    ...localTabs.map((tab) => tabTitle(tab)),
  ];
  const mergedTabs = [];

  for (const cloudTab of cloudTabs) {
    const conflict = conflictsById.get(cloudTab.id);
    if (!conflict) {
      mergedTabs.push(cloudTab);
      continue;
    }
    const rawDecision = decisions?.[cloudTab.id];
    const decision = rawDecision === 'use-local' || rawDecision === 'keep-both'
      ? rawDecision
      : 'keep-cloud';
    if (decision === 'use-local') {
      mergedTabs.push(conflict.localTab);
      continue;
    }
    mergedTabs.push(cloudTab);
    if (decision === 'keep-both') {
      const localTab = conflict.localTab;
      const newId = uniqueTabId(localTab.id, usedIds);
      usedIds.add(newId);
      const newTitle = uniqueCopyTitle(`${tabTitle(localTab)} (this browser)`, usedTitles);
      usedTitles.push(newTitle);
      mergedTabs.push({
        ...localTab,
        id: newId,
        ledger: {
          ...localTab.ledger,
          title: newTitle,
        },
      });
    }
  }

  for (const localTab of localTabs) {
    if (!cloudTabs.some((tab) => tab.id === localTab.id)) {
      const tab = localById.get(localTab.id) || localTab;
      mergedTabs.push(tab);
      usedTitles.push(tabTitle(tab));
    }
  }

  const cloudActiveTabId = plan.cloudDocument.workspace.activeTabId;
  const activeTabId = mergedTabs.some((tab) => tab.id === cloudActiveTabId)
    ? cloudActiveTabId
    : mergedTabs[0]?.id;
  const mergedDocument = {
    ...plan.cloudDocument,
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: plan.exportedAt,
    workspace: {
      ...plan.cloudDocument.workspace,
      tabs: mergedTabs,
      activeTabId,
    },
    profile: normalizeProfile(plan.localProfile),
  };
  return parseBackupDocument(mergedDocument);
}
