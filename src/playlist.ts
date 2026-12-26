const storeName = 'playlist'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('new-year-school-discotheque', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

export async function loadPlaylist(): Promise<File[]> {
  const db = await openDatabase()
  const request = db.transaction(storeName).objectStore(storeName).get('tracks')
  db.close()
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const files = request.result
      resolve(Array.isArray(files) ? files.filter(file => file instanceof File) : [])
    }
  })
}

export async function savePlaylist(files: File[]): Promise<void> {
  const db = await openDatabase()
  const transaction = db.transaction(storeName, 'readwrite')
  db.close()
  const store = transaction.objectStore(storeName)
  if (files.length) store.put(files, 'tracks')
  else store.clear()
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
  })
}
