import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { buildSeedMaterials, deriveMaterialCategory } from '../../server/seedMaterials.ts';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase.ts';
import type {
  AllowedEmailEntry,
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
  UserRole,
} from '../types.ts';

const ADMIN_EMAIL = 'wrpn2535@gmail.com';
const VALID_ROLES: UserRole[] = ['admin', 'warehouse', 'production', 'qa'];
const VALID_DEPTS: DepartmentType[] = ['production', 'rd', 'other'];
const VALID_VARIANTS: FormVariant[] = ['long', 'short'];
const VALID_STATUSES: RequisitionStatus[] = [
  'draft',
  'pending_approval',
  'approved',
  'issued',
  'qa_verified',
  'cancelled',
];

function sanitizeId(raw: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function emailToKey(rawEmail: string): string {
  const normalized = (rawEmail || '').trim().toLowerCase();
  return normalized.replace(/[^a-z0-9_-]/g, '_').slice(0, 128) || 'invalid_email';
}

function sanitizeText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    try {
      return (val as Timestamp).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function formatTodayBuddhistDate(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const beYear = now.getFullYear() + 543;
  return `${dd}/${mm}/${beYear}`;
}

function normalizeItems(rawItems: unknown): RequisitionLineItem[] {
  if (!Array.isArray(rawItems)) return [];
  const cleaned: RequisitionLineItem[] = [];
  rawItems.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const item = raw as Record<string, unknown>;
    const materialCode = sanitizeText(item.materialCode, 60);
    const materialName = sanitizeText(item.materialName, 300);
    const quantity = sanitizeText(String(item.quantity ?? ''), 40);
    if (!materialCode && !materialName && !quantity) return;
    cleaned.push({
      lineNo: idx + 1,
      materialCode,
      materialName,
      quantity,
      unit: sanitizeText(item.unit, 30) || 'KG',
      sets: sanitizeText(String(item.sets ?? ''), 30),
      lot: sanitizeText(item.lot, 80),
      weigherSign: sanitizeText(item.weigherSign, 80),
      qaLineSign: sanitizeText(item.qaLineSign, 80),
    });
  });
  return cleaned.slice(0, 100).map((item, i) => ({ ...item, lineNo: i + 1 }));
}

const sessionProfileCache = new Map<string, PublicUser>();

function requireVerifiedFirebaseUser(): FirebaseUser {
  const u = auth.currentUser;
  if (!u) {
    throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชี Google ก่อนใช้งาน');
  }
  if (!u.emailVerified) {
    throw new Error('บัญชี Google นี้ยังไม่ได้ยืนยันอีเมล');
  }
  return u;
}

