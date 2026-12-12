import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import {
  type AuthenticatedRequest,
  type StoredUser,
  hasEnvAdminPasscode,
  hashPassword,
  requireAuth,
  requireRole,
  signSessionToken,
  toPublicUser,
  verifyEnvAdminPasscode,
  verifyPassword,
} from './server/auth.ts';
import {
  buildMaterialsWorkbook,
  buildRequisitionHistoryWorkbook,
  buildSingleRequisitionWorkbook,
} from './server/excelExport.ts';
import { buildSeedMaterials, deriveMaterialCategory } from './server/seedMaterials.ts';
import { OfficeServerStorage } from './server/storage.ts';
import type {
  DepartmentType,
  FormVariant,
  MaterialItem,
  RequisitionLineItem,
  RequisitionRecord,
  RequisitionStatus,
  UserRole,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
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

const storage = new OfficeServerStorage();
storage.init(buildSeedMaterials());

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const authMiddleware = requireAuth((userId) => {
  const users = storage.getUsers();
  const found = users.find((u) => u.id === userId);
  return Boolean(found && found.active);
});

function sanitizeText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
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

function formatTodayIssueDate(): string {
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
  return cleaned.map((item, i) => ({ ...item, lineNo: i + 1 }));
}

// ---------- Auth Endpoints ----------
app.get('/api/auth/status', (_req, res) => {
  const users = storage.getUsers();
  const envPass = hasEnvAdminPasscode();
  res.json({
    needsBootstrap: users.length === 0 && !envPass,
    hasEnvAdminPasscode: envPass,
    totalUsers: users.length,
  });
});

app.post('/api/auth/bootstrap', (req, res) => {
  const users = storage.getUsers();
  if (users.length > 0 || hasEnvAdminPasscode()) {
    res.status(403).json({ error: 'ระบบได้ตั้งค่าผู้ดูแลระบบเริ่มต้นแล้ว' });
    return;
  }

  const username = sanitizeText(req.body?.username, 50).toLowerCase();
  const displayName = sanitizeText(req.body?.displayName, 120);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    res.status(400).json({ error: 'ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษหรือตัวเลข 3-32 ตัวอักษร' });
    return;
  }
  if (displayName.length < 2) {
    res.status(400).json({ error: 'กรุณาระบุชื่อ-นามสกุลผู้ดูแลระบบ' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร' });
    return;
  }

  const now = new Date().toISOString();
  const adminUser: StoredUser = {
    id: crypto.randomUUID(),
    username,
    displayName,
    department: 'ผู้ดูแลระบบ / ไอที',
    role: 'admin',
    passwordHash: hashPassword(password),
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  storage.saveUsers([adminUser]);
  storage.appendAuditLog({
    userId: adminUser.id,
    username: adminUser.username,
    role: adminUser.role,
    action: 'BOOTSTRAP_ADMIN',
    target: adminUser.username,
    detail: 'สร้างบัญชีผู้ดูแลระบบเริ่มต้นสำเร็จ',
  });

  const token = signSessionToken(adminUser);
  res.status(201).json({ token, user: toPublicUser(adminUser) });
});

app.post('/api/auth/login', (req, res) => {
  const username = sanitizeText(req.body?.username, 60).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
    return;
  }

  // Check ADMIN_PASSCODE override if configured
  if (username === 'admin' && hasEnvAdminPasscode() && verifyEnvAdminPasscode(password)) {
    const envAdmin = {
      id: 'env-admin',
      username: 'admin',
      displayName: 'ผู้ดูแลระบบหลัก (System Admin)',
      department: 'สำนักระบบสารสนเทศ',
      role: 'admin' as UserRole,
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const token = signSessionToken(envAdmin);
    storage.appendAuditLog({
      userId: envAdmin.id,
      username: envAdmin.username,
      role: envAdmin.role,
      action: 'LOGIN',
      target: 'auth',
      detail: 'เข้าสู่ระบบด้วยรหัสผ่านผู้ดูแลระบบหลัก',
    });
    res.json({ token, user: envAdmin });
    return;
  }

  const users = storage.getUsers();
  const found = users.find((u) => u.username.toLowerCase() === username);
  if (!found || !verifyPassword(password, found.passwordHash)) {
    res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    return;
  }
  if (!found.active) {
    res.status(403).json({ error: 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' });
    return;
  }

  const token = signSessionToken(found);
  storage.appendAuditLog({
    userId: found.id,
    username: found.username,
    role: found.role,
    action: 'LOGIN',
    target: 'auth',
    detail: `เข้าสู่ระบบ (${found.role})`,
  });
  res.json({ token, user: toPublicUser(found) });
});

app.get('/api/auth/me', authMiddleware, (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'ไม่ได้เข้าสู่ระบบ' });
    return;
  }
  if (req.user.userId === 'env-admin') {
    res.json({
      user: {
        id: 'env-admin',
        username: 'admin',
        displayName: 'ผู้ดูแลระบบหลัก (System Admin)',
        department: 'สำนักระบบสารสนเทศ',
        role: 'admin',
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
    return;
  }
  const users = storage.getUsers();
  const found = users.find((u) => u.id === req.user?.userId);
  if (!found) {
    res.status(404).json({ error: 'ไม่พบข้อมูลผู้ใช้งาน' });
    return;
  }
  res.json({ user: toPublicUser(found) });
});

app.post('/api/auth/change-password', authMiddleware, (req: AuthenticatedRequest, res) => {
  if (!req.user || req.user.userId === 'env-admin') {
    res.status(400).json({ error: 'บัญชีผู้ดูแลจากค่า Environment ไม่สามารถเปลี่ยนรหัสผ่านผ่านหน้านี้ได้' });
    return;
  }
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร' });
    return;
  }

  const users = storage.getUsers();
  const idx = users.findIndex((u) => u.id === req.user?.userId);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });
    return;
  }
  if (!verifyPassword(currentPassword, users[idx].passwordHash)) {
    res.status(400).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
    return;
  }
  users[idx] = {
    ...users[idx],
    passwordHash: hashPassword(newPassword),
    updatedAt: new Date().toISOString(),
  };
  storage.saveUsers(users);
  storage.appendAuditLog({
    userId: req.user.userId,
    username: req.user.username,
    role: req.user.role,
    action: 'CHANGE_PASSWORD',
    target: req.user.username,
    detail: 'เปลี่ยนรหัสผ่านส่วนตัว',
  });
  res.json({ ok: true });
});

// ---------- User Management & RBAC (Admin Only) ----------
app.get('/api/users', authMiddleware, requireRole(['admin']), (_req, res) => {
  const users = storage.getUsers().map(toPublicUser);
  res.json({ users });
});

app.post('/api/users', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  const username = sanitizeText(req.body?.username, 50).toLowerCase();
  const displayName = sanitizeText(req.body?.displayName, 120);
  const department = sanitizeText(req.body?.department, 120);
  const role = req.body?.role as UserRole;
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!/^[a-z0-9_.-]{3,32}$/.test(username) || username === 'admin') {
    res.status(400).json({ error: 'ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ/ตัวเลข 3-32 ตัวอักษร และไม่ซ้ำกับ admin หลัก' });
    return;
  }
  if (!displayName) {
    res.status(400).json({ error: 'กรุณาระบุชื่อ-นามสกุล' });
    return;
  }
  if (!VALID_ROLES.includes(role)) {
    res.status(400).json({ error: 'สิทธิ์ผู้ใช้งานไม่ถูกต้อง' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' });
    return;
  }

  const users = storage.getUsers();
  if (users.some((u) => u.username.toLowerCase() === username)) {
    res.status(409).json({ error: 'ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว' });
    return;
  }

  const now = new Date().toISOString();
  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    username,
    displayName,
    department: department || role,
    role,
    passwordHash: hashPassword(password),
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  users.push(newUser);
  storage.saveUsers(users);
  storage.appendAuditLog({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: 'CREATE_USER',
    target: newUser.username,
    detail: `สร้างบัญชี ${newUser.displayName} สิทธิ์ ${newUser.role}`,
  });

  res.status(201).json({ user: toPublicUser(newUser) });
});

app.patch('/api/users/:id', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  const users = storage.getUsers();
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบผู้ใช้งานที่ระบุ' });
    return;
  }

  const target = users[idx];
  const displayName = sanitizeText(req.body?.displayName, 120) || target.displayName;
  const department = sanitizeText(req.body?.department, 120) || target.department;
  const role =
    req.body?.role && VALID_ROLES.includes(req.body.role) ? (req.body.role as UserRole) : target.role;
  const active = typeof req.body?.active === 'boolean' ? req.body.active : target.active;
  const resetPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (resetPassword && resetPassword.length < 8) {
    res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร' });
    return;
  }

  // Prevent locking out the last active admin
  if (target.role === 'admin' && (role !== 'admin' || !active)) {
    const otherActiveAdmin = users.some(
      (u) => u.id !== target.id && u.role === 'admin' && u.active
    );
    if (!otherActiveAdmin && !hasEnvAdminPasscode()) {
      res.status(400).json({ error: 'ไม่สามารถระงับหรือลดสิทธิ์ผู้ดูแลระบบคนสุดท้ายได้' });
      return;
    }
  }

  users[idx] = {
    ...target,
    displayName,
    department,
    role,
    active,
    passwordHash: resetPassword ? hashPassword(resetPassword) : target.passwordHash,
    updatedAt: new Date().toISOString(),
  };

  storage.saveUsers(users);
  storage.appendAuditLog({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: 'UPDATE_USER',
    target: target.username,
    detail: `อัปเดตสิทธิ์=${role}, สถานะ=${active ? 'ใช้งาน' : 'ระงับ'}${resetPassword ? ' (รีเซ็ตรหัสผ่าน)' : ''}`,
  });

  res.json({ user: toPublicUser(users[idx]) });
});

