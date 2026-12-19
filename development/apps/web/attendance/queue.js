const name = 'dice.attendance.outbox.v1';

async function operation(account, method, value) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const outbox = request.result.createObjectStore('punches', { autoIncrement: true });
      outbox.createIndex('account', 'account');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('outbox_blocked'));
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('punches', method === 'list' ? 'readonly' : 'readwrite', { durability: 'strict' });
      const store = tx.objectStore('punches');
      const result = [];
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? Error('outbox_aborted'));
      if (method === 'add') {
        store.add({ account, ...value });
      } else if (method === 'remove') {
        const read = store.get(value);
        read.onsuccess = () => {
          if (read.result?.account === account) store.delete(value);
        };
      } else if (method === 'discard') {
        const read = store.get(value);
        read.onsuccess = () => {
          const first = read.result;
          if (first?.account !== account) return;
          store.delete(value);
          if (!['in', 'additional_in'].includes(first.kind)) return;
          const scan = store.index('account').openCursor(IDBKeyRange.only(account));
          scan.onsuccess = () => {
            const cursor = scan.result;
            if (!cursor) return;
            if (cursor.primaryKey > value && cursor.value.temporaryId === first.temporaryId) cursor.delete();
            cursor.continue();
          };
        };
      } else {
        const request = store.index('account').openCursor(IDBKeyRange.only(account));
        request.onsuccess = () => {
          const cursor = request.result;
          if (cursor) {
            const { account: storedAccount, ...punch } = cursor.value;
            if (storedAccount === account) result.push({ order: cursor.primaryKey, punch });
            cursor.continue();
          }
        };
      }
    });
  } finally {
    db.close();
  }
}

export const listPunches = account => operation(account, 'list');
export const storePunch = (account, punch) => operation(account, 'add', punch);
export const removePunch = (account, key) => operation(account, 'remove', key);
export const discardPunch = (account, key) => operation(account, 'discard', key);
