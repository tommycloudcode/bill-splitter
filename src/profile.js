export const WORKSPACE_STORAGE_KEY = 'split-ledger-v1';
export const PROFILE_STORAGE_KEY = 'split-ledger-profile-v1';
export const LAST_SAVED_STORAGE_KEY = 'split-ledger-last-saved-v1';

export const currencyOptions = [
  { code: 'CNY', label: 'CNY' },
  { code: 'USD', label: 'USD' },
  { code: 'HKD', label: 'HKD' },
  { code: 'EUR', label: 'EUR' },
  { code: 'CREDITS', label: 'Credits' },
];

export const dateFormatOptions = [
  { value: 'long', label: 'Long date' },
  { value: 'medium', label: 'Short date' },
  { value: 'iso', label: 'ISO date' },
];

export const numberLocaleOptions = [
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'de-DE', label: 'Deutsch' },
  { value: 'fr-FR', label: 'Français' },
  { value: 'zh-CN', label: '简体中文' },
  { value: 'zh-TW', label: '繁體中文' },
];

export const avatarColors = [
  '#635bca',
  '#5576d8',
  '#259f8a',
  '#d79a2f',
  '#c9687f',
  '#64748b',
];

export const MAX_FRIEND_NAME_LENGTH = 24;

export const defaultProfile = {
  displayName: 'Local User',
  avatarColor: '#635bca',
  defaultCurrency: 'CNY',
  defaultSettlementStrategy: 'greedy',
  defaultServiceChargeEnabled: true,
  defaultDiscountEnabled: true,
  dateFormat: 'long',
  numberLocale: 'en-US',
  friends: [],
};

export function normalizeProfile(raw) {
  const parsed = raw && typeof raw === 'object' ? raw : {};
  const displayName = typeof parsed.displayName === 'string' && parsed.displayName.trim()
    ? parsed.displayName.trim().slice(0, 40)
    : defaultProfile.displayName;
  const validCurrencies = new Set(currencyOptions.map((option) => option.code));
  const validDateFormats = new Set(dateFormatOptions.map((option) => option.value));
  const validLocales = new Set(numberLocaleOptions.map((option) => option.value));
  const seenFriendNames = new Set();
  const seenFriendIds = new Set();
  const friends = Array.isArray(parsed.friends)
    ? parsed.friends.map((friend, index) => {
      if (!friend || typeof friend !== 'object') return null;
      const name = typeof friend.name === 'string'
        ? friend.name.trim().slice(0, MAX_FRIEND_NAME_LENGTH)
        : '';
      if (!name) return null;
      const nameKey = name.toLocaleLowerCase();
      if (seenFriendNames.has(nameKey)) return null;
      seenFriendNames.add(nameKey);
      let id = typeof friend.id === 'string' && friend.id.trim()
        ? friend.id.trim()
        : `friend-${index + 1}`;
      while (seenFriendIds.has(id)) id = `${id}-${index + 1}`;
      seenFriendIds.add(id);
      return {
        id,
        name,
        color: avatarColors.includes(friend.color)
          ? friend.color
          : avatarColors[index % avatarColors.length],
      };
    }).filter(Boolean)
    : [];
  return {
    displayName,
    avatarColor: avatarColors.includes(parsed.avatarColor)
      ? parsed.avatarColor
      : defaultProfile.avatarColor,
    defaultCurrency: validCurrencies.has(parsed.defaultCurrency)
      ? parsed.defaultCurrency
      : defaultProfile.defaultCurrency,
    defaultSettlementStrategy: parsed.defaultSettlementStrategy === 'hub' ? 'hub' : 'greedy',
    defaultServiceChargeEnabled: parsed.defaultServiceChargeEnabled !== false,
    defaultDiscountEnabled: parsed.defaultDiscountEnabled !== false,
    dateFormat: validDateFormats.has(parsed.dateFormat)
      ? parsed.dateFormat
      : defaultProfile.dateFormat,
    numberLocale: validLocales.has(parsed.numberLocale)
      ? parsed.numberLocale
      : defaultProfile.numberLocale,
    friends,
  };
}

export function makeFriendId() {
  return `friend-${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
}

export function pickNextFriendColor(friends = [], ownerColor = '') {
  const usedColors = new Set([
    ownerColor,
    ...friends.map((friend) => friend.color),
  ].filter(Boolean));
  return avatarColors.find((color) => !usedColors.has(color))
    || avatarColors[friends.length % avatarColors.length];
}

export function friendNameError(name, { friends = [], displayName = '', ignoreFriendId = null } = {}) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return 'Enter a friend name.';
  if (trimmed.length > MAX_FRIEND_NAME_LENGTH) {
    return `Keep friend names to ${MAX_FRIEND_NAME_LENGTH} characters.`;
  }
  const lower = trimmed.toLocaleLowerCase();
  if (String(displayName || '').trim().toLocaleLowerCase() === lower) {
    return 'Use a name different from your profile display name.';
  }
  const duplicate = friends.some((friend) => (
    friend.id !== ignoreFriendId && friend.name.toLocaleLowerCase() === lower
  ));
  if (duplicate) return 'That friend is already in your list.';
  return '';
}

export function profileInitials(displayName) {
  const parts = String(displayName || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'LU';
  const characters = parts.length > 1
    ? [Array.from(parts[0])[0], Array.from(parts[parts.length - 1])[0]]
    : Array.from(parts[0]).slice(0, 2);
  return characters.filter(Boolean).join('').toUpperCase() || 'LU';
}

export function formatLedgerDateValue(value, dateFormat = 'long', locale = 'en-US') {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.valueOf())) return value;
  if (dateFormat === 'iso') return value;
  const options = dateFormat === 'medium'
    ? { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }
    : { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' };
  return date.toLocaleDateString(locale, options);
}

export function formatCompactLedgerDateValue(value, dateFormat = 'long', locale = 'en-US') {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.valueOf())) return value;
  if (dateFormat === 'iso') return value;
  return date.toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatLocaleNumber(value, locale = 'en-US') {
  try {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch (error) {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }
}

export function formatStorageBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unavailable';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getLocalStorageBytes() {
  if (typeof localStorage === 'undefined') return null;
  const encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;
  let total = 0;
  for (const key of [WORKSPACE_STORAGE_KEY, PROFILE_STORAGE_KEY, LAST_SAVED_STORAGE_KEY]) {
    let value;
    try {
      value = localStorage.getItem(key);
    } catch (error) {
      return null;
    }
    if (value == null) continue;
    total += encoder ? encoder.encode(key + value).length : (key.length + value.length) * 2;
  }
  return total;
}