// ---------- Raw Materials Catalog ----------
app.get('/api/materials', authMiddleware, (req, res) => {
  const q = sanitizeText(req.query.q, 120).toLowerCase();
  const category = sanitizeText(req.query.category, 80);
  const includeInactive = req.query.includeInactive === 'true';

  const all = storage.getMaterials();
  const categories = Array.from(new Set(all.map((m) => m.category))).sort((a, b) =>
    a.localeCompare(b, 'th')
  );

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

  res.json({
    materials: filtered,
    totalCount: all.length,
    categories,
  });
});

app.post(
  '/api/materials',
  authMiddleware,
  requireRole(['admin', 'warehouse']),
  (req: AuthenticatedRequest, res) => {
    const code = sanitizeText(req.body?.code, 60);
    const name = sanitizeText(req.body?.name, 300);
    const unit = sanitizeText(req.body?.unit, 30) || 'kg';
    const category = sanitizeText(req.body?.category, 80) || deriveMaterialCategory(code);
    const stockQty = Number.isFinite(Number(req.body?.stockQty)) ? Number(req.body.stockQty) : 0;
    const minStock = Number.isFinite(Number(req.body?.minStock)) ? Number(req.body.minStock) : 0;
    const location = sanitizeText(req.body?.location, 100) || 'คลังวัตถุดิบหลัก';
    const notes = sanitizeText(req.body?.notes, 300);

    if (!code || !name) {
      res.status(400).json({ error: 'กรุณาระบุรหัสสินค้าและชื่อรายการวัตถุดิบ' });
      return;
    }

    const materials = storage.getMaterials();
    if (materials.some((m) => m.code.toLowerCase() === code.toLowerCase())) {
      res.status(409).json({ error: `รหัสวัตถุดิบ ${code} มีอยู่ในคลังแล้ว` });
      return;
    }

    const now = new Date().toISOString();
    const newItem: MaterialItem = {
      id: `mat-${crypto.randomUUID().slice(0, 8)}`,
      code,
      name,
      unit,
      category,
      stockQty: Math.max(0, stockQty),
      minStock: Math.max(0, minStock),
      location,
      notes,
      active: true,
      createdAt: now,
      updatedAt: now,
      updatedBy: req.user!.displayName,
    };

    materials.unshift(newItem);
    storage.saveMaterials(materials);
    storage.appendAuditLog({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action: 'ADD_MATERIAL',
      target: newItem.code,
      detail: `เพิ่มรายการวัตถุดิบ: ${newItem.code} - ${newItem.name} (${newItem.unit})`,
    });

    res.status(201).json({ material: newItem });
  }
);

