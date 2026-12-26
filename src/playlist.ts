const storeName = 'playlist'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('new-year-school-discotheque', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

// An empty Playlist still carries consent. Removing the record revokes it.
export async function loadPlaylist(): Promise<File[] | undefined> {
  const db = await openDatabase()
  const request = db.transaction(storeName).objectStore(storeName).get('tracks')
  db.close()
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const files = request.result
      resolve(Array.isArray(files) ? files.filter(file => file instanceof File) : undefined)
    }
  })
}

export type PlaylistChange = 'enable' | 'update' | 'remove'

export async function savePlaylist(change: PlaylistChange, files: File[]): Promise<boolean> {
  const db = await openDatabase()
  const transaction = db.transaction(storeName, 'readwrite')
  db.close()
  const store = transaction.objectStore(storeName)
  let applied = true
  if (change === 'remove') store.clear()
  else if (change === 'enable') store.put(files, 'tracks')
  else {
    // Check and write atomically. A stale tab cannot recreate a deleted Playlist.
    const consent = store.getKey('tracks')
    consent.onsuccess = () => {
      if (consent.result === undefined) applied = false
      else store.put(files, 'tracks')
    }
  }
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(applied)
    transaction.onabort = () => reject(transaction.error)
  })
}
