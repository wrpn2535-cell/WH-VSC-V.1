import { buildSeedMaterials, deriveMaterialCategory } from '../server/seedMaterials.ts';
import {
  buildMaterialsBlob,
  buildRequisitionHistoryBlob,
  buildSingleRequisitionBlob,
} from './browserExcel.ts';
import { COMPANY_SERVER_FOLDER, RM_DATA_FOLDER } from './constants.ts';
import type {
  AuditLogEntry,
  BackupArchiveData,
  BackupMetadata,
  DepartmentType,
  FormVariant,
  MaterialItem,
  PublicUser,
  RequisitionLineItem,
  RequisitionRecord,
  RequisitionStatus,
  ServerFolderInfo,
  UserRole,
} from './types.ts';

interface StoredBrowserUser extends PublicUser {
  passwordHash: string;
}

interface OfflineSettings {
  autoBackupEnabled: boolean;
  autoBackupHour: number;
  retentionDays: number;
}

interface BackupPayload {
  version: 1;
  createdAt: string;
  trigger: 'auto' | 'manual';
  materials: MaterialItem[];
  requisitions: RequisitionRecord[];
  users: StoredBrowserUser[];
  settings: OfflineSettings;
}

interface StoredBackupEntry {
  meta: BackupMetadata;
  payload: BackupPayload;
}

export interface SharedFolderStatus {
  supported: boolean;
  connected: boolean;
  needsPermission: boolean;
  folderName: string | null;
}