app.patch(
  '/api/materials/:id',
  authMiddleware,
  requireRole(['admin', 'warehouse']),
  (req: AuthenticatedRequest, res) => {
    const materials = storage.getMaterials();
    const idx = materials.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'ไม่พบรายการวัตถุดิบที่ระบุ' });
      return;
    }

    const current = materials[idx];
    const nextCode = sanitizeText(req.body?.code, 60) || current.code;
    if (
      nextCode.toLowerCase() !== current.code.toLowerCase() &&
      materials.some((m, i) => i !== idx && m.code.toLowerCase() === nextCode.toLowerCase())
    ) {
      res.status(409).json({ error: `รหัสวัตถุดิบ ${nextCode} ซ้ำกับรายการอื่น` });
      return;
    }

    const updated: MaterialItem = {
      ...current,
      code: nextCode,
      name: sanitizeText(req.body?.name, 300) || current.name,
      unit: sanitizeText(req.body?.unit, 30) || current.unit,
      category: sanitizeText(req.body?.category, 80) || current.category,
      stockQty:
        req.body?.stockQty !== undefined && Number.isFinite(Number(req.body.stockQty))
          ? Math.max(0, Number(req.body.stockQty))
          : current.stockQty,
      minStock:
        req.body?.minStock !== undefined && Number.isFinite(Number(req.body.minStock))
          ? Math.max(0, Number(req.body.minStock))
          : current.minStock,
      location:
        req.body?.location !== undefined ? sanitizeText(req.body.location, 100) : current.location,
      notes: req.body?.notes !== undefined ? sanitizeText(req.body.notes, 300) : current.notes,
      active: typeof req.body?.active === 'boolean' ? req.body.active : current.active,
      updatedAt: new Date().toISOString(),
      updatedBy: req.user!.displayName,
    };

    materials[idx] = updated;
    storage.saveMaterials(materials);
    storage.appendAuditLog({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action: 'UPDATE_MATERIAL',
      target: updated.code,
      detail: `แก้ไขวัตถุดิบ ${updated.code} (คงเหลือ: ${updated.stockQty} ${updated.unit})`,
    });

    res.json({ material: updated });
  }
);

