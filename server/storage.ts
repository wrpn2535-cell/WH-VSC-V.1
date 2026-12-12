import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLogEntry,
  BackupArchiveData,
  BackupMetadata,
  MaterialItem,
  RequisitionRecord,
  ServerFolderInfo,
} from '../src/types.ts';
import type { StoredUser } from './auth.ts';

export interface ServerSettings {
  autoBackupEnabled: boolean;
  autoBackupHour: number;
  retentionDays: number;
}

export interface BackupArchivePayload extends BackupArchiveData {
  version: 1;
  createdAt: string;
  trigger: 'auto' | 'manual';
  materials: MaterialItem[];
  requisitions: RequisitionRecord[];
  users: StoredUser[];
  settings: ServerSettings;
}

const DEFAULT_SETTINGS: ServerSettings = {
  autoBackupEnabled: true,
  autoBackupHour: 18,
  retentionDays: 90,
};

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  ensureDir(dir);
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const RM_DATA_DIR = 'V:\\7. DATA raw material\\RM';
export const COMPANY_SERVER_DIR = 'V:\\7. DATA raw material\\RM\\server';

export class OfficeServerStorage {
  public readonly rootDir: string;
  public readonly materialsDir: string;
  public readonly requisitionsDir: string;
  public readonly requisitionDocsDir: string;
  public readonly usersDir: string;
  public readonly auditDir: string;
  public readonly backupsDir: string;
  public readonly configDir: string;

  private readonly materialsFile: string;
  private readonly requisitionsFile: string;
  private readonly usersFile: string;
  private readonly auditFile: string;
  private readonly backupIndexFile: string;
  private readonly settingsFile: string;

  private backupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(customRoot?: string) {
    const envDir = process.env.DATA_DIR?.trim();
    const defaultWinServerDir =
      process.platform === 'win32'
        ? fs.existsSync(COMPANY_SERVER_DIR)
          ? path.join(COMPANY_SERVER_DIR, 'office_server_data')
          : fs.existsSync(RM_DATA_DIR)
          ? path.join(RM_DATA_DIR, 'office_server_data')
          : './office_server_data'
        : './office_server_data';
    const rawDir = customRoot || (envDir ? envDir : defaultWinServerDir);
    this.rootDir = path.resolve(process.cwd(), rawDir);
    this.materialsDir = path.join(this.rootDir, 'materials');
    this.requisitionsDir = path.join(this.rootDir, 'requisitions');
    this.requisitionDocsDir = path.join(this.requisitionsDir, 'docs');
    this.usersDir = path.join(this.rootDir, 'users');
    this.auditDir = path.join(this.rootDir, 'audit_logs');
    this.backupsDir = path.join(this.rootDir, 'backups');
    this.configDir = path.join(this.rootDir, 'config');

    this.materialsFile = path.join(this.materialsDir, 'materials.json');
    this.requisitionsFile = path.join(this.requisitionsDir, 'requisitions.json');
    this.usersFile = path.join(this.usersDir, 'users.json');
    this.auditFile = path.join(this.auditDir, 'audit.jsonl');
    this.backupIndexFile = path.join(this.backupsDir, 'index.json');
    this.settingsFile = path.join(this.configDir, 'settings.json');
  }

  public getRmMirrorBackupDir(): string | null {
    const envRm = process.env.RM_BACKUP_DIR?.trim();
    if (envRm) {
      return path.resolve(process.cwd(), envRm);
    }
    if (process.platform === 'win32' && fs.existsSync(RM_DATA_DIR)) {
      return path.join(RM_DATA_DIR, 'backups');
    }
    const workspaceRm = path.resolve(process.cwd(), RM_DATA_DIR);
    if (fs.existsSync(workspaceRm)) {
      return path.join(workspaceRm, 'backups');
    }
    return null;
  }

