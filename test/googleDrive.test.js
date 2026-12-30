import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GOOGLE_DRIVE_SCOPE,
  GOOGLE_SCOPES,
  fetchGoogleAccount,
} from '../src/googleDrive.js';

test('requests only the single drive.file scope to avoid granular checkboxes', () => {
  assert.equal(GOOGLE_DRIVE_SCOPE, 'https://www.googleapis.com/auth/drive.file');
  assert.equal(GOOGLE_SCOPES, GOOGLE_DRIVE_SCOPE);
  assert.doesNotMatch(GOOGLE_SCOPES, /\b(openid|email|profile)\b/);
});

test('reads the connected account display from the Drive about endpoint', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';
  let authorization = '';
  globalThis.fetch = async (url, options) => {
    requestedUrl = String(url);
    authorization = options?.headers?.Authorization || '';
    return new Response(JSON.stringify({
      user: { displayName: 'Avery Example', emailAddress: 'avery@example.com' },
    }), { status: 200 });
  };
  try {
    const account = await fetchGoogleAccount('test-token');
    assert.deepEqual(account, { name: 'Avery Example', email: 'avery@example.com' });
    assert.equal(
      requestedUrl,
      'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)',
    );
    assert.equal(authorization, 'Bearer test-token');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
