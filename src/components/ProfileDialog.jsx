import React, { useEffect, useRef } from 'react';
import {
  avatarColors,
  currencyOptions,
  dateFormatOptions,
  formatLedgerDateValue,
  formatLocaleNumber,
  formatStorageBytes,
  getLocalStorageBytes,
  numberLocaleOptions,
  profileInitials,
} from '../profile.js';

const avatarColorNames = ['Purple', 'Blue', 'Teal', 'Amber', 'Rose', 'Slate'];

function savedTimeLabel(timestamp, locale) {
  if (!timestamp) return 'Not saved yet';
  const date = new Date(timestamp);
  if (Number.isNaN(date.valueOf())) return 'Not saved yet';
  try {
    return date.toLocaleString(locale, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch (error) {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}

export default function ProfileDialog({
  profile,
  tabsCount,
  lastSavedAt,
  onUpdate,
  onReset,
  onRequestDeleteAll,
  onClose,
}) {
  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const initials = profileInitials(profile.displayName);
  const dateExample = formatLedgerDateValue('2026-06-20', profile.dateFormat, profile.numberLocale);
  const numberExample = formatLocaleNumber(1234.56, profile.numberLocale);
  const storageBytes = getLocalStorageBytes();
  const storageLabel = storageBytes == null ? 'Unavailable' : `~${formatStorageBytes(storageBytes)}`;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    nameInputRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = dialogRef.current?.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="profile-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-dialog-title"
        ref={dialogRef}
      >
        <button className="dialog-close" type="button" aria-label="Close profile" onClick={onClose}>
          ×
        </button>
        <span className="dialog-kicker">LOCAL PROFILE</span>
        <h2 id="profile-dialog-title">Profile &amp; preferences</h2>
        <p className="profile-dialog-intro">
          Personalize this browser copy of Split Ledger. Nothing here creates an account.
        </p>

        <section className="profile-dialog-section" aria-labelledby="profile-identity-title">
          <h3 id="profile-identity-title">Profile</h3>
          <div className="profile-identity">
            <span
              className="profile-avatar profile-avatar-large"
              style={{ background: profile.avatarColor }}
              aria-hidden="true"
            >
              {initials}
            </span>
            <div className="profile-identity-fields">
              <label htmlFor="profile-display-name">Display name</label>
              <input
                id="profile-display-name"
                ref={nameInputRef}
                maxLength={40}
                placeholder="Local User"
                value={profile.displayName}
                onChange={(event) => onUpdate({ displayName: event.target.value })}
                onBlur={(event) => {
                  const value = event.currentTarget.value.trim();
                  if (!value) onUpdate({ displayName: 'Local User' });
                  else if (value !== event.currentTarget.value) onUpdate({ displayName: value });
                }}
              />
              <p className="profile-local-note">
                <span className="profile-local-dot" aria-hidden="true" />
                Local only · stored in this browser
              </p>
            </div>
          </div>
          <fieldset className="profile-color-field">
            <legend>Avatar initials &amp; color</legend>
            <div className="profile-color-options">
              {avatarColors.map((color, index) => {
                const selected = profile.avatarColor === color;
                return (
                  <button
                    className={`profile-color-swatch ${selected ? 'is-selected' : ''}`}
                    key={color}
                    type="button"
                    style={{ background: color }}
                    aria-label={`Use ${avatarColorNames[index] || 'custom'} avatar color`}
                    aria-pressed={selected}
                    title={avatarColorNames[index] || color}
                    onClick={() => onUpdate({ avatarColor: color })}
                  >
                    {selected && <span aria-hidden="true">✓</span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </section>

        <section className="profile-dialog-section" aria-labelledby="profile-defaults-title">
          <h3 id="profile-defaults-title">Defaults for new ledgers</h3>
          <p className="profile-dialog-section-note">
            Used when you add a new tab. Existing ledgers keep their own currency, toggles, and formatting.
          </p>
          <div className="profile-defaults-grid">
            <div className="profile-field">
              <label htmlFor="profile-default-currency">Default currency</label>
              <select
                id="profile-default-currency"
                value={profile.defaultCurrency}
                onChange={(event) => onUpdate({ defaultCurrency: event.target.value })}
              >
                {currencyOptions.map((option) => (
                  <option key={option.code} value={option.code}>{option.label}</option>
                ))}
              </select>
            </div>
            <div className="profile-field">
              <label htmlFor="profile-default-settlement">Default settlement strategy</label>
              <select
                id="profile-default-settlement"
                value={profile.defaultSettlementStrategy}
                onChange={(event) => onUpdate({ defaultSettlementStrategy: event.target.value })}
              >
                <option value="greedy">Greedy</option>
                <option value="hub">Hub (first person)</option>
              </select>
              <small>Hub routes transfers through the first person in a new ledger.</small>
            </div>
            <div className="profile-field">
              <label htmlFor="profile-date-format">Date format</label>
              <select
                id="profile-date-format"
                value={profile.dateFormat}
                onChange={(event) => onUpdate({ dateFormat: event.target.value })}
              >
                {dateFormatOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <small>Example: <strong>{dateExample}</strong></small>
            </div>
            <div className="profile-field">
              <label htmlFor="profile-number-locale">Number/locale formatting</label>
              <select
                id="profile-number-locale"
                value={profile.numberLocale}
                onChange={(event) => onUpdate({ numberLocale: event.target.value })}
              >
                {numberLocaleOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <small>Number example: <strong>{numberExample}</strong></small>
            </div>
          </div>
          <div className="profile-toggle-row">
            <label className="profile-toggle">
              <input
                type="checkbox"
                checked={profile.defaultServiceChargeEnabled}
                onChange={(event) => onUpdate({ defaultServiceChargeEnabled: event.target.checked })}
              />
              <span>Enable service charge in new ledgers</span>
            </label>
            <label className="profile-toggle">
              <input
                type="checkbox"
                checked={profile.defaultDiscountEnabled}
                onChange={(event) => onUpdate({ defaultDiscountEnabled: event.target.checked })}
              />
              <span>Enable discount in new ledgers</span>
            </label>
          </div>
          <p className="profile-preview">
            New ledger preview: <strong>{dateExample}</strong> · <strong>{numberExample}</strong>
          </p>
        </section>

        <section className="profile-dialog-section" aria-labelledby="profile-data-title">
          <h3 id="profile-data-title">Local data &amp; privacy</h3>
          <p className="profile-data-status">Saved automatically in this browser</p>
          <dl className="profile-data-stats">
            <div className="profile-data-stat">
              <dt>Ledgers</dt>
              <dd>{tabsCount}</dd>
            </div>
            <div className="profile-data-stat">
              <dt>Tabs</dt>
              <dd>{tabsCount}</dd>
            </div>
            <div className="profile-data-stat">
              <dt>Approx. storage used</dt>
              <dd>{storageLabel}</dd>
            </div>
            <div className="profile-data-stat">
              <dt>Last saved</dt>
              <dd>{savedTimeLabel(lastSavedAt, profile.numberLocale)}</dd>
            </div>
          </dl>
          <div className="profile-data-actions">
            <button className="button button-light" type="button" onClick={onReset}>
              Reset profile preferences
            </button>
            <button className="button button-danger" type="button" onClick={onRequestDeleteAll}>
              Delete all data…
            </button>
          </div>
          <p className="profile-reset-note">Resetting preferences keeps your ledgers intact.</p>
          <div className="profile-data-links">
            <a
              href="https://github.com/tommycloudcode/bill-splitter/blob/main/PRIVACY.md"
              target="_blank"
              rel="noopener noreferrer"
            >
              Privacy
            </a>
            <a
              href="https://github.com/tommycloudcode/bill-splitter/blob/main/TERMS.md"
              target="_blank"
              rel="noopener noreferrer"
            >
              Terms
            </a>
          </div>
        </section>

        <div className="profile-dialog-footer">
          <button className="button button-primary" type="button" onClick={onClose}>Done</button>
        </div>
      </section>
    </div>
  );
}