  public init(seedMaterials: MaterialItem[]): void {
    ensureDir(this.rootDir);
    ensureDir(this.materialsDir);
    ensureDir(this.requisitionsDir);
    ensureDir(this.requisitionDocsDir);
    ensureDir(this.usersDir);
    ensureDir(this.auditDir);
    ensureDir(this.backupsDir);
    ensureDir(this.configDir);

    if (!fs.existsSync(this.materialsFile)) {
      writeJsonAtomic(this.materialsFile, seedMaterials);
    }
    if (!fs.existsSync(this.requisitionsFile)) {
      writeJsonAtomic(this.requisitionsFile, []);
    }
    if (!fs.existsSync(this.usersFile)) {
      writeJsonAtomic(this.usersFile, []);
    }
    if (!fs.existsSync(this.backupIndexFile)) {
      writeJsonAtomic(this.backupIndexFile, []);
    }
    if (!fs.existsSync(this.settingsFile)) {
      writeJsonAtomic(this.settingsFile, DEFAULT_SETTINGS);
    }
    if (!fs.existsSync(this.auditFile)) {
      fs.writeFileSync(this.auditFile, '', 'utf8');
    }

    this.ensureDailyBackup();
    this.startAutoBackupScheduler();
  }

  public getSettings(): ServerSettings {
    return readJsonSafe<ServerSettings>(this.settingsFile, DEFAULT_SETTINGS);
  }

  public saveSettings(next: Partial<ServerSettings>): ServerSettings {
    const current = this.getSettings();
    const updated: ServerSettings = {
      autoBackupEnabled:
        typeof next.autoBackupEnabled === 'boolean'
          ? next.autoBackupEnabled
          : current.autoBackupEnabled,
      autoBackupHour:
        typeof next.autoBackupHour === 'number' &&
        next.autoBackupHour >= 0 &&
        next.autoBackupHour <= 23
          ? Math.floor(next.autoBackupHour)
          : current.autoBackupHour,
      retentionDays:
        typeof next.retentionDays === 'number' &&
        next.retentionDays >= 7 &&
        next.retentionDays <= 365
          ? Math.floor(next.retentionDays)
          : current.retentionDays,
    };
    writeJsonAtomic(this.settingsFile, updated);
    return updated;
  }

  public getMaterials(): MaterialItem[] {
    return readJsonSafe<MaterialItem[]>(this.materialsFile, []);
  }

  public saveMaterials(items: MaterialItem[]): void {
    writeJsonAtomic(this.materialsFile, items);
  }

  public getRequisitions(): RequisitionRecord[] {
    return readJsonSafe<RequisitionRecord[]>(this.requisitionsFile, []);
  }

  public saveRequisitions(records: RequisitionRecord[]): void {
    writeJsonAtomic(this.requisitionsFile, records);
  }

  public saveRequisitionSnapshot(record: RequisitionRecord): void {
    const safeName = record.docNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetPath = path.resolve(this.requisitionDocsDir, `${safeName}.json`);
    if (!targetPath.startsWith(this.requisitionDocsDir + path.sep)) {
      throw new Error('Invalid requisition file path');
    }
    writeJsonAtomic(targetPath, record);
  }

  public getUsers(): StoredUser[] {
    return readJsonSafe<StoredUser[]>(this.usersFile, []);
  }

  public saveUsers(users: StoredUser[]): void {
    writeJsonAtomic(this.usersFile, users);
  }

