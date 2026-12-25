import type { Ratio } from "@/lib/video-export/frame-kit"

/**
 * Finished videos kept in this browser: the storage is the person's own, so nothing here expires
 * and there is no count limit. Nothing goes to the server and nothing counts against the quota.
 */
const DATABASE = "sonetopia-exports"
const STORE = "exports"

export type SavedExport = {
  id: string
  trackId: string
  title: string
  artist: string
  /** Animated lyrics theme the video was made with. */
  theme: string
  /** Missing on videos made when they were all 9:16. */
  ratio?: Ratio
  /** Length of the clip, in seconds. */
  seconds: number
  name: string
  blob: Blob
  createdAt: number
}

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function wait<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => Promise<T>) {
  const database = await open()
  try {
    return await run(database.transaction(STORE, mode).objectStore(STORE))
  } finally {
    database.close()
  }
}

/** Newest first. Storage that is unavailable (private mode, blocked) simply reads as empty. */
export async function listExports(): Promise<SavedExport[]> {
  try {
    const all = await withStore("readonly", (store) =>
      wait(store.getAll() as IDBRequest<SavedExport[]>)
    )
    return all.sort((a, b) => b.createdAt - a.createdAt)
  } catch {
    return []
  }
}

/** Resolves to false when the browser refused (no space left, or storage is blocked). */
export async function saveExport(item: Omit<SavedExport, "id">) {
  try {
    await withStore("readwrite", (store) => wait(store.put({ ...item, id: crypto.randomUUID() })))
    // asks the browser not to clear this under storage pressure; it may say no, which is fine
    void navigator.storage?.persist?.().catch(() => false)
    return true
  } catch {
    return false
  }
}

export async function deleteExport(id: string) {
  await withStore("readwrite", (store) => wait(store.delete(id)))
}

export async function deleteAllExports() {
  await withStore("readwrite", (store) => wait(store.clear()))
}
