// Supabase session persistence uses IndexedDB. localStorage is reserved for harmless UI preferences.
// These are browser-readable tokens, protected by CSP and normal Auth expiry, not HttpOnly cookies.
let database: Promise<IDBDatabase> | null = null
const fallback = new Map<string, string>()
function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('magic-wish-auth', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('session')
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close()
        database = null
      }
      resolve(request.result)
    }
    request.onerror = () => {
      database = null
      reject(request.error)
    }
    request.onblocked = () => {
      database = null
      reject(new Error('Session storage is unavailable'))
    }
  })
  return database
}
async function read(key: string): Promise<string | null> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = db
      .transaction('session', 'readonly')
      .objectStore('session')
      .get(key)
    request.onsuccess = () =>
      resolve((request.result as string | undefined) ?? null)
    request.onerror = () => reject(request.error)
  })
}
async function write(key: string, value: string | null) {
  const db = await openDatabase()
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('session', 'readwrite')
    const store = transaction.objectStore('session')
    if (value === null) store.delete(key)
    else store.put(value, key)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}
export const authStorage = {
  async getItem(key: string) {
    try {
      return await read(key)
    } catch {
      return fallback.get(key) ?? null
    }
  },
  async setItem(key: string, value: string) {
    fallback.set(key, value)
    try {
      await write(key, value)
    } catch {
      /* Restricted devices retain the session in memory only. */
    }
  },
  async removeItem(key: string) {
    fallback.delete(key)
    try {
      await write(key, null)
    } catch {
      /* No persistent storage is available. */
    }
  },
}
