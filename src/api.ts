import { offlineEngine, type SharedFolderStatus } from './offlineEngine.ts';
import type {
  AuditLogEntry,
  BackupArchiveData,
  BackupMetadata,
  MaterialItem,
  PublicUser,
  RequisitionRecord,
  ServerFolderInfo,
  UserRole,
} from './types.ts';

export type RuntimeMode = 'server' | 'standalone';

const SERVER_URL_STORAGE_KEY = 'fm_wh_002_server_url';
const FORCE_STANDALONE_KEY = 'fm_wh_002_force_standalone';

function normalizeServerBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

function readStoredServerBaseUrl(): string {
  try {
    if (typeof window === 'undefined') return '';
    return normalizeServerBaseUrl(window.localStorage.getItem(SERVER_URL_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

function readForceStandalone(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(FORCE_STANDALONE_KEY) === 'true';
  } catch {
    return false;
  }
}

let memoryToken: string | null = null;
let runtimeMode: RuntimeMode =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'file:' || readForceStandalone())
    ? 'standalone'
    : 'server';

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function getRuntimeMode(): RuntimeMode {
  return runtimeMode;
}

function resolveApiUrl(path: string): string {
  const base = readStoredServerBaseUrl();
  if (!base) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(resolveApiUrl(url), { ...options, headers, cache: 'no-store' });
  if (!res.ok) {
    let errMsg = `เกิดข้อผิดพลาด (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) errMsg = data.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(errMsg);
  }
  return (await res.json()) as T;
}

async function downloadBlob(url: string, fallbackFileName: string): Promise<void> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(resolveApiUrl(url), { headers });
  if (!res.ok) {
    let errMsg = `ไม่สามารถดาวน์โหลดไฟล์ได้ (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) errMsg = data.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || fallbackFileName;
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export const api = {
  getRuntimeMode: (): RuntimeMode => runtimeMode,

  getServerBaseUrl: (): string => readStoredServerBaseUrl(),

  setServerBaseUrl: (url: string): string => {
    const normalized = normalizeServerBaseUrl(url);
    try {
      if (typeof window !== 'undefined') {
        if (normalized) {
          window.localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
        } else {
          window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
        }
        window.localStorage.removeItem(FORCE_STANDALONE_KEY);
      }
    } catch {
      // ignore storage errors
    }
    runtimeMode = 'server';
    return normalized;
  },

  enableStandaloneMode: (): void => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(FORCE_STANDALONE_KEY, 'true');
      }
    } catch {
      // ignore storage errors
    }
    runtimeMode = 'standalone';
  },

  enableServerMode: (): void => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(FORCE_STANDALONE_KEY);
      }
    } catch {
      // ignore storage errors
    }
    runtimeMode = 'server';
  },

  getSharedFolderStatus: (): Promise<SharedFolderStatus> => offlineEngine.initSharedHandle(),

  connectSharedFolder: (): Promise<SharedFolderStatus> => offlineEngine.connectSharedFolder(),

  reconnectSharedFolder: (): Promise<SharedFolderStatus> => offlineEngine.reconnectSharedFolder(),

  disconnectSharedFolder: (): Promise<void> => offlineEngine.disconnectSharedFolder(),

  importBackupFile: (file: File): Promise<BackupMetadata> => offlineEngine.importBackupFile(file),

  logout: (): void => {
    memoryToken = null;
    offlineEngine.logout();
  },

  getAuthStatus: async (): Promise<{
    needsBootstrap: boolean;
    hasEnvAdminPasscode: boolean;
    totalUsers: number;
  }> => {
    if (
      typeof window !== 'undefined' &&
      (window.location.protocol === 'file:' || readForceStandalone())
    ) {
      runtimeMode = 'standalone';
      return offlineEngine.getAuthStatus();
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(resolveApiUrl('/api/auth/status'), {
        signal: controller.signal,
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });

      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as {
          needsBootstrap?: boolean;
          hasEnvAdminPasscode?: boolean;
          totalUsers?: number;
        };
        if (typeof data.needsBootstrap === 'boolean' && typeof data.totalUsers === 'number') {
          runtimeMode = 'server';
          return {
            needsBootstrap: data.needsBootstrap,
            hasEnvAdminPasscode: Boolean(data.hasEnvAdminPasscode),
            totalUsers: data.totalUsers,
          };
        }
      }
      if (res.status === 404) {
        throw new Error(
          'เซิร์ฟเวอร์กลางตอบกลับไม่สมบูรณ์ (404) — URL นี้เปิดเฉพาะไฟล์หน้าเว็บ ยังไม่ได้รันเซิร์ฟเวอร์กลาง (Node.js /api)'
        );
      }
      throw new Error(`เซิร์ฟเวอร์กลางตอบกลับไม่สมบูรณ์ (${res.status})`);
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('เซิร์ฟเวอร์กลางตอบกลับไม่สมบูรณ์')) {
        throw err;
      }
      throw new Error(
        'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์กลางได้ กรุณาตรวจสอบการเชื่อมต่อเครือข่ายหรือเซิร์ฟเวอร์หลัก แล้วกดลองเชื่อมต่อใหม่'
      );
    } finally {
      clearTimeout(timer);
    }
  },

  bootstrapAdmin: (payload: { username: string; displayName: string; password: string }) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.bootstrapAdmin(payload);
    }
    return apiFetch<{ token: string; user: PublicUser }>('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login: (payload: { username: string; password: string }) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.login(payload);
    }
    return apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMe: () => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.getMe();
    }
    return apiFetch<{ user: PublicUser }>('/api/auth/me');
  },

  changePassword: (payload: { currentPassword: string; newPassword: string }) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.changePassword(payload);
    }
    return apiFetch<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getUsers: () => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.getUsers();
    }
    return apiFetch<{ users: PublicUser[] }>('/api/users');
  },

  createUser: (payload: {
    username: string;
    displayName: string;
    department: string;
    role: UserRole;
    password: string;
  }) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.createUser(payload);
    }
    return apiFetch<{ user: PublicUser }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateUser: (
    id: string,
    payload: Partial<{
      displayName: string;
      department: string;
      role: UserRole;
      active: boolean;
      newPassword: string;
    }>
  ) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.updateUser(id, payload);
    }
    return apiFetch<{ user: PublicUser }>(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getMaterials: (params?: { q?: string; category?: string; includeInactive?: boolean }) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.getMaterials(params);
    }
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.category) qs.set('category', params.category);
    if (params?.includeInactive) qs.set('includeInactive', 'true');
    const query = qs.toString();
    return apiFetch<{ materials: MaterialItem[]; totalCount: number; categories: string[] }>(
      `/api/materials${query ? `?${query}` : ''}`
    );
  },

  createMaterial: (payload: {
    code: string;
    name: string;
    unit: string;
    category?: string;
    stockQty?: number;
    minStock?: number;
    location?: string;
    notes?: string;
  }) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.createMaterial(payload);
    }
    return apiFetch<{ material: MaterialItem }>('/api/materials', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateMaterial: (id: string, payload: Partial<MaterialItem>) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.updateMaterial(id, payload);
    }
    return apiFetch<{ material: MaterialItem }>(`/api/materials/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  exportMaterialsExcel: () => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.exportMaterialsExcel();
    }
    return downloadBlob('/api/materials/export', 'raw_materials_master.xlsx');
  },

  getRequisitions: (params?: {
    q?: string;
    departmentType?: string;
    status?: string;
    formVariant?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.getRequisitions(params);
    }
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.departmentType) qs.set('departmentType', params.departmentType);
    if (params?.status) qs.set('status', params.status);
    if (params?.formVariant) qs.set('formVariant', params.formVariant);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    const query = qs.toString();
    return apiFetch<{ requisitions: RequisitionRecord[]; totalCount: number }>(
      `/api/requisitions${query ? `?${query}` : ''}`
    );
  },

  createRequisition: (payload: Partial<RequisitionRecord>) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.createRequisition(payload);
    }
    return apiFetch<{ requisition: RequisitionRecord }>('/api/requisitions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateRequisition: (id: string, payload: Partial<RequisitionRecord>) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.updateRequisition(id, payload);
    }
    return apiFetch<{ requisition: RequisitionRecord }>(`/api/requisitions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteRequisition: (id: string) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.deleteRequisition(id);
    }
    return apiFetch<{ ok: boolean }>(`/api/requisitions/${id}`, {
      method: 'DELETE',
    });
  },

  exportRequisitionsExcel: (params?: {
    q?: string;
    departmentType?: string;
    status?: string;
    formVariant?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.exportRequisitionsExcel(params);
    }
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.departmentType) qs.set('departmentType', params.departmentType);
    if (params?.status) qs.set('status', params.status);
    if (params?.formVariant) qs.set('formVariant', params.formVariant);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    const query = qs.toString();
    return downloadBlob(
      `/api/requisitions/export/excel${query ? `?${query}` : ''}`,
      'requisition_history.xlsx'
    );
  },

  exportSingleRequisitionExcel: (id: string, docNumber: string) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.exportSingleRequisitionExcel(id, docNumber);
    }
    return downloadBlob(`/api/requisitions/${id}/export/excel`, `FM-WH-002_${docNumber}.xlsx`);
  },

  getServerInfo: () => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.getServerInfo();
    }
    return apiFetch<{ info: ServerFolderInfo; backups: BackupMetadata[] }>('/api/server/info');
  },

  updateServerSettings: (payload: {
    autoBackupEnabled?: boolean;
    autoBackupHour?: number;
    retentionDays?: number;
  }) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.updateServerSettings(payload);
    }
    return apiFetch<{
      settings: { autoBackupEnabled: boolean; autoBackupHour: number; retentionDays: number };
      info: ServerFolderInfo;
    }>('/api/server/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  runManualBackup: () => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.runManualBackup();
    }
    return apiFetch<{ backup: BackupMetadata; backups: BackupMetadata[] }>('/api/backups/run', {
      method: 'POST',
    });
  },

  downloadBackup: (id: string, fileName: string) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.downloadBackup(id, fileName);
    }
    return downloadBlob(`/api/backups/${id}/download`, fileName);
  },

  getBackupSnapshot: () => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.getBackupSnapshot();
    }
    return apiFetch<{ archive: BackupArchiveData }>('/api/backups/snapshot');
  },

  importBackupArchive: (archive: BackupArchiveData) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.importBackupArchive(archive);
    }
    return apiFetch<{ ok: boolean; restored: BackupMetadata }>('/api/backups/import', {
      method: 'POST',
      body: JSON.stringify({ archive }),
    });
  },

  restoreBackup: (id: string) => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.restoreBackup(id);
    }
    return apiFetch<{ ok: boolean; restored: BackupMetadata }>(`/api/backups/${id}/restore`, {
      method: 'POST',
    });
  },

  getAuditLogs: () => {
    if (runtimeMode === 'standalone') {
      return offlineEngine.getAuditLogs();
    }
    return apiFetch<{ logs: AuditLogEntry[] }>('/api/audit-logs');
  },
};
