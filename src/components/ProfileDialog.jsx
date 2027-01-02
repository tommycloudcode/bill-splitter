import React, { useEffect, useRef, useState } from 'react';
import {
  MAX_FRIEND_NAME_LENGTH,
  avatarColors,
  currencyOptions,
  dateFormatOptions,
  formatLedgerDateValue,
  formatLocaleNumber,
  formatStorageBytes,
  friendNameError,
  getLocalStorageBytes,
  makeFriendId,
  numberLocaleOptions,
  pickNextFriendColor,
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

function countLabel(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function summarizeTitles(titles) {
  const list = Array.isArray(titles) ? titles : [];
  if (!list.length) return 'Untitled ledger';
  return list.length > 3
    ? `${list.slice(0, 3).join(' · ')} · +${list.length - 3} more`
    : list.join(' · ');
}

export default function ProfileDialog({
  profile,
  tabsCount,
  lastSavedAt,
  onUpdate,
  onReset,
  onRequestDeleteAll,
  onClose,
  googleDriveConfigured = false,
  googleAccount = null,
  googleDriveBusy = null,
  googleDriveError = '',
  googleRestorePreview = null,
  googleBackupPreview = null,
  onGoogleConnect,
  onGoogleDisconnect,
  onGoogleBackup,
  onGoogleBackupConfirm,
  onGoogleBackupCancel,
  onGoogleBackupMergeStart,
  onGoogleBackupMergeDecision,
  onGoogleBackupMergeConfirm,
  onGoogleRestorePreview,
  onGoogleRestoreConfirm,
  onGoogleRestoreCancel,
  onGoogleDeleteBackup,
}) {
  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const friends = profile.friends || [];
  const [friendDrafts, setFriendDrafts] = useState(() => Object.fromEntries(
    friends.map((friend) => [friend.id, friend.name]),
  ));
  const [newFriendName, setNewFriendName] = useState('');
  const [newFriendColor, setNewFriendColor] = useState(
    () => pickNextFriendColor(friends, profile.avatarColor),
  );
  const [friendError, setFriendError] = useState('');
  const [confirmingCloudDelete, setConfirmingCloudDelete] = useState(false);
  const [originStorageBytes, setOriginStorageBytes] = useState(null);
  const initials = profileInitials(profile.displayName);
  const dateExample = formatLedgerDateValue('2026-06-20', profile.dateFormat, profile.numberLocale);
  const numberExample = formatLocaleNumber(1234.56, profile.numberLocale);
  const storageBytes = Number.isFinite(originStorageBytes)
    ? originStorageBytes
    : getLocalStorageBytes();
  const storageLabel = storageBytes == null ? 'Unavailable' : `~${formatStorageBytes(storageBytes)}`;
  const backupSummary = googleRestorePreview?.summary;
  const backupTitlesLabel = summarizeTitles(backupSummary?.titles || []);
  const backupTimestamp = backupSummary?.fileModifiedTime || backupSummary?.exportedAt || '';
  const replaceExistingSummary = googleBackupPreview?.existingSummary;
  const replaceLocalSummary = googleBackupPreview?.localSummary;
  const replaceExistingTimestamp = replaceExistingSummary?.fileModifiedTime
    || replaceExistingSummary?.exportedAt
    || '';
  const backupMode = googleBackupPreview?.mode === 'merge' && googleBackupPreview?.mergePlan
    ? 'merge'
    : 'choose';
  const mergePlan = googleBackupPreview?.mergePlan || null;
  const mergeDecisions = googleBackupPreview?.conflictDecisions || {};
  const mergeItemSummary = (items) => (
    items?.length ? summarizeTitles(items.map((item) => item.title)) : 'None'
  );

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!googleAccount || googleRestorePreview || googleBackupPreview) {
      setConfirmingCloudDelete(false);
    }
  }, [googleAccount, googleRestorePreview, googleBackupPreview]);

  useEffect(() => {
    let cancelled = false;
    if (navigator.storage?.estimate) {
      navigator.storage.estimate()
        .then((estimate) => {
          if (cancelled) return;
          if (Number.isFinite(estimate?.usage)) setOriginStorageBytes(estimate.usage);
        })
        .catch(() => {
          // Fall back to counting the app's localStorage keys directly.
        });
    }
    return () => {
      cancelled = true;
    };
  }, [profile]);

  useEffect(() => {
    setFriendDrafts((current) => {
      const next = {};
      for (const friend of friends) next[friend.id] = current[friend.id] ?? friend.name;
      return next;
    });
    setNewFriendColor((current) => {
      if (!friends.some((friend) => friend.color === current) && current !== profile.avatarColor) {
        return current;
      }
      return pickNextFriendColor(friends, profile.avatarColor);
    });
  }, [friends, profile.avatarColor]);

  function updateFriend(friendId, patch) {
    onUpdate((current) => ({
      friends: (current.friends || []).map((friend) => (
        friend.id === friendId ? { ...friend, ...patch } : friend
      )),
    }));
    setFriendError('');
  }

  function handleAddFriend(event) {
    event.preventDefault();
    const name = newFriendName.trim();
    const error = friendNameError(name, {
      friends,
      displayName: profile.displayName,
    });
    if (error) {
      setFriendError(error);
      return;
    }
    const friend = { id: makeFriendId(), name, color: newFriendColor };
    const nextFriends = [...friends, friend];
    onUpdate((current) => ({ friends: [...(current.friends || []), friend] }));
    setNewFriendName('');
    setNewFriendColor(pickNextFriendColor(nextFriends, profile.avatarColor));
    setFriendError('');
  }

  function commitFriendName(friend, rawDraft) {
    const draft = typeof rawDraft === 'string'
      ? rawDraft
      : (friendDrafts[friend.id] ?? friend.name);
    const name = draft.trim();
    if (name === friend.name) {
      if (draft !== friend.name) {
        setFriendDrafts((current) => ({ ...current, [friend.id]: friend.name }));
      }
      setFriendError('');
      return;
    }
    const error = friendNameError(name, {
      friends,
      displayName: profile.displayName,
      ignoreFriendId: friend.id,
    });
    if (error) {
      setFriendDrafts((current) => ({ ...current, [friend.id]: friend.name }));
      setFriendError(error);
      return;
    }
    updateFriend(friend.id, { name });
    setFriendDrafts((current) => ({ ...current, [friend.id]: name }));
    setFriendError('');
  }

  function removeFriend(friendId) {
    onUpdate((current) => ({
      friends: (current.friends || []).filter((friend) => friend.id !== friendId),
    }));
    setFriendDrafts((current) => {
      const next = { ...current };
      delete next[friendId];
      return next;
    });
    setFriendError('');
  }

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
          Personalize this browser copy of Split Ledger. Local profile data stays in this browser; Google Drive backup is optional.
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

        <section className="profile-dialog-section" aria-labelledby="profile-friends-title">
          <h3 id="profile-friends-title">Friends</h3>
          <p className="profile-dialog-section-note">
            Friends appear after you in new ledgers, in list order. Existing ledgers are unchanged.
          </p>
          {friends.length > 0 ? (
            <div className="profile-friend-list">
              {friends.map((friend) => (
                <div className="profile-friend-row" key={friend.id}>
                  <span
                    className="profile-friend-dot"
                    style={{ background: friend.color }}
                    aria-hidden="true"
                  />
                  <input
                    className="profile-friend-name"
                    aria-label={`Friend name for ${friend.name}`}
                    maxLength={MAX_FRIEND_NAME_LENGTH}
                    value={friendDrafts[friend.id] ?? friend.name}
                    onChange={(event) => setFriendDrafts((current) => ({
                      ...current,
                      [friend.id]: event.target.value,
                    }))}
                    onBlur={(event) => commitFriendName(friend, event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur();
                    }}
                  />
                  <div
                    className="profile-friend-colors"
                    role="group"
                    aria-label={`${friend.name} color`}
                  >
                    {avatarColors.map((color, index) => (
                      <button
                        className={`profile-friend-color ${friend.color === color ? 'is-selected' : ''}`}
                        key={color}
                        type="button"
                        style={{ background: color }}
                        aria-label={`Set ${friend.name} color to ${avatarColorNames[index] || color}`}
                        aria-pressed={friend.color === color}
                        title={avatarColorNames[index] || color}
                        onClick={() => updateFriend(friend.id, { color })}
                      />
                    ))}
                  </div>
                  <button
                    className="profile-friend-remove"
                    type="button"
                    aria-label={`Remove friend ${friend.name}`}
                    title="Remove friend (existing ledgers unchanged)"
                    onClick={() => removeFriend(friend.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="profile-friends-empty">
              No friends yet. New ledgers will start with just you.
            </p>
          )}
          <form className="profile-add-friend" onSubmit={handleAddFriend}>
            <input
              aria-label="New friend name"
              placeholder="Add a friend"
              maxLength={MAX_FRIEND_NAME_LENGTH}
              value={newFriendName}
              onChange={(event) => {
                setNewFriendName(event.target.value);
                if (friendError) setFriendError('');
              }}
            />
            <div className="profile-friend-colors" role="group" aria-label="New friend color">
              {avatarColors.map((color, index) => (
                <button
                  className={`profile-friend-color ${newFriendColor === color ? 'is-selected' : ''}`}
                  key={color}
                  type="button"
                  style={{ background: color }}
                  aria-label={`New friend color ${avatarColorNames[index] || color}`}
                  aria-pressed={newFriendColor === color}
                  title={avatarColorNames[index] || color}
                  onClick={() => setNewFriendColor(color)}
                />
              ))}
            </div>
            <button
              className="button button-light profile-add-friend-button"
              type="submit"
              disabled={!newFriendName.trim()}
            >
              Add
            </button>
          </form>
          {friendError && <p className="profile-friend-error" role="alert">{friendError}</p>}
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

        <section className="profile-dialog-section" aria-labelledby="profile-google-title">
          <h3 id="profile-google-title">Google Drive backup</h3>
          <p className="profile-dialog-section-note">
            Manually back up ledgers, profile, and friends to your Google Drive. Undo history stays on this device.
          </p>
          {!googleDriveConfigured ? (
            <p className="google-backup-unconfigured">
              Google Drive backup is not configured for this build.
            </p>
          ) : !googleAccount ? (
            <>
              <button
                className="button button-light google-connect-button"
                type="button"
                disabled={googleDriveBusy !== null}
                onClick={onGoogleConnect}
              >
                {googleDriveBusy === 'connecting' ? 'Connecting…' : 'Continue with Google'}
              </button>
              <p className="google-backup-scope">
                Requests access only to this app&apos;s backup file (<code>drive.file</code>).
                Approve the Google Drive permission on the consent screen. Tokens are kept in memory
                for this tab only.
              </p>
            </>
          ) : (
            <>
              <div className="google-account-row">
                <span className="google-account-badge" aria-hidden="true">G</span>
                <div className="google-account-text">
                  <strong>{googleAccount.name || googleAccount.email || 'Google account'}</strong>
                  {googleAccount.name && googleAccount.email && <span>{googleAccount.email}</span>}
                </div>
                <button
                  className="google-disconnect-button"
                  type="button"
                  disabled={googleDriveBusy !== null}
                  onClick={onGoogleDisconnect}
                >
                  Disconnect
                </button>
              </div>
              {googleBackupPreview ? (
                backupMode === 'merge' && mergePlan ? (
                  <div className="google-restore-preview" role="region" aria-label="Merge sheets into Google Drive backup preview">
                    <strong className="google-restore-title">Merge sheets into existing backup?</strong>
                    <div className="google-merge-grid">
                      <div className="google-merge-stat">
                        <span>Kept cloud-only</span>
                        <strong>{mergePlan.keptCloudOnly.length}</strong>
                        <small>{mergeItemSummary(mergePlan.keptCloudOnly)}</small>
                      </div>
                      <div className="google-merge-stat">
                        <span>Added from this browser</span>
                        <strong>{mergePlan.addedLocal.length}</strong>
                        <small>{mergeItemSummary(mergePlan.addedLocal)}</small>
                      </div>
                      <div className="google-merge-stat">
                        <span>Already in sync</span>
                        <strong>{mergePlan.unchanged.length}</strong>
                        <small>{mergeItemSummary(mergePlan.unchanged)}</small>
                      </div>
                      <div className="google-merge-stat">
                        <span>Changes to resolve</span>
                        <strong>{mergePlan.conflicts.length}</strong>
                        <small>{mergeItemSummary(mergePlan.conflicts)}</small>
                      </div>
                    </div>
                    {mergePlan.duplicateTitles.length > 0 && (
                      <p className="google-duplicate-warning">
                        Same title with different sheet tabs will be kept separately:{' '}
                        {summarizeTitles(mergePlan.duplicateTitles)}
                      </p>
                    )}
                    {mergePlan.conflicts.length > 0 && (
                      <fieldset className="google-merge-conflicts">
                        <legend>Changed on both sides</legend>
                        {mergePlan.conflicts.map((conflict) => (
                          <div className="google-merge-conflict" key={conflict.id}>
                            <div className="google-merge-conflict-title">
                              <strong>{conflict.localTitle}</strong>
                              {conflict.cloudTitle !== conflict.localTitle && (
                                <small>Cloud: {conflict.cloudTitle}</small>
                              )}
                            </div>
                            <select
                              className="google-merge-select"
                              aria-label={`Merge choice for ${conflict.localTitle}`}
                              value={mergeDecisions[conflict.id] || 'keep-cloud'}
                              disabled={googleDriveBusy !== null}
                              onChange={(event) => onGoogleBackupMergeDecision(
                                conflict.id,
                                event.target.value,
                              )}
                            >
                              <option value="keep-cloud">Keep cloud version</option>
                              <option value="use-local">Use this browser version</option>
                              <option value="keep-both">Keep both (save local copy)</option>
                            </select>
                          </div>
                        ))}
                      </fieldset>
                    )}
                    <p className="google-merge-note">
                      Cloud-only sheets stay untouched. Your profile, defaults, and friends from
                      this browser will be saved; local data and undo history will not change.
                    </p>
                    <div className="google-restore-actions">
                      <button
                        className="button button-light"
                        type="button"
                        autoFocus
                        disabled={googleDriveBusy !== null}
                        onClick={onGoogleBackupCancel}
                      >
                        Cancel
                      </button>
                      <button
                        className="button button-primary"
                        type="button"
                        disabled={googleDriveBusy !== null}
                        onClick={onGoogleBackupMergeConfirm}
                      >
                        {googleDriveBusy === 'mergingBackup' ? 'Merging…' : 'Confirm merge'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="google-restore-preview" role="region" aria-label="Existing Google Drive backup options">
                    <strong className="google-restore-title">Existing Google Drive backup found</strong>
                    {googleBackupPreview.looksFresh && (
                      <p className="google-fresh-warning">
                        This browser appears to contain only the example ledger. Continuing will
                        update your cloud profile and friends; Total overwrite also replaces all
                        cloud sheets. Cancel and use Restore from Google Drive if you want the
                        existing backup on this device.
                      </p>
                    )}
                    <div className="google-backup-compare">
                      <div className="google-backup-side">
                        <span className="google-compare-label">Google Drive backup</span>
                        {replaceExistingSummary ? (
                          <>
                            <strong>{summarizeTitles(replaceExistingSummary.titles)}</strong>
                            <p>
                              {countLabel(replaceExistingSummary.ledgerTabs, 'ledger')}
                              {' · '}
                              {countLabel(replaceExistingSummary.expenses, 'expense')}
                              {' · '}
                              {countLabel(replaceExistingSummary.friends, 'friend')}
                            </p>
                            <p>
                              {replaceExistingTimestamp
                                ? `Modified ${savedTimeLabel(replaceExistingTimestamp, profile.numberLocale)}`
                                : 'Modification date unavailable'}
                            </p>
                          </>
                        ) : (
                          <p>
                            {googleBackupPreview.existingInvalid
                              ? 'The existing file could not be read as a valid Split Ledger backup.'
                              : 'Existing backup details are unavailable.'}
                          </p>
                        )}
                      </div>
                      <div className="google-backup-side">
                        <span className="google-compare-label">This browser</span>
                        {replaceLocalSummary && (
                          <>
                            <strong>{summarizeTitles(replaceLocalSummary.titles)}</strong>
                            <p>
                              {countLabel(replaceLocalSummary.ledgerTabs, 'ledger')}
                              {' · '}
                              {countLabel(replaceLocalSummary.expenses, 'expense')}
                              {' · '}
                              {countLabel(replaceLocalSummary.friends, 'friend')}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                    <p className="google-backup-mode-note">
                      Your profile, defaults, and friends from this browser are saved in both options.
                    </p>
                    <div className="google-backup-mode-list">
                      <div className="google-backup-mode-option">
                        <strong>Merge sheets only</strong>
                        <p>
                          Adds this browser&apos;s sheets and keeps cloud-only sheets. Matching
                          sheets are reviewed on the next step. Cloud-only sheets are never deleted.
                        </p>
                      </div>
                      <div className="google-backup-mode-option">
                        <strong>Total overwrite</strong>
                        <p>
                          Replaces all cloud sheets, profile, and friends with this browser.
                          Cloud-only sheets will be deleted. This cannot be undone.
                        </p>
                      </div>
                    </div>
                    {googleBackupPreview.existingInvalid && (
                      <p className="google-merge-warning">
                        Merge sheets only is unavailable because the existing file could not be
                        read. Total overwrite will replace it.
                      </p>
                    )}
                    <div className="google-restore-actions">
                      <button
                        className="button button-light"
                        type="button"
                        autoFocus
                        disabled={googleDriveBusy !== null}
                        onClick={onGoogleBackupCancel}
                      >
                        Cancel
                      </button>
                      <button
                        className="button button-light"
                        type="button"
                        disabled={googleDriveBusy !== null || googleBackupPreview.existingInvalid}
                        onClick={onGoogleBackupMergeStart}
                      >
                        {googleDriveBusy === 'checkingBackup' ? 'Checking…' : 'Merge sheets only'}
                      </button>
                      <button
                        className="button button-danger"
                        type="button"
                        disabled={googleDriveBusy !== null}
                        onClick={onGoogleBackupConfirm}
                      >
                        {googleDriveBusy === 'backingUp' ? 'Replacing…' : 'Total overwrite'}
                      </button>
                    </div>
                  </div>
                )
              ) : googleRestorePreview ? (
                <div className="google-restore-preview" role="region" aria-label="Google Drive backup preview">
                  <strong className="google-restore-title">Restore this backup?</strong>
                  <p className="google-restore-titles">{backupTitlesLabel}</p>
                  <p className="google-restore-summary">
                    {countLabel(googleRestorePreview.summary.ledgerTabs, 'ledger')}
                    {' · '}
                    {countLabel(googleRestorePreview.summary.expenses, 'expense')}
                    {' · '}
                    {countLabel(googleRestorePreview.summary.friends, 'friend')}
                  </p>
                  <p className="google-restore-meta">
                    {backupTimestamp
                      ? `Backed up ${savedTimeLabel(backupTimestamp, profile.numberLocale)}`
                      : 'Backup date unavailable'}
                    {' · '}
                    {googleRestorePreview.summary.fileName}
                  </p>
                  <p className="google-restore-warning">
                    Replacing this device&apos;s ledgers, profile, and friends cannot be undone.
                    Local undo history will be cleared.
                  </p>
                  <div className="google-restore-actions">
                    <button
                      className="button button-light"
                      type="button"
                      disabled={googleDriveBusy !== null}
                      onClick={onGoogleRestoreCancel}
                    >
                      Cancel
                    </button>
                    <button
                      className="button button-danger"
                      type="button"
                      disabled={googleDriveBusy !== null}
                      onClick={onGoogleRestoreConfirm}
                    >
                      Replace local data
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="google-backup-actions">
                    <button
                      className="button button-light"
                      type="button"
                      disabled={googleDriveBusy !== null}
                      onClick={onGoogleBackup}
                    >
                      {googleDriveBusy === 'backingUp'
                        ? 'Backing up…'
                        : googleDriveBusy === 'checkingBackup'
                          ? 'Checking…'
                          : 'Back up to Google Drive'}
                    </button>
                    <button
                      className="button button-light"
                      type="button"
                      disabled={googleDriveBusy !== null}
                      onClick={onGoogleRestorePreview}
                    >
                      {googleDriveBusy === 'restoring' ? 'Checking…' : 'Restore from Google Drive'}
                    </button>
                  </div>
                  <div className="google-backup-delete-row">
                    {confirmingCloudDelete ? (
                      <div className="google-delete-confirm" role="group" aria-label="Confirm deleting Google Drive backup">
                        <span>Delete the Google Drive backup? Local data stays.</span>
                        <div className="google-delete-confirm-actions">
                          <button
                            className="button button-light"
                            type="button"
                            disabled={googleDriveBusy !== null}
                            onClick={() => setConfirmingCloudDelete(false)}
                          >
                            Cancel
                          </button>
                          <button
                            className="button button-danger"
                            type="button"
                            disabled={googleDriveBusy !== null}
                            onClick={() => {
                              setConfirmingCloudDelete(false);
                              onGoogleDeleteBackup();
                            }}
                          >
                            {googleDriveBusy === 'deletingBackup' ? 'Deleting…' : 'Delete backup'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        className="google-delete-backup-button"
                        type="button"
                        disabled={googleDriveBusy !== null}
                        onClick={() => setConfirmingCloudDelete(true)}
                      >
                        Delete Google Drive backup
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
          {googleDriveError && <p className="google-drive-error" role="alert">{googleDriveError}</p>}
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
          <p className="profile-reset-note">Resetting preferences keeps your ledgers and friends intact.</p>
          <div className="profile-data-links">
            <a
              href={`${import.meta.env.BASE_URL}privacy.html`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Privacy
            </a>
            <a
              href={`${import.meta.env.BASE_URL}terms.html`}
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
