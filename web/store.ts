import { validateLibrary } from "../src/types.ts";
import type { Library } from "../src/types.ts";
import { initial } from "../src/sample.ts";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("recallmint-local-1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("library");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function load(zh: boolean) {
  const db = await openDb();
  return new Promise<Library>((resolve, reject) => {
    const tx = db.transaction("library", "readonly");
    const get = tx.objectStore("library").get("current");
    get.onsuccess = () => {
      try {
        resolve(get.result ? validateLibrary(get.result) : initial(zh));
      } catch (e) {
        reject(e);
      }
    };
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => db.close();
  });
}
export async function write(data: Library) {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("library", "readwrite");
    const s = tx.objectStore("library"),
      get = s.get("current");
    get.onsuccess = () => {
      if ((get.result?.revision ?? 0) !== data.revision - 1) {
        reject(
          new Error(
            "Another tab saved changes. Reload this page first. · 另一标签页已更新，请刷新后重试。",
          ),
        );
        tx.abort();
        return;
      }
      s.put(data, "current");
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
  });
}
