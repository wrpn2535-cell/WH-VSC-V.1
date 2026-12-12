import {
  buildMaterialsBlob,
  buildRequisitionHistoryBlob,
  buildSingleRequisitionBlob,
} from './browserExcel.ts';
import {
  buildFullFirebaseArchive,
  createFirebaseMaterial,
  createFirebaseRequisition,
  deleteFirebaseAllowedEmail,
  deleteFirebaseRequisition,
  getFirebaseAllowedEmails,
  getFirebaseAuditLogs,
  getFirebaseMaterials,
  getFirebaseOverviewStats,
  getFirebaseRequisitionById,
  getFirebaseRequisitions,
  getFirebaseUsers,
  importArchiveIntoFirebase,
  saveFirebaseAllowedEmail,
  signInFirebaseAccount,
  signOutFirebaseAccount,
  subscribeFirebaseSession,
  updateFirebaseMaterial,
  updateFirebaseRequisition,
  updateFirebaseUser,
} from './services/firebaseDb.ts';
import type {
  BackupArchiveData,
  MaterialItem,
  PublicUser,
  RequisitionRecord,
  UserRole,
} from './types.ts';

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  subscribeSession: (
    callback: (state: { ready: boolean; user: PublicUser | null; error?: string }) => void
  ) => subscribeFirebaseSession(callback),

  signInWithGoogle: () => signInFirebaseAccount(),

  logout: () => signOutFirebaseAccount(),

  getUsers: async () => ({ users: await getFirebaseUsers() }),

  updateUser: async (
    id: string,
    payload: Partial<{
      displayName: string;
      department: string;
      role: UserRole;
      active: boolean;
    }>
  ) => ({ user: await updateFirebaseUser(id, payload) }),

  getAllowedEmails: async () => ({
    allowedEmails: await getFirebaseAllowedEmails(),
  }),

  saveAllowedEmail: async (payload: {
    email: string;
    role: UserRole;
    department?: string;
    active?: boolean;
  }) => ({
    entry: await saveFirebaseAllowedEmail(payload),
  }),

  deleteAllowedEmail: async (emailKey: string) => {
    await deleteFirebaseAllowedEmail(emailKey);
    return { ok: true };
  },

  getMaterials: (params?: { q?: string; category?: string; includeInactive?: boolean }) =>
    getFirebaseMaterials(params),

  createMaterial: async (payload: {
    code: string;
    name: string;
    unit: string;
    category?: string;
    stockQty?: number;
    minStock?: number;
    location?: string;
    notes?: string;
  }) => ({ material: await createFirebaseMaterial(payload) }),

  updateMaterial: async (id: string, payload: Partial<MaterialItem>) => ({
    material: await updateFirebaseMaterial(id, payload),
  }),

  exportMaterialsExcel: async () => {
    const res = await getFirebaseMaterials({ includeInactive: true });
    const blob = await buildMaterialsBlob(res.materials);
    triggerBlobDownload(blob, 'raw_materials_master.xlsx');
  },

  getRequisitions: (params?: {
    q?: string;
    departmentType?: string;
    status?: string;
    formVariant?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => getFirebaseRequisitions(params),

  createRequisition: async (payload: Partial<RequisitionRecord>) => ({
    requisition: await createFirebaseRequisition(payload),
  }),

  updateRequisition: async (id: string, payload: Partial<RequisitionRecord>) => ({
    requisition: await updateFirebaseRequisition(id, payload),
  }),

  deleteRequisition: async (id: string) => {
    await deleteFirebaseRequisition(id);
    return { ok: true };
  },

  exportRequisitionsExcel: async (params?: {
    q?: string;
    departmentType?: string;
    status?: string;
    formVariant?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => {
    const res = await getFirebaseRequisitions(params);
    const blob = await buildRequisitionHistoryBlob(res.requisitions);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerBlobDownload(blob, `requisition_history_${stamp}.xlsx`);
  },

  exportSingleRequisitionExcel: async (id: string, docNumber: string) => {
    const rec = await getFirebaseRequisitionById(id);
    const blob = await buildSingleRequisitionBlob(rec);
    const safeDoc = (docNumber || rec.docNumber || id).replace(/[^a-zA-Z0-9_-]/g, '_');
    triggerBlobDownload(blob, `FM-WH-002_${safeDoc}.xlsx`);
  },

  getFirebaseOverview: () => getFirebaseOverviewStats(),

  getBackupSnapshot: async () => ({
    archive: await buildFullFirebaseArchive(),
  }),

  importBackupArchive: async (archive: BackupArchiveData) => ({
    ok: true,
    restored: await importArchiveIntoFirebase(archive),
  }),

  getAuditLogs: async () => ({
    logs: await getFirebaseAuditLogs(),
  }),
};
