/**
 * The half-filled online event, kept in the browser.
 *
 * Connecting Google leaves the page, and so does any reload, so the form is
 * saved as it is typed. IndexedDB rather than localStorage because the draft
 * holds the chosen image and document, which are files.
 *
 * Every call swallows its errors: a browser that refuses storage (private
 * window, full disk) just loses the draft, never the form.
 */
export type MeetDraft = {
  savedAt: number;
  values: Record<string, unknown>;
  category: string;
  provider: "google_meet" | "custom" | "";
  isFree: boolean;
  isRefundable: boolean;
  isPrivate: boolean;
  step: number;
  documentFile: File | null;
  /** Left for Google: bring the platform card back into view on return. */
  returnToLink: boolean;
};

const DB_NAME = "ticketwaze-drafts";
const STORE = "meet-events";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest,
): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DB_NAME, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        const db = open.result;
        try {
          const transaction = db.transaction(STORE, mode);
          const request = action(transaction.objectStore(STORE));
          transaction.oncomplete = () => {
            db.close();
            resolve((request.result as T) ?? null);
          };
          transaction.onerror = transaction.onabort = () => {
            db.close();
            resolve(null);
          };
        } catch {
          db.close();
          resolve(null);
        }
      };
    } catch {
      resolve(null);
    }
  });
}

export async function loadMeetDraft(organisationId: string) {
  const draft = await run<MeetDraft>("readonly", (s) => s.get(organisationId));
  if (!draft || Date.now() - draft.savedAt > MAX_AGE_MS) return null;
  return draft;
}

export function saveMeetDraft(organisationId: string, draft: MeetDraft) {
  return run("readwrite", (s) => s.put(draft, organisationId));
}

export function clearMeetDraft(organisationId: string) {
  return run("readwrite", (s) => s.delete(organisationId));
}
