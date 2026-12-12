import React, { useEffect, useState } from 'react';
import { Edit3, Shield, UserPlus, X } from 'lucide-react';
import { api } from '../api.ts';
import { formatThaiDateTime, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../constants.ts';
import type { AuditLogEntry, PublicUser, UserRole } from '../types.ts';

export function UserAdminPanel() {
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [department, setDepartment] = useState('');
  const [role, setRole] = useState<UserRole>('production');
  const [password, setPassword] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  async function loadAll() {
    setLoading(true);
    setErrorMsg('');
    try {
      const [uRes, lRes] = await Promise.all([api.getUsers(), api.getAuditLogs()]);
      setUsers(uRes.users);
      setLogs(lRes.logs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลผู้ใช้งานได้');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function openCreate() {
    setEditingUser(null);
    setUsername('');
    setDisplayName('');
    setDepartment('ฝ่ายผลิต');
    setRole('production');
    setPassword('');
    setActive(true);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(u: PublicUser) {
    setEditingUser(u);
    setUsername(u.username);
    setDisplayName(u.displayName);
    setDepartment(u.department);
    setRole(u.role);
    setPassword('');
    setActive(u.active);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingUser) {
        await api.updateUser(editingUser.id, {
          displayName: displayName.trim(),
          department: department.trim(),
          role,
          active,
          newPassword: password ? password : undefined,
        });
      } else {
        await api.createUser({
          username: username.trim(),
          displayName: displayName.trim(),
          department: department.trim(),
          role,
          password,
        });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'บันทึกผู้ใช้งานไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Role Permissions Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              จัดการบัญชีผู้ใช้งานและสิทธิ์ความปลอดภัย (RBAC)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              กำหนดสิทธิ์การเข้าถึงตามหน้าที่งานในองค์กร พร้อมระบบเข้ารหัสรหัสผ่านบนเครื่องแม่ข่าย
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-2 self-start whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>เพิ่มผู้ใช้งานใหม่</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {(['admin', 'warehouse', 'production', 'qa'] as UserRole[]).map((r) => (
            <div key={r} className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/70">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 mb-1">
                <Shield className="w-3.5 h-3.5 text-slate-600" />
                <span>{ROLE_LABELS[r]}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{ROLE_DESCRIPTIONS[r]}</p>
            </div>
          ))}
        </div>
      </div>

      {errorMsg ? (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
          {errorMsg}
        </div>
      ) : null}

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-900">
            รายชื่อผู้ใช้งานทั้งหมด ({users.length} บัญชี)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">ชื่อผู้ใช้</th>
                <th className="py-3 px-4">ชื่อ-นามสกุล</th>
                <th className="py-3 px-4">แผนก</th>
                <th className="py-3 px-4">สิทธิ์การใช้งาน</th>
                <th className="py-3 px-4">สถานะ</th>
                <th className="py-3 px-4 text-right">แก้ไข</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    กำลังโหลดรายชื่อผู้ใช้...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    ยังไม่มีบัญชีผู้ใช้งานเพิ่มเติมในระบบ
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/75">
                    <td className="py-2.5 px-4 font-mono-tabular text-xs font-semibold text-slate-900">
                      {u.username}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-slate-800">
                      {u.displayName}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{u.department}</td>
                    <td className="py-2.5 px-4 text-xs font-semibold text-slate-800">
                      {ROLE_LABELS[u.role]}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <span
                        className={
                          u.active ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'
                        }
                      >
                        {u.active ? 'เปิดใช้งาน' : 'ระงับสิทธิ์'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>แก้ไข</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Security Audit Logs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-900">
            บันทึกความปลอดภัยและประวัติการปฏิบัติงาน (Audit Log)
          </h3>
        </div>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-4 whitespace-nowrap">วัน-เวลา</th>
                <th className="py-2.5 px-4 whitespace-nowrap">ผู้ใช้งาน</th>
                <th className="py-2.5 px-4 whitespace-nowrap">การกระทำ</th>
                <th className="py-2.5 px-4">รายละเอียด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    ยังไม่มีบันทึกกิจกรรม
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/75">
                    <td className="py-2 px-4 font-mono-tabular text-slate-500 whitespace-nowrap">
                      {formatThaiDateTime(log.timestamp)}
                    </td>
                    <td className="py-2 px-4 whitespace-nowrap">
                      <span className="font-mono-tabular font-semibold text-slate-900">
                        {log.username}
                      </span>{' '}
                      <span className="text-slate-400">({log.role})</span>
                    </td>
                    <td className="py-2 px-4 font-mono-tabular text-slate-700 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2 px-4 text-slate-600">{log.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit User Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? `แก้ไขบัญชี: ${editingUser.username}` : 'สร้างบัญชีผู้ใช้งานใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError ? (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                {formError}
              </div>
            ) : null}

            <form onSubmit={handleSaveUser} className="space-y-3.5">
              {!editingUser ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อผู้ใช้งาน (Username) *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="เช่น wh_staff01 หรือ prod_line1"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:border-slate-900"
                  />
                </div>
              ) : null}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ชื่อ-นามสกุล *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  สิทธิ์ในระบบ (Role) *
                </label>
                <select
                  value={role}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setRole(nextRole);
                    if (!editingUser) {
                      setDepartment(ROLE_LABELS[nextRole]);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                >
                  <option value="production">{ROLE_LABELS.production}</option>
                  <option value="warehouse">{ROLE_LABELS.warehouse}</option>
                  <option value="qa">{ROLE_LABELS.qa}</option>
                  <option value="admin">{ROLE_LABELS.admin}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  แผนก / ฝ่ายงาน
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingUser ? 'รหัสผ่านใหม่ (เว้นว่างหากไม่ต้องการเปลี่ยน)' : 'รหัสผ่าน * (อย่างน้อย 8 ตัวอักษร)'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="อย่างน้อย 8 ตัวอักษร"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              {editingUser ? (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                  />
                  <span>อนุญาตให้เข้าสู่ระบบได้</span>
                </label>
              ) : null}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลผู้ใช้'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
