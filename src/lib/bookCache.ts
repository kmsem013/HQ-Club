// One transaction serializes touches and eviction across tabs. Never persist signed URLs.
const storeName = "books";
let generation = 0;
export const cacheGeneration = () => generation;

async function transaction<T>(run: (store: IDBObjectStore, result: (value: T) => void) => void) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("hq-club-books", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName);
      request.result.createObjectStore("metadata");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction([storeName, "metadata"], "readwrite");
      let value: T | undefined;
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error);
      run(tx.objectStore(storeName), (v) => {
        value = v;
      });
    });
  } finally {
    db.close();
  }
}

export async function cachedBook(
  key: string,
  version: number,
  signal: AbortSignal,
  bytes?: ArrayBuffer,
) {
  return transaction<ArrayBuffer>((store, result) => {
    if (signal.aborted || version !== generation) return;
    function touch(buffer: ArrayBuffer) {
      // Update only the small ordering record on cache hits.
      if (bytes) store.put(buffer, key);
      const meta = store.transaction.objectStore("metadata");
      const keys = meta.get("order");
      keys.onsuccess = () => {
        const older: string[] = (keys.result ?? []).filter((k: string) => k !== key);
        for (const old of older.slice(0, -2)) store.delete(old);
        meta.put([...older.slice(-2), key], "order");
      };
      result(buffer);
    }
    if (bytes) touch(bytes);
    else {
      const found = store.get(key);
      found.onsuccess = () => {
        if (found.result) touch(found.result);
      };
    }
  }).catch(() => undefined);
}
export async function clearBooks() {
  generation++;
  if (typeof indexedDB === "undefined") return;
  await transaction((store) => {
    store.clear();
    store.transaction.objectStore("metadata").clear();
  });
}