async function requireFreshFirebaseAuth(): Promise<FirebaseUser> {
  await auth.authStateReady();
  const u = requireVerifiedFirebaseUser();
  try {
    await u.getIdToken();
  } catch {
    sessionProfileCache.clear();
    await signOut(auth).catch(() => undefined);
    throw new Error('เซสชัน Google หมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
  }
  if (!auth.currentUser || auth.currentUser.uid !== u.uid) {
    throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชี Google ก่อนใช้งาน');
  }
  return auth.currentUser;
}

function handleAuthGuardedFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (!auth.currentUser) {
    throw new Error('ออกจากระบบแล้ว กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
  }
  handleFirestoreError(error, operationType, path);
}

function mapUserDoc(uid: string, data: Record<string, unknown>): PublicUser {
  const email = sanitizeText(data.email, 200);
  const role: UserRole = VALID_ROLES.includes(data.role as UserRole)
    ? (data.role as UserRole)
    : 'production';
  return {
    id: uid,
    username: email || uid,
    displayName: sanitizeText(data.displayName, 120) || email || 'ผู้ใช้งาน',
    department: sanitizeText(data.department, 120) || 'ฝ่ายผลิต',
    role,
    active: typeof data.active === 'boolean' ? data.active : true,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

async function loadWhitelistMatch(email: string): Promise<AllowedEmailEntry | null> {
  const normalized = sanitizeText(email, 200).toLowerCase();
  if (!normalized || !normalized.includes('@')) return null;
  const emailKey = emailToKey(normalized);
  const path = `allowedEmails/${emailKey}`;
  try {
    const snap = await getDoc(doc(db, 'allowedEmails', emailKey));
    if (!snap.exists()) return null;
    const data = snap.data();
    const docEmail = sanitizeText(data.email, 200).toLowerCase();
    if (docEmail !== normalized) return null;
    return {
      emailKey,
      email: docEmail,
      role: VALID_ROLES.includes(data.role as UserRole) ? (data.role as UserRole) : 'production',
      department: sanitizeText(data.department, 120) || 'ฝ่ายผลิต',
      active: typeof data.active === 'boolean' ? data.active : false,
      addedBy: sanitizeText(data.addedBy, 128),
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

const pendingProfileLoads = new Map<string, Promise<PublicUser>>();

async function ensureAndLoadUserProfile(fbUser: FirebaseUser, forceRefresh = false): Promise<PublicUser> {
  if (!fbUser.emailVerified) {
    throw new Error('บัญชี Google นี้ยังไม่ได้ยืนยันอีเมล จึงไม่สามารถเข้าสู่ระบบได้');
  }

  const uid = sanitizeId(fbUser.uid);
  if (!forceRefresh) {
    const cached = sessionProfileCache.get(uid);
    if (cached && auth.currentUser?.uid === fbUser.uid) {
      return cached;
    }
  }

  const existingPromise = pendingProfileLoads.get(uid);
  if (existingPromise) {
    return existingPromise;
  }

  const loadPromise = (async (): Promise<PublicUser> => {
    await auth.authStateReady();
    if (!auth.currentUser || auth.currentUser.uid !== fbUser.uid) {
      throw new Error('ออกจากระบบแล้ว กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
    }
    try {
      await fbUser.getIdToken();
    } catch {
      throw new Error('เซสชัน Google หมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
    }

    const email = sanitizeText(fbUser.email || '', 200);
    const normalizedEmail = email.toLowerCase();
    const isPrimaryAdmin = normalizedEmail === ADMIN_EMAIL;
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);

    let snap;
    try {
      snap = await getDoc(userRef);
    } catch (error) {
      handleAuthGuardedFirestoreError(error, OperationType.GET, userPath);
    }

    if (!snap.exists()) {
      const whitelist = isPrimaryAdmin ? null : await loadWhitelistMatch(normalizedEmail);
      const isWhitelisted = Boolean(whitelist && whitelist.active);
      const initialActive = isPrimaryAdmin || isWhitelisted;
      const initialRole: UserRole = isPrimaryAdmin
        ? 'admin'
        : isWhitelisted && whitelist
        ? whitelist.role
        : 'production';
      const initialDept = isPrimaryAdmin
        ? 'ผู้ดูแลระบบ'
        : isWhitelisted && whitelist
        ? whitelist.department
        : 'รออนุมัติสิทธิ์จาก Admin';
      const displayName = sanitizeText(fbUser.displayName || email || 'ผู้ใช้งาน', 120) || 'ผู้ใช้งาน';

      try {
        await setDoc(userRef, {
          uid,
          email: normalizedEmail || email,
          displayName,
          department: initialDept,
          role: initialRole,
          active: initialActive,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      }

      if (initialActive && initialRole === 'admin') {
        const adminPath = `admins/${uid}`;
        const adminRef = doc(db, 'admins', uid);
        try {
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, {
              uid,
              email: normalizedEmail || email,
              grantedBy: uid,
              createdAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, adminPath);
        }
      }

      if (!initialActive) {
        await signOut(auth);
        throw new Error(
          `บัญชี Google (${email || uid}) ยังไม่ได้รับอนุญาตจาก Admin — ระบบปิดกั้นการเข้าถึงข้อมูลความลับทั้งหมด กรุณาแจ้งผู้ดูแลระบบ (${ADMIN_EMAIL}) เพื่ออนุมัติสิทธิ์ก่อนใช้งาน`
        );
      }

      const nowIso = new Date().toISOString();
      const createdProfile: PublicUser = {
        id: uid,
        username: email || uid,
        displayName,
        department: initialDept,
        role: initialRole,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      sessionProfileCache.set(uid, createdProfile);
      return createdProfile;
    }

    const profile = mapUserDoc(uid, snap.data());

    if (!profile.active && !isPrimaryAdmin) {
      const whitelist = await loadWhitelistMatch(normalizedEmail);
      if (whitelist && whitelist.active) {
        try {
          await updateDoc(userRef, {
            role: whitelist.role,
            department: whitelist.department || profile.department,
            active: true,
            updatedAt: serverTimestamp(),
          });
          profile.role = whitelist.role;
          profile.department = whitelist.department || profile.department;
          profile.active = true;
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, userPath);
        }
      } else {
        await signOut(auth);
        throw new Error(
          `บัญชี Google (${profile.username}) ยังไม่ได้รับอนุญาตหรือถูกระงับสิทธิ์ กรุณาติดต่อผู้ดูแลระบบ (${ADMIN_EMAIL})`
        );
      }
    }

    if (isPrimaryAdmin && (profile.role !== 'admin' || !profile.active)) {
      try {
        await updateDoc(userRef, {
          role: 'admin',
          active: true,
          updatedAt: serverTimestamp(),
        });
        profile.role = 'admin';
        profile.active = true;
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
    }

    if (profile.active && (isPrimaryAdmin || profile.role === 'admin')) {
      const adminPath = `admins/${uid}`;
      const adminRef = doc(db, 'admins', uid);
      try {
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            email: normalizedEmail || email,
            grantedBy: uid,
            createdAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, adminPath);
      }
    }

    sessionProfileCache.set(uid, profile);
    return profile;
  })();

  pendingProfileLoads.set(uid, loadPromise);
  try {
    return await loadPromise;
  } finally {
    pendingProfileLoads.delete(uid);
  }
}

async function appendAuditLog(
  user: PublicUser,
  action: string,
  target: string,
  detail: string
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const logId = sanitizeId(`log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `auditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      timestamp: serverTimestamp(),
      userId: sanitizeId(fbUser.uid),
      username: sanitizeText(user.username || fbUser.email || fbUser.uid, 200),
      role: sanitizeText(user.role, 30),
      action: sanitizeText(action, 80) || 'EVENT',
      target: sanitizeText(target, 200),
      detail: sanitizeText(detail, 500),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeFirebaseSession(
  callback: (state: { ready: boolean; user: PublicUser | null; error?: string }) => void
): () => void {
  return onAuthStateChanged(auth, (fbUser) => {
    if (!fbUser) {
      sessionProfileCache.clear();
      callback({ ready: true, user: null });
      return;
    }
    void ensureAndLoadUserProfile(fbUser, true)
      .then((profile) => {
        if (auth.currentUser?.uid !== fbUser.uid) {
          sessionProfileCache.clear();
          callback({ ready: true, user: null });
          return;
        }
        callback({ ready: true, user: profile });
      })
      .catch((err) => {
        sessionProfileCache.clear();
        callback({
          ready: true,
          user: null,
          error: err instanceof Error ? err.message : 'ไม่สามารถโหลดโปรไฟล์ผู้ใช้งานจาก Firebase ได้',
        });
      });
  });
}

export async function signInFirebaseAccount(): Promise<PublicUser> {
  const result = await signInWithPopup(auth, googleProvider);
  const profile = await ensureAndLoadUserProfile(result.user, true);
  await appendAuditLog(profile, 'LOGIN', 'auth', `เข้าสู่ระบบด้วย Google (${profile.role})`);
  return profile;
}

export async function signOutFirebaseAccount(): Promise<void> {
  sessionProfileCache.clear();
  await signOut(auth);
}

// ---------- Users & RBAC ----------
export async function getFirebaseUsers(): Promise<PublicUser[]> {
  requireVerifiedFirebaseUser();
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200)));
    return snap.docs.map((d) => mapUserDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateFirebaseUser(
  id: string,
  payload: Partial<{
    displayName: string;
    department: string;
    role: UserRole;
    active: boolean;
  }>
): Promise<PublicUser> {
  const fbUser = requireVerifiedFirebaseUser();
  const currentProfile = await ensureAndLoadUserProfile(fbUser);
  const safeId = sanitizeId(id);
  const userPath = `users/${safeId}`;
  const userRef = doc(db, 'users', safeId);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    throw new Error('ไม่พบผู้ใช้งานที่ระบุในฐานข้อมูล Firebase');
  }

  const prev = snap.data();
  const prevRole = (VALID_ROLES.includes(prev.role as UserRole)
    ? prev.role
    : 'production') as UserRole;
  const nextRole =
    payload.role && VALID_ROLES.includes(payload.role) ? payload.role : prevRole;
  const email = sanitizeText(prev.email, 200);
  const nextDisplayName =
    payload.displayName !== undefined
      ? sanitizeText(payload.displayName, 120) || sanitizeText(prev.displayName, 120)
      : sanitizeText(prev.displayName, 120);
  const nextDepartment =
    payload.department !== undefined
      ? sanitizeText(payload.department, 120)
      : sanitizeText(prev.department, 120);
  const nextActive =
    email.toLowerCase() === ADMIN_EMAIL
      ? true
      : typeof payload.active === 'boolean'
      ? payload.active
      : Boolean(prev.active);

  try {
    const batch = writeBatch(db);
    if (prev.createdAt) {
      batch.update(userRef, {
        displayName: nextDisplayName,
        department: nextDepartment,
        role: nextRole,
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userRef, {
        uid: safeId,
        email,
        displayName: nextDisplayName,
        department: nextDepartment,
        role: nextRole,
        active: nextActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const adminRef = doc(db, 'admins', safeId);
    if (nextRole === 'admin') {
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        batch.set(adminRef, {
          uid: safeId,
          email,
          grantedBy: sanitizeId(fbUser.uid),
          createdAt: serverTimestamp(),
        });
      }
    } else if (prevRole === 'admin' && email.toLowerCase() !== ADMIN_EMAIL) {
      batch.delete(adminRef);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  const updated: PublicUser = {
    id: safeId,
    username: email || safeId,
    displayName: nextDisplayName,
    department: nextDepartment,
    role: nextRole,
    active: nextActive,
    createdAt: toIso(prev.createdAt),
    updatedAt: new Date().toISOString(),
  };

  await appendAuditLog(
    currentProfile,
    'UPDATE_USER',
    updated.username,
    `ปรับสิทธิ์เป็น ${updated.role} (${updated.active ? 'เปิดใช้งาน' : 'ระงับสิทธิ์'})`
  );
  return updated;
}

export async function getFirebaseAllowedEmails(): Promise<AllowedEmailEntry[]> {
  requireVerifiedFirebaseUser();
  const path = 'allowedEmails';
  try {
    const snap = await getDocs(
      query(collection(db, 'allowedEmails'), orderBy('updatedAt', 'desc'), limit(200))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        emailKey: d.id,
        email: sanitizeText(data.email, 200),
        role: VALID_ROLES.includes(data.role as UserRole) ? (data.role as UserRole) : 'production',
        department: sanitizeText(data.department, 120) || 'ฝ่ายผลิต',
        active: typeof data.active === 'boolean' ? data.active : true,
        addedBy: sanitizeText(data.addedBy, 128),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirebaseAllowedEmail(payload: {
  email: string;
  role: UserRole;
  department?: string;
  active?: boolean;
}): Promise<AllowedEmailEntry> {
  const fbUser = requireVerifiedFirebaseUser();
  const currentProfile = await ensureAndLoadUserProfile(fbUser);
  const normalized = sanitizeText(payload.email, 200).toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error('กรุณาระบุอีเมล Google ที่ถูกต้อง');
  }
  const emailKey = emailToKey(normalized);
  const role: UserRole = VALID_ROLES.includes(payload.role) ? payload.role : 'production';
  const department = sanitizeText(payload.department, 120) || 'ฝ่ายผลิต';
  const active = typeof payload.active === 'boolean' ? payload.active : true;
  const path = `allowedEmails/${emailKey}`;
  const ref = doc(db, 'allowedEmails', emailKey);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (snap.exists()) {
      await updateDoc(ref, {
        role,
        department,
        active,
        addedBy: sanitizeId(fbUser.uid),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        emailKey,
        email: normalized,
        role,
        department,
        active,
        addedBy: sanitizeId(fbUser.uid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  await appendAuditLog(
    currentProfile,
    'ALLOW_EMAIL',
    normalized,
    `กำหนดสิทธิ์อีเมล ${normalized} เป็น ${role} (${active ? 'อนุญาต' : 'ระงับ'})`
  );

  const nowIso = new Date().toISOString();
  return {
    emailKey,
    email: normalized,
    role,
    department,
    active,
    addedBy: sanitizeId(fbUser.uid),
    createdAt: snap.exists() ? toIso(snap.data().createdAt) : nowIso,
    updatedAt: nowIso,
  };
}

export async function deleteFirebaseAllowedEmail(emailKey: string): Promise<void> {
  const fbUser = requireVerifiedFirebaseUser();
  const currentProfile = await ensureAndLoadUserProfile(fbUser);
  const safeKey = sanitizeId(emailKey);
  const path = `allowedEmails/${safeKey}`;
  try {
    await deleteDoc(doc(db, 'allowedEmails', safeKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  await appendAuditLog(currentProfile, 'REMOVE_ALLOWED_EMAIL', safeKey, `ลบอีเมลออกจากรายการอนุญาต`);
}

// ---------- Materials Catalog ----------
function mapMaterialDoc(id: string, data: Record<string, unknown>): MaterialItem {
  return {
    id,
    code: sanitizeText(data.code, 80),
    name: sanitizeText(data.name, 300),
    unit: sanitizeText(data.unit, 40) || 'KG',
    category: sanitizeText(data.category, 120) || deriveMaterialCategory(String(data.code || '')),
    stockQty: Number.isFinite(Number(data.stockQty)) ? Math.max(0, Number(data.stockQty)) : 0,
    minStock: Number.isFinite(Number(data.minStock)) ? Math.max(0, Number(data.minStock)) : 0,
    location: sanitizeText(data.location, 120) || 'คลังวัตถุดิบหลัก',
    notes: sanitizeText(data.notes, 400),
    active: typeof data.active === 'boolean' ? data.active : true,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
    updatedBy: sanitizeText(data.updatedBy, 120) || 'คลังวัตถุดิบ',
  };
}

async function loadMergedMaterials(): Promise<MaterialItem[]> {
  await requireFreshFirebaseAuth();
  const seedList = buildSeedMaterials();
  const byId = new Map<string, MaterialItem>();
  seedList.forEach((m) => byId.set(m.id, m));

  const path = 'materials';
  try {
    const snap = await getDocs(query(collection(db, 'materials'), limit(500)));
    snap.docs.forEach((d) => {
      const mapped = mapMaterialDoc(d.id, d.data());
      byId.set(d.id, mapped);
    });
  } catch (error) {
    handleAuthGuardedFirestoreError(error, OperationType.LIST, path);
  }

  return Array.from(byId.values()).sort((a, b) => a.code.localeCompare(b.code));
}

export async function getFirebaseMaterials(params?: {
  q?: string;
  category?: string;
  includeInactive?: boolean;
}): Promise<{ materials: MaterialItem[]; totalCount: number; categories: string[] }> {
  const all = await loadMergedMaterials();
  const categories = Array.from(new Set(all.map((m) => m.category))).sort((a, b) =>
    a.localeCompare(b, 'th')
  );

  const q = sanitizeText(params?.q, 100).toLowerCase();
  const category = sanitizeText(params?.category, 100);
  const includeInactive = Boolean(params?.includeInactive);

  const filtered = all.filter((m) => {
    if (!includeInactive && !m.active) return false;
    if (category && category !== 'all' && m.category !== category) return false;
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
}

export async function createFirebaseMaterial(payload: {
  code: string;
  name: string;
  unit: string;
  category?: string;
  stockQty?: number;
  minStock?: number;
  location?: string;
  notes?: string;
}): Promise<MaterialItem> {
  const fbUser = requireVerifiedFirebaseUser();
  const currentProfile = await ensureAndLoadUserProfile(fbUser);
  const code = sanitizeText(payload.code, 80);
  const name = sanitizeText(payload.name, 300);
  const unit = sanitizeText(payload.unit, 40) || 'KG';

  if (!code || !name) {
    throw new Error('กรุณาระบุรหัสวัตถุดิบและชื่อวัตถุดิบ');
  }

  const all = await loadMergedMaterials();
  if (all.some((m) => m.code.toLowerCase() === code.toLowerCase())) {
    throw new Error(`รหัสวัตถุดิบ ${code} มีอยู่ในฐานข้อมูลแล้ว`);
  }

  const id = sanitizeId(`mat-${crypto.randomUUID().slice(0, 10)}`);
  const category = sanitizeText(payload.category, 120) || deriveMaterialCategory(code);
  const stockQty = Number.isFinite(Number(payload.stockQty))
    ? Math.max(0, Number(payload.stockQty))
    : 0;
  const minStock = Number.isFinite(Number(payload.minStock))
    ? Math.max(0, Number(payload.minStock))
    : 0;
  const location = sanitizeText(payload.location, 120) || 'คลังวัตถุดิบหลัก';
  const notes = sanitizeText(payload.notes, 400);

  const path = `materials/${id}`;
  try {
    await setDoc(doc(db, 'materials', id), {
      id,
      code,
      name,
      unit,
      category,
      stockQty,
      minStock,
      location,
      notes,
      active: true,
      updatedByUid: sanitizeId(fbUser.uid),
      updatedBy: currentProfile.displayName.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowIso = new Date().toISOString();
  const created: MaterialItem = {
    id,
    code,
    name,
    unit,
    category,
    stockQty,
    minStock,
    location,
    notes,
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedBy: currentProfile.displayName,
  };

  await appendAuditLog(
    currentProfile,
    'CREATE_MATERIAL',
    created.code,
    `เพิ่มรหัสวัตถุดิบใหม่ ${created.code} - ${created.name}`
  );
  return created;
}

export async function updateFirebaseMaterial(
  id: string,
  payload: Partial<MaterialItem>
): Promise<MaterialItem> {
  const fbUser = requireVerifiedFirebaseUser();
  const currentProfile = await ensureAndLoadUserProfile(fbUser);
  const safeId = sanitizeId(id);
  const path = `materials/${safeId}`;
  const ref = doc(db, 'materials', safeId);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  let base: MaterialItem | undefined;
  if (snap.exists()) {
    base = mapMaterialDoc(safeId, snap.data());
  } else {
    base = buildSeedMaterials().find((m) => m.id === safeId);
  }
  if (!base) {
    throw new Error('ไม่พบรายการวัตถุดิบที่ระบุ');
  }

  const nextCode =
    payload.code !== undefined ? sanitizeText(payload.code, 80) || base.code : base.code;
  const nextName =
    payload.name !== undefined ? sanitizeText(payload.name, 300) || base.name : base.name;
  const nextUnit =
    payload.unit !== undefined ? sanitizeText(payload.unit, 40) || base.unit : base.unit;
  const nextCategory =
    payload.category !== undefined
      ? sanitizeText(payload.category, 120) || base.category
      : base.category;
  const nextStockQty =
    payload.stockQty !== undefined && Number.isFinite(Number(payload.stockQty))
      ? Math.max(0, Number(payload.stockQty))
      : base.stockQty;
  const nextMinStock =
    payload.minStock !== undefined && Number.isFinite(Number(payload.minStock))
      ? Math.max(0, Number(payload.minStock))
      : base.minStock;
  const nextLocation =
    payload.location !== undefined ? sanitizeText(payload.location, 120) : base.location;
  const nextNotes = payload.notes !== undefined ? sanitizeText(payload.notes, 400) : base.notes;
  const nextActive = typeof payload.active === 'boolean' ? payload.active : base.active;

  try {
    if (snap.exists()) {
      await updateDoc(ref, {
        code: nextCode,
        name: nextName,
        unit: nextUnit,
        category: nextCategory,
        stockQty: nextStockQty,
        minStock: nextMinStock,
        location: nextLocation,
        notes: nextNotes,
        active: nextActive,
        updatedByUid: sanitizeId(fbUser.uid),
        updatedBy: currentProfile.displayName.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        code: nextCode,
        name: nextName,
        unit: nextUnit,
        category: nextCategory,
        stockQty: nextStockQty,
        minStock: nextMinStock,
        location: nextLocation,
        notes: nextNotes,
        active: nextActive,
        updatedByUid: sanitizeId(fbUser.uid),
        updatedBy: currentProfile.displayName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  const updated: MaterialItem = {
    id: safeId,
    code: nextCode,
    name: nextName,
    unit: nextUnit,
    category: nextCategory,
    stockQty: nextStockQty,
    minStock: nextMinStock,
    location: nextLocation,
    notes: nextNotes,
    active: nextActive,
    createdAt: base.createdAt,
    updatedAt: new Date().toISOString(),
    updatedBy: currentProfile.displayName,
  };

  await appendAuditLog(
    currentProfile,
    'UPDATE_MATERIAL',
    updated.code,
    `แก้ไขวัตถุดิบ ${updated.code} (คงเหลือ: ${updated.stockQty} ${updated.unit})`
  );
  return updated;
}

// ---------- Requisitions ----------
function mapRequisitionDoc(id: string, data: Record<string, unknown>): RequisitionRecord {
  const sigRaw = (data.signatures || {}) as Record<string, Record<string, unknown>>;
  return {
    id,
    docNumber: sanitizeText(data.docNumber, 80),
    issueDate: sanitizeText(data.issueDate, 40),
    departmentType: VALID_DEPTS.includes(data.departmentType as DepartmentType)
      ? (data.departmentType as DepartmentType)
      : 'production',
    departmentOther: sanitizeText(data.departmentOther, 120),
    mac5DocNo: sanitizeText(data.mac5DocNo, 80),
    mac5Job: sanitizeText(data.mac5Job, 80),
    productCode: sanitizeText(data.productCode, 80),
    forProductName: sanitizeText(data.forProductName, 240),
    produceQty: sanitizeText(data.produceQty, 80),
    chartOrderQty: sanitizeText(data.chartOrderQty, 80),
    customTotalQty: sanitizeText(data.customTotalQty, 80),
    customTotalUnit: sanitizeText(data.customTotalUnit, 40),
    customTotalSets: sanitizeText(data.customTotalSets, 80),
    productionRef: sanitizeText(data.productionRef, 240),
    formVariant: VALID_VARIANTS.includes(data.formVariant as FormVariant)
      ? (data.formVariant as FormVariant)
      : 'short',
    items: normalizeItems(data.items),
    remark: sanitizeText(data.remark, 600),
    status: VALID_STATUSES.includes(data.status as RequisitionStatus)
      ? (data.status as RequisitionStatus)
      : 'pending_approval',
    signatures: {
      requester: {
        name: sanitizeText(sigRaw?.requester?.name, 120),
        date: sanitizeText(sigRaw?.requester?.date, 40),
      },
      approver: {
        name: '',
        date: sanitizeText(sigRaw?.approver?.date, 40),
      },
      issuer: {
        name: sanitizeText(sigRaw?.issuer?.name, 120),
        date: sanitizeText(sigRaw?.issuer?.date, 40),
      },
      inspector: {
        name: sanitizeText(sigRaw?.inspector?.name, 120),
        date: sanitizeText(sigRaw?.inspector?.date, 40),
      },
    },
    createdBy: sanitizeText(data.createdBy, 128),
    createdByName: sanitizeText(data.createdByName, 120),
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

export async function getFirebaseRequisitions(params?: {
  q?: string;
  departmentType?: string;
  status?: string;
  formVariant?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<{ requisitions: RequisitionRecord[]; totalCount: number }> {
  const fbUser = await requireFreshFirebaseAuth();
  const profile = await ensureAndLoadUserProfile(fbUser);
  const uid = sanitizeId(fbUser.uid);
  const path = 'requisitions';
  const recordsMap = new Map<string, RequisitionRecord>();

  try {
    if (profile.role === 'admin' || fbUser.email?.toLowerCase() === ADMIN_EMAIL) {
      const snap = await getDocs(
        query(collection(db, 'requisitions'), orderBy('createdAt', 'desc'), limit(500))
      );
      snap.docs.forEach((d) => recordsMap.set(d.id, mapRequisitionDoc(d.id, d.data())));
    } else if (profile.role === 'warehouse') {
      const [ownSnap, mac5Snap] = await Promise.all([
        getDocs(query(collection(db, 'requisitions'), where('createdBy', '==', uid), limit(200))),
        getDocs(
          query(
            collection(db, 'requisitions'),
            where('hasMac5', '==', true),
            where('status', 'in', ['pending_approval', 'approved', 'issued', 'qa_verified']),
            limit(200)
          )
        ),
      ]);
      ownSnap.docs.forEach((d) => recordsMap.set(d.id, mapRequisitionDoc(d.id, d.data())));
      mac5Snap.docs.forEach((d) => recordsMap.set(d.id, mapRequisitionDoc(d.id, d.data())));
    } else {
      const ownSnap = await getDocs(
        query(collection(db, 'requisitions'), where('createdBy', '==', uid), limit(200))
      );
      ownSnap.docs.forEach((d) => recordsMap.set(d.id, mapRequisitionDoc(d.id, d.data())));
    }
  } catch (error) {
    handleAuthGuardedFirestoreError(error, OperationType.LIST, path);
  }

  const allVisible = Array.from(recordsMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  const q = sanitizeText(params?.q, 120).toLowerCase();
  const departmentType = sanitizeText(params?.departmentType, 40);
  const status = sanitizeText(params?.status, 40);
  const formVariant = sanitizeText(params?.formVariant, 20);
  const dateFrom = sanitizeText(params?.dateFrom, 20);
  const dateTo = sanitizeText(params?.dateTo, 20);

  const filtered = allVisible.filter((rec) => {
    if (departmentType && departmentType !== 'all' && rec.departmentType !== departmentType) {
      return false;
    }
    if (status && status !== 'all' && rec.status !== status) {
      return false;
    }
    if (formVariant && formVariant !== 'all' && rec.formVariant !== formVariant) {
      return false;
    }
    if (dateFrom && rec.createdAt.slice(0, 10) < dateFrom) {
      return false;
    }
    if (dateTo && rec.createdAt.slice(0, 10) > dateTo) {
      return false;
    }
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
  });

  return { requisitions: filtered, totalCount: allVisible.length };
}

export async function getFirebaseRequisitionById(id: string): Promise<RequisitionRecord> {
  requireVerifiedFirebaseUser();
  const safeId = sanitizeId(id);
  const path = `requisitions/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'requisitions', safeId));
    if (!snap.exists()) {
      throw new Error('ไม่พบใบเบิกวัตถุดิบที่ระบุ');
    }
    return mapRequisitionDoc(safeId, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function allocateNextDocNumber(uid: string): Promise<string> {
  const counterId = 'requisitions';
  const counterPath = `counters/${counterId}`;
  const counterRef = doc(db, 'counters', counterId);
  let seq = 1;
  try {
    seq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      if (!snap.exists()) {
        tx.set(counterRef, {
          counterId,
          nextSeq: 1,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const next = Number(snap.data().nextSeq || 0) + 1;
      tx.update(counterRef, {
        nextSeq: next,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, counterPath);
  }

  const now = new Date();
  const beYear = String(now.getFullYear() + 543).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `WH-${beYear}${mm}-${String(seq).padStart(4, '0')}`;
}

export async function createFirebaseRequisition(
  payload: Partial<RequisitionRecord>
): Promise<RequisitionRecord> {
  const fbUser = requireVerifiedFirebaseUser();
  const profile = await ensureAndLoadUserProfile(fbUser);
  const uid = sanitizeId(fbUser.uid);

  const items = normalizeItems(payload.items);
  if (items.length === 0) {
    throw new Error('กรุณาเพิ่มรายการวัตถุดิบอย่างน้อย 1 รายการ');
  }

  const requestedDocNo = sanitizeText(payload.docNumber, 80);
  const docNumber = requestedDocNo || (await allocateNextDocNumber(uid));
  const reqId = sanitizeId(`req-${crypto.randomUUID().slice(0, 10)}`);

  const departmentType = VALID_DEPTS.includes(payload.departmentType as DepartmentType)
    ? (payload.departmentType as DepartmentType)
    : 'production';
  const formVariant = VALID_VARIANTS.includes(payload.formVariant as FormVariant)
    ? (payload.formVariant as FormVariant)
    : items.length > 10
    ? 'long'
    : 'short';
  const requestedStatus = VALID_STATUSES.includes(payload.status as RequisitionStatus)
    ? (payload.status as RequisitionStatus)
    : 'pending_approval';
  const safeCreateStatus: RequisitionStatus =
    requestedStatus === 'draft' ||
    requestedStatus === 'pending_approval' ||
    requestedStatus === 'approved'
      ? requestedStatus
      : 'pending_approval';

  const mac5DocNo = sanitizeText(payload.mac5DocNo, 80);
  const hasMac5 = mac5DocNo.length > 0;
  const sigRaw = payload.signatures;
  const today = formatTodayBuddhistDate();

  const signatures = {
    requester: {
      name: sanitizeText(sigRaw?.requester?.name, 120) || profile.displayName.slice(0, 120),
      date: sanitizeText(sigRaw?.requester?.date, 40) || today,
    },
    approver: {
      name: '',
      date: sanitizeText(sigRaw?.approver?.date, 40),
    },
    issuer: {
      name: sanitizeText(sigRaw?.issuer?.name, 120),
      date: sanitizeText(sigRaw?.issuer?.date, 40),
    },
    inspector: {
      name: sanitizeText(sigRaw?.inspector?.name, 120),
      date: sanitizeText(sigRaw?.inspector?.date, 40),
    },
  };

  const docData = {
    id: reqId,
    docNumber,
    issueDate: sanitizeText(payload.issueDate, 40) || today,
    departmentType,
    departmentOther: sanitizeText(payload.departmentOther, 120),
    mac5DocNo,
    hasMac5,
    mac5Job: sanitizeText(payload.mac5Job, 80),
    productCode: sanitizeText(payload.productCode, 80),
    forProductName: sanitizeText(payload.forProductName, 240),
    produceQty: sanitizeText(String(payload.produceQty ?? ''), 80),
    chartOrderQty: sanitizeText(String(payload.chartOrderQty ?? ''), 80),
    customTotalQty: sanitizeText(String(payload.customTotalQty ?? ''), 80),
    customTotalUnit: sanitizeText(String(payload.customTotalUnit ?? ''), 40),
    customTotalSets: sanitizeText(String(payload.customTotalSets ?? ''), 80),
    productionRef: sanitizeText(payload.productionRef, 240),
    formVariant,
    items,
    remark: sanitizeText(payload.remark, 600),
    status: safeCreateStatus,
    signatures,
    createdBy: uid,
    createdByName: profile.displayName.slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const reqPath = `requisitions/${reqId}`;
  try {
    await setDoc(doc(db, 'requisitions', reqId), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, reqPath);
  }

  const nowIso = new Date().toISOString();
  const record: RequisitionRecord = {
    ...docData,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await appendAuditLog(
    profile,
    'CREATE_REQUISITION',
    record.docNumber,
    `สร้างใบเบิกวัตถุดิบ ${record.docNumber} (${record.items.length} รายการ)`
  );
  return record;
}

export async function updateFirebaseRequisition(
  id: string,
  payload: Partial<RequisitionRecord>
): Promise<RequisitionRecord> {
  const fbUser = requireVerifiedFirebaseUser();
  const profile = await ensureAndLoadUserProfile(fbUser);
  const uid = sanitizeId(fbUser.uid);
  const safeId = sanitizeId(id);
  const reqPath = `requisitions/${safeId}`;
  const reqRef = doc(db, 'requisitions', safeId);

  let snap;
  try {
    snap = await getDoc(reqRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, reqPath);
  }

  if (!snap.exists()) {
    throw new Error('ไม่พบใบเบิกวัตถุดิบที่ระบุ');
  }

  const current = mapRequisitionDoc(safeId, snap.data());
  const isOwner = current.createdBy === uid;
  const isAdmin = profile.role === 'admin' || fbUser.email?.toLowerCase() === ADMIN_EMAIL;

  const nextStatus =
    payload.status && VALID_STATUSES.includes(payload.status)
      ? payload.status
      : current.status;
  const items = payload.items ? normalizeItems(payload.items) : current.items;
  if (items.length === 0) {
    throw new Error('กรุณาเพิ่มรายการวัตถุดิบอย่างน้อย 1 รายการ');
  }

  const sigRaw = payload.signatures;
  const nextSignatures = {
    requester: {
      name:
        sigRaw?.requester?.name !== undefined
          ? sanitizeText(sigRaw.requester.name, 120)
          : current.signatures.requester.name,
      date:
        sigRaw?.requester?.date !== undefined
          ? sanitizeText(sigRaw.requester.date, 40)
          : current.signatures.requester.date,
    },
    approver: {
      name: '',
      date:
        sigRaw?.approver?.date !== undefined
          ? sanitizeText(sigRaw.approver.date, 40)
          : current.signatures.approver.date,
    },
    issuer: {
      name:
        sigRaw?.issuer?.name !== undefined
          ? sanitizeText(sigRaw.issuer.name, 120)
          : current.signatures.issuer.name,
      date:
        sigRaw?.issuer?.date !== undefined
          ? sanitizeText(sigRaw.issuer.date, 40)
          : current.signatures.issuer.date,
    },
    inspector: {
      name:
        sigRaw?.inspector?.name !== undefined
          ? sanitizeText(sigRaw.inspector.name, 120)
          : current.signatures.inspector.name,
      date:
        sigRaw?.inspector?.date !== undefined
          ? sanitizeText(sigRaw.inspector.date, 40)
          : current.signatures.inspector.date,
    },
  };

  const nextMac5 =
    payload.mac5DocNo !== undefined
      ? sanitizeText(payload.mac5DocNo, 80)
      : current.mac5DocNo;
  const nextHasMac5 = nextMac5.length > 0;
  const nextRemark =
    payload.remark !== undefined ? sanitizeText(payload.remark, 600) : current.remark;

  const rawExisting = snap.data() as Record<string, unknown>;
  const preservedCreatedAt = rawExisting.createdAt ?? serverTimestamp();
  const preservedCreatedBy = sanitizeText(rawExisting.createdBy, 128) || current.createdBy || uid;
  const preservedCreatedByName =
    sanitizeText(rawExisting.createdByName, 120) ||
    current.createdByName ||
    profile.displayName.slice(0, 120) ||
    'ผู้ใช้งาน';
  const preservedDocNumber = sanitizeText(rawExisting.docNumber, 80) || current.docNumber || safeId;

  const customTotalPatch: Record<string, string> = {};
  if (payload.customTotalQty !== undefined) {
    customTotalPatch.customTotalQty = sanitizeText(String(payload.customTotalQty), 80);
  }
  if (payload.customTotalUnit !== undefined) {
    customTotalPatch.customTotalUnit = sanitizeText(String(payload.customTotalUnit), 40);
  }
  if (payload.customTotalSets !== undefined) {
    customTotalPatch.customTotalSets = sanitizeText(String(payload.customTotalSets), 80);
  }

  try {
    if (!isAdmin && !isOwner && profile.role === 'warehouse') {
      await updateDoc(reqRef, {
        items,
        status: nextStatus,
        signatures: nextSignatures,
        remark: nextRemark,
        ...customTotalPatch,
        updatedAt: serverTimestamp(),
      });
    } else if (!isAdmin && !isOwner && profile.role === 'qa') {
      await updateDoc(reqRef, {
        items,
        status: nextStatus,
        signatures: nextSignatures,
        ...customTotalPatch,
        updatedAt: serverTimestamp(),
      });
    } else {
      const nextCustomQty =
        payload.customTotalQty !== undefined
          ? sanitizeText(String(payload.customTotalQty), 80)
          : current.customTotalQty || '';
      const nextCustomUnit =
        payload.customTotalUnit !== undefined
          ? sanitizeText(String(payload.customTotalUnit), 40)
          : current.customTotalUnit || '';
      const nextCustomSets =
        payload.customTotalSets !== undefined
          ? sanitizeText(String(payload.customTotalSets), 80)
          : current.customTotalSets || '';

      await setDoc(reqRef, {
        id: safeId,
        docNumber: preservedDocNumber,
        issueDate: sanitizeText(payload.issueDate, 40) || current.issueDate || formatTodayBuddhistDate(),
        departmentType: VALID_DEPTS.includes(payload.departmentType as DepartmentType)
          ? (payload.departmentType as DepartmentType)
          : current.departmentType,
        departmentOther:
          payload.departmentOther !== undefined
            ? sanitizeText(payload.departmentOther, 120)
            : current.departmentOther,
        mac5DocNo: nextMac5,
        hasMac5: nextHasMac5,
        mac5Job:
          payload.mac5Job !== undefined
            ? sanitizeText(payload.mac5Job, 80)
            : current.mac5Job,
        productCode:
          payload.productCode !== undefined
            ? sanitizeText(payload.productCode, 80)
            : current.productCode,
        forProductName:
          payload.forProductName !== undefined
            ? sanitizeText(payload.forProductName, 240)
            : current.forProductName,
        produceQty:
          payload.produceQty !== undefined
            ? sanitizeText(String(payload.produceQty), 80)
            : current.produceQty,
        chartOrderQty:
          payload.chartOrderQty !== undefined
            ? sanitizeText(String(payload.chartOrderQty), 80)
            : current.chartOrderQty,
        customTotalQty: nextCustomQty,
        customTotalUnit: nextCustomUnit,
        customTotalSets: nextCustomSets,
        productionRef:
          payload.productionRef !== undefined
            ? sanitizeText(payload.productionRef, 240)
            : current.productionRef,
        formVariant: VALID_VARIANTS.includes(payload.formVariant as FormVariant)
          ? (payload.formVariant as FormVariant)
          : current.formVariant,
        items,
        remark: nextRemark,
        status: nextStatus,
        signatures: nextSignatures,
        createdBy: preservedCreatedBy,
        createdByName: preservedCreatedByName,
        createdAt: preservedCreatedAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, reqPath);
  }

  const updated: RequisitionRecord = {
    ...current,
    issueDate:
      isAdmin || isOwner
        ? sanitizeText(payload.issueDate, 40) || current.issueDate
        : current.issueDate,
    departmentType:
      isAdmin || isOwner
        ? VALID_DEPTS.includes(payload.departmentType as DepartmentType)
          ? (payload.departmentType as DepartmentType)
          : current.departmentType
        : current.departmentType,
    departmentOther:
      isAdmin || isOwner
        ? payload.departmentOther !== undefined
          ? sanitizeText(payload.departmentOther, 120)
          : current.departmentOther
        : current.departmentOther,
    mac5DocNo: isAdmin || isOwner ? nextMac5 : current.mac5DocNo,
    mac5Job:
      isAdmin || isOwner
        ? payload.mac5Job !== undefined
          ? sanitizeText(payload.mac5Job, 80)
          : current.mac5Job
        : current.mac5Job,
    productCode:
      isAdmin || isOwner
        ? payload.productCode !== undefined
          ? sanitizeText(payload.productCode, 80)
          : current.productCode
        : current.productCode,
    forProductName:
      isAdmin || isOwner
        ? payload.forProductName !== undefined
          ? sanitizeText(payload.forProductName, 240)
          : current.forProductName
        : current.forProductName,
    produceQty:
      isAdmin || isOwner
        ? payload.produceQty !== undefined
          ? sanitizeText(String(payload.produceQty), 80)
          : current.produceQty
        : current.produceQty,
    chartOrderQty:
      isAdmin || isOwner
        ? payload.chartOrderQty !== undefined
          ? sanitizeText(String(payload.chartOrderQty), 80)
          : current.chartOrderQty
        : current.chartOrderQty,
    customTotalQty:
      isAdmin || isOwner
        ? payload.customTotalQty !== undefined
          ? sanitizeText(String(payload.customTotalQty), 80)
          : current.customTotalQty || ''
        : current.customTotalQty || '',
    customTotalUnit:
      isAdmin || isOwner
        ? payload.customTotalUnit !== undefined
          ? sanitizeText(String(payload.customTotalUnit), 40)
          : current.customTotalUnit || ''
        : current.customTotalUnit || '',
    customTotalSets:
      isAdmin || isOwner
        ? payload.customTotalSets !== undefined
          ? sanitizeText(String(payload.customTotalSets), 80)
          : current.customTotalSets || ''
        : current.customTotalSets || '',
    productionRef:
      isAdmin || isOwner
        ? payload.productionRef !== undefined
          ? sanitizeText(payload.productionRef, 240)
          : current.productionRef
        : current.productionRef,
    formVariant:
      isAdmin || isOwner
        ? VALID_VARIANTS.includes(payload.formVariant as FormVariant)
          ? (payload.formVariant as FormVariant)
          : current.formVariant
        : current.formVariant,
    items,
    remark: nextRemark,
    status: nextStatus,
    signatures: nextSignatures,
    updatedAt: new Date().toISOString(),
  };

  await appendAuditLog(
    profile,
    'UPDATE_REQUISITION',
    updated.docNumber,
    `ปรับปรุงใบเบิก ${updated.docNumber} (สถานะ: ${updated.status})`
  );
  return updated;
}

export async function deleteFirebaseRequisition(id: string): Promise<void> {
  const fbUser = requireVerifiedFirebaseUser();
  const profile = await ensureAndLoadUserProfile(fbUser);
  const safeId = sanitizeId(id);
  const reqPath = `requisitions/${safeId}`;
  const reqRef = doc(db, 'requisitions', safeId);

  let docNum = safeId;
  try {
    const snap = await getDoc(reqRef);
    if (!snap.exists()) {
      throw new Error('ไม่พบใบเบิกวัตถุดิบที่ระบุ');
    }
    docNum = sanitizeText(snap.data().docNumber, 80) || safeId;
    await deleteDoc(reqRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, reqPath);
  }

  await appendAuditLog(profile, 'DELETE_REQUISITION', docNum, `ลบใบเบิกวัตถุดิบ ${docNum}`);
}

// ---------- Audit Logs & Full Backup Export / Import (Admin) ----------
export async function getFirebaseAuditLogs(): Promise<AuditLogEntry[]> {
  requireVerifiedFirebaseUser();
  const path = 'auditLogs';
  try {
    const snap = await getDocs(
      query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(200))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        timestamp: toIso(data.timestamp),
        userId: sanitizeText(data.userId, 128),
        username: sanitizeText(data.username, 200),
        role: sanitizeText(data.role, 30),
        action: sanitizeText(data.action, 80),
        target: sanitizeText(data.target, 200),
        detail: sanitizeText(data.detail, 500),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getFirebaseOverviewStats(): Promise<{
  totalMaterials: number;
  totalRequisitions: number;
  totalUsers: number;
}> {
  const [materialsRes, reqRes, users] = await Promise.all([
    getFirebaseMaterials({ includeInactive: true }),
    getFirebaseRequisitions(),
    getFirebaseUsers(),
  ]);
  return {
    totalMaterials: materialsRes.materials.length,
    totalRequisitions: reqRes.requisitions.length,
    totalUsers: users.length,
  };
}

export async function buildFullFirebaseArchive(): Promise<BackupArchiveData> {
  const fbUser = requireVerifiedFirebaseUser();
  const [materialsRes, reqRes, users] = await Promise.all([
    getFirebaseMaterials({ includeInactive: true }),
    getFirebaseRequisitions(),
    getFirebaseUsers(),
  ]);
  const profile = await ensureAndLoadUserProfile(fbUser);
  await appendAuditLog(
    profile,
    'EXPORT_BACKUP_SNAPSHOT',
    'firebase_backup',
    `สร้างชุดสำรองข้อมูล Firebase (${reqRes.requisitions.length} ใบเบิก, ${materialsRes.materials.length} วัตถุดิบ)`
  );

  return {
    version: 2,
    createdAt: new Date().toISOString(),
    trigger: 'manual',
    materials: materialsRes.materials,
    requisitions: reqRes.requisitions,
    users,
  };
}

export async function importArchiveIntoFirebase(
  archive: BackupArchiveData
): Promise<BackupMetadata> {
  const fbUser = requireVerifiedFirebaseUser();
  const profile = await ensureAndLoadUserProfile(fbUser);
  const uid = sanitizeId(fbUser.uid);

  if (!archive || !Array.isArray(archive.materials) || !Array.isArray(archive.requisitions)) {
    throw new Error('โครงสร้างไฟล์สำรองข้อมูลไม่ถูกต้อง');
  }

  // Write materials overrides/additions in chunks <= 350
  const seedById = new Map(buildSeedMaterials().map((m) => [m.id, m]));
  const materialsToSync = archive.materials.filter((m) => {
    const seed = seedById.get(m.id);
    if (!seed) return true;
    return (
      seed.code !== m.code ||
      seed.name !== m.name ||
      seed.unit !== m.unit ||
      seed.stockQty !== m.stockQty ||
      seed.minStock !== m.minStock ||
      seed.location !== m.location ||
      seed.notes !== m.notes ||
      seed.active !== m.active
    );
  });

  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const m of materialsToSync) {
    const safeId = sanitizeId(m.id || `mat_${m.code}`);
    ops.push((batch) => {
      batch.set(doc(db, 'materials', safeId), {
        id: safeId,
        code: sanitizeText(m.code, 80) || safeId,
        name: sanitizeText(m.name, 300) || safeId,
        unit: sanitizeText(m.unit, 40) || 'KG',
        category: sanitizeText(m.category, 120) || deriveMaterialCategory(m.code || ''),
        stockQty: Number.isFinite(Number(m.stockQty)) ? Math.max(0, Number(m.stockQty)) : 0,
        minStock: Number.isFinite(Number(m.minStock)) ? Math.max(0, Number(m.minStock)) : 0,
        location: sanitizeText(m.location, 120) || 'คลังวัตถุดิบหลัก',
        notes: sanitizeText(m.notes, 400),
        active: typeof m.active === 'boolean' ? m.active : true,
        updatedByUid: uid,
        updatedBy: profile.displayName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  }

  for (const r of archive.requisitions) {
    const safeId = sanitizeId(r.id || `req_${Date.now()}`);
    const items = normalizeItems(r.items);
    if (items.length === 0) continue;
    const mac5DocNo = sanitizeText(r.mac5DocNo, 80);
    const sigRaw = r.signatures;
    ops.push((batch) => {
      batch.set(doc(db, 'requisitions', safeId), {
        id: safeId,
        docNumber: sanitizeText(r.docNumber, 80) || safeId,
        issueDate: sanitizeText(r.issueDate, 40) || formatTodayBuddhistDate(),
        departmentType: VALID_DEPTS.includes(r.departmentType) ? r.departmentType : 'production',
        departmentOther: sanitizeText(r.departmentOther, 120),
        mac5DocNo,
        hasMac5: mac5DocNo.length > 0,
        mac5Job: sanitizeText(r.mac5Job, 80),
        productCode: sanitizeText(r.productCode, 80),
        forProductName: sanitizeText(r.forProductName, 240),
        produceQty: sanitizeText(String(r.produceQty ?? ''), 80),
        chartOrderQty: sanitizeText(String(r.chartOrderQty ?? ''), 80),
        customTotalQty: sanitizeText(String(r.customTotalQty ?? ''), 80),
        customTotalUnit: sanitizeText(String(r.customTotalUnit ?? ''), 40),
        customTotalSets: sanitizeText(String(r.customTotalSets ?? ''), 80),
        productionRef: sanitizeText(r.productionRef, 240),
        formVariant: VALID_VARIANTS.includes(r.formVariant) ? r.formVariant : 'short',
        items,
        remark: sanitizeText(r.remark, 600),
        status: VALID_STATUSES.includes(r.status) ? r.status : 'pending_approval',
        signatures: {
          requester: {
            name: sanitizeText(sigRaw?.requester?.name, 120),
            date: sanitizeText(sigRaw?.requester?.date, 40),
          },
          approver: {
            name: '',
            date: sanitizeText(sigRaw?.approver?.date, 40),
          },
          issuer: {
            name: sanitizeText(sigRaw?.issuer?.name, 120),
            date: sanitizeText(sigRaw?.issuer?.date, 40),
          },
          inspector: {
            name: sanitizeText(sigRaw?.inspector?.name, 120),
            date: sanitizeText(sigRaw?.inspector?.date, 40),
          },
        },
        createdBy: sanitizeText(r.createdBy, 128) || uid,
        createdByName: sanitizeText(r.createdByName, 120) || profile.displayName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  }

  try {
    for (let i = 0; i < ops.length; i += 350) {
      const chunkOps = ops.slice(i, i + 350);
      const batch = writeBatch(db);
      chunkOps.forEach((fn) => fn(batch));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'requisitions');
  }

  await appendAuditLog(
    profile,
    'IMPORT_FIREBASE_BACKUP',
    'restore',
    `นำเข้า/กู้คืนข้อมูลเข้า Firebase (${archive.requisitions.length} ใบเบิก, ${archive.materials.length} วัตถุดิบ)`
  );

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const serialized = JSON.stringify(archive);

  return {
    id: `restore_${Date.now()}`,
    folderName: `${yyyy}-${mm}-${dd}`,
    fileName: `firebase_restore_${yyyy}-${mm}-${dd}.json`,
    createdAt: now.toISOString(),
    trigger: 'manual',
    totalMaterials: archive.materials.length,
    totalRequisitions: archive.requisitions.length,
    totalUsers: Array.isArray(archive.users) ? archive.users.length : 0,
    sizeBytes: new Blob([serialized]).size,
  };
}
