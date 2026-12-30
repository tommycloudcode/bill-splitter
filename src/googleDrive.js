import { BACKUP_FILE_NAME } from './backup.js';

export const GOOGLE_IDENTITY_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
// Request only the single non-sign-in Drive scope so Google shows a plain
// allow/deny consent instead of granular checkboxes that can be left unchecked.
export const GOOGLE_SCOPES = GOOGLE_DRIVE_SCOPE;

let gisScriptPromise = null;

function createGoogleError(message, code = 'GOOGLE_DRIVE') {
  const error = new Error(message);
  error.code = code;
  return error;
}

export function getGoogleClientId() {
  return String(import.meta.env?.VITE_GOOGLE_CLIENT_ID || '').trim();
}

export function isGoogleDriveConfigured() {
  return Boolean(getGoogleClientId());
}

export function loadGoogleIdentityServices() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(createGoogleError('Google sign-in is only available in the browser.', 'GOOGLE_AUTH'));
  }
  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve(window.google);
  }
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise((resolve, reject) => {
    let script = document.querySelector(`script[src="${GOOGLE_IDENTITY_SCRIPT_URL}"]`);
    const onLoad = () => {
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        resolve(window.google);
      } else {
        gisScriptPromise = null;
        reject(createGoogleError('Google sign-in did not load correctly.', 'GOOGLE_AUTH'));
      }
    };
    const onError = () => {
      gisScriptPromise = null;
      script?.remove();
      reject(createGoogleError('Could not load Google sign-in. Check your connection and try again.', 'GOOGLE_AUTH'));
    };
    if (script) {
      script.addEventListener('load', onLoad, { once: true });
      script.addEventListener('error', onError, { once: true });
      return;
    }
    script = document.createElement('script');
    script.src = GOOGLE_IDENTITY_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    document.head.appendChild(script);
  });
  return gisScriptPromise;
}

function hasRequiredDriveScope(google, response) {
  if (typeof google?.accounts?.oauth2?.hasGrantedAllScopes === 'function') {
    return google.accounts.oauth2.hasGrantedAllScopes(response, GOOGLE_DRIVE_SCOPE);
  }
  if (typeof response?.scope === 'string' && response.scope.trim()) {
    return response.scope.split(/\s+/).includes(GOOGLE_DRIVE_SCOPE);
  }
  return true;
}

export async function requestGoogleAccessToken({ prompt = 'consent' } = {}) {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw createGoogleError('Google Drive backup is not configured for this build.', 'GOOGLE_CONFIG');
  }
  const google = await loadGoogleIdentityServices();
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (message, code = 'GOOGLE_AUTH') => {
      if (settled) return;
      settled = true;
      reject(createGoogleError(message, code));
    };
    let tokenClient;
    try {
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_SCOPES,
        callback: (response) => {
          if (settled) return;
          if (!response || response.error) {
            fail(
              response?.error === 'access_denied'
                ? 'Google sign-in was cancelled.'
                : response?.error_description || 'Google sign-in failed.',
            );
            return;
          }
          if (!response.access_token) {
            fail('Google did not return an access token.');
            return;
          }
          if (!hasRequiredDriveScope(google, response)) {
            if (typeof google.accounts.oauth2.revoke === 'function') {
              try {
                google.accounts.oauth2.revoke(response.access_token, () => {});
              } catch (error) {
                // Ignore revocation failures when prompting for a fresh grant.
              }
            }
            fail(
              'Google Drive file access was not granted. Connect again and approve the Google Drive permission on the consent screen.',
              'GOOGLE_SCOPE',
            );
            return;
          }
          settled = true;
          resolve({
            accessToken: response.access_token,
            expiresIn: Number(response.expires_in) || 3600,
          });
        },
        error_callback: (error) => {
          if (error?.type === 'popup_closed') {
            fail('Google sign-in was cancelled.');
          } else if (error?.type === 'popup_failed_to_open') {
            fail('Could not open the Google sign-in popup. Allow popups and try again.');
          } else {
            fail(error?.message || 'Google sign-in failed.');
          }
        },
      });
      tokenClient.requestAccessToken({ prompt });
    } catch (error) {
      fail(error?.message || 'Could not start Google sign-in.');
    }
  });
}

