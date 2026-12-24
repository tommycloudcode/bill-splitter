import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultProfile,
  formatCompactLedgerDateValue,
  formatLedgerDateValue,
  formatLocaleNumber,
  formatStorageBytes,
  friendNameError,
  normalizeProfile,
  pickNextFriendColor,
  profileInitials,
} from '../src/profile.js';

test('normalizes missing or invalid profile fields to local defaults', () => {
  assert.deepEqual(normalizeProfile(null), defaultProfile);
  assert.deepEqual(normalizeProfile({
    displayName: '   ',
    avatarColor: '#000000',
    defaultCurrency: 'JPY',
    defaultSettlementStrategy: 'split',
    dateFormat: 'unknown',
    numberLocale: 'xx-YY',
  }), defaultProfile);
});

test('keeps valid profile preferences and trims the display name', () => {
  assert.deepEqual(normalizeProfile({
    displayName: '  Avery Chen  ',
    avatarColor: '#259f8a',
    defaultCurrency: 'EUR',
    defaultSettlementStrategy: 'hub',
    defaultServiceChargeEnabled: false,
    defaultDiscountEnabled: false,
    dateFormat: 'iso',
    numberLocale: 'de-DE',
  }), {
    displayName: 'Avery Chen',
    avatarColor: '#259f8a',
    defaultCurrency: 'EUR',
    defaultSettlementStrategy: 'hub',
    defaultServiceChargeEnabled: false,
    defaultDiscountEnabled: false,
    dateFormat: 'iso',
    numberLocale: 'de-DE',
    friends: [],
  });
});

test('normalizes friends by trimming names, dropping duplicates, and fixing colors', () => {
  const profile = normalizeProfile({
    friends: [
      { id: 'f1', name: '  Alex  ', color: '#259f8a' },
      { id: 'f2', name: 'alex', color: '#5576d8' },
      { id: 'f3', name: '   ', color: '#5576d8' },
      { id: 'f4', name: 'Jordan', color: 'not-a-color' },
      null,
    ],
  });
  assert.deepEqual(profile.friends, [
    { id: 'f1', name: 'Alex', color: '#259f8a' },
    { id: 'f4', name: 'Jordan', color: '#d79a2f' },
  ]);
});

test('suggests unused friend colors and validates friend names', () => {
  assert.equal(pickNextFriendColor([], '#635bca'), '#5576d8');
  assert.equal(
    pickNextFriendColor([{ color: '#5576d8' }, { color: '#259f8a' }], '#635bca'),
    '#d79a2f',
  );
  const friends = [{ id: 'f1', name: 'Alex' }];
  assert.equal(friendNameError('', { friends }), 'Enter a friend name.');
  assert.equal(
    friendNameError('Local User', { friends, displayName: 'Local User' }),
    'Use a name different from your profile display name.',
  );
  assert.equal(
    friendNameError('alex', { friends, displayName: 'Local User' }),
    'That friend is already in your list.',
  );
  assert.equal(
    friendNameError('alex', { friends, displayName: 'Local User', ignoreFriendId: 'f1' }),
    '',
  );
  assert.equal(friendNameError('Jordan', { friends, displayName: 'Local User' }), '');
});

test('builds profile initials for single and multi-word names', () => {
  assert.equal(profileInitials('Local User'), 'LU');
  assert.equal(profileInitials('Avery'), 'AV');
  assert.equal(profileInitials('Mary Jane Watson'), 'MW');
  assert.equal(profileInitials('小明'), '小明');
  assert.equal(profileInitials('   '), 'LU');
});

test('formats ledger dates by format style and locale', () => {
  assert.equal(formatLedgerDateValue('2026-06-20', 'long', 'en-US'), 'Saturday, June 20, 2026');
  assert.equal(formatLedgerDateValue('2026-06-20', 'medium', 'en-US'), 'Jun 20, 2026');
  assert.equal(formatLedgerDateValue('2026-06-20', 'iso', 'en-US'), '2026-06-20');
  assert.equal(formatCompactLedgerDateValue('2026-06-20', 'long', 'en-US'), 'Jun 20, 2026');
  assert.equal(formatCompactLedgerDateValue('2026-06-20', 'iso', 'en-US'), '2026-06-20');
  assert.equal(formatLedgerDateValue('not-a-date', 'long', 'en-US'), 'not-a-date');
});

test('formats numbers using the selected locale and storage sizes readably', () => {
  assert.equal(formatLocaleNumber(1234.56, 'en-US'), '1,234.56');
  assert.equal(formatLocaleNumber(1234.56, 'de-DE'), '1.234,56');
  assert.equal(formatLocaleNumber(1234.56, 'not-a-locale'), '1,234.56');
  assert.equal(formatStorageBytes(512), '512 B');
  assert.equal(formatStorageBytes(2048), '2.0 KB');
  assert.equal(formatStorageBytes(1024 * 1024), '1.00 MB');
  assert.equal(formatStorageBytes(null), 'Unavailable');
});
