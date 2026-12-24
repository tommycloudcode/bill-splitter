import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultProfile,
  formatCompactLedgerDateValue,
  formatLedgerDateValue,
  formatLocaleNumber,
  formatStorageBytes,
  normalizeProfile,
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
  });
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