app.get('/api/materials/export', authMiddleware, async (_req, res) => {
  const materials = storage.getMaterials();
  const buffer = await buildMaterialsWorkbook(materials);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', 'attachment; filename="raw_materials_master.xlsx"');
  res.send(buffer);
});

// ---------- Requisitions ----------
function filterRequisitions(
  list: RequisitionRecord[],
  query: Record<string, unknown>
): RequisitionRecord[] {
  const q = sanitizeText(query.q, 120).toLowerCase();
  const departmentType = sanitizeText(query.departmentType, 40);
  const status = sanitizeText(query.status, 40);
  const formVariant = sanitizeText(query.formVariant, 20);
  const dateFrom = sanitizeText(query.dateFrom, 20);
  const dateTo = sanitizeText(query.dateTo, 20);

  return list
    .filter((rec) => {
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
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function canUserViewRequisition(
  rec: RequisitionRecord,
  userId: string,
  role: UserRole
): boolean {
  if (rec.createdBy === userId) return true;
  if (role === 'warehouse') {
    return (
      rec.mac5DocNo.trim().length > 0 &&
      rec.status !== 'draft' &&
      rec.status !== 'cancelled'
    );
  }
  return false;
}

app.get('/api/requisitions', authMiddleware, (req: AuthenticatedRequest, res) => {
  const all = storage.getRequisitions();
  const visibleRecords = all.filter((rec) =>
    canUserViewRequisition(rec, req.user!.userId, req.user!.role)
  );
  const filtered = filterRequisitions(visibleRecords, req.query as Record<string, unknown>);
  res.json({ requisitions: filtered, totalCount: visibleRecords.length });
});

app.get(
  '/api/requisitions/export/excel',
  authMiddleware,
  async (req: AuthenticatedRequest, res) => {
    const all = storage.getRequisitions();
    const visibleRecords = all.filter((rec) =>
      canUserViewRequisition(rec, req.user!.userId, req.user!.role)
    );
    const filtered = filterRequisitions(visibleRecords, req.query as Record<string, unknown>);
    const buffer = await buildRequisitionHistoryWorkbook(filtered);
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="requisition_history_${stamp}.xlsx"`
    );
    res.send(buffer);
  }
);

app.get('/api/requisitions/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  const all = storage.getRequisitions();
  const found = all.find((r) => r.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'ไม่พบใบเบิกวัตถุดิบที่ระบุ' });
    return;
  }
  if (!canUserViewRequisition(found, req.user!.userId, req.user!.role)) {
    res.status(403).json({
      error:
        req.user!.role === 'warehouse'
          ? 'ใบเบิกนี้ยังไม่ได้ระบุเลขที่ใบสำคัญ MAC 5 จึงยังไม่ส่งมาที่คลังวัตถุดิบ'
          : 'คุณไม่มีสิทธิ์ดูใบเบิกวัตถุดิบของผู้ใช้งานอื่น',
    });
    return;
  }
  res.json({ requisition: found });
});

app.get(
  '/api/requisitions/:id/export/excel',
  authMiddleware,
  async (req: AuthenticatedRequest, res) => {
    const all = storage.getRequisitions();
    const found = all.find((r) => r.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'ไม่พบใบเบิกวัตถุดิบที่ระบุ' });
      return;
    }
    if (!canUserViewRequisition(found, req.user!.userId, req.user!.role)) {
      res.status(403).json({ error: 'คุณไม่มีสิทธิ์ส่งออกใบเบิกวัตถุดิบนี้' });
      return;
    }
    const buffer = await buildSingleRequisitionWorkbook(found);
    const safeDoc = found.docNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="FM-WH-002_${safeDoc}.xlsx"`
    );
    res.send(buffer);
  }
);

app.post(
  '/api/requisitions',
  authMiddleware,
  requireRole(['admin', 'production', 'warehouse', 'qa']),
  (req: AuthenticatedRequest, res) => {
    const all = storage.getRequisitions();
    const requestedDocNo = sanitizeText(req.body?.docNumber, 50);
    const docNumber = requestedDocNo || generateDocNumber(all);

    if (all.some((r) => r.docNumber.toLowerCase() === docNumber.toLowerCase())) {
      res.status(409).json({ error: `เลขที่ใบเบิก ${docNumber} มีอยู่ในระบบแล้ว` });
      return;
    }

    const items = normalizeItems(req.body?.items);
    if (items.length === 0) {
      res.status(400).json({ error: 'กรุณาเพิ่มรายการวัตถุดิบอย่างน้อย 1 รายการ' });
      return;
    }

    const departmentType = VALID_DEPTS.includes(req.body?.departmentType)
      ? (req.body.departmentType as DepartmentType)
      : 'production';
    const formVariant = VALID_VARIANTS.includes(req.body?.formVariant)
      ? (req.body.formVariant as FormVariant)
      : items.length > 10
      ? 'long'
      : 'short';

    const requestedStatus = VALID_STATUSES.includes(req.body?.status)
      ? (req.body.status as RequisitionStatus)
      : 'pending_approval';

    const now = new Date().toISOString();
    const sigRaw = (req.body?.signatures || {}) as Record<string, Record<string, unknown>>;

    const record: RequisitionRecord = {
      id: `req-${crypto.randomUUID().slice(0, 10)}`,
      docNumber,
      issueDate: sanitizeText(req.body?.issueDate, 40) || formatTodayIssueDate(),
      departmentType,
      departmentOther: sanitizeText(req.body?.departmentOther, 120),
      mac5DocNo: sanitizeText(req.body?.mac5DocNo, 80),
      mac5Job: sanitizeText(req.body?.mac5Job, 80),
      productCode: sanitizeText(req.body?.productCode, 80),
      forProductName: sanitizeText(req.body?.forProductName, 200),
      produceQty: sanitizeText(String(req.body?.produceQty ?? ''), 60),
      chartOrderQty: sanitizeText(String(req.body?.chartOrderQty ?? ''), 60),
      productionRef: sanitizeText(req.body?.productionRef, 200),
      formVariant,
      items,
      remark: sanitizeText(req.body?.remark, 500),
      status: requestedStatus,
      signatures: {
        requester: {
          name: sanitizeText(sigRaw?.requester?.name, 80) || req.user!.displayName,
          date: sanitizeText(sigRaw?.requester?.date, 30) || formatTodayIssueDate(),
        },
        approver: {
          name: '',
          date: sanitizeText(sigRaw?.approver?.date, 30),
        },
        issuer: {
          name: sanitizeText(sigRaw?.issuer?.name, 80),
          date: sanitizeText(sigRaw?.issuer?.date, 30),
        },
        inspector: {
          name: sanitizeText(sigRaw?.inspector?.name, 80),
          date: sanitizeText(sigRaw?.inspector?.date, 30),
        },
      },
      createdBy: req.user!.userId,
      createdByName: req.user!.displayName,
      createdAt: now,
      updatedAt: now,
    };

    all.unshift(record);
    storage.saveRequisitions(all);
    storage.saveRequisitionSnapshot(record);
    storage.appendAuditLog({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action: 'CREATE_REQUISITION',
      target: record.docNumber,
      detail: `สร้างใบเบิกวัตถุดิบ ${record.docNumber} (${record.items.length} รายการ)`,
    });

    res.status(201).json({ requisition: record });
  }
);

app.patch('/api/requisitions/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  const all = storage.getRequisitions();
  const idx = all.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบใบเบิกวัตถุดิบที่ระบุ' });
    return;
  }

  const current = all[idx];
  const role = req.user!.role;

  if (!canUserViewRequisition(current, req.user!.userId, role)) {
    res.status(403).json({ error: 'คุณไม่มีสิทธิ์เข้าถึงหรือแก้ไขใบเบิกของผู้ใช้งานอื่น' });
    return;
  }

  if (current.status === 'cancelled' && role !== 'admin') {
    res.status(403).json({ error: 'เอกสารที่ยกเลิกแล้วไม่สามารถแก้ไขได้' });
    return;
  }

  const nextStatus =
    req.body?.status && VALID_STATUSES.includes(req.body.status)
      ? (req.body.status as RequisitionStatus)
      : current.status;

  // Enforce role permissions on status transitions
  if (nextStatus !== current.status && role !== 'admin') {
    const isOwner = current.createdBy === req.user!.userId;
    if (nextStatus === 'approved' && !isOwner && role !== 'qa') {
      res.status(403).json({ error: 'เฉพาะเจ้าของใบเบิก, QA หรือผู้ดูแลระบบเท่านั้นที่สามารถกดอนุมัติใบเบิกได้' });
      return;
    }
    if (nextStatus === 'issued' && role !== 'warehouse') {
      res.status(403).json({ error: 'เฉพาะฝ่ายคลังวัตถุดิบ หรือผู้ดูแลระบบเท่านั้นที่สามารถบันทึกจ่ายวัตถุดิบได้' });
      return;
    }
    if (nextStatus === 'qa_verified' && role !== 'qa') {
      res.status(403).json({ error: 'เฉพาะฝ่าย QA Line หรือผู้ดูแลระบบเท่านั้นที่สามารถลงชื่อตรวจสอบได้' });
      return;
    }
    if (
      nextStatus === 'cancelled' &&
      !(isOwner && current.status === 'draft')
    ) {
      res.status(403).json({ error: 'ไม่มีสิทธิ์ยกเลิกเอกสารนี้' });
      return;
    }
  }

  const items = req.body?.items ? normalizeItems(req.body.items) : current.items;
  const sigRaw = (req.body?.signatures || {}) as Record<string, Record<string, unknown>>;

  const updated: RequisitionRecord = {
    ...current,
    issueDate: sanitizeText(req.body?.issueDate, 40) || current.issueDate,
    departmentType: VALID_DEPTS.includes(req.body?.departmentType)
      ? (req.body.departmentType as DepartmentType)
      : current.departmentType,
    departmentOther:
      req.body?.departmentOther !== undefined
        ? sanitizeText(req.body.departmentOther, 120)
        : current.departmentOther,
    mac5DocNo:
      req.body?.mac5DocNo !== undefined
        ? sanitizeText(req.body.mac5DocNo, 80)
        : current.mac5DocNo,
    mac5Job:
      req.body?.mac5Job !== undefined ? sanitizeText(req.body.mac5Job, 80) : current.mac5Job,
    productCode:
      req.body?.productCode !== undefined
        ? sanitizeText(req.body.productCode, 80)
        : current.productCode,
    forProductName:
      req.body?.forProductName !== undefined
        ? sanitizeText(req.body.forProductName, 200)
        : current.forProductName,
    produceQty:
      req.body?.produceQty !== undefined
        ? sanitizeText(String(req.body.produceQty), 60)
        : current.produceQty,
    chartOrderQty:
      req.body?.chartOrderQty !== undefined
        ? sanitizeText(String(req.body.chartOrderQty), 60)
        : current.chartOrderQty,
    productionRef:
      req.body?.productionRef !== undefined
        ? sanitizeText(req.body.productionRef, 200)
        : current.productionRef,
    formVariant: VALID_VARIANTS.includes(req.body?.formVariant)
      ? (req.body.formVariant as FormVariant)
      : current.formVariant,
    items,
    remark: req.body?.remark !== undefined ? sanitizeText(req.body.remark, 500) : current.remark,
    status: nextStatus,
    signatures: {
      requester: {
        name:
          sigRaw?.requester?.name !== undefined
            ? sanitizeText(sigRaw.requester.name, 80)
            : current.signatures.requester.name,
        date:
          sigRaw?.requester?.date !== undefined
            ? sanitizeText(sigRaw.requester.date, 30)
            : current.signatures.requester.date,
      },
      approver: {
        name: '',
        date:
          sigRaw?.approver?.date !== undefined
            ? sanitizeText(sigRaw.approver.date, 30)
            : current.signatures.approver.date,
      },
      issuer: {
        name:
          sigRaw?.issuer?.name !== undefined
            ? sanitizeText(sigRaw.issuer.name, 80)
            : current.signatures.issuer.name,
        date:
          sigRaw?.issuer?.date !== undefined
            ? sanitizeText(sigRaw.issuer.date, 30)
            : current.signatures.issuer.date,
      },
      inspector: {
        name:
          sigRaw?.inspector?.name !== undefined
            ? sanitizeText(sigRaw.inspector.name, 80)
            : current.signatures.inspector.name,
        date:
          sigRaw?.inspector?.date !== undefined
            ? sanitizeText(sigRaw.inspector.date, 30)
            : current.signatures.inspector.date,
      },
    },
    updatedAt: new Date().toISOString(),
  };

  all[idx] = updated;
  storage.saveRequisitions(all);
  storage.saveRequisitionSnapshot(updated);
  storage.appendAuditLog({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: 'UPDATE_REQUISITION',
    target: updated.docNumber,
    detail: `อัปเดตใบเบิก ${updated.docNumber} (สถานะ: ${updated.status})`,
  });

  res.json({ requisition: updated });
});