export async function revokeGoogleAccessToken(accessToken) {
  if (!accessToken) return;
  try {
    const google = await loadGoogleIdentityServices();
    if (typeof google.accounts.oauth2.revoke === 'function') {
      await new Promise((resolve) => {
        google.accounts.oauth2.revoke(accessToken, resolve);
      });
    }
  } catch (error) {
    console.warn('Could not revoke Google access; clearing the local session only.', error);
  }
}

async function authorizedGoogleFetch(url, accessToken, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch (error) {
    throw createGoogleError('Could not reach Google. Check your connection and try again.');
  }
  if (!response.ok) {
    let detail = '';
    try {
      const data = await response.json();
      detail = data?.error?.message || data?.error_description || '';
    } catch (error) {
      // The response body may be empty or not JSON.
    }
    if (response.status === 401) {
      throw createGoogleError('Your Google session expired. Connect Google Drive again.', 'GOOGLE_AUTH');
    }
    if (response.status === 403 && /insufficient authentication scopes/i.test(detail)) {
      throw createGoogleError(
        'Google Drive access was not granted. Disconnect, then connect again and approve the Google Drive permission.',
        'GOOGLE_SCOPE',
      );
    }
    if (response.status === 403) {
      throw createGoogleError(
        detail || 'Google Drive denied the request. Check that Drive access was granted.',
      );
    }
    throw createGoogleError(
      detail ? `Google Drive request failed: ${detail}` : `Google Drive request failed (${response.status}).`,
    );
  }
  return response;
}

export async function fetchGoogleAccount(accessToken) {
  const response = await authorizedGoogleFetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)',
    accessToken,
  );
  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw createGoogleError('Could not read your Google account profile.');
  }
  return {
    name: typeof data?.user?.displayName === 'string' ? data.user.displayName : '',
    email: typeof data?.user?.emailAddress === 'string' ? data.user.emailAddress : '',
  };
}

export async function findBackupFile(accessToken) {
  const query = `name = '${BACKUP_FILE_NAME.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    spaces: 'drive',
    pageSize: '10',
    fields: 'files(id,name,modifiedTime,size)',
  });
  const response = await authorizedGoogleFetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken,
  );
  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw createGoogleError('Google Drive returned an unreadable file list.');
  }
  const files = Array.isArray(data?.files)
    ? data.files
      .filter((file) => file && file.name === BACKUP_FILE_NAME && typeof file.id === 'string')
      .sort((left, right) => String(right.modifiedTime || '').localeCompare(String(left.modifiedTime || '')))
    : [];
  return files[0] || null;
}

export async function readBackupFromDrive(accessToken) {
  const file = await findBackupFile(accessToken);
  if (!file) return null;
  const response = await authorizedGoogleFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
    accessToken,
  );
  const text = await response.text();
  return { file, text };
}

export async function writeBackupToDrive(accessToken, text, knownFile = undefined) {
  const existing = knownFile === undefined ? await findBackupFile(accessToken) : knownFile;
  const fields = 'id,name,modifiedTime,size';
  if (existing) {
    const response = await authorizedGoogleFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=media&fields=${encodeURIComponent(fields)}`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: text,
      },
    );
    return readFileMetadata(response);
  }

  const boundary = `split-ledger-${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`}`;
  const metadata = {
    name: BACKUP_FILE_NAME,
    mimeType: 'application/json',
    description: 'Split Ledger backup created by the Split Ledger web app',
  };
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    text,
    `--${boundary}--`,
    '',
  ].join('\r\n');
  const response = await authorizedGoogleFetch(
    `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${encodeURIComponent(fields)}`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    },
  );
  return readFileMetadata(response);
}

async function readFileMetadata(response) {
  try {
    const data = await response.json();
    return {
      id: data?.id || '',
      name: data?.name || BACKUP_FILE_NAME,
      modifiedTime: data?.modifiedTime || '',
      size: data?.size || '',
    };
  } catch (error) {
    throw createGoogleError('Google Drive saved the file but returned an unreadable response.');
  }
}

export async function deleteBackupFromDrive(accessToken) {
  const existing = await findBackupFile(accessToken);
  if (!existing) return false;
  await authorizedGoogleFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existing.id)}`,
    accessToken,
    { method: 'DELETE' },
  );
  return true;
}
