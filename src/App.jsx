import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  allocateShares,
  calculateDiscountCents,
  calculateServiceChargeCents,
  calculateSettlementTransfers,
  duplicateExpenseAfter,
  inferDiscountFactor,
  insertExpenseAtGroupPosition,
  insertPersonAtPosition,
  moveExpenseToGroup,
  moveExpenseToPosition,
  moveGroupToPosition,
  moveItemToPosition,
  movePersonToPosition,
  removeExpenseGroup,
  isValidServiceChargePercent,
  toCents,
} from './ledger.js';
import AddPersonDialog from './components/AddPersonDialog.jsx';
import DeleteAllDataDialog from './components/DeleteAllDataDialog.jsx';
import ExpenseGroup from './components/ExpenseGroup.jsx';
import ExpenseSplitPopover from './components/ExpenseSplitPopover.jsx';
import ExpenseTableHeader from './components/ExpenseTableHeader.jsx';
import FeatureDisableDialog from './components/FeatureDisableDialog.jsx';
import { FormulaInspectorProvider } from './components/FormulaInspector.jsx';
import GroupRemovalDialog from './components/GroupRemovalDialog.jsx';
import HistoryPanel from './components/HistoryPanel.jsx';
import LedgerExportView from './components/LedgerExportView.jsx';
import MobileSummarySheet from './components/MobileSummarySheet.jsx';
import PersonDot from './components/PersonDot.jsx';
import ProfileDialog from './components/ProfileDialog.jsx';
import TabRemovalDialog from './components/TabRemovalDialog.jsx';
import { buildLedgerTextSummary } from './exportLedger.js';
import {
  applySheetMerge,
  buildSheetMergePlan,
  createBackupDocument,
  parseBackupDocument,
  summarizeBackup,
} from './backup.js';
import { evaluateChargeFormula, isPlainChargeNumber } from './chargeFormula.js';
import { defaultLedger } from './exampleLedger.js';
import { useMediaQuery } from './useMediaQuery.js';
import { useSyncedTableScroll } from './useSyncedTableScroll.js';
import {
  deleteBackupFromDrive,
  fetchGoogleAccount,
  isGoogleDriveConfigured,
  loadGoogleIdentityServices,
  readBackupFromDrive,
  requestGoogleAccessToken,
  revokeGoogleAccessToken,
  writeBackupToDrive,
} from './googleDrive.js';
import { HISTORY_LIMIT, getHistoryEntries, jumpToHistory, restorePersistedHistory } from './history.js';
import { clearHistoryRecord, loadHistoryRecord, queueHistorySave } from './historyStorage.js';
import {
  LAST_SAVED_STORAGE_KEY,
  PROFILE_STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
  currencyOptions,
  dateFormatOptions,
  defaultProfile,
  formatCompactLedgerDateValue,
  formatLedgerDateValue,
  formatLocaleNumber,
  normalizeProfile,
  numberLocaleOptions,
  profileInitials,
} from './profile.js';

const HISTORY_GROUP_WINDOW_MS = 750;
const GROUP_DRAG_TYPE = 'application/x-split-ledger-group';
const TAB_DRAG_TYPE = 'application/x-split-ledger-tab';
let idFallbackCounter = 0;

function cloneLedger(ledger) {
  return {
    ...ledger,
    people: ledger.people.map((person) => ({ ...person })),
    groups: ledger.groups.map((group) => ({ ...group })),
    expenses: ledger.expenses.map((expense) => ({
      ...expense,
      ratios: { ...(expense.ratios || {}) },
    })),
  };
}

function createInitialWorkspace() {
  const id = makeId('tab');
  return {
    tabs: [{ id, ledger: cloneLedger(defaultLedger) }],
    activeTabId: id,
  };
}

function normalizeLedger(parsed) {
  if (!Array.isArray(parsed.people) || !Array.isArray(parsed.expenses)) {
    throw new Error('Saved ledger is missing people or expenses.');
  }
  const usedPersonIds = new Set();
  const duplicatePeople = [];
  const people = parsed.people.map((person) => {
    const source = person && typeof person === 'object' ? person : {};
    let id = typeof source.id === 'string' && source.id ? source.id : makeId('person');
    if (usedPersonIds.has(id)) {
      let suffix = 2;
      let candidate = `${id}-${suffix}`;
      while (usedPersonIds.has(candidate)) {
        suffix += 1;
        candidate = `${id}-${suffix}`;
      }
      duplicatePeople.push({ oldId: id, newId: candidate });
      id = candidate;
    }
    usedPersonIds.add(id);
    return { ...source, id };
  });
  let groups = Array.isArray(parsed.groups) ? parsed.groups : defaultLedger.groups;
  let defaultGroupId = typeof parsed.defaultGroupId === 'string'
    && groups.some((group) => group.id === parsed.defaultGroupId)
    ? parsed.defaultGroupId
    : groups.find((group) => group.id === 'ungrouped')?.id;
  if (!defaultGroupId) {
    groups = [{ id: 'ungrouped', name: 'Ungrouped' }, ...groups];
    defaultGroupId = 'ungrouped';
  }
  const serviceChargeEnabled = parsed.serviceChargeEnabled !== false;
  const discountEnabled = parsed.discountEnabled !== false;
  const groupIds = new Set(groups.map((group) => group.id));
  const legacyDefaultFactor = 1 - (Number.isFinite(parsed.defaultDiscount)
    ? Math.min(100, Math.max(0, parsed.defaultDiscount))
    : 0) / 100;
  const legacyExpenses = parsed.expenses.map((expense) => {
    const { section, ...rest } = expense;
    const savedGroupId = expense.groupId ?? section ?? defaultGroupId;
    let ratios = expense.ratios;
    if (duplicatePeople.length) {
      const nextRatios = { ...(expense.ratios || {}) };
      for (const { oldId, newId } of duplicatePeople) {
        if (Object.prototype.hasOwnProperty.call(nextRatios, oldId)) {
          nextRatios[newId] = nextRatios[oldId];
        }
      }
      ratios = nextRatios;
    }
    const normalized = {
      ...rest,
      ...(ratios ? { ratios } : {}),
      groupId: groupIds.has(savedGroupId) ? savedGroupId : defaultGroupId,
      serviceChargeApplied: !serviceChargeEnabled
        || (expense.serviceChargeApplied !== false && expense.serviceChargeEnabled !== false),
    };
    delete normalized.serviceChargeEnabled;
    return normalized;
  });
  groups = groups.map((group) => {
    const hasSavedFactor = Number.isFinite(group.discountFactor)
      && group.discountFactor >= 0
      && group.discountFactor <= 1;
    const discountFactor = !discountEnabled
      ? 1
      : hasSavedFactor
        ? group.discountFactor
        : inferDiscountFactor(
          legacyExpenses.filter((expense) => expense.groupId === group.id),
          legacyDefaultFactor,
        );
    return {
      ...group,
      discountFactor,
      serviceChargePercent: serviceChargeEnabled
        && isValidServiceChargePercent(group.serviceChargePercent)
        ? Number(group.serviceChargePercent)
        : 0,
    };
  });
  const expenses = legacyExpenses.map((expense) => {
    const normalized = { ...expense };
    delete normalized.discount;
    delete normalized.discountMode;
    if (typeof normalized.amountExpression === 'string') {
      const expression = normalized.amountExpression.trim();
      if (expression && evaluateChargeFormula(expression).ok && !isPlainChargeNumber(expression)) {
        normalized.amountExpression = expression;
      } else {
        delete normalized.amountExpression;
      }
    } else {
      delete normalized.amountExpression;
    }
    return normalized;
  });
  const title = typeof parsed.title === 'string' && parsed.title.trim()
    ? parsed.title
    : defaultLedger.title;
  const date = typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
    ? parsed.date
    : defaultLedger.date;
  const settlementStrategy = parsed.settlementStrategy === 'hub' ? 'hub' : 'greedy';
  const savedCollectorId = parsed.hubCollectorId;
  const hubCollectorId = people.some((person) => person.id === savedCollectorId)
    ? savedCollectorId
    : settlementStrategy === 'hub'
      ? people[0]?.id ?? null
      : null;
  const normalizedLedger = { ...parsed };
  delete normalizedLedger.defaultDiscount;
  const dateFormat = dateFormatOptions.some((option) => option.value === parsed.dateFormat)
    ? parsed.dateFormat
    : defaultProfile.dateFormat;
  const numberLocale = numberLocaleOptions.some((option) => option.value === parsed.numberLocale)
    ? parsed.numberLocale
    : defaultProfile.numberLocale;
  return {
    ...defaultLedger,
    ...normalizedLedger,
    title,
    date,
    people,
    groups,
    defaultGroupId,
    expenses,
    serviceChargeEnabled,
    discountEnabled,
    settlementStrategy,
    hubCollectorId,
    dateFormat,
    numberLocale,
  };
}

function readWorkspace() {
  let saved;
  try {
    saved = localStorage.getItem(WORKSPACE_STORAGE_KEY);
  } catch (error) {
    console.error('Could not read saved ledgers; showing the example ledger instead.', error);
    return createInitialWorkspace();
  }
  if (!saved) return createInitialWorkspace();
  try {
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed.tabs)) {
      if (!parsed.tabs.length) throw new Error('Saved workspace must contain at least one tab.');
      const tabs = parsed.tabs.map((tab) => {
        if (typeof tab.id !== 'string' || !tab.ledger) {
          throw new Error('Saved workspace contains an invalid tab.');
        }
        return { id: tab.id, ledger: normalizeLedger(tab.ledger) };
      });
      return {
        tabs,
        activeTabId: tabs.some((tab) => tab.id === parsed.activeTabId)
          ? parsed.activeTabId
          : tabs[0].id,
      };
    }
    const id = makeId('tab');
    return { tabs: [{ id, ledger: normalizeLedger(parsed) }], activeTabId: id };
  } catch (error) {
    console.error('Could not load saved ledgers; showing the example ledger instead.', error);
    return createInitialWorkspace();
  }
}

function readProfile() {
  try {
    const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!saved) return { ...defaultProfile };
    return normalizeProfile(JSON.parse(saved));
  } catch (error) {
    console.error('Could not load profile preferences; using defaults.', error);
    return { ...defaultProfile };
  }
}

