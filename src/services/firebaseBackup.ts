import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase.ts';
import type { BackupArchiveData } from '../types.ts';

export interface FirebaseBackupRecord {
  backupId: string;
  ownerId: string;
  ownerEmail: string;
  fileName: string;
  folderName: string;
  trigger: 'auto' | 'manual';
  storageTarget: string;
  chunkCount: number;
  totalMaterials: number;
  totalRequisitions: number;
  totalUsers: number;
  sizeBytes: number;
  createdAtIso: string;
}

const MAX_CHUNK_CHARS = 400000;
const MAX_CHUNKS = 50;
const RM_STORAGE_LABEL = '7. DATA raw material\\RM';
const ADMIN_EMAIL = 'wrpn2535@gmail.com';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `bkp_${Date.now()}`;
}

function toIsoFromField(val: unknown): string {
  if (!val) return new Date().toISOString();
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

export function subscribeFirebaseUser(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    callback(user);
  });
}

async function ensureFirebaseUserProfile(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email || 'Operator').slice(0, 120);
    const email = (user.email || '').slice(0, 200);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        role: 'member',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (existing.displayName !== displayName || existing.email !== email) {
        await setDoc(
          ref,
          {
            uid: user.uid,
            email,
            displayName,
            role: existing.role === 'admin' ? 'admin' : 'member',
            createdAt: existing.createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: false }
        );
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function signInFirebaseGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  if (!result.user.emailVerified) {
    throw new Error('บัญชี Google นี้ยังไม่ได้ยืนยันอีเมล จึงไม่สามารถเขียนข้อมูลลง Firebase ได้');
  }
  await ensureFirebaseUserProfile(result.user);
  return result.user;
}

export async function signOutFirebaseGoogle(): Promise<void> {
  await signOut(auth);
}

async function checkIsFirebaseAdmin(user: User): Promise<boolean> {
  if (user.email === ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
  const adminPath = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function uploadArchiveToFirebase(
  archive: BackupArchiveData,
  metaHint?: { fileName?: string; folderName?: string; trigger?: 'auto' | 'manual' }
): Promise<FirebaseBackupRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเชื่อมต่อบัญชี Google Firebase ก่อนสำรองข้อมูลขึ้นคลาวด์');
  }
  if (!user.emailVerified) {
    throw new Error('บัญชี Google ของคุณยังไม่ได้ยืนยันอีเมล');
  }

  await ensureFirebaseUserProfile(user);

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  const folderName = (metaHint?.folderName || `${yyyy}-${mm}-${dd}`).slice(0, 40);
  const trigger: 'auto' | 'manual' = metaHint?.trigger === 'auto' ? 'auto' : 'manual';
  const fileName = (
    metaHint?.fileName || `backup_${folderName}_${hh}${mi}${ss}_${trigger}.json`
  ).slice(0, 160);
  const backupId = sanitizeId(`bkp_${folderName}_${hh}${mi}${ss}_${Math.random().toString(36).slice(2, 8)}`);

  const serialized = JSON.stringify(archive);
  const sizeBytes = new Blob([serialized]).size;

  const chunks: string[] = [];
  for (let i = 0; i < serialized.length; i += MAX_CHUNK_CHARS) {
    chunks.push(serialized.slice(i, i + MAX_CHUNK_CHARS));
  }
  if (chunks.length === 0) {
    chunks.push('{}');
  }
  if (chunks.length > MAX_CHUNKS) {
    throw new Error(
      `ขนาดข้อมูลสำรองใหญ่เกินขีดจำกัด Firestore (${chunks.length} ส่วน > ${MAX_CHUNKS} ส่วน)`
    );
  }

  const backupPath = `backups/${backupId}`;
  const docPayload = {
    backupId,
    ownerId: user.uid,
    ownerEmail: (user.email || '').slice(0, 200),
    fileName,
    folderName,
    trigger,
    storageTarget: RM_STORAGE_LABEL.slice(0, 200),
    chunkCount: chunks.length,
    totalMaterials: Math.min(500000, Math.max(0, archive.materials?.length || 0)),
    totalRequisitions: Math.min(500000, Math.max(0, archive.requisitions?.length || 0)),
    totalUsers: Math.min(100000, Math.max(0, archive.users?.length || 0)),
    sizeBytes: Math.min(50000000, Math.max(0, sizeBytes)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    const parentRef = doc(db, 'backups', backupId);
    batch.set(parentRef, docPayload);

    chunks.forEach((part, idx) => {
      const chunkId = `chunk_${String(idx).padStart(4, '0')}`;
      const chunkRef = doc(db, 'backups', backupId, 'chunks', chunkId);
      batch.set(chunkRef, {
        backupId,
        ownerId: user.uid,
        chunkIndex: idx,
        payloadPart: part,
        createdAt: serverTimestamp(),
      });
    });

    await batch.commit();

    return {
      backupId,
      ownerId: user.uid,
      ownerEmail: docPayload.ownerEmail,
      fileName,
      folderName,
      trigger,
      storageTarget: docPayload.storageTarget,
      chunkCount: chunks.length,
      totalMaterials: docPayload.totalMaterials,
      totalRequisitions: docPayload.totalRequisitions,
      totalUsers: docPayload.totalUsers,
      sizeBytes: docPayload.sizeBytes,
      createdAtIso: now.toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, backupPath);
  }
}

export async function listFirebaseBackups(): Promise<FirebaseBackupRecord[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return [];
  }

  const listPath = 'backups';
  try {
    const isAdmin = await checkIsFirebaseAdmin(user);
    const colRef = collection(db, 'backups');
    const q = isAdmin
      ? query(colRef, orderBy('createdAt', 'desc'), limit(50))
      : query(colRef, where('ownerId', '==', user.uid), orderBy('createdAt', 'desc'), limit(50));

    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        backupId: String(data.backupId || d.id),
        ownerId: String(data.ownerId || ''),
        ownerEmail: String(data.ownerEmail || ''),
        fileName: String(data.fileName || ''),
        folderName: String(data.folderName || ''),
        trigger: data.trigger === 'auto' ? 'auto' : 'manual',
        storageTarget: String(data.storageTarget || RM_STORAGE_LABEL),
        chunkCount: Number(data.chunkCount || 1),
        totalMaterials: Number(data.totalMaterials || 0),
        totalRequisitions: Number(data.totalRequisitions || 0),
        totalUsers: Number(data.totalUsers || 0),
        sizeBytes: Number(data.sizeBytes || 0),
        createdAtIso: toIsoFromField(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, listPath);
  }
}