app.delete('/api/requisitions/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  const all = storage.getRequisitions();
  const idx = all.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบใบเบิกวัตถุดิบที่ระบุ' });
    return;
  }

  const target = all[idx];
  if (target.createdBy !== req.user!.userId) {
    res.status(403).json({ error: 'คุณไม่มีสิทธิ์ลบใบเบิกของผู้ใช้งานอื่น' });
    return;
  }
  const isAdmin = req.user!.role === 'admin';
  const isOwnerDraft = target.status === 'draft';
  if (!isAdmin && !isOwnerDraft) {
    res.status(403).json({ error: 'คุณไม่มีสิทธิ์ลบใบเบิกนี้' });
    return;
  }

  all.splice(idx, 1);
  storage.saveRequisitions(all);
  storage.appendAuditLog({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: 'DELETE_REQUISITION',
    target: target.docNumber,
    detail: `ลบใบเบิก ${target.docNumber}`,
  });

  res.json({ ok: true });
});

// ---------- Server Folder, Daily Backup & Audit Logs ----------
app.get(
  '/api/server/info',
  authMiddleware,
  requireRole(['admin', 'warehouse']),
  (_req, res) => {
    res.json({
      info: storage.getFolderInfo(),
      backups: storage.getBackupList(),
    });
  }
);