function readLastSavedAt() {
  try {
    const saved = Number(localStorage.getItem(LAST_SAVED_STORAGE_KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : null;
  } catch (error) {
    return null;
  }
}

function roundMoney(amount) {
  return toCents(amount) / 100;
}

function moneyFormatter(currency, locale) {
  const symbols = { CNY: '¥', USD: '$', HKD: 'HK$', EUR: '€', CREDITS: '' };
  return (amount) => {
    const formatted = `${symbols[currency] ?? currency}${formatLocaleNumber(Math.abs(amount) / 100, locale)}`;
    return amount < 0 ? `(${formatted})` : formatted;
  };
}

function chargeFormatter(locale) {
  return (amount) => {
    const formatted = formatLocaleNumber(Math.abs(amount), locale);
    return amount < 0 ? `(${formatted})` : formatted;
  };
}

function makeId(prefix) {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `${prefix}-${uuid}`;
  let randomPart = '';
  try {
    if (globalThis.crypto?.getRandomValues) {
      const bytes = globalThis.crypto.getRandomValues(new Uint8Array(8));
      randomPart = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    }
  } catch (error) {
    randomPart = '';
  }
  if (!randomPart) {
    randomPart = `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  }
  idFallbackCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idFallbackCounter.toString(36)}-${randomPart}`;
}

function safeExportFileName(title) {
  const cleaned = String(title || 'ledger')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 80);
  return cleaned || 'ledger';
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } finally {
    textarea.remove();
  }
  if (!copied) throw new Error('Clipboard is not available.');
}

function uniqueLedgerTitle(tabs, baseTitle, ignoreTabId = null) {
  const existing = new Set(tabs
    .filter((tab) => tab.id !== ignoreTabId)
    .map((tab) => tab.ledger.title.trim().toLocaleLowerCase()));
  if (!existing.has(baseTitle.trim().toLocaleLowerCase())) return baseTitle;
  let suffix = 2;
  let title = `${baseTitle} (${suffix})`;
  while (existing.has(title.trim().toLocaleLowerCase())) {
    suffix += 1;
    title = `${baseTitle} (${suffix})`;
  }
  return title;
}

function createBlankLedger(tabs, profile) {
  const groupId = makeId('group');
  const draft = cloneLedger(defaultLedger);
  const me = {
    id: makeId('person'),
    name: profile.displayName?.trim() || defaultProfile.displayName,
    color: profile.avatarColor,
  };
  const friends = (profile.friends || []).map((friend) => ({
    id: makeId('person'),
    name: friend.name,
    color: friend.color,
  }));
  const people = [me, ...friends];
  return {
    ...draft,
    title: uniqueLedgerTitle(tabs, 'New ledger'),
    date: new Date().toISOString().slice(0, 10),
    people,
    currency: profile.defaultCurrency,
    serviceChargeEnabled: profile.defaultServiceChargeEnabled,
    discountEnabled: profile.defaultDiscountEnabled,
    settlementStrategy: profile.defaultSettlementStrategy,
    hubCollectorId: profile.defaultSettlementStrategy === 'hub' ? people[0]?.id || null : null,
    dateFormat: profile.dateFormat,
    numberLocale: profile.numberLocale,
    groups: [{ id: groupId, name: 'Expenses', discountFactor: 1, serviceChargePercent: 0 }],
    expenses: [],
    defaultGroupId: groupId,
  };
}

function App() {
  const isMobile = useMediaQuery('(max-width: 819px)');
  const { registerTableScroll, unregisterTableScroll } = useSyncedTableScroll();
  const [initialWorkspace] = useState(readWorkspace);
  const [profile, setProfile] = useState(readProfile);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileButtonRef = useRef(null);
  const [googleAccount, setGoogleAccount] = useState(null);
  const googleTokenRef = useRef(null);
  const [googleDriveBusy, setGoogleDriveBusy] = useState(null);
  const [googleDriveError, setGoogleDriveError] = useState('');
  const [googleRestorePreview, setGoogleRestorePreview] = useState(null);
  const [googleBackupPreview, setGoogleBackupPreview] = useState(null);
  const [lastSavedAt, setLastSavedAt] = useState(readLastSavedAt);
  const [history, setHistory] = useState(() => ({
    present: {
      tabs: initialWorkspace.tabs,
      activeTabId: initialWorkspace.activeTabId,
      action: { tabId: initialWorkspace.activeTabId, description: 'Open ledger' },
    },
    past: [],
    future: [],
  }));
  const [historyPanelOpen, setHistoryPanelOpen] = useState(false);
  const historyToggleRef = useRef(null);
  const mobileHistoryToggleRef = useRef(null);
  const historyAnchorRef = useRef(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [mobileSummaryFocusPerson, setMobileSummaryFocusPerson] = useState(null);
  const shortcutActionsRef = useRef({});
  const [historyHydrated, setHistoryHydrated] = useState(false);
  const initialHistoryRef = useRef(history);
  const historyRef = useRef(history);
  historyRef.current = history;
  const historyPersistenceBlockedRef = useRef(false);
  const historyStorageErrorRef = useRef(false);
  const tabs = history.present.tabs;
  const activeTabId = history.present.activeTabId;
  const historyEntries = useMemo(() => getHistoryEntries(history), [history]);
  const activeTab = tabs.find((tab) => tab.id === activeTabId) || tabs[0];
  const ledger = activeTab.ledger;
  const lastEditGroup = useRef({ key: null, timestamp: 0 });
  const datePickerRef = useRef(null);
  const [newPersonName, setNewPersonName] = useState('');
  const [addingPerson, setAddingPerson] = useState(false);
  const [personInsertionBeforeId, setPersonInsertionBeforeId] = useState(null);
  const [groupRemoval, setGroupRemoval] = useState(null);
  const [tabRemovalId, setTabRemovalId] = useState(null);
  const [editingTabId, setEditingTabId] = useState(null);
  const [tabNameDraft, setTabNameDraft] = useState('');
  const tabBarRef = useRef(null);
  const [draggedTabId, setDraggedTabId] = useState(null);
  const draggedTabIdRef = useRef(null);
  const [tabDropTargetId, setTabDropTargetId] = useState(null);
  const [tabDropPosition, setTabDropPosition] = useState(null);
  const tabDropCueRef = useRef({ targetId: null, position: null });
  const tabDragOverHandlerRef = useRef(null);
  const tabDropHandlerRef = useRef(null);
  const [featureDisableConfirmation, setFeatureDisableConfirmation] = useState(null);
  const [draggedPerson, setDraggedPerson] = useState(null);
  const draggedPersonRef = useRef(null);
  const [draggedExpense, setDraggedExpense] = useState(null);
  const [draggedGroup, setDraggedGroup] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const draggedGroupRef = useRef(null);
  const [editingAmount, setEditingAmount] = useState(null);
  const [splitExpenseId, setSplitExpenseId] = useState(null);
  const splitTriggerRef = useRef(null);
  const [exportingAction, setExportingAction] = useState(null);
  const exportViewRef = useRef(null);
  const [notice, setNotice] = useState('');
  const [deleteAllDataOpen, setDeleteAllDataOpen] = useState(false);
  const deleteAllDataButtonRef = useRef(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem('split-ledger-data-deleted') === '1') {
        sessionStorage.removeItem('split-ledger-data-deleted');
        setNotice('All local data was deleted from this browser.');
      }
    } catch (error) {
      // Session storage may be unavailable; the reset still succeeded.
    }
  }, []);

  function closeDeleteAllDataDialog() {
    setDeleteAllDataOpen(false);
    requestAnimationFrame(() => deleteAllDataButtonRef.current?.focus());
  }

  async function confirmDeleteAllData() {
    setProfileOpen(false);
    historyPersistenceBlockedRef.current = true;
    try {
      [
        WORKSPACE_STORAGE_KEY,
        PROFILE_STORAGE_KEY,
        LAST_SAVED_STORAGE_KEY,
      ].forEach((key) => localStorage.removeItem(key));
    } catch (error) {
      historyPersistenceBlockedRef.current = false;
      console.error('Could not delete local data.', error);
      setDeleteAllDataOpen(false);
      setNotice('Could not delete local data from this browser.');
      return;
    }
    try {
      await clearHistoryRecord();
    } catch (error) {
      console.error('Could not clear saved undo history.', error);
    }
    try {
      sessionStorage.setItem('split-ledger-data-deleted', '1');
    } catch (error) {
      // Show the reset without the success notice if session storage is unavailable.
    }
    window.location.reload();
  }

  function updateProfile(patch) {
    setProfile((current) => {
      const nextPatch = typeof patch === 'function' ? patch(current) : patch;
      return { ...current, ...nextPatch };
    });
  }

  function resetProfile() {
    setProfile((current) => ({
      ...defaultProfile,
      friends: current.friends || [],
    }));
    setNotice('Profile preferences were reset. Ledgers and friends were kept.');
  }

  function closeProfileDialog() {
    setProfile((current) => {
      const normalized = normalizeProfile(current);
      return JSON.stringify(normalized) === JSON.stringify(current) ? current : normalized;
    });
    setProfileOpen(false);
    setGoogleDriveError('');
    setGoogleRestorePreview(null);
    setGoogleBackupPreview(null);
    requestAnimationFrame(() => profileButtonRef.current?.focus());
  }

  function requestDeleteAllFromProfile() {
    setProfileOpen(false);
    setDeleteAllDataOpen(true);
  }

  function clearGoogleSessionState() {
    googleTokenRef.current = null;
    setGoogleAccount(null);
    setGoogleRestorePreview(null);
    setGoogleBackupPreview(null);
  }

  function requireGoogleAccessToken() {
    const session = googleTokenRef.current;
    if (!session || session.expiresAt <= Date.now() + 30000) {
      clearGoogleSessionState();
      const error = new Error('Your Google session expired. Connect Google Drive again.');
      error.code = 'GOOGLE_AUTH';
      throw error;
    }
    return session.accessToken;
  }

  function handleGoogleDriveActionError(error, fallbackMessage) {
    console.warn('Google Drive action failed.', error);
    if (error?.code === 'GOOGLE_AUTH' || error?.code === 'GOOGLE_SCOPE') {
      clearGoogleSessionState();
    }
    setGoogleDriveError(error?.message || fallbackMessage || 'Google Drive request failed.');
  }

  async function handleGoogleConnect() {
    setGoogleDriveError('');
    setGoogleDriveBusy('connecting');
    try {
      const token = await requestGoogleAccessToken({ prompt: 'consent' });
      const account = await fetchGoogleAccount(token.accessToken);
      googleTokenRef.current = {
        accessToken: token.accessToken,
        expiresAt: Date.now() + token.expiresIn * 1000,
      };
      setGoogleAccount(account);
      setGoogleRestorePreview(null);
      setNotice('Connected to Google Drive for this tab.');
    } catch (error) {
      googleTokenRef.current = null;
      setGoogleAccount(null);
      handleGoogleDriveActionError(error, 'Could not connect Google Drive.');
    } finally {
      setGoogleDriveBusy(null);
    }
  }

  function handleGoogleDisconnect() {
    const token = googleTokenRef.current?.accessToken;
    clearGoogleSessionState();
    setGoogleDriveError('');
    if (token) void revokeGoogleAccessToken(token);
    setNotice('Disconnected from Google Drive. Local data was not changed.');
  }

  function localLooksLikeFreshBrowser() {
    if (tabs.length !== 1) return false;
    const ledger = tabs[0].ledger;
    if (ledger.title !== defaultLedger.title) return false;
    if (ledger.expenses.length !== defaultLedger.expenses.length) return false;
    if (ledger.people.length !== defaultLedger.people.length) return false;
    if (ledger.groups.length !== defaultLedger.groups.length) return false;
    if (!ledger.expenses.every((expense, index) => (
      expense.name === defaultLedger.expenses[index].name
      && expense.amount === defaultLedger.expenses[index].amount
    ))) return false;
    return (profile.friends?.length || 0) === 0;
  }

  async function handleGoogleBackup() {
    setGoogleDriveBusy('checkingBackup');
    setGoogleDriveError('');
    setGoogleRestorePreview(null);
    setGoogleBackupPreview(null);
    try {
      const accessToken = requireGoogleAccessToken();
      const existing = await readBackupFromDrive(accessToken);
      const backupDocument = createBackupDocument({ tabs, activeTabId, profile });
      const localSummary = summarizeBackup(backupDocument);
      if (!existing) {
        const file = await writeBackupToDrive(accessToken, JSON.stringify(backupDocument, null, 2), null);
        setNotice(`Backup saved to Google Drive${file.name ? ` as ${file.name}` : ''}.`);
        return;
      }
      let existingSummary = null;
      let existingInvalid = false;
      let existingDocument = null;
      try {
        existingDocument = parseBackupDocument(existing.text);
        existingSummary = summarizeBackup(existingDocument, existing.file);
      } catch (error) {
        existingInvalid = true;
      }
      setGoogleBackupPreview({
        existingFile: existing.file,
        existingDocument,
        existingSummary,
        existingInvalid,
        localSummary,
        looksFresh: localLooksLikeFreshBrowser(),
        mode: 'choose',
        mergePlan: null,
        conflictDecisions: {},
      });
    } catch (error) {
      handleGoogleDriveActionError(error, 'Could not check Google Drive before backing up.');
    } finally {
      setGoogleDriveBusy(null);
    }
  }

  async function handleGoogleBackupConfirm() {
    const preview = googleBackupPreview;
    if (!preview) return;
    setGoogleDriveBusy('backingUp');
    setGoogleDriveError('');
    try {
      const accessToken = requireGoogleAccessToken();
      const backupDocument = createBackupDocument({ tabs, activeTabId, profile });
      const file = await writeBackupToDrive(
        accessToken,
        JSON.stringify(backupDocument, null, 2),
        preview.existingFile,
      );
      setGoogleBackupPreview(null);
      setNotice(`Google Drive backup replaced${file.name ? ` (${file.name})` : ''}.`);
    } catch (error) {
      handleGoogleDriveActionError(error, 'Could not replace the Google Drive backup.');
    } finally {
      setGoogleDriveBusy(null);
    }
  }

  function handleGoogleBackupMergeStart() {
    const preview = googleBackupPreview;
    if (!preview?.existingDocument) return;
    setGoogleDriveError('');
    try {
      const mergePlan = buildSheetMergePlan({
        cloudDocument: preview.existingDocument,
        localWorkspace: { tabs, activeTabId },
        localProfile: profile,
        exportedAt: new Date().toISOString(),
      });
      const conflictDecisions = Object.fromEntries(
        mergePlan.conflicts.map((conflict) => [conflict.id, 'keep-cloud']),
      );
      setGoogleBackupPreview({
        ...preview,
        mode: 'merge',
        mergePlan,
        conflictDecisions,
      });
    } catch (error) {
      handleGoogleDriveActionError(error, 'Could not prepare the sheet merge preview.');
    }
  }

  function handleGoogleBackupMergeDecision(conflictId, decision) {
    setGoogleBackupPreview((current) => {
      if (!current?.mergePlan) return current;
      return {
        ...current,
        conflictDecisions: {
          ...current.conflictDecisions,
          [conflictId]: decision,
        },
      };
    });
  }

  async function handleGoogleBackupMergeConfirm() {
    const preview = googleBackupPreview;
    if (!preview?.mergePlan) return;
    setGoogleDriveBusy('mergingBackup');
    setGoogleDriveError('');
    try {
      const accessToken = requireGoogleAccessToken();
      const mergedDocument = applySheetMerge(
        {
          ...preview.mergePlan,
          localProfile: profile,
          exportedAt: new Date().toISOString(),
        },
        preview.conflictDecisions,
      );
      const file = await writeBackupToDrive(
        accessToken,
        JSON.stringify(mergedDocument, null, 2),
        preview.existingFile,
      );
      const kept = preview.mergePlan.keptCloudOnly.length;
      setGoogleBackupPreview(null);
      setNotice(
        `Sheets synced to Google Drive${file.name ? ` (${file.name})` : ''}. `
        + `Kept ${kept} cloud-only ${kept === 1 ? 'sheet' : 'sheets'}.`,
      );
    } catch (error) {
      handleGoogleDriveActionError(error, 'Could not merge sheets into the Google Drive backup.');
    } finally {
      setGoogleDriveBusy(null);
    }
  }

  function handleGoogleBackupCancel() {
    setGoogleBackupPreview(null);
    setGoogleDriveError('');
  }

  function prepareRestoredBackup(payload, file) {
    let normalizedTabs;
    try {
      normalizedTabs = payload.workspace.tabs.map((tab) => ({
        id: tab.id,
        ledger: normalizeLedger(tab.ledger),
      }));
    } catch (error) {
      const backupError = new Error('This Drive file is not a valid Split Ledger backup.');
      backupError.code = 'BACKUP_INVALID';
      throw backupError;
    }
    const activeTabId = normalizedTabs.some((tab) => tab.id === payload.workspace.activeTabId)
      ? payload.workspace.activeTabId
      : normalizedTabs[0].id;
    return {
      tabs: normalizedTabs,
      activeTabId,
      profile: normalizeProfile(payload.profile),
      summary: summarizeBackup(payload, file),
    };
  }

  async function handleGoogleRestorePreview() {
    setGoogleDriveBusy('restoring');
    setGoogleDriveError('');
    setGoogleRestorePreview(null);
    setGoogleBackupPreview(null);
    try {
      const accessToken = requireGoogleAccessToken();
      const downloaded = await readBackupFromDrive(accessToken);
      if (!downloaded) {
        const missingError = new Error('No Split Ledger backup was found in your Google Drive.');
        missingError.code = 'BACKUP_MISSING';
        throw missingError;
      }
      const payload = parseBackupDocument(downloaded.text);
      setGoogleRestorePreview(prepareRestoredBackup(payload, downloaded.file));
    } catch (error) {
      handleGoogleDriveActionError(error, 'Could not read the Google Drive backup.');
    } finally {
      setGoogleDriveBusy(null);
    }
  }

  function handleGoogleRestoreCancel() {
    setGoogleRestorePreview(null);
    setGoogleDriveError('');
  }

  function handleGoogleRestoreConfirm() {
    const preview = googleRestorePreview;
    if (!preview) return;
    lastEditGroup.current = { key: null, timestamp: 0 };
    setHistory({
      present: {
        tabs: preview.tabs,
        activeTabId: preview.activeTabId,
        action: { tabId: preview.activeTabId, description: 'Restore Google Drive backup' },
      },
      past: [],
      future: [],
    });
    setProfile(preview.profile);
    setGoogleRestorePreview(null);
    setGoogleBackupPreview(null);
    setGoogleDriveError('');
    setSplitExpenseId(null);
    setHistoryPanelOpen(false);
    setProfileOpen(false);
    setNotice(`Restored ${preview.summary.ledgerTabs} ${preview.summary.ledgerTabs === 1 ? 'ledger' : 'ledgers'} from Google Drive.`);
    requestAnimationFrame(() => profileButtonRef.current?.focus());
  }

  async function handleGoogleDeleteBackup() {
    setGoogleDriveBusy('deletingBackup');
    setGoogleDriveError('');
    setGoogleBackupPreview(null);
    try {
      const accessToken = requireGoogleAccessToken();
      const deleted = await deleteBackupFromDrive(accessToken);
      setGoogleRestorePreview(null);
      setNotice(deleted
        ? 'Google Drive backup deleted.'
        : 'No Split Ledger backup was found in your Google Drive.');
    } catch (error) {
      handleGoogleDriveActionError(error, 'Could not delete the Google Drive backup.');
    } finally {
      setGoogleDriveBusy(null);
    }
  }

  const closeSplitEditor = useCallback((restoreFocus = false) => {
    setSplitExpenseId(null);
    if (!restoreFocus) return;
    requestAnimationFrame(() => {
      if (splitTriggerRef.current?.isConnected) splitTriggerRef.current.focus();
    });
  }, []);

  function toggleSplitEditor(expenseId, triggerElement) {
    if (splitExpenseId === expenseId) {
      setSplitExpenseId(null);
      return;
    }
    splitTriggerRef.current = triggerElement;
    setSplitExpenseId(expenseId);
  }

  function setTabs(updater, groupKey = null, action = {}) {
    const now = Date.now();
    const lastGroup = lastEditGroup.current;
    const shouldGroup = groupKey !== null
      && groupKey === lastGroup.key
      && now - lastGroup.timestamp < HISTORY_GROUP_WINDOW_MS;
    lastEditGroup.current = { key: groupKey, timestamp: now };
    const {
      tabId = activeTabId,
      focusTabId = activeTabId,
      description = `Edit ledger on “${ledger.title}”`,
    } = action;

    setHistory((current) => {
      const nextTabs = typeof updater === 'function'
        ? updater(current.present.tabs)
        : updater;
      if (nextTabs === current.present.tabs) return current;
      return {
        present: {
          tabs: nextTabs,
          activeTabId: nextTabs.some((tab) => tab.id === focusTabId)
            ? focusTabId
            : nextTabs[0].id,
          action: { tabId, description },
        },
        past: shouldGroup ? current.past : [...current.past, current.present].slice(-HISTORY_LIMIT),
        future: [],
      };
    });
  }

  function setLedger(updater, groupKey = null, description = 'Edit ledger') {
    setTabs((currentTabs) => {
      const currentTab = currentTabs.find((tab) => tab.id === activeTabId);
      if (!currentTab) return currentTabs;
      const nextLedger = typeof updater === 'function' ? updater(currentTab.ledger) : updater;
      if (nextLedger === currentTab.ledger) return currentTabs;
      return currentTabs.map((tab) => (
        tab.id === currentTab.id ? { ...tab, ledger: nextLedger } : tab
      ));
    }, groupKey, {
      tabId: activeTabId,
      focusTabId: activeTabId,
      description: `${description} on “${ledger.title}”`,
    });
  }

  function openDatePicker() {
    const input = datePickerRef.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') input.showPicker();
      else input.click();
    } catch {
      input.focus();
      input.click();
    }
  }

  const closeHistoryPanel = useCallback((restoreFocus = false) => {
    setHistoryPanelOpen(false);
    if (!restoreFocus) return;
    requestAnimationFrame(() => {
      const target = historyAnchorRef.current?.isConnected
        ? historyAnchorRef.current
        : (isMobile ? mobileHistoryToggleRef.current : historyToggleRef.current);
      target?.focus();
    });
  }, [isMobile]);

  function toggleHistoryPanel(triggerElement = null) {
    if (historyPanelOpen) {
      closeHistoryPanel(false);
      return;
    }
    historyAnchorRef.current = triggerElement
      || (isMobile ? mobileHistoryToggleRef.current : historyToggleRef.current);
    setHistoryPanelOpen(true);
  }

  function jumpToHistoryPoint(targetIndex) {
    lastEditGroup.current = { key: null, timestamp: 0 };
    setHistory((current) => jumpToHistory(current, targetIndex));
    closeHistoryPanel(true);
  }

  const undo = useCallback(() => {
    lastEditGroup.current = { key: null, timestamp: 0 };
    setHistory((current) => jumpToHistory(current, current.past.length - 1));
  }, []);

  const redo = useCallback(() => {
    lastEditGroup.current = { key: null, timestamp: 0 };
    setHistory((current) => jumpToHistory(current, current.past.length + 1));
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
    function handleActionShortcut(event) {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement
        && (target.matches('input, textarea, select') || target.isContentEditable)
      ) return;
      const actions = shortcutActionsRef.current;
      if (!actions || actions.modalOpen) return;
      const key = event.key.toLowerCase();
      if (key === 'e') {
        event.preventDefault();
        actions.addExpense(actions.defaultGroupId);
      } else if (key === 'p') {
        event.preventDefault();
        actions.openAddPersonDialog();
      } else if (key === 'g') {
        event.preventDefault();
        actions.addGroup();
      } else if (/^[1-9]$/.test(event.key)) {
        const tab = actions.tabs[Number(event.key) - 1];
        if (!tab) return;
        event.preventDefault();
        actions.activateTab(tab.id);
      }
    }

    window.addEventListener('keydown', handleActionShortcut);
    return () => window.removeEventListener('keydown', handleActionShortcut);
  }, []);

  useEffect(() => {
    function allowTabDropAnywhere(event) {
      if (!draggedTabIdRef.current) return;
      tabDragOverHandlerRef.current?.(event);
      event.preventDefault();
    }

    function handleTabDropAnywhere(event) {
      if (!draggedTabIdRef.current) return;
      event.preventDefault();
      tabDropHandlerRef.current?.(event);
    }

    window.addEventListener('dragover', allowTabDropAnywhere);
    window.addEventListener('drop', handleTabDropAnywhere);
    return () => {
      window.removeEventListener('dragover', allowTabDropAnywhere);
      window.removeEventListener('drop', handleTabDropAnywhere);
    };
  }, []);

  useEffect(() => {
    if (tabs.some((tab) => tab.id === activeTabId)) return;
    setHistory((current) => ({
      ...current,
      present: { ...current.present, activeTabId: tabs[0].id },
    }));
  }, [tabs, activeTabId]);

  useEffect(() => {
    setSplitExpenseId(null);
    setMobileSummaryOpen(false);
    setMobileSummaryFocusPerson(null);
  }, [activeTabId]);

  useEffect(() => {
    if (!splitExpenseId) return;
    if (!ledger.expenses.some((expense) => expense.id === splitExpenseId)) {
      setSplitExpenseId(null);
    }
  }, [ledger.expenses, splitExpenseId]);

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify({ tabs, activeTabId }));
      const savedAt = Date.now();
      try {
        localStorage.setItem(LAST_SAVED_STORAGE_KEY, String(savedAt));
      } catch (error) {
        // The ledgers were saved; only the summary timestamp is unavailable.
      }
      setLastSavedAt(savedAt);
    } catch (error) {
      console.error('Could not save the ledgers in this browser.', error);
      setNotice('Changes could not be saved in this browser.');
    }
  }, [tabs, activeTabId]);

  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(normalizeProfile(profile)));
      const savedAt = Date.now();
      try {
        localStorage.setItem(LAST_SAVED_STORAGE_KEY, String(savedAt));
      } catch (error) {
        // The profile was saved; only the summary timestamp is unavailable.
      }
      setLastSavedAt(savedAt);
    } catch (error) {
      console.error('Could not save profile preferences in this browser.', error);
      setNotice('Profile preferences could not be saved in this browser.');
    }
  }, [profile]);

  useEffect(() => {
    let cancelled = false;
    loadHistoryRecord()
      .then((record) => {
        if (cancelled) return;
        if (record && historyRef.current === initialHistoryRef.current) {
          const restored = restorePersistedHistory(record, historyRef.current.present);
          if (restored) {
            setHistory(restored);
          } else {
            console.warn('Saved undo history did not match the current ledger; starting with fresh history.');
          }
        }
        setHistoryHydrated(true);
      })
      .catch((error) => {
        if (cancelled) return;
        console.warn('Could not load saved undo history.', error);
        setHistoryHydrated(true);
        if (!historyStorageErrorRef.current) {
          historyStorageErrorRef.current = true;
          setNotice('Undo history storage is unavailable; history will last only until this page closes.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!profileOpen || !isGoogleDriveConfigured()) return;
    loadGoogleIdentityServices().catch((error) => {
      console.warn('Could not preload Google sign-in.', error);
    });
  }, [profileOpen]);

  useEffect(() => {
    if (!historyHydrated || historyPersistenceBlockedRef.current) return;
    queueHistorySave(history)
      .then(() => {
        historyStorageErrorRef.current = false;
      })
      .catch((error) => {
        console.warn('Could not save undo history in this browser.', error);
        if (!historyStorageErrorRef.current) {
          historyStorageErrorRef.current = true;
          setNotice('Undo history could not be saved; it will last only until this page closes.');
        }
      });
  }, [history, historyHydrated]);

  const formatMoney = useMemo(
    () => moneyFormatter(ledger.currency, ledger.numberLocale),
    [ledger.currency, ledger.numberLocale],
  );
  const formatCharge = useMemo(
    () => chargeFormatter(ledger.numberLocale),
    [ledger.numberLocale],
  );
  const formatLedgerDate = useMemo(
    () => (value) => formatLedgerDateValue(value, ledger.dateFormat, ledger.numberLocale),
    [ledger.dateFormat, ledger.numberLocale],
  );
  const formatCompactLedgerDate = useMemo(
    () => (value) => formatCompactLedgerDateValue(value, ledger.dateFormat, ledger.numberLocale),
    [ledger.dateFormat, ledger.numberLocale],
  );
  const rows = useMemo(() => ledger.expenses.map((expense) => {
    const group = ledger.groups.find((item) => item.id === expense.groupId);
    const serviceChargeCents = ledger.serviceChargeEnabled === false
      ? 0
      : calculateServiceChargeCents(
        expense.amount,
        group?.serviceChargePercent ?? 0,
        expense.serviceChargeApplied !== false,
      );
    const totalCents = toCents(expense.amount) + serviceChargeCents;
    const discountCents = ledger.discountEnabled === false
      ? 0
      : calculateDiscountCents(totalCents / 100, group?.discountFactor ?? 1);
    const discountedCents = totalCents + discountCents;
    const shares = allocateShares(discountedCents, ledger.people, expense.ratios || {});
    return { ...expense, serviceChargeCents, discountCents, totalCents, discountedCents, shares };
  }), [
    ledger.discountEnabled,
    ledger.expenses,
    ledger.groups,
    ledger.people,
    ledger.serviceChargeEnabled,
  ]);

  const totals = useMemo(() => {
    const summary = Object.fromEntries(ledger.people.map((person) => [
      person.id,
      { paid: 0, share: 0, balance: 0 },
    ]));
    for (const row of rows) {
      if (summary[row.payer]) summary[row.payer].paid += row.discountedCents;
      for (const person of ledger.people) {
        summary[person.id].share += row.shares[person.id] || 0;
      }
    }
    for (const person of ledger.people) {
      summary[person.id].balance = summary[person.id].paid - summary[person.id].share;
    }
    const settlementStrategy = ledger.settlementStrategy === 'hub' ? 'hub' : 'greedy';
    const collectorId = ledger.people.some((person) => person.id === ledger.hubCollectorId)
      ? ledger.hubCollectorId
      : ledger.people[0]?.id || null;
    return {
      people: summary,
      settlements: calculateSettlementTransfers(ledger.people.map((person) => ({
        id: person.id,
        balance: summary[person.id].balance,
      })), {
        strategy: settlementStrategy,
        collectorId,
      }),
      total: rows.reduce((sum, row) => sum + row.totalCents, 0),
      charge: rows.reduce((sum, row) => sum + toCents(row.amount), 0),
      serviceCharge: rows.reduce((sum, row) => sum + row.serviceChargeCents, 0),
      discount: rows.reduce((sum, row) => sum + row.discountCents, 0),
      discounted: rows.reduce((sum, row) => sum + row.discountedCents, 0),
    };
  }, [rows, ledger.people, ledger.settlementStrategy, ledger.hubCollectorId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const balances = ledger.people.map((person) => {
        const raw = totals.people[person.id]?.balance || 0;
        const rounded = Math.sign(raw) * Math.round(Math.abs(raw));
        if (rounded > 0) return `${person.name} gets back ${formatMoney(rounded)}`;
        if (rounded < 0) return `${person.name} owes ${formatMoney(Math.abs(rounded))}`;
        return `${person.name} settled`;
      }).join('; ');
      setLiveAnnouncement(`Grand total ${formatMoney(totals.discounted)}. ${balances}.`);
    }, 500);
    return () => clearTimeout(timer);
  }, [formatMoney, ledger.people, totals]);

  function updateExpense(id, updater, groupKey = null) {
    const expense = ledger.expenses.find((item) => item.id === id);
    const expenseName = expense?.name ? `“${expense.name}”` : 'untitled row';
    const description = groupKey?.startsWith('expense-name:')
      ? `Rename row ${expenseName}`
      : groupKey?.startsWith('amount:')
        ? `Change charge for ${expenseName}`
        : groupKey?.startsWith('ratio:')
          ? `Change split for ${expenseName}`
          : groupKey?.startsWith('service-charge:')
            ? `Change service charge for ${expenseName}`
            : `Update row ${expenseName}`;
    setLedger((current) => ({
      ...current,
      expenses: current.expenses.map((expense) => expense.id === id ? updater(expense) : expense),
    }), groupKey, description);
  }

  function updateAmount(id, value, expression = '') {
    const amount = roundMoney(value);
    const normalizedExpression = expression.trim();
    updateExpense(id, (expense) => {
      const next = { ...expense, amount };
      if (normalizedExpression && !isPlainChargeNumber(normalizedExpression)) {
        next.amountExpression = normalizedExpression;
      } else {
        delete next.amountExpression;
      }
      return next;
    }, `amount:${id}`);
  }

  function finishAmountEdit(id) {
    const draft = editingAmount?.id === id ? editingAmount.value.trim() : '';
    setEditingAmount(null);
    const evaluated = evaluateChargeFormula(draft);
    if (!evaluated.ok) {
      setNotice(evaluated.error);
      return;
    }
    updateAmount(id, evaluated.value, draft);
  }

  function updateExpenseRatio(expense, personId, draft) {
    const trimmed = draft.trim();
    const ratio = trimmed === '' ? 0 : Number(trimmed);
    if (
      !Number.isFinite(ratio)
      || ratio < 0
      || (trimmed !== '' && !/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(trimmed))
    ) {
      setNotice('Enter a non-negative split ratio with no more than 2 decimal places.');
      return false;
    }
    if (ratio === 0 && !ledger.people.some((person) => (
      person.id !== personId && Number(expense.ratios?.[person.id]) > 0
    ))) {
      setNotice('At least one person must remain included in the split.');
      return false;
    }
    if ((Number(expense.ratios?.[personId]) || 0) === ratio) return true;
    updateExpense(expense.id, (current) => ({
      ...current,
      ratios: { ...current.ratios, [personId]: ratio },
    }), `ratio:${expense.id}:${personId}`);
    return true;
  }

  function updateGroupDiscountFactor(groupId, value) {
    if (!/^(?:\d+(?:\.\d{0,4})?|\.\d{1,4})$/.test(value)) {
      setNotice('Enter a discount factor from 0 to 1 with up to 4 decimal places.');
      return false;
    }
    const discountFactor = Number(value);
    if (!Number.isFinite(discountFactor) || discountFactor < 0 || discountFactor > 1) {
      setNotice('Enter a discount factor from 0 to 1 with up to 4 decimal places.');
      return false;
    }
    if (ledger.groups.find((group) => group.id === groupId)?.discountFactor === discountFactor) {
      return true;
    }
    const groupName = ledger.groups.find((group) => group.id === groupId)?.name || 'group';
    setLedger((current) => ({
      ...current,
      groups: current.groups.map((group) => (
        group.id === groupId ? { ...group, discountFactor } : group
      )),
    }), `group-discount-factor:${groupId}`, `Change discount factor for “${groupName}”`);
    return true;
  }

  function updateGroupServiceChargePercent(groupId, value) {
    if (!isValidServiceChargePercent(value)) {
      setNotice('Enter a non-negative service charge percentage with no more than 2 decimal places.');
      return false;
    }
    const serviceChargePercent = Number(value);
    if (ledger.groups.find((group) => group.id === groupId)?.serviceChargePercent === serviceChargePercent) {
      return true;
    }
    const groupName = ledger.groups.find((group) => group.id === groupId)?.name || 'group';
    setLedger((current) => ({
      ...current,
      groups: current.groups.map((group) => (
        group.id === groupId ? { ...group, serviceChargePercent } : group
      )),
    }), `group-service-charge:${groupId}`, `Change service charge for “${groupName}”`);
    return true;
  }

  function setFeatureEnabled(feature, enabled) {
    if (!enabled) {
      setFeatureDisableConfirmation(feature);
      return;
    }
    const ledgerKey = feature === 'serviceCharge' ? 'serviceChargeEnabled' : 'discountEnabled';
    setLedger(
      (current) => ({ ...current, [ledgerKey]: true }),
      null,
      `Enable ${feature === 'serviceCharge' ? 'service charge' : 'discount'}`,
    );
  }

  function confirmFeatureDisable() {
    if (!featureDisableConfirmation) return;
    const feature = featureDisableConfirmation;
    setLedger((current) => feature === 'serviceCharge'
      ? {
        ...current,
        serviceChargeEnabled: false,
        groups: current.groups.map((group) => ({ ...group, serviceChargePercent: 0 })),
        expenses: current.expenses.map((expense) => ({ ...expense, serviceChargeApplied: true })),
      }
      : {
        ...current,
        discountEnabled: false,
        groups: current.groups.map((group) => ({ ...group, discountFactor: 1 })),
      },
      null,
      `Disable ${feature === 'serviceCharge' ? 'service charge' : 'discount'}`,
    );
    setFeatureDisableConfirmation(null);
    setNotice(feature === 'serviceCharge'
      ? 'Service charge disabled; all group rates were reset to 0%.'
      : 'Discount disabled; all group factors were reset to 1.');
  }

  function changeSettlementChoice(value) {
    const isHub = typeof value === 'string' && value.startsWith('hub:');
    const requestedCollectorId = isHub ? value.slice('hub:'.length) : null;
    const collectorId = ledger.people.some((person) => person.id === requestedCollectorId)
      ? requestedCollectorId
      : ledger.people.some((person) => person.id === ledger.hubCollectorId)
        ? ledger.hubCollectorId
        : ledger.people[0]?.id || null;
    const nextStrategy = isHub ? 'hub' : 'greedy';
    const currentStrategy = ledger.settlementStrategy === 'hub' ? 'hub' : 'greedy';
    const currentCollectorId = ledger.people.some((person) => person.id === ledger.hubCollectorId)
      ? ledger.hubCollectorId
      : ledger.people[0]?.id || null;
    if (
      currentStrategy === nextStrategy
      && (!isHub || currentCollectorId === collectorId)
    ) {
      return;
    }
    const collectorName = ledger.people.find((person) => person.id === collectorId)?.name;
    setLedger(
      (current) => ({
        ...current,
        settlementStrategy: nextStrategy,
        hubCollectorId: isHub ? collectorId : current.hubCollectorId,
      }),
      null,
      isHub
        ? `Use hub-and-spoke settlement with ${collectorName || 'the collector'}`
        : 'Use greedy settlement',
    );
  }

  async function handleCopyText() {
    setExportingAction('text');
    try {
      const summary = buildLedgerTextSummary({
        ledger,
        rows,
        totals,
        formatMoney,
        formatCharge,
        formatDate: formatLedgerDate,
      });
      await copyTextToClipboard(summary);
      setNotice('Ledger text summary copied to clipboard.');
    } catch (error) {
      console.error('Could not copy ledger text summary.', error);
      setNotice('Could not copy text summary. Check clipboard permissions and try again.');
    } finally {
      setExportingAction(null);
    }
  }

  async function handleCopyImage() {
    const exportView = exportViewRef.current;
    if (!exportView) return;
    setExportingAction('image');
    try {
      const { toBlob } = await import('html-to-image');
      const blob = await toBlob(exportView, {
        backgroundColor: '#f6f7fb',
        pixelRatio: 2,
      });
      if (!blob) throw new Error('Image capture returned no data.');
      let copied = false;
      if (navigator.clipboard?.write && typeof window.ClipboardItem === 'function') {
        try {
          await navigator.clipboard.write([
            new window.ClipboardItem({ 'image/png': blob }),
          ]);
          copied = true;
        } catch (error) {
          console.warn('Clipboard image write failed; downloading the image instead.', error);
        }
      }
      if (copied) {
        setNotice('Ledger image copied to clipboard.');
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${safeExportFileName(ledger.title)}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setNotice('Clipboard image copy is unavailable here, so the image was downloaded instead.');
      }
    } catch (error) {
      console.error('Could not copy ledger image.', error);
      setNotice('Could not create the ledger image. Try again.');
    } finally {
      setExportingAction(null);
    }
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
    updateExpense(expense.id, (current) => ({ ...current, ratios }), `ratio:${expense.id}:${personId}`);
  }

  function splitExpenseEqually(expense) {
    const ratios = { ...expense.ratios };
    let changed = false;
    for (const person of ledger.people) {
      const currentRatio = Number(ratios[person.id]) || 0;
      const nextRatio = currentRatio > 0 ? 1 : 0;
      if (nextRatio !== currentRatio) {
        ratios[person.id] = nextRatio;
        changed = true;
      }
    }
    if (!changed) return;
    updateExpense(expense.id, (current) => ({ ...current, ratios }), `ratio:${expense.id}:equal`);
  }

  function selectAllPeopleInSplit(expense) {
    const ratios = { ...expense.ratios };
    let changed = false;
    for (const person of ledger.people) {
      if ((Number(ratios[person.id]) || 0) <= 0) {
        ratios[person.id] = 1;
        changed = true;
      }
    }
    if (!changed) return;
    updateExpense(expense.id, (current) => ({ ...current, ratios }), `ratio:${expense.id}:all`);
  }

  function splitExpenseEveryoneEqually(expense) {
    const ratios = { ...expense.ratios };
    let changed = false;
    for (const person of ledger.people) {
      if ((Number(ratios[person.id]) || 0) !== 1) {
        ratios[person.id] = 1;
        changed = true;
      }
    }
    if (!changed) return;
    updateExpense(expense.id, (current) => ({ ...current, ratios }), `ratio:${expense.id}:equal-all`);
  }

  function selectOnlyPersonInSplit(expense, personId) {
    const ratios = { ...expense.ratios };
    let changed = false;
    for (const person of ledger.people) {
      const nextRatio = person.id === personId ? 1 : 0;
      if ((Number(ratios[person.id]) || 0) !== nextRatio) {
        ratios[person.id] = nextRatio;
        changed = true;
      }
    }
    if (!changed) return;
    updateExpense(expense.id, (current) => ({ ...current, ratios }), `ratio:${expense.id}:only:${personId}`);
  }

  function addExpense(groupId = ledger.defaultGroupId, beforeExpenseId = null) {
    const ratios = Object.fromEntries(ledger.people.map((person) => [person.id, 1]));
    const groupName = ledger.groups.find((group) => group.id === groupId)?.name || 'selected group';
    const expense = {
      id: makeId('expense'),
      groupId,
      name: '',
      amount: 0,
      serviceChargeApplied: true,
      payer: ledger.people[0]?.id || '',
      ratios,
    };
    setLedger((current) => ({
      ...current,
      expenses: insertExpenseAtGroupPosition(current.expenses, expense, beforeExpenseId),
    }), null, `Add row to “${groupName}”`);
    setNotice(`Expense added to ${groupName}. Enter the item details below.`);
  }

  function removeExpense(id) {
    const expense = ledger.expenses.find((item) => item.id === id);
    setLedger((current) => ({
      ...current,
      expenses: current.expenses.filter((expense) => expense.id !== id),
    }), null, `Delete row “${expense?.name || 'Untitled row'}”`);
  }

  function duplicateExpense(id) {
    const expense = ledger.expenses.find((item) => item.id === id);
    const duplicateId = makeId('expense');
    setLedger((current) => ({
      ...current,
      expenses: duplicateExpenseAfter(current.expenses, id, duplicateId),
    }), null, `Duplicate row “${expense?.name || 'Untitled row'}”`);
    setNotice('Expense duplicated. Edit the new row as needed.');
  }

  function moveExpenseByOffset(expenseId, offset) {
    const expense = ledger.expenses.find((item) => item.id === expenseId);
    if (!expense) return;
    const groupExpenses = ledger.expenses.filter((item) => item.groupId === expense.groupId);
    const index = groupExpenses.findIndex((item) => item.id === expenseId);
    const target = groupExpenses[index + offset];
    if (!target) return;
    setLedger((current) => ({
      ...current,
      expenses: moveExpenseToPosition(
        current.expenses,
        expenseId,
        target.id,
        offset < 0 ? 'before' : 'after',
      ),
    }), null, `Move row “${expense.name || 'Untitled row'}”`);
  }

  function moveExpenseToGroupMobile(expenseId, targetGroupId) {
    const expense = ledger.expenses.find((item) => item.id === expenseId);
    if (!expense || expense.groupId === targetGroupId) return;
    const targetGroup = ledger.groups.find((group) => group.id === targetGroupId);
    setLedger((current) => ({
      ...current,
      expenses: moveExpenseToGroup(current.expenses, expenseId, targetGroupId),
    }), null, `Move row “${expense.name || 'Untitled row'}” to group “${targetGroup?.name || 'group'}”`);
  }

  function renameGroup(groupId, name) {
    setLedger((current) => ({
      ...current,
      groups: current.groups.map((group) => group.id === groupId ? { ...group, name } : group),
    }), `group-name:${groupId}`, `Rename group to “${name}”`);
  }

  function toggleGroup(groupId) {
    const group = ledger.groups.find((item) => item.id === groupId);
    setLedger((current) => ({
      ...current,
      groups: current.groups.map((group) => (
        group.id === groupId ? { ...group, collapsed: !group.collapsed } : group
      )),
    }), null, `${group?.collapsed ? 'Expand' : 'Collapse'} group “${group?.name || 'group'}”`);
  }

  function renameLedgerTitle(title) {
    setLedger((current) => current.title === title ? current : { ...current, title }, 'ledger-title', `Rename ledger to “${title}”`);
  }

  function activateTab(tabId) {
    lastEditGroup.current = { key: null, timestamp: 0 };
    setHistory((current) => (
      current.present.tabs.some((tab) => tab.id === tabId)
        ? {
          ...current,
          present: { ...current.present, activeTabId: tabId },
        }
        : current
    ));
    setEditingTabId(null);
  }

  function addTab() {
    const id = makeId('tab');
    const newTab = { id, ledger: createBlankLedger(tabs, profile) };
    setTabs((current) => [...current, newTab], null, {
      tabId: id,
      focusTabId: id,
      description: `Add tab “${newTab.ledger.title}”`,
    });
    setNotice('A new blank ledger was added.');
  }

  function addExampleTab() {
    const id = makeId('tab');
    const exampleLedger = cloneLedger(defaultLedger);
    exampleLedger.title = uniqueLedgerTitle(tabs, exampleLedger.title);
    setTabs((current) => [...current, { id, ledger: exampleLedger }], null, {
      tabId: id,
      focusTabId: id,
      description: `Add example tab “${exampleLedger.title}”`,
    });
    setNotice('The example ledger was added in a new tab.');
  }

  function duplicateTab(tabId) {
    const sourceTab = tabs.find((tab) => tab.id === tabId);
    if (!sourceTab) return;
    const id = makeId('tab');
    const ledgerCopy = cloneLedger(sourceTab.ledger);
    ledgerCopy.title = uniqueLedgerTitle(tabs, `${ledgerCopy.title} copy`);
    setTabs((current) => {
      const index = current.findIndex((tab) => tab.id === tabId);
      if (index < 0) return current;
      return [...current.slice(0, index + 1), { id, ledger: ledgerCopy }, ...current.slice(index + 1)];
    }, null, {
      tabId: id,
      focusTabId: id,
      description: `Duplicate tab “${sourceTab.ledger.title}”`,
    });
    setNotice('The ledger was duplicated in a new tab.');
  }

  function beginTabRename(tab) {
    activateTab(tab.id);
    setTabNameDraft(tab.ledger.title);
    setEditingTabId(tab.id);
  }

  function finishTabRename(tabId) {
    const tab = tabs.find((item) => item.id === tabId);
    const title = tabNameDraft.trim();
    if (!tab) {
      setEditingTabId(null);
      return;
    }
    if (!title) {
      setTabNameDraft(tab.ledger.title);
      setEditingTabId(null);
      setNotice('Tab name cannot be empty.');
      return;
    }
    const uniqueTitle = uniqueLedgerTitle(tabs, title, tabId);
    setTabs((current) => {
      const tabIndex = current.findIndex((item) => item.id === tabId);
      if (tabIndex < 0 || current[tabIndex].ledger.title === uniqueTitle) return current;
      return current.map((item, index) => (
        index === tabIndex ? { ...item, ledger: { ...item.ledger, title: uniqueTitle } } : item
      ));
    }, null, {
      tabId,
      focusTabId: tabId,
      description: `Rename tab to “${uniqueTitle}”`,
    });
    setEditingTabId(null);
  }

  function requestRemoveTab(tabId) {
    if (tabs.length <= 1) {
      setNotice('Keep at least one ledger tab.');
      return;
    }
    setTabRemovalId(tabId);
  }

  function removeTab(tabId) {
    const index = tabs.findIndex((tab) => tab.id === tabId);
    if (index < 0 || tabs.length <= 1) return;
    const tab = tabs[index];
    const fallbackTab = tabs[index + 1] || tabs[index - 1];
    setTabs((current) => current.filter((item) => item.id !== tabId), null, {
      tabId,
      focusTabId: activeTabId === tabId ? fallbackTab.id : activeTabId,
      description: `Remove tab “${tab.ledger.title}”`,
    });
    setTabRemovalId(null);
    setEditingTabId(null);
  }

  function reorderTabs(sourceTabId, targetTabId, position) {
    if (sourceTabId === targetTabId) return;
    const sourceTab = tabs.find((tab) => tab.id === sourceTabId);
    setTabs((current) => {
      return moveItemToPosition(current, sourceTabId, targetTabId, position);
    }, null, {
      tabId: sourceTabId,
      focusTabId: activeTabId,
      description: `Move tab “${sourceTab?.ledger.title || 'Untitled ledger'}”`,
    });
  }

  function moveTabByOffset(tabId, offset) {
    const index = tabs.findIndex((tab) => tab.id === tabId);
    const target = tabs[index + offset];
    if (index < 0 || !target) return;
    reorderTabs(tabId, target.id, offset < 0 ? 'before' : 'after');
  }

  function clearTabDrag() {
    draggedTabIdRef.current = null;
    tabDropCueRef.current = { targetId: null, position: null };
    setDraggedTabId(null);
    setTabDropTargetId(null);
    setTabDropPosition(null);
  }

  function handleTabDragOver(event) {
    const sourceTabId = draggedTabIdRef.current;
    if (!sourceTabId) return;

    const targetTabs = Array.from(tabBarRef.current?.querySelectorAll('.ledger-tab') || [])
      .filter((tabElement) => tabElement.dataset.tabId !== sourceTabId);
    if (!targetTabs.length) return;

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const targetTab = targetTabs.reduce((closest, candidate) => {
      const bounds = candidate.getBoundingClientRect();
      const distance = event.clientX < bounds.left
        ? bounds.left - event.clientX
        : event.clientX > bounds.right
          ? event.clientX - bounds.right
          : 0;
      return distance < closest.distance ? { element: candidate, distance } : closest;
    }, { element: null, distance: Infinity }).element;
    const bounds = targetTab.getBoundingClientRect();
    const targetId = targetTab.dataset.tabId;
    const position = event.clientX < bounds.left + bounds.width / 2 ? 'before' : 'after';
    if (tabDropCueRef.current.targetId === targetId && tabDropCueRef.current.position === position) return;

    tabDropCueRef.current = { targetId, position };
    setTabDropTargetId(targetId);
    setTabDropPosition(position);
  }

  function handleTabDrop(event) {
    const sourceTabId = draggedTabIdRef.current || event.dataTransfer.getData(TAB_DRAG_TYPE);
    const { targetId, position } = tabDropCueRef.current;
    if (!sourceTabId || !targetId || !position) return;

    event.preventDefault();
    reorderTabs(sourceTabId, targetId, position);
    clearTabDrag();
  }

  function handleTabDragEnd(event) {
    const sourceTabId = draggedTabIdRef.current;
    const { targetId, position } = tabDropCueRef.current;
    if (event.dataTransfer.dropEffect !== 'none' && sourceTabId && targetId && position) {
      reorderTabs(sourceTabId, targetId, position);
    }
    clearTabDrag();
  }

  tabDragOverHandlerRef.current = handleTabDragOver;
  tabDropHandlerRef.current = handleTabDrop;

  function renamePerson(personId, name) {
    setLedger((current) => ({
      ...current,
      people: current.people.map((person) => person.id === personId ? { ...person, name } : person),
    }), `person-name:${personId}`, `Rename person to “${name}”`);
  }

  function addGroup() {
    const group = {
      id: makeId('group'),
      name: 'New group',
      discountFactor: 1,
      serviceChargePercent: 0,
    };
    setLedger((current) => ({ ...current, groups: [...current.groups, group] }), null, `Add group “${group.name}”`);
  }

  function moveGroupByOffset(groupId, offset) {
    const index = ledger.groups.findIndex((group) => group.id === groupId);
    const target = ledger.groups[index + offset];
    if (index < 0 || !target) return;
    const group = ledger.groups[index];
    setLedger((current) => ({
      ...current,
      groups: moveGroupToPosition(
        current.groups,
        groupId,
        target.id,
        offset < 0 ? 'before' : 'after',
      ),
    }), null, `Move group “${group.name || 'Untitled group'}”`);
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
    }, null, targetGroup
      ? `Remove group “${group.name}” and move its items to “${targetGroup.name}”`
      : `Remove group “${group.name}”`);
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

  function handleExpenseDragOver(event, expense) {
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
  }

  function handleExpenseDragStart(event, expense) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', expense.id);
    setDraggedExpense(expense.id);
    setDropTarget(null);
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
    const sourceExpense = ledger.expenses.find((expense) => expense.id === expenseId);

    setLedger((current) => {
      const source = current.expenses.find((expense) => expense.id === expenseId);
      const target = current.expenses.find((expense) => expense.id === targetExpense.id);
      if (!source || !target) return current;
      const expenses = moveExpenseToPosition(current.expenses, expenseId, target.id, position);
      return expenses === current.expenses ? current : { ...current, expenses };
    }, null, `Move row “${sourceExpense?.name || 'Untitled row'}”`);
  }

  function handleExpenseRowDrop(event, expense) {
    if (isGroupDrag(event)) return;
    handleExpenseDrop(event, expense);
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
      const sourceGroup = ledger.groups.find((group) => group.id === sourceGroupId);
      setLedger((current) => {
        const groups = moveGroupToPosition(current.groups, sourceGroupId, groupId, position);
        return groups === current.groups ? current : { ...current, groups };
      }, null, `Move group “${sourceGroup?.name || 'group'}”`);
      return;
    }
    const expenseId = draggedExpense || event.dataTransfer.getData('text/plain');
    clearExpenseDrag();
    if (!expenseId) return;
    const expense = ledger.expenses.find((item) => item.id === expenseId);
    const targetGroup = ledger.groups.find((item) => item.id === groupId);
    setLedger((current) => {
      const expenses = moveExpenseToGroup(current.expenses, expenseId, groupId);
      return expenses === current.expenses ? current : { ...current, expenses };
    }, null, `Move row “${expense?.name || 'Untitled row'}” to group “${targetGroup?.name || 'group'}”`);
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
    }), null, `Add person “${name}”`);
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
    const personName = ledger.people.find((person) => person.id === personId)?.name || 'person';
    const remainingPeople = ledger.people.filter((person) => person.id !== personId);
    const fallbackPayer = remainingPeople[0].id;
    setLedger((current) => ({
      ...current,
      people: remainingPeople,
      hubCollectorId: current.hubCollectorId === personId
        ? remainingPeople[0].id
        : current.hubCollectorId,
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
    }), null, `Remove person “${personName}”`);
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
    const personName = ledger.people.find((person) => person.id === personId)?.name || 'person';
    setLedger((current) => {
      const people = movePersonToPosition(current.people, personId, targetId, position);
      if (people === current.people) return current;
      return { ...current, people };
    }, null, `Move person “${personName}”`);
    clearPersonDrag();
  }

  function movePersonByOffset(personId, offset) {
    const index = ledger.people.findIndex((person) => person.id === personId);
    const target = ledger.people[index + offset];
    if (index < 0 || !target) return;
    const person = ledger.people[index];
    setLedger((current) => ({
      ...current,
      people: movePersonToPosition(
        current.people,
        personId,
        target.id,
        offset < 0 ? 'before' : 'after',
      ),
    }), null, `Move person “${person.name || 'person'}”`);
  }

  const expenseTableMinWidth = Math.max(
    900,
    512 + ledger.people.length * 100
      + (ledger.serviceChargeEnabled !== false ? 165 : 0)
      + (ledger.discountEnabled !== false ? 170 : 0),
  );
  const expenseRowProps = {
    people: ledger.people,
    formatMoney,
    formatCharge,
    editingAmount,
    setEditingAmount,
    splitExpenseId,
    onToggleSplitEditor: toggleSplitEditor,
    onSplitEveryoneEqually: splitExpenseEveryoneEqually,
    draggedExpense,
    dropTarget,
    onDragOver: handleExpenseDragOver,
    onDrop: handleExpenseRowDrop,
    onDragStart: handleExpenseDragStart,
    onDragEnd: clearExpenseDrag,
    updateExpense,
    finishAmountEdit,
    duplicateExpense,
    removeExpense,
  };
  const expenseGroupProps = {
    ledger,
    rows,
    totals,
    isMobile,
    registerTableScroll,
    unregisterTableScroll,
    moveExpenseUp: (expenseId) => moveExpenseByOffset(expenseId, -1),
    moveExpenseDown: (expenseId) => moveExpenseByOffset(expenseId, 1),
    moveExpenseToGroup: moveExpenseToGroupMobile,
    onMoveGroupByOffset: moveGroupByOffset,
    settlements: totals.settlements,
    settlementChoice: ledger.settlementStrategy === 'hub'
      ? `hub:${
        ledger.people.some((person) => person.id === ledger.hubCollectorId)
          ? ledger.hubCollectorId
          : ledger.people[0]?.id || ''
      }`
      : 'greedy',
    onChangeSettlementChoice: changeSettlementChoice,
    formatMoney,
    minWidth: expenseTableMinWidth,
    expenseRowProps,
    groupDragType: GROUP_DRAG_TYPE,
    draggedExpense,
    draggedGroup,
    dropTarget,
    draggedGroupRef,
    setDraggedGroup,
    setDropTarget,
    isGroupDrag,
    getDraggedGroupId,
    getGroupDropPosition,
    handleGroupDrop,
    clearGroupDrag,
    addExpense,
    renameGroup,
    updateGroupServiceChargePercent,
    updateGroupDiscountFactor,
    toggleGroup,
    removeGroup,
  };

  const splitExpense = splitExpenseId
    ? ledger.expenses.find((expense) => expense.id === splitExpenseId)
    : null;
  const splitRow = splitExpense
    ? rows.find((row) => row.id === splitExpense.id)
    : null;

  const groupRemovalGroup = groupRemoval
    ? ledger.groups.find((group) => group.id === groupRemoval.groupId)
    : null;
  const groupRemovalTargets = groupRemoval
    ? ledger.groups.filter((group) => group.id !== groupRemoval.groupId)
    : [];
  const groupRemovalItemCount = groupRemoval
    ? ledger.expenses.filter((expense) => expense.groupId === groupRemoval.groupId).length
    : 0;
  const tabRemoval = tabRemovalId
    ? tabs.find((tab) => tab.id === tabRemovalId)
    : null;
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

  shortcutActionsRef.current = {
    modalOpen: Boolean(
      profileOpen
      || addingPerson
      || featureDisableConfirmation
      || groupRemoval
      || tabRemovalId
      || deleteAllDataOpen
      || splitExpenseId
      || mobileSummaryOpen
    ),
    defaultGroupId: ledger.defaultGroupId,
    addExpense,
    openAddPersonDialog,
    addGroup,
    activateTab,
    tabs,
  };

  function scrollToMobileGroup(groupId) {
    const target = Array.from(document.querySelectorAll('[data-group-id]'))
      .find((element) => element.dataset.groupId === groupId);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <FormulaInspectorProvider resetKey={ledger}>
      <main className="app-shell">
      <header className="topbar">
        <a className="brand" href={import.meta.env.BASE_URL} aria-label="Split Ledger home">
          <span className="brand-mark" aria-hidden="true"><span /><span /></span>
          <span>split<span className="brand-light">ledger</span></span>
        </a>
        <div className="topbar-actions">
          <div className="history-controls" aria-label="Undo, redo, and history">
            <button
              className="history-button"
              type="button"
              aria-label={history.past.length && history.present.action
                ? `Undo: ${history.present.action.description}`
                : 'Undo'}
              title={history.past.length && history.present.action
                ? `Undo: ${history.present.action.description} (Ctrl/⌘ Z)`
                : 'Undo (Ctrl/⌘ Z)'}
              disabled={!history.past.length}
              onClick={undo}
            >
              <span className="history-icon" aria-hidden="true">↶</span><span className="history-label">Undo</span>
              {history.past.length > 0 && (
                <span className="history-tooltip" role="tooltip">
                  Undo: {history.present.action?.description || 'Previous action'}
                </span>
              )}
            </button>
            <button
              className="history-button"
              type="button"
              aria-label={history.future[0]?.action
                ? `Redo: ${history.future[0].action.description}`
                : 'Redo'}
              title={history.future[0]?.action
                ? `Redo: ${history.future[0].action.description} (Ctrl Y / Ctrl/⌘ Shift Z)`
                : 'Redo (Ctrl Y / Ctrl/⌘ Shift Z)'}
              disabled={!history.future.length}
              onClick={redo}
            >
              <span className="history-icon" aria-hidden="true">↷</span><span className="history-label">Redo</span>
              {history.future.length > 0 && (
                <span className="history-tooltip" role="tooltip">
                  Redo: {history.future[0].action?.description || 'Next action'}
                </span>
              )}
            </button>
            <button
              className={`history-button history-panel-toggle ${historyPanelOpen ? 'is-open' : ''}`}
              type="button"
              ref={historyToggleRef}
              data-history-trigger
              aria-haspopup="dialog"
              aria-expanded={historyPanelOpen}
              aria-controls={historyPanelOpen ? 'history-panel' : undefined}
              aria-label="Show undo and redo history"
              title="Undo/redo history"
              onClick={(event) => toggleHistoryPanel(event.currentTarget)}
            >
              <span className="history-icon" aria-hidden="true">☰</span>
              <span className="history-label">History</span>
            </button>
          </div>
          <button
            className="profile-button"
            type="button"
            ref={profileButtonRef}
            aria-haspopup="dialog"
            aria-label={`Profile: ${profile.displayName || 'Local User'}`}
            title="Profile & preferences"
            onClick={() => {
              setGoogleDriveError('');
              setProfileOpen(true);
            }}
          >
            <span
              className="profile-avatar"
              style={{ background: profile.avatarColor }}
              aria-hidden="true"
            >
              {profileInitials(profile.displayName)}
            </span>
            <span className="profile-button-name">{profile.displayName || 'Local User'}</span>
          </button>
          <button className="reset-button" type="button" onClick={addExampleTab}>＋ Add example</button>
        </div>
      </header>
      {isMobile && (
        <div className="mobile-sticky-head">
          <div className="mobile-toolbar" role="toolbar" aria-label="Ledger actions">
            <button
              className="mobile-toolbar-button"
              type="button"
              disabled={!history.past.length}
              onClick={undo}
              aria-label="Undo"
            >
              <span aria-hidden="true">↶</span>
              <span>Undo</span>
            </button>
            <button
              className="mobile-toolbar-button"
              type="button"
              disabled={!history.future.length}
              onClick={redo}
              aria-label="Redo"
            >
              <span aria-hidden="true">↷</span>
              <span>Redo</span>
            </button>
            <button
              ref={mobileHistoryToggleRef}
              className={`mobile-toolbar-button ${historyPanelOpen ? 'is-open' : ''}`}
              type="button"
              data-history-trigger
              aria-haspopup="dialog"
              aria-expanded={historyPanelOpen}
              aria-controls={historyPanelOpen ? 'history-panel' : undefined}
              aria-label="Show undo and redo history"
              onClick={(event) => toggleHistoryPanel(event.currentTarget)}
            >
              <span aria-hidden="true">☰</span>
              <span>History</span>
            </button>
            <button
              className="mobile-toolbar-button"
              type="button"
              onClick={addExampleTab}
            >
              <span aria-hidden="true">＋</span>
              <span>Example</span>
            </button>
          </div>
          <div className="mobile-summary-strip" aria-label="Ledger at a glance">
            <button
              type="button"
              className="mobile-summary-total-button"
              onClick={() => {
                setMobileSummaryFocusPerson(null);
                setMobileSummaryOpen(true);
              }}
              aria-label={`Open ledger summary, grand total ${formatMoney(totals.discounted)}`}
            >
              <span>Total</span>
              <strong>{formatMoney(totals.discounted)}</strong>
              <span aria-hidden="true">⌃</span>
            </button>
            <div className="mobile-balance-chips">
              {ledger.people.map((person) => {
                const raw = totals.people[person.id]?.balance || 0;
                const balance = Math.sign(raw) * Math.round(Math.abs(raw));
                const display = balance > 0
                  ? `gets ${formatMoney(balance)}`
                  : balance < 0
                    ? `owes ${formatMoney(Math.abs(balance))}`
                    : 'settled';
                return (
                  <button
                    key={person.id}
                    type="button"
                    className={`mobile-balance-chip ${balance > 0 ? 'is-positive' : balance < 0 ? 'is-negative' : 'is-settled'}`}
                    aria-label={`${person.name} ${display} — open balance breakdown`}
                    onClick={() => {
                      setMobileSummaryFocusPerson(person.id);
                      setMobileSummaryOpen(true);
                    }}
                  >
                    <PersonDot color={person.color} />
                    <span className="mobile-chip-name">{person.name}</span>
                    <strong>{display}</strong>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="content">
        <div className="ledger-card">
          <nav
            className="ledger-tab-bar"
            aria-label="Ledger tabs"
            ref={tabBarRef}
            onDragOver={handleTabDragOver}
            onDrop={handleTabDrop}
          >
            <div className="ledger-tab-list">
              {tabs.map((tab) => {
                const title = tab.ledger.title || 'Untitled ledger';
                const isActive = tab.id === activeTabId;
                const isDropTarget = tab.id === tabDropTargetId && tab.id !== draggedTabId;
                return (
                  <div
                    className={`ledger-tab ${isActive ? 'is-active' : ''} ${isDropTarget ? `tab-drop-${tabDropPosition}` : ''} ${draggedTabId === tab.id ? 'is-dragging' : ''}`}
                    key={tab.id}
                    data-tab-id={tab.id}
                  >
                    <button
                      className="ledger-tab-drag"
                      type="button"
                      draggable
                      aria-label={`Drag ${title} tab to reorder`}
                      title="Drag to reorder tabs"
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData(TAB_DRAG_TYPE, tab.id);
                        event.dataTransfer.setData('text/plain', tab.id);
                        draggedTabIdRef.current = tab.id;
                        tabDropCueRef.current = { targetId: null, position: null };
                        setDraggedTabId(tab.id);
                        setTabDropTargetId(null);
                        setTabDropPosition(null);
                      }}
                      onDragEnd={handleTabDragEnd}
                    >
                      <span aria-hidden="true">⠿</span>
                    </button>
                    {editingTabId === tab.id ? (
                      <input
                        className="ledger-tab-name-input"
                        aria-label={`Rename ${title} tab`}
                        maxLength={64}
                        autoFocus
                        value={tabNameDraft}
                        onChange={(event) => setTabNameDraft(event.target.value)}
                        onBlur={() => finishTabRename(tab.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') event.currentTarget.blur();
                        }}
                      />
                    ) : (
                      <button
                        className="ledger-tab-select"
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        aria-label={`Select ${title} tab`}
                        onClick={() => activateTab(tab.id)}
                      >
                        <span>{title}</span>
                      </button>
                    )}
                    <button
                      className="ledger-tab-action"
                      type="button"
                      aria-label={`Rename ${title} tab`}
                      title="Rename tab"
                      onClick={() => beginTabRename(tab)}
                    >✎</button>
                    <button
                      className="ledger-tab-action"
                      type="button"
                      aria-label={`Duplicate ${title} tab`}
                      title="Duplicate tab"
                      onClick={() => duplicateTab(tab.id)}
                    >⧉</button>
                    <button
                      className="ledger-tab-action ledger-tab-remove"
                      type="button"
                      aria-label={`Remove ${title} tab`}
                      title={tabs.length === 1 ? 'Keep at least one tab' : 'Remove tab'}
                      disabled={tabs.length === 1}
                      onClick={() => requestRemoveTab(tab.id)}
                    >×</button>
                  </div>
                );
              })}
              <button className="ledger-tab-add" type="button" onClick={addTab}>
                <span aria-hidden="true">＋</span> Add tab
              </button>
            </div>
            {isMobile && (
              <div className="mobile-tab-actions" role="toolbar" aria-label="Current tab actions">
                <button
                  type="button"
                  onClick={() => beginTabRename(activeTab)}
                >
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => duplicateTab(activeTabId)}
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  disabled={tabs.findIndex((tab) => tab.id === activeTabId) <= 0}
                  onClick={() => moveTabByOffset(activeTabId, -1)}
                >
                  ← Move
                </button>
                <button
                  type="button"
                  disabled={tabs.findIndex((tab) => tab.id === activeTabId) >= tabs.length - 1}
                  onClick={() => moveTabByOffset(activeTabId, 1)}
                >
                  Move →
                </button>
                <button
                  className="is-danger"
                  type="button"
                  disabled={tabs.length === 1}
                  onClick={() => requestRemoveTab(activeTabId)}
                >
                  Remove
                </button>
              </div>
            )}
          </nav>
          <div className="ledger-card-heading">
            <div className="ledger-heading-main">
              <div className="ledger-title-date-row">
                <span className="editable-text-wrap ledger-title-text-wrap">
                  <input
                    className="ledger-title-input ledger-card-title-input"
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
                  <span className="editable-pencil" aria-hidden="true">✎</span>
                </span>
                <p className="date-line">
                  <span className="ledger-date-picker">
                    <span className="ledger-date-label">
                      <span className="ledger-date-full">{formatLedgerDate(ledger.date)}</span>
                      <span className="ledger-date-compact">{formatCompactLedgerDate(ledger.date)}</span>
                    </span>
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
                      className="sr-only ledger-date-input"
                      ref={datePickerRef}
                      type="date"
                      aria-label="Ledger date"
                      tabIndex={-1}
                      value={ledger.date}
                      onChange={(event) => {
                        if (event.target.value) {
                          setLedger(
                            (current) => ({ ...current, date: event.target.value }),
                            null,
                            'Change ledger date',
                          );
                        }
                      }}
                    />
                  </span>
                </p>
              </div>
              {isMobile && (
                <div className="mobile-total-summary">
                  <span>Grand total</span>
                  <strong>{formatMoney(totals.discounted)}</strong>
                </div>
              )}
            </div>
            <div className="ledger-heading-actions">
              <div className="ledger-settings">
                <label className="currency-control">
                  <span>Currency</span>
                  <select
                    aria-label="Currency"
                    value={ledger.currency}
                    onChange={(event) => setLedger(
                      (current) => ({ ...current, currency: event.target.value }),
                      null,
                      `Change currency to ${event.target.value}`,
                    )}
                  >
                    {currencyOptions.map((option) => (
                      <option key={option.code} value={option.code}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className="feature-toggle">
                  <input
                    type="checkbox"
                    aria-label="Enable service charge"
                    checked={ledger.serviceChargeEnabled !== false}
                    onChange={(event) => setFeatureEnabled('serviceCharge', event.target.checked)}
                  />
                  <span>Serv Charge</span>
                </label>
                <label className="feature-toggle">
                  <input
                    type="checkbox"
                    aria-label="Enable discount"
                    checked={ledger.discountEnabled !== false}
                    onChange={(event) => setFeatureEnabled('discount', event.target.checked)}
                  />
                  <span>Discount</span>
                </label>
              </div>
              <button
                className="button button-light add-group"
                type="button"
                aria-keyshortcuts="Alt+G"
                onClick={addGroup}
              >
                <span aria-hidden="true">＋</span> Add group
              </button>
              <div className="ledger-copy-actions" role="group" aria-label="Copy ledger">
                <button
                  className="button button-light copy-ledger-button"
                  type="button"
                  disabled={exportingAction !== null}
                  title="Copy a rendered read-only image of this ledger"
                  onClick={handleCopyImage}
                >
                  {exportingAction === 'image' ? 'Copying image…' : 'Copy as image'}
                </button>
                <button
                  className="button button-light copy-ledger-button"
                  type="button"
                  disabled={exportingAction !== null}
                  title="Copy a plain-text summary of this ledger"
                  onClick={handleCopyText}
                >
                  {exportingAction === 'text' ? 'Copying text…' : 'Copy as text'}
                </button>
              </div>
              {isMobile && (
                <details className="mobile-share-menu">
                  <summary className="button button-light">Share</summary>
                  <div className="mobile-share-menu-panel">
                    <button
                      type="button"
                      disabled={exportingAction !== null}
                      onClick={(event) => {
                        event.currentTarget.closest('details')?.removeAttribute('open');
                        handleCopyImage();
                      }}
                    >
                      {exportingAction === 'image' ? 'Copying image…' : 'Copy as image'}
                    </button>
                    <button
                      type="button"
                      disabled={exportingAction !== null}
                      onClick={(event) => {
                        event.currentTarget.closest('details')?.removeAttribute('open');
                        handleCopyText();
                      }}
                    >
                      {exportingAction === 'text' ? 'Copying text…' : 'Copy as text'}
                    </button>
                  </div>
                </details>
              )}
            </div>
          </div>
          {isMobile && (
            <details className="mobile-people-manager">
              <summary>
                <span>People</span>
                <span className="mobile-people-count">{ledger.people.length}</span>
              </summary>
              <div className="mobile-people-panel">
                {ledger.people.map((person, index) => (
                  <div className="mobile-person-edit-row" key={person.id}>
                    <PersonDot color={person.color} />
                    <input
                      className="mobile-person-name-input"
                      aria-label={`Rename ${person.name || 'person'}`}
                      maxLength={24}
                      value={person.name}
                      onChange={(event) => renamePerson(person.id, event.target.value)}
                    />
                    <button
                      type="button"
                      disabled={index === 0}
                      aria-label={`Move ${person.name || 'person'} left`}
                      onClick={() => movePersonByOffset(person.id, -1)}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      disabled={index === ledger.people.length - 1}
                      aria-label={`Move ${person.name || 'person'} right`}
                      onClick={() => movePersonByOffset(person.id, 1)}
                    >
                      →
                    </button>
                    <button
                      className="is-danger"
                      type="button"
                      disabled={ledger.people.length <= 1}
                      aria-label={`Remove ${person.name || 'person'}`}
                      onClick={() => removePerson(person.id)}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  className="button button-light mobile-add-person-button"
                  type="button"
                  aria-keyshortcuts="Alt+P"
                  onClick={() => openAddPersonDialog()}
                >
                  ＋ Add person
                </button>
              </div>
            </details>
          )}
          {isMobile && ledger.groups.length > 0 && (
            <div className="mobile-group-jump" aria-label="Jump to group">
              {ledger.groups.map((group) => {
                const groupTotal = rows
                  .filter((row) => row.groupId === group.id)
                  .reduce((sum, row) => sum + row.discountedCents, 0);
                return (
                  <button
                    type="button"
                    key={group.id}
                    aria-label={`Jump to ${group.name || 'Untitled group'}, subtotal ${formatMoney(groupTotal)}`}
                    onClick={() => scrollToMobileGroup(group.id)}
                  >
                    <span>{group.name || 'Untitled group'}</span>
                    <strong>{formatMoney(groupTotal)}</strong>
                  </button>
                );
              })}
            </div>
          )}
          {!isMobile && (
            <ExpenseTableHeader
              ledger={ledger}
              minWidth={expenseTableMinWidth}
              registerTableScroll={registerTableScroll}
              unregisterTableScroll={unregisterTableScroll}
              draggedPerson={draggedPerson}
              setDraggedPerson={setDraggedPerson}
              draggedPersonRef={draggedPersonRef}
              dropTarget={dropTarget}
              setDropTarget={setDropTarget}
              getPersonDropPosition={getPersonDropPosition}
              reorderPeople={reorderPeople}
              clearPersonDrag={clearPersonDrag}
              openAddPersonDialog={openAddPersonDialog}
              removePerson={removePerson}
              renamePerson={renamePerson}
            />
          )}
          {ledger.groups.map((group, groupIndex) => (
            <ExpenseGroup key={group.id} group={group} groupIndex={groupIndex} {...expenseGroupProps} />
          ))}
        </div>

        {isMobile && (
          <button
            className="mobile-add-expense-fab"
            type="button"
            aria-label="Add expense"
            aria-keyshortcuts="Alt+E"
            onClick={() => addExpense(ledger.defaultGroupId)}
          >
            ＋ Add expense
          </button>
        )}

        <footer className="page-footer">
          <span className="page-footer-note">
            Your data stays in this browser and saves automatically on this device.
            <span className="page-footer-links">
              <a href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noopener noreferrer">Privacy</a>
              <a href={`${import.meta.env.BASE_URL}terms.html`} target="_blank" rel="noopener noreferrer">Terms</a>
              <button
                className="page-footer-button"
                type="button"
                ref={deleteAllDataButtonRef}
                onClick={() => setDeleteAllDataOpen(true)}
              >
                Delete all data
              </button>
            </span>
          </span>
          <span>Made for sharing the math, not the stress.</span>
        </footer>
      </div>

      <div className="ledger-export-offscreen" aria-hidden="true">
        <div ref={exportViewRef}>
          <LedgerExportView
            ledger={ledger}
            rows={rows}
            totals={totals}
            formatMoney={formatMoney}
            formatCharge={formatCharge}
            formatDate={formatLedgerDate}
          />
        </div>
      </div>

      {dragFeedback && <div className="drag-feedback" role="status">{dragFeedback}</div>}

      {groupRemoval && groupRemovalGroup && (
        <GroupRemovalDialog
          group={groupRemovalGroup}
          itemCount={groupRemovalItemCount}
          targets={groupRemovalTargets}
          targetGroupId={groupRemoval.targetGroupId}
          onTargetChange={(targetGroupId) => setGroupRemoval((current) => (
            current ? { ...current, targetGroupId } : current
          ))}
          onCancel={() => setGroupRemoval(null)}
          onDelete={() => finalizeGroupRemoval(groupRemoval.groupId)}
          onMove={() => finalizeGroupRemoval(groupRemoval.groupId, groupRemoval.targetGroupId)}
        />
      )}
      {addingPerson && (
        <AddPersonDialog
          name={newPersonName}
          onNameChange={setNewPersonName}
          onClose={closeAddPersonDialog}
          onSubmit={addPerson}
        />
      )}
      {featureDisableConfirmation && (
        <FeatureDisableDialog
          feature={featureDisableConfirmation}
          onCancel={() => setFeatureDisableConfirmation(null)}
          onConfirm={confirmFeatureDisable}
        />
      )}
      {tabRemoval && (
        <TabRemovalDialog
          title={tabRemoval.ledger.title}
          onCancel={() => setTabRemovalId(null)}
          onRemove={() => removeTab(tabRemoval.id)}
        />
      )}
      {deleteAllDataOpen && (
        <DeleteAllDataDialog
          onCancel={closeDeleteAllDataDialog}
          onConfirm={confirmDeleteAllData}
        />
      )}
      {isMobile && mobileSummaryOpen && (
        <MobileSummarySheet
          key={mobileSummaryFocusPerson || 'summary'}
          ledger={ledger}
          rows={rows}
          totals={totals}
          formatMoney={formatMoney}
          onChangeSettlementChoice={changeSettlementChoice}
          focusPersonId={mobileSummaryFocusPerson}
          onClose={() => {
            setMobileSummaryOpen(false);
            setMobileSummaryFocusPerson(null);
          }}
        />
      )}
      {profileOpen && (
        <ProfileDialog
          profile={profile}
          tabsCount={tabs.length}
          lastSavedAt={lastSavedAt}
          onUpdate={updateProfile}
          onReset={resetProfile}
          onRequestDeleteAll={requestDeleteAllFromProfile}
          onClose={closeProfileDialog}
          googleDriveConfigured={isGoogleDriveConfigured()}
          googleAccount={googleAccount}
          googleDriveBusy={googleDriveBusy}
          googleDriveError={googleDriveError}
          googleRestorePreview={googleRestorePreview}
          googleBackupPreview={googleBackupPreview}
          onGoogleConnect={handleGoogleConnect}
          onGoogleDisconnect={handleGoogleDisconnect}
          onGoogleBackup={handleGoogleBackup}
          onGoogleBackupConfirm={handleGoogleBackupConfirm}
          onGoogleBackupCancel={handleGoogleBackupCancel}
          onGoogleBackupMergeStart={handleGoogleBackupMergeStart}
          onGoogleBackupMergeDecision={handleGoogleBackupMergeDecision}
          onGoogleBackupMergeConfirm={handleGoogleBackupMergeConfirm}
          onGoogleRestorePreview={handleGoogleRestorePreview}
          onGoogleRestoreConfirm={handleGoogleRestoreConfirm}
          onGoogleRestoreCancel={handleGoogleRestoreCancel}
          onGoogleDeleteBackup={handleGoogleDeleteBackup}
        />
      )}
      {splitExpense && splitRow && (
        <ExpenseSplitPopover
          key={splitExpense.id}
          expense={splitExpense}
          row={splitRow}
          people={ledger.people}
          formatMoney={formatMoney}
          anchorElement={splitTriggerRef.current}
          onTogglePerson={(personId, checked) => togglePersonOnExpense(splitExpense, personId, checked)}
          onCommitRatio={(personId, draft) => updateExpenseRatio(splitExpense, personId, draft)}
          onApplyEqualSplit={() => splitExpenseEqually(splitExpense)}
          onSelectAll={() => selectAllPeopleInSplit(splitExpense)}
          onOnlyPerson={(personId) => selectOnlyPersonInSplit(splitExpense, personId)}
          onClose={closeSplitEditor}
        />
      )}
      {historyPanelOpen && (
        <HistoryPanel
          anchorElement={historyAnchorRef.current}
          undoEntries={historyEntries.undo}
          redoEntries={historyEntries.redo}
          onJump={jumpToHistoryPoint}
          onClose={closeHistoryPanel}
        />
      )}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
      {notice && <div className="notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}
      </main>
    </FormulaInspectorProvider>
  );
}

export default App;
