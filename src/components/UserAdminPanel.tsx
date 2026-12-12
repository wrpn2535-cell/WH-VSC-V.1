import React, { useEffect, useState } from 'react';
import { CheckCircle2, Edit3, MailPlus, RefreshCw, Shield, Trash2, X } from 'lucide-react';
import { api } from '../api.ts';
import { formatThaiDateTime, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../constants.ts';
import type { AllowedEmailEntry, AuditLogEntry, PublicUser, UserRole } from '../types.ts';

export function UserAdminPanel() {
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [allowedEmails, setAllowedEmails] = useState<AllowedEmailEntry[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Whitelist form
  const [wlEmail, setWlEmail] = useState('');
  const [wlRole, setWlRole] = useState<UserRole>('production');
  const [wlDept, setWlDept] = useState('ฝ่ายผลิต');
  const [wlSaving, setWlSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [department, setDepartment] = useState('');
  const [role, setRole] = useState<UserRole>('production');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  async function loadAll() {
    setLoading(true);
    setErrorMsg('');
    try {
      const [uRes, wRes, lRes] = await Promise.all([
        api.getUsers(),
        api.getAllowedEmails(),
        api.getAuditLogs(),
      ]);
      const sortedUsers = [...uRes.users].sort((a, b) => {
        if (a.active !== b.active) return a.active ? 1 : -1;
        return b.createdAt.localeCompare(a.createdAt);
      });
      setUsers(sortedUsers);
      setAllowedEmails(wRes.allowedEmails);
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

  async function handleAddWhitelist(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setWlSaving(true);
    try {
      await api.saveAllowedEmail({
        email: wlEmail.trim().toLowerCase(),
        role: wlRole,
        department: wlDept.trim() || 'ฝ่ายผลิต',
        active: true,
      });
      setWlEmail('');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกอีเมลอนุญาตไม่สำเร็จ');
    } finally {
      setWlSaving(false);
    }
  }

  async function handleDeleteWhitelist(entry: AllowedEmailEntry) {
    setErrorMsg('');
    try {
      await api.deleteAllowedEmail(entry.emailKey);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ลบอีเมลอนุญาตไม่สำเร็จ');
    }
  }

  async function handleQuickApprove(u: PublicUser) {
    setErrorMsg('');
    try {
      await api.updateUser(u.id, {
        active: true,
        department: u.department === 'รออนุมัติสิทธิ์จาก Admin' ? 'ฝ่ายผลิต' : u.department,
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'อนุมัติผู้ใช้งานไม่สำเร็จ');
    }
  }

  function openEdit(u: PublicUser) {
    setEditingUser(u);
    setDisplayName(u.displayName);
    setDepartment(u.department);
    setRole(u.role);
    setActive(u.active);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setFormError('');
    setSaving(true);
    try {
      await api.updateUser(editingUser.id, {
        displayName: displayName.trim(),
        department: department.trim(),
        role,
        active,
      });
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
              จัดการบัญชีผู้ใช้งานและสิทธิ์ความปลอดภัยบน Firebase (ระบบปิดเฉพาะผู้ได้รับอนุญาต)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              บุคคลภายนอกที่ไม่ได้อยู่ในรายชื่ออนุญาต (Whitelist) หรือยังไม่ได้รับการกดอนุมัติจาก Admin จะถูกปฏิเสธการเข้าใช้งานทันทีและไม่สามารถเปิดดูข้อมูลสูตร/วัตถุดิบได้
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-2 self-start whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>รีเฟรชรายชื่อ</span>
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

      {/* Pre-Approved Email Whitelist */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <MailPlus className="w-4 h-4 text-slate-700" />
            <span>กำหนดอีเมล Google ที่อนุญาตล่วงหน้า (Whitelist · {allowedEmails.length} อีเมล)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            เพิ่มอีเมล Google ของพนักงานและกำหนดฝ่ายไว้ล่วงหน้า เฉพาะอีเมลที่อยู่ในรายการนี้หรือได้รับอนุมัติจาก Admin เท่านั้นจึงจะเข้าสู่ระบบได้
          </p>
        </div>

        <form onSubmit={handleAddWhitelist} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="email"
            required
            placeholder="อีเมล Google พนักงาน (เช่น staff@gmail.com)"
            value={wlEmail}
            onChange={(e) => setWlEmail(e.target.value)}
            className="md:col-span-5 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          />
          <select
            value={wlRole}
            onChange={(e) => setWlRole(e.target.value as UserRole)}
            className="md:col-span-3 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          >
            <option value="production">{ROLE_LABELS.production}</option>
            <option value="warehouse">{ROLE_LABELS.warehouse}</option>
            <option value="qa">{ROLE_LABELS.qa}</option>
            <option value="admin">{ROLE_LABELS.admin}</option>
          </select>
          <input
            type="text"
            placeholder="ชื่อแผนก / ฝ่ายงาน"
            value={wlDept}
            onChange={(e) => setWlDept(e.target.value)}
            className="md:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          />
          <button
            type="submit"
            disabled={wlSaving}
            className="md:col-span-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            {wlSaving ? 'กำลังบันทึก...' : '+ เพิ่มอีเมลอนุญาต'}
          </button>
        </form>

        {allowedEmails.length > 0 ? (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2 px-3">อีเมลที่อนุญาต</th>
                  <th className="py-2 px-3">สิทธิ์เริ่มต้น</th>
                  <th className="py-2 px-3">แผนก</th>
                  <th className="py-2 px-3 text-right">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allowedEmails.map((entry) => (
                  <tr key={entry.emailKey} className="hover:bg-slate-50/75">
                    <td className="py-2 px-3 font-mono-tabular font-semibold text-slate-900">
                      {entry.email}
                    </td>
                    <td className="py-2 px-3 text-slate-700">{ROLE_LABELS[entry.role]}</td>
                    <td className="py-2 px-3 text-slate-600">{entry.department}</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteWhitelist(entry)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        title="นำออกจากรายการอนุญาต"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-900">
            รายชื่อผู้ใช้งานที่เคยเข้าสู่ระบบ ({users.length} บัญชี)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">อีเมล Google</th>
                <th className="py-3 px-4">ชื่อ-นามสกุล</th>
                <th className="py-3 px-4">แผนก</th>
                <th className="py-3 px-4">สิทธิ์การใช้งาน</th>
                <th className="py-3 px-4">สถานะ</th>
                <th className="py-3 px-4 text-right">จัดการ</th>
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
                  <tr
                    key={u.id}
                    className={u.active ? 'hover:bg-slate-50/75' : 'bg-amber-50/60 hover:bg-amber-50'}
                  >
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
                          u.active ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'
                        }
                      >
                        {u.active ? 'อนุญาตแล้ว' : 'รออนุมัติ / ถูกระงับ'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {!u.active ? (
                          <button
                            type="button"
                            onClick={() => void handleQuickApprove(u)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>อนุมัติ</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>แก้ไข</span>
                        </button>
                      </div>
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

      {/* Edit User Role Modal */}
      {modalOpen && editingUser ? (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900 truncate">
                แก้ไขสิทธิ์: {editingUser.username}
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

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                />
                <span>อนุญาตให้เข้าสู่ระบบได้</span>
              </label>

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