export async function downloadArchiveFromFirebase(backupId: string): Promise<{
  record: FirebaseBackupRecord;
  archive: BackupArchiveData;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเชื่อมต่อบัญชี Google Firebase ก่อนโหลดข้อมูลสำรอง');
  }

  const safeId = sanitizeId(backupId);
  const parentPath = `backups/${safeId}`;
  let record: FirebaseBackupRecord;

  try {
    const parentSnap = await getDoc(doc(db, 'backups', safeId));
    if (!parentSnap.exists()) {
      throw new Error('ไม่พบข้อมูลสำรองบน Firebase');
    }
    const data = parentSnap.data();
    record = {
      backupId: String(data.backupId || parentSnap.id),
      ownerId: String(data.ownerId || ''),
      ownerEmail: String(data.ownerEmail || ''),
      fileName: String(data.fileName || `${safeId}.json`),
      folderName: String(data.folderName || ''),
      trigger: data.trigger === 'auto' ? 'auto' : 'manual',
      storageTarget: String(data.storageTarget || RM_STORAGE_LABEL),
      chunkCount: Number(data.chunkCount || 1),
      totalMaterials: Number(data.totalMaterials || 0),
      totalRequisitions: Number(data.totalRequisitions || 0),
      totalUsers: Number(data.totalUsers || 0),
      sizeBytes: Number(data.sizeBytes || 0),
      createdAtIso: toIsoFromField(data.createdAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, parentPath);
  }

  const chunksPath = `backups/${safeId}/chunks`;
  try {
    const chunkQuery = query(
      collection(db, 'backups', safeId, 'chunks'),
      orderBy('chunkIndex', 'asc'),
      limit(MAX_CHUNKS)
    );
    const chunkSnap = await getDocs(chunkQuery);
    if (chunkSnap.empty) {
      throw new Error('ไม่พบชิ้นส่วนไฟล์สำรองใน Firebase');
    }
    const rawJson = chunkSnap.docs.map((d) => String(d.data().payloadPart || '')).join('');
    const archive = JSON.parse(rawJson) as BackupArchiveData;
    return { record, archive };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, chunksPath);
  }
}

export async function deleteBackupFromFirebase(backupId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเชื่อมต่อบัญชี Google Firebase ก่อนลบข้อมูล');
  }
  const safeId = sanitizeId(backupId);
  const chunksPath = `backups/${safeId}/chunks`;
  try {
    const chunkSnap = await getDocs(query(collection(db, 'backups', safeId, 'chunks'), limit(MAX_CHUNKS)));
    const batch = writeBatch(db);
    chunkSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'backups', safeId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, chunksPath);
  }
}