app.patch(
  '/api/server/settings',
  authMiddleware,
  requireRole(['admin']),
  (req: AuthenticatedRequest, res) => {
    const updated = storage.saveSettings({
      autoBackupEnabled: req.body?.autoBackupEnabled,
      autoBackupHour:
        req.body?.autoBackupHour !== undefined ? Number(req.body.autoBackupHour) : undefined,
      retentionDays:
        req.body?.retentionDays !== undefined ? Number(req.body.retentionDays) : undefined,
    });
    storage.appendAuditLog({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action: 'UPDATE_BACKUP_SETTINGS',
      target: 'settings',
      detail: `ตั้งค่าสำรองข้อมูลอัตโนมัติ: ${updated.autoBackupEnabled ? 'เปิด' : 'ปิด'} เวลา ${updated.autoBackupHour}:00 เก็บ ${updated.retentionDays} วัน`,
    });
    res.json({ settings: updated, info: storage.getFolderInfo() });
  }
);

app.post(
  '/api/backups/run',
  authMiddleware,
  requireRole(['admin']),
  (req: AuthenticatedRequest, res) => {
    const meta = storage.createBackup('manual');
    storage.appendAuditLog({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action: 'MANUAL_BACKUP',
      target: meta.fileName,
      detail: `สำรองข้อมูลด้วยตนเอง (${meta.totalRequisitions} ใบเบิก, ${meta.totalMaterials} วัตถุดิบ)`,
    });
    res.status(201).json({ backup: meta, backups: storage.getBackupList() });
  }
);

