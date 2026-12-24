export const HISTORY_DB_NAME = 'split-ledger-history';
export const HISTORY_DB_VERSION = 1;
export const HISTORY_STORE_NAME = 'history';
export const HISTORY_RECORD_KEY = 'current';
export const HISTORY_RECORD_VERSION = 1;

let databasePromise = null;
let pendingWrite = null;
let writeLoop = null;

function getIndexedDB() {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is not available in this browser.');
  }
  return indexedDB;
}

function openHistoryDatabase() {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      let request;
      try {
        request = getIndexedDB().open(HISTORY_DB_NAME, HISTORY_DB_VERSION);
      } catch (error) {
        reject(error);
        return;
      }
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(HISTORY_STORE_NAME)) {
          database.createObjectStore(HISTORY_STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = null;
        };
        resolve(database);
      };
      request.onerror = () => {
        reject(request.error || new Error('Could not open history storage.'));
      };
      request.onblocked = () => {
        reject(new Error('History storage is blocked by another browser tab.'));
      };
    }).catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

export async function loadHistoryRecord() {
  const database = await openHistoryDatabase();
  return new Promise((resolve, reject) => {
    let settled = false;
    let storedRecord = null;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error || new Error('Could not read saved undo history.'));
    };
    let transaction;
    try {
      transaction = database.transaction(HISTORY_STORE_NAME, 'readonly');
      const request = transaction.objectStore(HISTORY_STORE_NAME).get(HISTORY_RECORD_KEY);
      request.onsuccess = () => {
        storedRecord = request.result ?? null;
      };
      request.onerror = () => fail(request.error);
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(storedRecord);
      };
      transaction.onerror = () => fail(transaction.error);
      transaction.onabort = () => fail(transaction.error);
    } catch (error) {
      fail(error);
    }
  });
}

async function writeHistoryRecord(history) {
  const database = await openHistoryDatabase();
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error || new Error('Could not save undo history.'));
    };
    let transaction;
    try {
      transaction = database.transaction(HISTORY_STORE_NAME, 'readwrite');
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      transaction.onerror = () => fail(transaction.error);
      transaction.onabort = () => fail(transaction.error);
      transaction.objectStore(HISTORY_STORE_NAME).put(
        { version: HISTORY_RECORD_VERSION, history },
        HISTORY_RECORD_KEY,
      );
    } catch (error) {
      fail(error);
      try {
        transaction?.abort();
      } catch (abortError) {
        // Ignore abort failures after an earlier synchronous error.
      }
    }
  });
}

export function queueHistorySave(history) {
  return new Promise((resolve, reject) => {
    if (pendingWrite) pendingWrite.resolve();
    pendingWrite = { history, resolve, reject };
    if (writeLoop) return;
    writeLoop = (async () => {
      while (pendingWrite) {
        const job = pendingWrite;
        pendingWrite = null;
        try {
          await writeHistoryRecord(job.history);
          job.resolve();
        } catch (error) {
          job.reject(error);
        }
      }
      writeLoop = null;
    })();
  });
}

export async function clearHistoryRecord() {
  if (pendingWrite) {
    pendingWrite.resolve();
    pendingWrite = null;
  }
  while (writeLoop) {
    await writeLoop;
  }
  const database = await openHistoryDatabase();
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error || new Error('Could not clear saved undo history.'));
    };
    let transaction;
    try {
      transaction = database.transaction(HISTORY_STORE_NAME, 'readwrite');
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      transaction.onerror = () => fail(transaction.error);
      transaction.onabort = () => fail(transaction.error);
      transaction.objectStore(HISTORY_STORE_NAME).clear();
    } catch (error) {
      fail(error);
      try {
        transaction?.abort();
      } catch (abortError) {
        // Ignore abort failures after an earlier synchronous error.
      }
    }
  });
}
