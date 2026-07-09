// IndexedDB-based presentation history
// DB: makeslidegod-history  |  Store: presentations  |  Max: 10 records
// Cloud sync: non-blocking upload to Supabase when user is logged in

const DB_NAME = 'makeslidegod-history';
const STORE_NAME = 'presentations';
const DB_VERSION = 1;
const MAX_RECORDS = 10;

export interface HistorySlide {
  slideNumber: number;
  slideType?: string;  // optional for backward compat with older records
  title: string;
  bulletPoints: string[];
  imageBase64: string;
  imagePrompt?: string;
  speakerNotes?: string;
}

export interface PresentationRecord {
  id: string;
  createdAt: number;
  title: string;
  slideCount: number;
  visualStyle: string;
  languageModel?: string;
  imageModel?: string;
  pptxBuffer: ArrayBuffer;   // stored as ArrayBuffer, converted to/from Blob at boundaries
  slides: HistorySlide[];
}

type PresentationRecordInput = Omit<PresentationRecord, 'pptxBuffer'> & { pptxBlob: Blob };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listRecords(): Promise<PresentationRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const all = (req.result as PresentationRecord[]).sort(
        (a, b) => b.createdAt - a.createdAt,
      );
      resolve(all);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function upsertRecord(record: PresentationRecordInput): Promise<void> {
  const pptxBuffer = await record.pptxBlob.arrayBuffer();
  const storedRecord: PresentationRecord = {
    id: record.id,
    createdAt: record.createdAt,
    title: record.title,
    slideCount: record.slideCount,
    visualStyle: record.visualStyle,
    languageModel: record.languageModel,
    imageModel: record.imageModel,
    pptxBuffer,
    slides: record.slides,
  };

  const db = await openDb();

  // Prune if needed (keep newest MAX_RECORDS - 1, then add new one)
  const existing = await listRecords();
  if (!existing.some((item) => item.id === record.id) && existing.length >= MAX_RECORDS) {
    const toDelete = existing.slice(MAX_RECORDS - 1); // oldest ones
    const txDel = db.transaction(STORE_NAME, 'readwrite');
    const store = txDel.objectStore(STORE_NAME);
    for (const r of toDelete) store.delete(r.id);
    await new Promise<void>((res, rej) => {
      txDel.oncomplete = () => res();
      txDel.onerror = () => rej(txDel.error);
    });
  }

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(storedRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function addRecord(
  record: PresentationRecordInput,
  onCloudSaved?: (cloudId: string) => void,
): Promise<void> {
  await upsertRecord(record);
  const storedRecord: PresentationRecord = {
    id: record.id,
    createdAt: record.createdAt,
    title: record.title,
    slideCount: record.slideCount,
    visualStyle: record.visualStyle,
    languageModel: record.languageModel,
    imageModel: record.imageModel,
    pptxBuffer: await record.pptxBlob.arrayBuffer(),
    slides: record.slides,
  };

  // Non-blocking cloud sync — silently ignored when user is not logged in
  import('./cloud-history').then(({ saveToCloud }) => {
    saveToCloud({
      title: record.title,
      slideCount: record.slideCount,
      visualStyle: record.visualStyle,
      pptxBlob: record.pptxBlob,
      slides: record.slides,
    }).then(async (cloudId) => {
      if (cloudId) {
        try {
          const latestStoredRecord = (await listRecords()).find((item) => item.id === record.id)
            ?? storedRecord;
          const db2 = await openDb();
          const tx = db2.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.delete(record.id);
          store.put({
            ...latestStoredRecord,
            id: cloudId,
          });
          await new Promise<void>((res, rej) => {
            tx.oncomplete = () => res();
            tx.onerror = () => rej(tx.error);
          });
        } catch (e) {
          console.error('Failed to update local ID to cloud ID:', e);
        }
        if (onCloudSaved) onCloudSaved(cloudId);
      }
    }).catch(() => { /* cloud sync failures are non-fatal */ });
  }).catch(() => { /* module load failure is non-fatal */ });
}

export async function deleteRecord(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function recordToBlob(record: PresentationRecord): Blob {
  return new Blob([record.pptxBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}