app.get(
  '/api/backups/:id/download',
  authMiddleware,
  requireRole(['admin']),
  (req, res) => {
    const resolved = storage.resolveBackupFilePath(req.params.id);
    if (!resolved) {
      res.status(404).json({ error: 'ไม่พบไฟล์สำรองข้อมูล' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${resolved.meta.fileName}"`);
    res.sendFile(resolved.path);
  }
);

app.get(
  '/api/backups/snapshot',
  authMiddleware,
  requireRole(['admin', 'warehouse']),
  (_req, res) => {
    res.json({ archive: storage.buildCurrentArchive('manual') });
  }
);

app.post(
  '/api/backups/import',
  authMiddleware,
  requireRole(['admin']),
  (req: AuthenticatedRequest, res) => {
    try {
      const archive = req.body?.archive;
      if (!archive || !Array.isArray(archive.materials) || !Array.isArray(archive.requisitions)) {
        res.status(400).json({ error: 'โครงสร้างข้อมูลสำรองไม่ถูกต้อง' });
        return;
      }
      const restored = storage.restoreArchivePayload(archive);
      storage.appendAuditLog({
        userId: req.user!.userId,
        username: req.user!.username,
        role: req.user!.role,
        action: 'IMPORT_CLOUD_BACKUP',
        target: restored.fileName,
        detail: `กู้คืนข้อมูลจาก Firebase / ไฟล์สำรอง (${restored.totalRequisitions} ใบเบิก, ${restored.totalMaterials} วัตถุดิบ)`,
      });
      res.json({ ok: true, restored });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'ไม่สามารถนำเข้าข้อมูลสำรองได้',
      });
    }
  }
);

app.post(
  '/api/backups/:id/restore',
  authMiddleware,
  requireRole(['admin']),
  (req: AuthenticatedRequest, res) => {
    try {
      const restored = storage.restoreBackup(req.params.id);
      storage.appendAuditLog({
        userId: req.user!.userId,
        username: req.user!.username,
        role: req.user!.role,
        action: 'RESTORE_BACKUP',
        target: restored.fileName,
        detail: `กู้คืนข้อมูลจากสำรองวันที่ ${restored.folderName}`,
      });
      res.json({ ok: true, restored });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'ไม่สามารถกู้คืนข้อมูลได้',
      });
    }
  }
);

app.get('/api/audit-logs', authMiddleware, requireRole(['admin']), (_req, res) => {
  res.json({ logs: storage.getAuditLogs(200) });
});

// ---------- Vite Dev Middleware / Production Static Serving ----------
async function startServer(): Promise<void> {
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'ไม่พบเส้นทาง API ที่ระบุ' });
  });

  const httpServer = http.createServer(app);
  const distDir = path.resolve(process.cwd(), 'dist');
  const hasDist = fs.existsSync(path.join(distDir, 'index.html'));
  const hasVitePkg = fs.existsSync(path.resolve(process.cwd(), 'node_modules', 'vite'));
  const useStaticProd = process.env.NODE_ENV === 'production' || (hasDist && !hasVitePkg);

  if (!useStaticProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        port: PORT,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (hasDist) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    console.warn('Warning: dist/index.html not found. Run npm run build first.');
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `FM-WH-002 Online Requisition Server listening on http://0.0.0.0:${PORT} (Data dir: ${storage.rootDir})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
