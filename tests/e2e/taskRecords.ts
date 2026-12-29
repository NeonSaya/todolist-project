import type { Page } from "@playwright/test";
import type { Task } from "../../src/types";

/** Read the committed list, independently of optimistic UI and view filters. */
export async function records(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Task[]>((resolve, reject) => {
        const request = indexedDB.open("shixu-tasks");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const get = db
            .transaction("lists")
            .objectStore("lists")
            .get("default");
          db.close();
          get.onsuccess = () => resolve(get.result?.tasks ?? []);
          get.onerror = () => reject(get.error);
        };
      }),
  );
}