  public appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): void {
    const record: AuditLogEntry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      ...entry,
    };
    fs.appendFileSync(this.auditFile, `${JSON.stringify(record)}\n`, 'utf8');
  }

  public getAuditLogs(limit = 150): AuditLogEntry[] {
    if (!fs.existsSync(this.auditFile)) return [];
    const lines = fs
      .readFileSync(this.auditFile, 'utf8')
      .split('\n')
      .filter((line) => line.trim().length > 0);
    const slice = lines.slice(-limit).reverse();
    const parsed: AuditLogEntry[] = [];
    for (const line of slice) {
      try {
        parsed.push(JSON.parse(line) as AuditLogEntry);
      } catch {
        // skip malformed line
      }
    }
    return parsed;
  }

  public getBackupList(): BackupMetadata[] {
    return readJsonSafe<BackupMetadata[]>(this.backupIndexFile, []);
  }

  public getTodayDateKey(date = new Date()): string {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  public buildCurrentArchive(trigger: 'auto' | 'manual' = 'manual'): BackupArchivePayload {
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      trigger,
      materials: this.getMaterials(),
      requisitions: this.getRequisitions(),
      users: this.getUsers(),
      settings: this.getSettings(),
    };
  }

  public createBackup(trigger: 'auto' | 'manual'): BackupMetadata {
    const now = new Date();
    const folderName = this.getTodayDateKey(now);
    const timePart = [
      String(now.getHours()).padStart(2, '0'),
      String(now.getMinutes()).padStart(2, '0'),
      String(now.getSeconds()).padStart(2, '0'),
    ].join('');
    const fileName = `backup_${folderName}_${timePart}_${trigger}.json`;

    const dayDir = path.resolve(this.backupsDir, folderName);
    if (!dayDir.startsWith(this.backupsDir + path.sep)) {
      throw new Error('Invalid backup directory path');
    }
    ensureDir(dayDir);

    const archive = this.buildCurrentArchive(trigger);
    archive.createdAt = now.toISOString();

    const filePath = path.resolve(dayDir, fileName);
    if (!filePath.startsWith(dayDir + path.sep)) {
      throw new Error('Invalid backup file path');
    }

    const serialized = JSON.stringify(archive, null, 2);
    fs.writeFileSync(filePath, serialized, 'utf8');
    const stats = fs.statSync(filePath);

    const meta: BackupMetadata = {
      id: crypto.randomUUID(),
      folderName,
      fileName,
      createdAt: now.toISOString(),
      trigger,
      totalMaterials: archive.materials.length,
      totalRequisitions: archive.requisitions.length,
      totalUsers: archive.users.length,
      sizeBytes: stats.size,
    };

    const existing = this.getBackupList();
    const nextList = [meta, ...existing];
    writeJsonAtomic(this.backupIndexFile, nextList);

    // Mirror backup into V:\7. DATA raw material\RM\backups when available
    const rmMirrorBase = this.getRmMirrorBackupDir();
    if (rmMirrorBase && rmMirrorBase !== this.backupsDir) {
      try {
        const rmDayDir = path.resolve(rmMirrorBase, folderName);
        if (rmDayDir.startsWith(rmMirrorBase + path.sep)) {
          ensureDir(rmDayDir);
          fs.writeFileSync(path.join(rmDayDir, fileName), serialized, 'utf8');
          writeJsonAtomic(path.join(rmMirrorBase, 'index.json'), nextList);
        }
      } catch {
        // do not block server operation if network mirror drive is temporarily unreachable
      }
    }

    this.pruneOldBackups(archive.settings.retentionDays);
    return meta;
  }

  public resolveBackupFilePath(backupId: string): { path: string; meta: BackupMetadata } | null {
    const list = this.getBackupList();
    const meta = list.find((b) => b.id === backupId);
    if (!meta) return null;

    const targetPath = path.resolve(this.backupsDir, meta.folderName, meta.fileName);
    if (!targetPath.startsWith(this.backupsDir + path.sep)) {
      return null;
    }
    if (!fs.existsSync(targetPath)) return null;
    return { path: targetPath, meta };
  }

  public getBackupArchive(
    backupId: string
  ): { meta: BackupMetadata; archive: BackupArchivePayload } | null {
    const found = this.resolveBackupFilePath(backupId);
    if (!found) return null;
    const raw = fs.readFileSync(found.path, 'utf8');
    const archive = JSON.parse(raw) as BackupArchivePayload;
    return { meta: found.meta, archive };
  }

  public restoreArchivePayload(parsed: BackupArchiveData): BackupMetadata {
    if (!parsed || !Array.isArray(parsed.materials) || !Array.isArray(parsed.requisitions)) {
      throw new Error('รูปแบบไฟล์สำรองข้อมูลไม่ถูกต้อง');
    }

    // Create a safety snapshot before restoring
    this.createBackup('manual');

    writeJsonAtomic(this.materialsFile, parsed.materials);
    writeJsonAtomic(this.requisitionsFile, parsed.requisitions);
    for (const reqRecord of parsed.requisitions) {
      this.saveRequisitionSnapshot(reqRecord);
    }
    if (Array.isArray(parsed.users) && parsed.users.length > 0) {
      writeJsonAtomic(this.usersFile, parsed.users as StoredUser[]);
    }
    if (parsed.settings) {
      this.saveSettings(parsed.settings);
    }
    return this.createBackup('manual');
  }

  public restoreBackup(backupId: string): BackupMetadata {
    const found = this.resolveBackupFilePath(backupId);
    if (!found) {
      throw new Error('ไม่พบไฟล์สำรองข้อมูลที่ระบุ');
    }
    const raw = fs.readFileSync(found.path, 'utf8');
    const parsed = JSON.parse(raw) as BackupArchivePayload;
    this.restoreArchivePayload(parsed);
    return found.meta;
  }

  public ensureDailyBackup(): void {
    const settings = this.getSettings();
    if (!settings.autoBackupEnabled) return;

    const todayKey = this.getTodayDateKey();
    const list = this.getBackupList();
    const hasTodayAuto = list.some((b) => b.folderName === todayKey && b.trigger === 'auto');
    if (!hasTodayAuto) {
      this.createBackup('auto');
    }
  }

  private startAutoBackupScheduler(): void {
    if (this.backupTimer) {
      clearInterval(this.backupTimer);
    }
    // Check every 15 minutes whether today's scheduled automatic backup has run
    this.backupTimer = setInterval(() => {
      try {
        const settings = this.getSettings();
        if (!settings.autoBackupEnabled) return;
        const now = new Date();
        const todayKey = this.getTodayDateKey(now);
        const list = this.getBackupList();
        const hasTodayAuto = list.some((b) => b.folderName === todayKey && b.trigger === 'auto');
        if (!hasTodayAuto && now.getHours() >= settings.autoBackupHour) {
          this.createBackup('auto');
        }
      } catch {
        // ignore transient scheduler errors
      }
    }, 15 * 60 * 1000);
    this.backupTimer.unref();
  }

  private pruneOldBackups(retentionDays: number): void {
    const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const list = this.getBackupList();
    const kept: BackupMetadata[] = [];

    for (const item of list) {
      const createdMs = new Date(item.createdAt).getTime();
      if (Number.isFinite(createdMs) && createdMs < cutoffMs) {
        const targetPath = path.resolve(this.backupsDir, item.folderName, item.fileName);
        if (targetPath.startsWith(this.backupsDir + path.sep) && fs.existsSync(targetPath)) {
          fs.unlinkSync(targetPath);
        }
      } else {
        kept.push(item);
      }
    }
    if (kept.length !== list.length) {
      writeJsonAtomic(this.backupIndexFile, kept);
    }
  }

  public getFolderInfo(): ServerFolderInfo {
    const settings = this.getSettings();
    const backups = this.getBackupList();
    const todayKey = this.getTodayDateKey();

    const countFiles = (dirPath: string): number => {
      if (!fs.existsSync(dirPath)) return 0;
      let count = 0;
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory()) {
          count += countFiles(path.join(dirPath, entry.name));
        } else {
          count += 1;
        }
      }
      return count;
    };

    return {
      rootDir: this.rootDir,
      rmMirrorDir: this.getRmMirrorBackupDir() || RM_DATA_DIR,
      subfolders: [
        {
          name: 'materials',
          path: this.materialsDir,
          fileCount: countFiles(this.materialsDir),
          description: 'ฐานข้อมูลรายการวัตถุดิบหลัก (Master Data)',
        },
        {
          name: 'requisitions',
          path: this.requisitionsDir,
          fileCount: countFiles(this.requisitionsDir),
          description: 'ข้อมูลใบเบิกวัตถุดิบและไฟล์แยกตามเลขที่เอกสาร',
        },
        {
          name: 'users',
          path: this.usersDir,
          fileCount: countFiles(this.usersDir),
          description: 'บัญชีผู้ใช้งานและสิทธิ์การเข้าถึงระบบ (RBAC)',
        },
        {
          name: 'backups',
          path: this.backupsDir,
          fileCount: countFiles(this.backupsDir),
          description: 'โฟลเดอร์สำรองข้อมูลอัตโนมัติรายวันแยกตามวันที่',
        },
        {
          name: 'audit_logs',
          path: this.auditDir,
          fileCount: countFiles(this.auditDir),
          description: 'บันทึกประวัติการใช้งานและความปลอดภัย (Audit Trail)',
        },
      ],
      autoBackupEnabled: settings.autoBackupEnabled,
      autoBackupHour: settings.autoBackupHour,
      retentionDays: settings.retentionDays,
      lastBackupAt: backups.length > 0 ? backups[0].createdAt : null,
      todayBackupExists: backups.some((b) => b.folderName === todayKey),
    };
  }
}
