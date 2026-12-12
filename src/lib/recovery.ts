import type { WorkspaceExport } from "@/types/kanban";

export const scheduleKey = "kanban.recovery.daily";
export const backupKey = "kanban.lastDownload";
export const reminderKey = "kanban.recovery.remind";

const storeName = "daily";
async function transaction<T>(fn: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("kanban-recovery", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const result = fn(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(result.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function recoveryDates() {
  return (await transaction((s) => s.getAllKeys())).map(String).reverse();
}
export function readRecovery(day: string): Promise<WorkspaceExport> {
  return transaction((s) => s.get(day));
}
export function clearRecovery() {
  return transaction((s) => s.clear());
}
export async function remember(data: WorkspaceExport) {
  if (!data.boards.length) return;
  await transaction((store) => {
    const dates = store.getAllKeys();
    dates.onsuccess = () => {
      const key = data.exportedAt.slice(0, 10);
      if (dates.result.includes(key)) return;
      store.put(data, key);
      for (const old of dates.result.slice(0, Math.max(0, dates.result.length - 6)))
        store.delete(old);
    };
    return dates;
  });
}

export function clearViews() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("kanban.views.")) localStorage.removeItem(key);
  }
}