interface FileSystemDirHandleLike {
  name: string;
  getDirectoryHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FileSystemDirHandleLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileSystemFileHandleLike>;
  queryPermission?: (opts: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (opts: {
    mode: 'read' | 'readwrite';
  }) => Promise<'granted' | 'denied' | 'prompt'>;
}

interface FileSystemFileHandleLike {
  getFile(): Promise<File>;
  createWritable(): Promise<{
    write(data: string): Promise<void>;
    close(): Promise<void>;
  }>;
}

const DB_NAME = 'fm_wh_002_offline_db';
const STORE_NAME = 'kv';
const DEFAULT_SETTINGS: OfflineSettings = {
  autoBackupEnabled: true,
  autoBackupHour: 18,
  retentionDays: 90,
};

let activeDirHandle: FileSystemDirHandleLike | null = null;
let currentSessionUser: StoredBrowserUser | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function randomHex(byteLen = 16): string {
  const arr = new Uint8Array(byteLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${randomHex(4)}-${randomHex(2)}-4${randomHex(2).slice(1)}-${randomHex(2)}-${randomHex(6)}`;
}

// Pure JS SHA-256 fallback for plain http:// LAN contexts where crypto.subtle may be disabled
function sha256Fallback(message: string): string {
  const utf8 = new TextEncoder().encode(message);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = utf8.length * 8;
  const padLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const padded = new Uint8Array(padLen);
  padded.set(utf8);
  padded[utf8.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padLen - 4, bitLen >>> 0, false);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < padLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] = view.getUint32(i + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H, (x) => x.toString(16).padStart(8, '0')).join('');
}

async function hashWithSalt(password: string, salt: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    let buf = new TextEncoder().encode(`${salt}:${password}`);
    for (let i = 0; i < 1500; i++) {
      const digest = await crypto.subtle.digest('SHA-256', buf);
      buf = new Uint8Array(digest);
    }
    return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let acc = `${salt}:${password}`;
  for (let i = 0; i < 600; i++) {
    acc = sha256Fallback(acc);
  }
  return acc;
}

async function hashPasswordOffline(password: string): Promise<string> {
  const salt = randomHex(16);
  const hash = await hashWithSalt(password, salt);
  return `${salt}:${hash}`;
}

async function verifyPasswordOffline(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expected] = parts;
  const actual = await hashWithSalt(password, salt);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

function toPublic(u: StoredBrowserUser): PublicUser {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    department: u.department,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

// ---------- Shared Server Folder Sync Helpers ----------
async function ensureHandlePermitted(
  handle: FileSystemDirHandleLike,
  requestIfNeeded: boolean
): Promise<boolean> {
  if (!handle.queryPermission) return true;
  const current = await handle.queryPermission({ mode: 'readwrite' });
  if (current === 'granted') return true;
  if (!requestIfNeeded || !handle.requestPermission) return false;
  const next = await handle.requestPermission({ mode: 'readwrite' });
  return next === 'granted';
}

async function readFolderJson<T>(
  subfolders: string[],
  fileName: string
): Promise<T | undefined> {
  if (!activeDirHandle) return undefined;
  const permitted = await ensureHandlePermitted(activeDirHandle, false);
  if (!permitted) return undefined;
  try {
    let dir = activeDirHandle;
    for (const sub of subfolders) {
      dir = await dir.getDirectoryHandle(sub, { create: false });
    }
    const fh = await dir.getFileHandle(fileName, { create: false });
    const file = await fh.getFile();
    const text = await file.text();
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
}

async function writeFolderText(
  subfolders: string[],
  fileName: string,
  content: string
): Promise<void> {
  if (!activeDirHandle) return;
  const permitted = await ensureHandlePermitted(activeDirHandle, false);
  if (!permitted) return;
  let dir = activeDirHandle;
  for (const sub of subfolders) {
    dir = await dir.getDirectoryHandle(sub, { create: true });
  }
  const fh = await dir.getFileHandle(fileName, { create: true });
  const writable = await fh.createWritable();
  await writable.write(content);
  await writable.close();
}

async function appendFolderAuditLine(entry: AuditLogEntry): Promise<void> {
  if (!activeDirHandle) return;
  const permitted = await ensureHandlePermitted(activeDirHandle, false);
  if (!permitted) return;
  try {
    const dir = await activeDirHandle.getDirectoryHandle('audit_logs', { create: true });
    const fh = await dir.getFileHandle('audit.jsonl', { create: true });
    let existing = '';
    try {
      const file = await fh.getFile();
      existing = await file.text();
    } catch {
      existing = '';
    }
    const writable = await fh.createWritable();
    await writable.write(`${existing}${JSON.stringify(entry)}\n`);
    await writable.close();
  } catch {
    // ignore shared folder append error
  }
}

function getTodayDateKey(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatTodayIssueDate(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const beYear = now.getFullYear() + 543;
  return `${dd}/${mm}/${beYear}`;
}

function generateDocNumber(existing: RequisitionRecord[]): string {
  const now = new Date();
  const beYear = String(now.getFullYear() + 543).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = `WH-${beYear}${mm}-`;
  let maxSeq = 0;
  for (const r of existing) {
    if (r.docNumber.startsWith(prefix)) {
      const n = Number(r.docNumber.slice(prefix.length));
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------- Data Store Operations (Shared Folder + IndexedDB) ----------
async function getMaterialsStore(): Promise<MaterialItem[]> {
  const fromDir = await readFolderJson<MaterialItem[]>(['materials'], 'materials.json');
  if (fromDir && Array.isArray(fromDir) && fromDir.length > 0) {
    await idbSet('materials', fromDir);
    return fromDir;
  }
  let stored = await idbGet<MaterialItem[]>('materials');
  if (!stored || !Array.isArray(stored) || stored.length === 0) {
    stored = buildSeedMaterials();
    await idbSet('materials', stored);
    await writeFolderText(['materials'], 'materials.json', JSON.stringify(stored, null, 2));
  }
  return stored;
}

async function saveMaterialsStore(items: MaterialItem[]): Promise<void> {
  await idbSet('materials', items);
  await writeFolderText(['materials'], 'materials.json', JSON.stringify(items, null, 2));
}

async function getRequisitionsStore(): Promise<RequisitionRecord[]> {
  const fromDir = await readFolderJson<RequisitionRecord[]>(
    ['requisitions'],
    'requisitions.json'
  );
  if (fromDir && Array.isArray(fromDir)) {
    await idbSet('requisitions', fromDir);
    return fromDir;
  }
  const stored = await idbGet<RequisitionRecord[]>('requisitions');
  if (!stored || !Array.isArray(stored)) {
    await idbSet('requisitions', []);
    await writeFolderText(['requisitions'], 'requisitions.json', '[]');
    return [];
  }
  return stored;
}

async function saveRequisitionsStore(
  records: RequisitionRecord[],
  updatedSnapshot?: RequisitionRecord
): Promise<void> {
  await idbSet('requisitions', records);
  await writeFolderText(['requisitions'], 'requisitions.json', JSON.stringify(records, null, 2));
  if (updatedSnapshot) {
    const safeName = updatedSnapshot.docNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    await writeFolderText(
      ['requisitions', 'docs'],
      `${safeName}.json`,
      JSON.stringify(updatedSnapshot, null, 2)
    );
  }
}

async function getUsersStore(): Promise<StoredBrowserUser[]> {
  const fromDir = await readFolderJson<StoredBrowserUser[]>(['users'], 'users.json');
  if (fromDir && Array.isArray(fromDir)) {
    await idbSet('users', fromDir);
    return fromDir;
  }
  const stored = await idbGet<StoredBrowserUser[]>('users');
  if (!stored || !Array.isArray(stored)) {
    await idbSet('users', []);
    await writeFolderText(['users'], 'users.json', '[]');
    return [];
  }
  return stored;
}

async function saveUsersStore(users: StoredBrowserUser[]): Promise<void> {
  await idbSet('users', users);
  await writeFolderText(['users'], 'users.json', JSON.stringify(users, null, 2));
}

async function getSettingsStore(): Promise<OfflineSettings> {
  const fromDir = await readFolderJson<OfflineSettings>(['config'], 'settings.json');
  if (fromDir) {
    await idbSet('settings', fromDir);
    return fromDir;
  }
  const stored = await idbGet<OfflineSettings>('settings');
  if (!stored) {
    await idbSet('settings', DEFAULT_SETTINGS);
    await writeFolderText(['config'], 'settings.json', JSON.stringify(DEFAULT_SETTINGS, null, 2));
    return DEFAULT_SETTINGS;
  }
  return stored;
}

async function saveSettingsStore(settings: OfflineSettings): Promise<void> {
  await idbSet('settings', settings);
  await writeFolderText(['config'], 'settings.json', JSON.stringify(settings, null, 2));
}

async function getAuditLogsStore(): Promise<AuditLogEntry[]> {
  const stored = await idbGet<AuditLogEntry[]>('auditLogs');
  return Array.isArray(stored) ? stored : [];
}

async function appendAuditLogStore(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): Promise<void> {
  const record: AuditLogEntry = {
    id: makeUuid(),
    timestamp: new Date().toISOString(),
    ...entry,
  };
  const existing = await getAuditLogsStore();
  const next = [record, ...existing].slice(0, 400);
  await idbSet('auditLogs', next);
  await appendFolderAuditLine(record);
}

async function getBackupEntriesStore(): Promise<StoredBackupEntry[]> {
  const stored = await idbGet<StoredBackupEntry[]>('backups');
  return Array.isArray(stored) ? stored : [];
}

async function createOfflineBackup(trigger: 'auto' | 'manual'): Promise<BackupMetadata> {
  const now = new Date();
  const folderName = getTodayDateKey(now);
  const timePart = [
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');
  const fileName = `backup_${folderName}_${timePart}_${trigger}.json`;

  const [materials, requisitions, users, settings, existing] = await Promise.all([
    getMaterialsStore(),
    getRequisitionsStore(),
    getUsersStore(),
    getSettingsStore(),
    getBackupEntriesStore(),
  ]);

  const payload: BackupPayload = {
    version: 1,
    createdAt: now.toISOString(),
    trigger,
    materials,
    requisitions,
    users,
    settings,
  };

  const serialized = JSON.stringify(payload, null, 2);
  await writeFolderText(['backups', folderName], fileName, serialized);

  const meta: BackupMetadata = {
    id: makeUuid(),
    folderName,
    fileName,
    createdAt: now.toISOString(),
    trigger,
    totalMaterials: materials.length,
    totalRequisitions: requisitions.length,
    totalUsers: users.length,
    sizeBytes: new Blob([serialized]).size,
  };

  const nextEntries = [{ meta, payload }, ...existing].slice(0, 90);
  await idbSet('backups', nextEntries);
  await writeFolderText(
    ['backups'],
    'index.json',
    JSON.stringify(
      nextEntries.map((e) => e.meta),
      null,
      2
    )
  );
  return meta;
}

async function ensureDailyOfflineBackup(): Promise<void> {
  const settings = await getSettingsStore();
  if (!settings.autoBackupEnabled) return;
  const today = getTodayDateKey();
  const entries = await getBackupEntriesStore();
  const hasTodayAuto = entries.some((e) => e.meta.folderName === today && e.meta.trigger === 'auto');
  if (!hasTodayAuto) {
    await createOfflineBackup('auto');
  }
}

function requireOfflineSession(): StoredBrowserUser {
  if (!currentSessionUser) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนดำเนินการ');
  }
  return currentSessionUser;
}

function requireOfflineRole(roles: UserRole[]): StoredBrowserUser {
  const user = requireOfflineSession();
  if (!roles.includes(user.role)) {
    throw new Error('คุณไม่มีสิทธิ์ดำเนินการในส่วนนี้');
  }
  return user;
}

export const offlineEngine = {
  async initSharedHandle(): Promise<SharedFolderStatus> {
    const supported =
      typeof window !== 'undefined' &&
      'showDirectoryPicker' in window &&
      typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

    if (!activeDirHandle) {
      try {
        const saved = await idbGet<FileSystemDirHandleLike>('sharedDirHandle');
        if (saved) activeDirHandle = saved;
      } catch {
        // ignore handle restore issues
      }
    }

    if (!activeDirHandle) {
      return { supported, connected: false, needsPermission: false, folderName: null };
    }

    const permitted = await ensureHandlePermitted(activeDirHandle, false);
    return {
      supported,
      connected: permitted,
      needsPermission: !permitted,
      folderName: activeDirHandle.name,
    };
  },

  async connectSharedFolder(): Promise<SharedFolderStatus> {
    const picker = (
      window as unknown as {
        showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirHandleLike>;
      }
    ).showDirectoryPicker;
    if (!picker) {
      throw new Error(
        'เบราว์เซอร์หรือ URL นี้ไม่รองรับการเชื่อมต่อโฟลเดอร์โดยตรง กรุณาใช้ Microsoft Edge หรือ Google Chrome ผ่าน HTTPS/localhost หรือใช้การนำเข้า-ส่งออกไฟล์สำรองข้อมูลแทน'
      );
    }

    const handle = await picker({ mode: 'readwrite' });
    const granted = await ensureHandlePermitted(handle, true);
    if (!granted) {
      throw new Error('ไม่ได้รับอนุญาตให้เขียนข้อมูลลงในโฟลเดอร์ที่เลือก');
    }

    activeDirHandle = handle;
    await idbSet('sharedDirHandle', handle);

    // Initialize or pull existing shared company data
    const [mats, reqs, users, settings] = await Promise.all([
      getMaterialsStore(),
      getRequisitionsStore(),
      getUsersStore(),
      getSettingsStore(),
    ]);

    // Ensure all standard company folders exist on the shared drive
    await Promise.all([
      writeFolderText(['materials'], 'materials.json', JSON.stringify(mats, null, 2)),
      writeFolderText(['requisitions'], 'requisitions.json', JSON.stringify(reqs, null, 2)),
      writeFolderText(['users'], 'users.json', JSON.stringify(users, null, 2)),
      writeFolderText(['config'], 'settings.json', JSON.stringify(settings, null, 2)),
    ]);

    await ensureDailyOfflineBackup();

    return {
      supported: true,
      connected: true,
      needsPermission: false,
      folderName: handle.name,
    };
  },

  async reconnectSharedFolder(): Promise<SharedFolderStatus> {
    if (!activeDirHandle) {
      return this.connectSharedFolder();
    }
    const granted = await ensureHandlePermitted(activeDirHandle, true);
    if (!granted) {
      throw new Error('ไม่ได้รับสิทธิ์เข้าถึงโฟลเดอร์เซิร์ฟเวอร์กลาง');
    }
    await Promise.all([getMaterialsStore(), getRequisitionsStore(), getUsersStore()]);
    return {
      supported: true,
      connected: true,
      needsPermission: false,
      folderName: activeDirHandle.name,
    };
  },

  async disconnectSharedFolder(): Promise<void> {
    activeDirHandle = null;
    await idbSet('sharedDirHandle', null);
  },

  async importBackupFile(file: File): Promise<BackupMetadata> {
    requireOfflineRole(['admin']);
    const text = await file.text();
    const parsed = JSON.parse(text) as BackupPayload;
    if (!parsed || !Array.isArray(parsed.materials) || !Array.isArray(parsed.requisitions)) {
      throw new Error('ไฟล์สำรองข้อมูลไม่ถูกต้อง');
    }
    await createOfflineBackup('manual');
    await saveMaterialsStore(parsed.materials);
    await saveRequisitionsStore(parsed.requisitions);
    if (Array.isArray(parsed.users) && parsed.users.length > 0) {
      await saveUsersStore(parsed.users);
    }
    if (parsed.settings) {
      await saveSettingsStore(parsed.settings);
    }
    const meta = await createOfflineBackup('manual');
    await appendAuditLogStore({
      userId: currentSessionUser!.id,
      username: currentSessionUser!.username,
      role: currentSessionUser!.role,
      action: 'IMPORT_BACKUP_FILE',
      target: file.name,
      detail: `นำเข้าข้อมูลจากไฟล์ ${file.name}`,
    });
    return meta;
  },

  async getAuthStatus() {
    await this.initSharedHandle();
    await getMaterialsStore();
    await ensureDailyOfflineBackup();
    const users = await getUsersStore();
    return {
      needsBootstrap: users.length === 0,
      hasEnvAdminPasscode: false,
      totalUsers: users.length,
    };
  },

  async bootstrapAdmin(payload: { username: string; displayName: string; password: string }) {
    const users = await getUsersStore();
    if (users.length > 0) {
      throw new Error('ระบบได้ตั้งค่าผู้ดูแลระบบเริ่มต้นแล้ว');
    }
    const username = payload.username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      throw new Error('ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษหรือตัวเลข 3-32 ตัวอักษร');
    }
    if (payload.displayName.trim().length < 2) {
      throw new Error('กรุณาระบุชื่อ-นามสกุลผู้ดูแลระบบ');
    }
    if (payload.password.length < 8) {
      throw new Error('รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร');
    }
    const now = new Date().toISOString();
    const adminUser: StoredBrowserUser = {
      id: makeUuid(),
      username,
      displayName: payload.displayName.trim(),
      department: 'ผู้ดูแลระบบ / ไอที',
      role: 'admin',
      passwordHash: await hashPasswordOffline(payload.password),
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    await saveUsersStore([adminUser]);
    currentSessionUser = adminUser;
    await appendAuditLogStore({
      userId: adminUser.id,
      username: adminUser.username,
      role: adminUser.role,
      action: 'BOOTSTRAP_ADMIN',
      target: adminUser.username,
      detail: 'สร้างบัญชีผู้ดูแลระบบเริ่มต้น (Zero-Install Mode)',
    });
    return { token: `offline-${makeUuid()}`, user: toPublic(adminUser) };
  },

  async login(payload: { username: string; password: string }) {
    const username = payload.username.trim().toLowerCase();
    const users = await getUsersStore();
    const found = users.find((u) => u.username.toLowerCase() === username);
    if (!found || !(await verifyPasswordOffline(payload.password, found.passwordHash))) {
      throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }
    if (!found.active) {
      throw new Error('บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
    }
    currentSessionUser = found;
    await appendAuditLogStore({
      userId: found.id,
      username: found.username,
      role: found.role,
      action: 'LOGIN',
      target: 'auth',
      detail: `เข้าสู่ระบบ (${found.role})`,
    });
    return { token: `offline-${makeUuid()}`, user: toPublic(found) };
  },

  logout() {
    currentSessionUser = null;
  },

  async getMe() {
    const u = requireOfflineSession();
    return { user: toPublic(u) };
  },

  async changePassword(payload: { currentPassword: string; newPassword: string }) {
    const u = requireOfflineSession();
    if (payload.newPassword.length < 8) {
      throw new Error('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
    }
    const users = await getUsersStore();
    const idx = users.findIndex((x) => x.id === u.id);
    if (idx === -1) throw new Error('ไม่พบบัญชีผู้ใช้');
    if (!(await verifyPasswordOffline(payload.currentPassword, users[idx].passwordHash))) {
      throw new Error('รหัสผ่านเดิมไม่ถูกต้อง');
    }
    users[idx] = {
      ...users[idx],
      passwordHash: await hashPasswordOffline(payload.newPassword),
      updatedAt: new Date().toISOString(),
    };
    currentSessionUser = users[idx];
    await saveUsersStore(users);
    await appendAuditLogStore({
      userId: u.id,
      username: u.username,
      role: u.role,
      action: 'CHANGE_PASSWORD',
      target: u.username,
      detail: 'เปลี่ยนรหัสผ่านส่วนตัว',
    });
    return { ok: true };
  },

  async getUsers() {
    requireOfflineRole(['admin']);
    const users = await getUsersStore();
    return { users: users.map(toPublic) };
  },

  async createUser(payload: {
    username: string;
    displayName: string;
    department: string;
    role: UserRole;
    password: string;
  }) {
    const actor = requireOfflineRole(['admin']);
    const username = payload.username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      throw new Error('ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษหรือตัวเลข 3-32 ตัวอักษร');
    }
    if (payload.password.length < 8) {
      throw new Error('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');
    }
    const users = await getUsersStore();
    if (users.some((u) => u.username.toLowerCase() === username)) {
      throw new Error('ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว');
    }
    const now = new Date().toISOString();
    const newUser: StoredBrowserUser = {
      id: makeUuid(),
      username,
      displayName: payload.displayName.trim(),
      department: payload.department.trim() || payload.role,
      role: payload.role,
      passwordHash: await hashPasswordOffline(payload.password),
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    users.push(newUser);
    await saveUsersStore(users);
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'CREATE_USER',
      target: newUser.username,
      detail: `สร้างบัญชี ${newUser.displayName} สิทธิ์ ${newUser.role}`,
    });
    return { user: toPublic(newUser) };
  },

  async updateUser(
    id: string,
    payload: Partial<{
      displayName: string;
      department: string;
      role: UserRole;
      active: boolean;
      newPassword: string;
    }>
  ) {
    const actor = requireOfflineRole(['admin']);
    const users = await getUsersStore();
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('ไม่พบผู้ใช้งานที่ระบุ');
    const target = users[idx];
    if (payload.newPassword && payload.newPassword.length < 8) {
      throw new Error('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
    }
    const nextRole = payload.role || target.role;
    const nextActive = typeof payload.active === 'boolean' ? payload.active : target.active;
    if (target.role === 'admin' && (nextRole !== 'admin' || !nextActive)) {
      const hasOtherAdmin = users.some((u) => u.id !== target.id && u.role === 'admin' && u.active);
      if (!hasOtherAdmin) {
        throw new Error('ไม่สามารถระงับหรือลดสิทธิ์ผู้ดูแลระบบคนสุดท้ายได้');
      }
    }
    users[idx] = {
      ...target,
      displayName: payload.displayName?.trim() || target.displayName,
      department: payload.department?.trim() || target.department,
      role: nextRole,
      active: nextActive,
      passwordHash: payload.newPassword
        ? await hashPasswordOffline(payload.newPassword)
        : target.passwordHash,
      updatedAt: new Date().toISOString(),
    };
    await saveUsersStore(users);
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'UPDATE_USER',
      target: target.username,
      detail: `อัปเดตสิทธิ์=${nextRole}, สถานะ=${nextActive ? 'ใช้งาน' : 'ระงับ'}`,
    });
    return { user: toPublic(users[idx]) };
  },

  async getMaterials(params?: { q?: string; category?: string; includeInactive?: boolean }) {
    requireOfflineSession();
    const all = await getMaterialsStore();
    const categories = Array.from(new Set(all.map((m) => m.category))).sort((a, b) =>
      a.localeCompare(b, 'th')
    );
    const q = (params?.q || '').trim().toLowerCase();
    const filtered = all.filter((m) => {
      if (!params?.includeInactive && !m.active) return false;
      if (params?.category && params.category !== 'all' && m.category !== params.category) return false;
      if (q) {
        return (
          m.code.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.unit.toLowerCase().includes(q) ||
          m.location.toLowerCase().includes(q)
        );
      }
      return true;
    });
    return { materials: filtered, totalCount: all.length, categories };
  },

  async createMaterial(payload: {
    code: string;
    name: string;
    unit: string;
    category?: string;
    stockQty?: number;
    minStock?: number;
    location?: string;
    notes?: string;
  }) {
    const actor = requireOfflineRole(['admin', 'warehouse']);
    const code = payload.code.trim();
    const name = payload.name.trim();
    if (!code || !name) throw new Error('กรุณาระบุรหัสสินค้าและชื่อรายการวัตถุดิบ');
    const materials = await getMaterialsStore();
    if (materials.some((m) => m.code.toLowerCase() === code.toLowerCase())) {
      throw new Error(`รหัสวัตถุดิบ ${code} มีอยู่ในคลังแล้ว`);
    }
    const now = new Date().toISOString();
    const newItem: MaterialItem = {
      id: `mat-${randomHex(4)}`,
      code,
      name,
      unit: payload.unit.trim() || 'kg',
      category: payload.category?.trim() || deriveMaterialCategory(code),
      stockQty: Math.max(0, Number(payload.stockQty) || 0),
      minStock: Math.max(0, Number(payload.minStock) || 0),
      location: payload.location?.trim() || 'คลังวัตถุดิบหลัก',
      notes: payload.notes?.trim() || '',
      active: true,
      createdAt: now,
      updatedAt: now,
      updatedBy: actor.displayName,
    };
    materials.unshift(newItem);
    await saveMaterialsStore(materials);
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'ADD_MATERIAL',
      target: newItem.code,
      detail: `เพิ่มรายการวัตถุดิบ: ${newItem.code} - ${newItem.name}`,
    });
    return { material: newItem };
  },

  async updateMaterial(id: string, payload: Partial<MaterialItem>) {
    const actor = requireOfflineRole(['admin', 'warehouse']);
    const materials = await getMaterialsStore();
    const idx = materials.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error('ไม่พบรายการวัตถุดิบที่ระบุ');
    const current = materials[idx];
    const nextCode = payload.code?.trim() || current.code;
    if (
      nextCode.toLowerCase() !== current.code.toLowerCase() &&
      materials.some((m, i) => i !== idx && m.code.toLowerCase() === nextCode.toLowerCase())
    ) {
      throw new Error(`รหัสวัตถุดิบ ${nextCode} ซ้ำกับรายการอื่น`);
    }
    const updated: MaterialItem = {
      ...current,
      code: nextCode,
      name: payload.name?.trim() || current.name,
      unit: payload.unit?.trim() || current.unit,
      category: payload.category?.trim() || current.category,
      stockQty:
        payload.stockQty !== undefined ? Math.max(0, Number(payload.stockQty) || 0) : current.stockQty,
      minStock:
        payload.minStock !== undefined ? Math.max(0, Number(payload.minStock) || 0) : current.minStock,
      location: payload.location !== undefined ? payload.location.trim() : current.location,
      notes: payload.notes !== undefined ? payload.notes.trim() : current.notes,
      active: typeof payload.active === 'boolean' ? payload.active : current.active,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.displayName,
    };
    materials[idx] = updated;
    await saveMaterialsStore(materials);
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'UPDATE_MATERIAL',
      target: updated.code,
      detail: `แก้ไขวัตถุดิบ ${updated.code}`,
    });
    return { material: updated };
  },

  async exportMaterialsExcel() {
    requireOfflineSession();
    const materials = await getMaterialsStore();
    const blob = await buildMaterialsBlob(materials);
    triggerBlobDownload(blob, 'raw_materials_master.xlsx');
  },

  async getRequisitions(params?: {
    q?: string;
    departmentType?: string;
    status?: string;
    formVariant?: string;
    dateFrom?: string;
    dateTo?: string;
  }) {
    const actor = requireOfflineSession();
    const all = await getRequisitionsStore();
    const visibleRecords = all.filter(
      (rec) =>
        rec.createdBy === actor.id ||
        (actor.role === 'warehouse' &&
          rec.mac5DocNo.trim().length > 0 &&
          rec.status !== 'draft' &&
          rec.status !== 'cancelled')
    );
    const q = (params?.q || '').trim().toLowerCase();
    const filtered = visibleRecords
      .filter((rec) => {
        if (params?.departmentType && params.departmentType !== 'all' && rec.departmentType !== params.departmentType) {
          return false;
        }
        if (params?.status && params.status !== 'all' && rec.status !== params.status) {
          return false;
        }
        if (params?.formVariant && params.formVariant !== 'all' && rec.formVariant !== params.formVariant) {
          return false;
        }
        if (params?.dateFrom && rec.createdAt.slice(0, 10) < params.dateFrom) return false;
        if (params?.dateTo && rec.createdAt.slice(0, 10) > params.dateTo) return false;
        if (q) {
          const headerMatch =
            rec.docNumber.toLowerCase().includes(q) ||
            rec.mac5DocNo.toLowerCase().includes(q) ||
            rec.mac5Job.toLowerCase().includes(q) ||
            rec.productCode.toLowerCase().includes(q) ||
            rec.forProductName.toLowerCase().includes(q) ||
            rec.productionRef.toLowerCase().includes(q) ||
            rec.createdByName.toLowerCase().includes(q) ||
            rec.remark.toLowerCase().includes(q);
          const itemMatch = rec.items.some(
            (it) =>
              it.materialCode.toLowerCase().includes(q) ||
              it.materialName.toLowerCase().includes(q) ||
              it.lot.toLowerCase().includes(q)
          );
          return headerMatch || itemMatch;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { requisitions: filtered, totalCount: visibleRecords.length };
  },

  async createRequisition(payload: Partial<RequisitionRecord>) {
    const actor = requireOfflineSession();
    const all = await getRequisitionsStore();
    const docNumber = payload.docNumber?.trim() || generateDocNumber(all);
    if (all.some((r) => r.docNumber.toLowerCase() === docNumber.toLowerCase())) {
      throw new Error(`เลขที่ใบเบิก ${docNumber} มีอยู่ในระบบแล้ว`);
    }
    const items: RequisitionLineItem[] = (payload.items || [])
      .filter((it) => it.materialCode || it.materialName || it.quantity)
      .map((it, idx) => ({
        lineNo: idx + 1,
        materialCode: it.materialCode || '',
        materialName: it.materialName || '',
        quantity: String(it.quantity ?? ''),
        unit: it.unit || 'kg',
        sets: String(it.sets ?? ''),
        lot: it.lot || '',
        weigherSign: it.weigherSign || '',
        qaLineSign: it.qaLineSign || '',
      }));
    if (items.length === 0) {
      throw new Error('กรุณาเพิ่มรายการวัตถุดิบอย่างน้อย 1 รายการ');
    }
    const now = new Date().toISOString();
    const record: RequisitionRecord = {
      id: `req-${randomHex(5)}`,
      docNumber,
      issueDate: payload.issueDate?.trim() || formatTodayIssueDate(),
      departmentType: (payload.departmentType || 'production') as DepartmentType,
      departmentOther: payload.departmentOther || '',
      mac5DocNo: payload.mac5DocNo || '',
      mac5Job: payload.mac5Job || '',
      productCode: payload.productCode || '',
      forProductName: payload.forProductName || '',
      produceQty: payload.produceQty || '',
      chartOrderQty: payload.chartOrderQty || '',
      productionRef: payload.productionRef || '',
      formVariant: (payload.formVariant || (items.length > 10 ? 'long' : 'short')) as FormVariant,
      items,
      remark: payload.remark || '',
      status: (payload.status || 'pending_approval') as RequisitionStatus,
      signatures: payload.signatures || {
        requester: { name: actor.displayName, date: formatTodayIssueDate() },
        approver: { name: '', date: '' },
        issuer: { name: '', date: '' },
        inspector: { name: '', date: '' },
      },
      createdBy: actor.id,
      createdByName: actor.displayName,
      createdAt: now,
      updatedAt: now,
    };
    all.unshift(record);
    await saveRequisitionsStore(all, record);
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'CREATE_REQUISITION',
      target: record.docNumber,
      detail: `สร้างใบเบิกวัตถุดิบ ${record.docNumber} (${record.items.length} รายการ)`,
    });
    return { requisition: record };
  },

  async updateRequisition(id: string, payload: Partial<RequisitionRecord>) {
    const actor = requireOfflineSession();
    const all = await getRequisitionsStore();
    const idx = all.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error('ไม่พบใบเบิกวัตถุดิบที่ระบุ');
    const current = all[idx];
    const canView =
      current.createdBy === actor.id ||
      (actor.role === 'warehouse' &&
        current.mac5DocNo.trim().length > 0 &&
        current.status !== 'draft' &&
        current.status !== 'cancelled');
    if (!canView) {
      throw new Error('คุณไม่มีสิทธิ์เข้าถึงหรือแก้ไขใบเบิกของผู้ใช้งานอื่น');
    }
    if (current.status === 'cancelled' && actor.role !== 'admin') {
      throw new Error('เอกสารที่ยกเลิกแล้วไม่สามารถแก้ไขได้');
    }
    const nextStatus = payload.status || current.status;
    if (nextStatus !== current.status && actor.role !== 'admin') {
      const isOwner = current.createdBy === actor.id;
      if (nextStatus === 'approved' && !isOwner && actor.role !== 'qa') {
        throw new Error('เฉพาะเจ้าของใบเบิก, QA หรือผู้ดูแลระบบเท่านั้นที่สามารถอนุมัติใบเบิกได้');
      }
      if (nextStatus === 'issued' && actor.role !== 'warehouse') {
        throw new Error('เฉพาะฝ่ายคลังวัตถุดิบ หรือผู้ดูแลระบบเท่านั้นที่สามารถบันทึกจ่ายวัตถุดิบได้');
      }
      if (nextStatus === 'qa_verified' && actor.role !== 'qa') {
        throw new Error('เฉพาะฝ่าย QA Line หรือผู้ดูแลระบบเท่านั้นที่สามารถลงชื่อตรวจสอบได้');
      }
    }

    const mergedSigs = payload.signatures
      ? {
          ...payload.signatures,
          approver: { name: '', date: payload.signatures.approver?.date || '' },
        }
      : {
          ...current.signatures,
          approver: { name: '', date: current.signatures.approver?.date || '' },
        };

    const updated: RequisitionRecord = {
      ...current,
      ...payload,
      id: current.id,
      docNumber: current.docNumber,
      createdBy: current.createdBy,
      createdByName: current.createdByName,
      createdAt: current.createdAt,
      items: payload.items
        ? payload.items.map((it, i) => ({ ...it, lineNo: i + 1 }))
        : current.items,
      signatures: mergedSigs,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    await saveRequisitionsStore(all, updated);
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'UPDATE_REQUISITION',
      target: updated.docNumber,
      detail: `อัปเดตใบเบิก ${updated.docNumber} (สถานะ: ${updated.status})`,
    });
    return { requisition: updated };
  },

  async deleteRequisition(id: string) {
    const actor = requireOfflineSession();
    const all = await getRequisitionsStore();
    const idx = all.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error('ไม่พบใบเบิกวัตถุดิบที่ระบุ');
    const target = all[idx];
    if (target.createdBy !== actor.id) {
      throw new Error('คุณไม่มีสิทธิ์ลบใบเบิกของผู้ใช้งานอื่น');
    }
    const isAdmin = actor.role === 'admin';
    const isOwnerDraft = target.status === 'draft';
    if (!isAdmin && !isOwnerDraft) {
      throw new Error('คุณไม่มีสิทธิ์ลบใบเบิกนี้');
    }
    all.splice(idx, 1);
    await saveRequisitionsStore(all);
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'DELETE_REQUISITION',
      target: target.docNumber,
      detail: `ลบใบเบิก ${target.docNumber}`,
    });
    return { ok: true };
  },

  async exportRequisitionsExcel(params?: {
    q?: string;
    departmentType?: string;
    status?: string;
    formVariant?: string;
    dateFrom?: string;
    dateTo?: string;
  }) {
    const res = await this.getRequisitions(params);
    const blob = await buildRequisitionHistoryBlob(res.requisitions);
    triggerBlobDownload(blob, `requisition_history_${new Date().toISOString().slice(0, 10)}.xlsx`);
  },

  async exportSingleRequisitionExcel(id: string, docNumber: string) {
    const actor = requireOfflineSession();
    const all = await getRequisitionsStore();
    const found = all.find((r) => r.id === id);
    if (!found) throw new Error('ไม่พบใบเบิกวัตถุดิบที่ระบุ');
    if (
      found.createdBy !== actor.id &&
      !(
        actor.role === 'warehouse' &&
        found.mac5DocNo.trim().length > 0 &&
        found.status !== 'draft' &&
        found.status !== 'cancelled'
      )
    ) {
      throw new Error('คุณไม่มีสิทธิ์ส่งออกใบเบิกวัตถุดิบนี้');
    }
    const blob = await buildSingleRequisitionBlob(found);
    const safeDoc = docNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    triggerBlobDownload(blob, `FM-WH-002_${safeDoc}.xlsx`);
  },

  async getServerInfo() {
    requireOfflineRole(['admin', 'warehouse']);
    const [settings, entries, mats, reqs, users, logs, folderStatus] = await Promise.all([
      getSettingsStore(),
      getBackupEntriesStore(),
      getMaterialsStore(),
      getRequisitionsStore(),
      getUsersStore(),
      getAuditLogsStore(),
      this.initSharedHandle(),
    ]);
    const today = getTodayDateKey();
    const folderBase = folderStatus.connected
      ? `${COMPANY_SERVER_FOLDER} (${folderStatus.folderName})`
      : `ฐานข้อมูลในเครื่อง (IndexedDB) — โฟลเดอร์เป้าหมาย: ${RM_DATA_FOLDER}`;

    const info: ServerFolderInfo = {
      rootDir: folderBase,
      rmMirrorDir: RM_DATA_FOLDER,
      subfolders: [
        {
          name: 'materials',
          path: folderStatus.connected ? `${folderStatus.folderName}/materials` : 'IndexedDB/materials',
          fileCount: mats.length > 0 ? 1 : 0,
          description: `ฐานข้อมูลวัตถุดิบหลัก (${mats.length} รายการ)`,
        },
        {
          name: 'requisitions',
          path: folderStatus.connected ? `${folderStatus.folderName}/requisitions` : 'IndexedDB/requisitions',
          fileCount: reqs.length + 1,
          description: `ข้อมูลใบเบิกวัตถุดิบ (${reqs.length} ฉบับ)`,
        },
        {
          name: 'users',
          path: folderStatus.connected ? `${folderStatus.folderName}/users` : 'IndexedDB/users',
          fileCount: users.length > 0 ? 1 : 0,
          description: `บัญชีผู้ใช้งานและสิทธิ์ระบบ (${users.length} บัญชี)`,
        },
        {
          name: 'backups',
          path: folderStatus.connected ? `${folderStatus.folderName}/backups` : 'IndexedDB/backups',
          fileCount: entries.length,
          description: 'ไฟล์สำรองข้อมูลอัตโนมัติรายวัน',
        },
        {
          name: 'audit_logs',
          path: folderStatus.connected ? `${folderStatus.folderName}/audit_logs` : 'IndexedDB/audit_logs',
          fileCount: logs.length > 0 ? 1 : 0,
          description: `บันทึกประวัติการใช้งาน (${logs.length} รายการ)`,
        },
      ],
      autoBackupEnabled: settings.autoBackupEnabled,
      autoBackupHour: settings.autoBackupHour,
      retentionDays: settings.retentionDays,
      lastBackupAt: entries.length > 0 ? entries[0].meta.createdAt : null,
      todayBackupExists: entries.some((e) => e.meta.folderName === today),
    };

    return {
      info,
      backups: entries.map((e) => e.meta),
    };
  },

  async updateServerSettings(payload: Partial<OfflineSettings>) {
    const actor = requireOfflineRole(['admin']);
    const current = await getSettingsStore();
    const updated: OfflineSettings = {
      autoBackupEnabled:
        typeof payload.autoBackupEnabled === 'boolean'
          ? payload.autoBackupEnabled
          : current.autoBackupEnabled,
      autoBackupHour:
        typeof payload.autoBackupHour === 'number'
          ? Math.max(0, Math.min(23, Math.floor(payload.autoBackupHour)))
          : current.autoBackupHour,
      retentionDays:
        typeof payload.retentionDays === 'number'
          ? Math.max(7, Math.min(365, Math.floor(payload.retentionDays)))
          : current.retentionDays,
    };
    await saveSettingsStore(updated);
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'UPDATE_BACKUP_SETTINGS',
      target: 'settings',
      detail: `ตั้งค่าสำรองอัตโนมัติ: ${updated.autoBackupEnabled ? 'เปิด' : 'ปิด'}`,
    });
    const res = await this.getServerInfo();
    return { settings: updated, info: res.info };
  },

  async runManualBackup() {
    const actor = requireOfflineRole(['admin']);
    const backup = await createOfflineBackup('manual');
    const entries = await getBackupEntriesStore();
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'MANUAL_BACKUP',
      target: backup.fileName,
      detail: `สำรองข้อมูลด้วยตนเอง (${backup.totalRequisitions} ใบเบิก)`,
    });
    return { backup, backups: entries.map((e) => e.meta) };
  },

  async downloadBackup(id: string, fileName: string) {
    requireOfflineRole(['admin']);
    const entries = await getBackupEntriesStore();
    const found = entries.find((e) => e.meta.id === id);
    if (!found) throw new Error('ไม่พบไฟล์สำรองข้อมูล');
    const blob = new Blob([JSON.stringify(found.payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerBlobDownload(blob, fileName);
  },

  async restoreBackup(id: string) {
    const actor = requireOfflineRole(['admin']);
    const entries = await getBackupEntriesStore();
    const found = entries.find((e) => e.meta.id === id);
    if (!found) throw new Error('ไม่พบไฟล์สำรองข้อมูล');
    await createOfflineBackup('manual');
    await saveMaterialsStore(found.payload.materials);
    await saveRequisitionsStore(found.payload.requisitions);
    if (found.payload.users?.length > 0) {
      await saveUsersStore(found.payload.users);
    }
    if (found.payload.settings) {
      await saveSettingsStore(found.payload.settings);
    }
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'RESTORE_BACKUP',
      target: found.meta.fileName,
      detail: `กู้คืนข้อมูลจาก ${found.meta.fileName}`,
    });
    return { ok: true, restored: found.meta };
  },

  async getBackupSnapshot() {
    requireOfflineRole(['admin', 'warehouse']);
    const [materials, requisitions, users, settings] = await Promise.all([
      getMaterialsStore(),
      getRequisitionsStore(),
      getUsersStore(),
      getSettingsStore(),
    ]);
    const archive: BackupArchiveData = {
      version: 1,
      createdAt: new Date().toISOString(),
      trigger: 'manual',
      materials,
      requisitions,
      users,
      settings,
    };
    return { archive };
  },

  async importBackupArchive(archive: BackupArchiveData) {
    const actor = requireOfflineRole(['admin']);
    if (!archive || !Array.isArray(archive.materials) || !Array.isArray(archive.requisitions)) {
      throw new Error('โครงสร้างข้อมูลสำรองไม่ถูกต้อง');
    }
    await createOfflineBackup('manual');
    await saveMaterialsStore(archive.materials);
    await saveRequisitionsStore(archive.requisitions);
    if (Array.isArray(archive.users) && archive.users.length > 0) {
      await saveUsersStore(archive.users as StoredBrowserUser[]);
    }
    if (archive.settings) {
      await saveSettingsStore(archive.settings);
    }
    const meta = await createOfflineBackup('manual');
    await appendAuditLogStore({
      userId: actor.id,
      username: actor.username,
      role: actor.role,
      action: 'IMPORT_CLOUD_BACKUP',
      target: meta.fileName,
      detail: 'นำเข้าข้อมูลสำรองจาก Firebase Cloud / ไฟล์สำรอง',
    });
    return { ok: true, restored: meta };
  },

  async getAuditLogs() {
    requireOfflineRole(['admin']);
    const logs = await getAuditLogsStore();
    return { logs };
  },
};
