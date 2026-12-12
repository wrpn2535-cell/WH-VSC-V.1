import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudUpload,
  Database,
  Download,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api.ts';
import { formatBytes, formatThaiDateTime } from '../constants.ts';
import {
  deleteBackupFromFirebase,
  downloadArchiveFromFirebase,
  type FirebaseBackupRecord,
  listFirebaseBackups,
  uploadArchiveToFirebase,
} from '../services/firebaseBackup.ts';
import type { BackupArchiveData, UserRole } from '../types.ts';

interface ServerBackupPanelProps {
  userRole: UserRole;
  onRestored: () => Promise<void>;
}

function downloadJsonObject(data: BackupArchiveData, fileName: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function ServerBackupPanel({ userRole, onRestored }: ServerBackupPanelProps) {
  const isAdmin = userRole === 'admin';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [stats, setStats] = useState<{
    totalMaterials: number;
    totalRequisitions: number;
    totalUsers: number;
  } | null>(null);
  const [snapshots, setSnapshots] = useState<FirebaseBackupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function loadBackupDashboard() {
    setLoading(true);
    try {
      const [overview, list] = await Promise.all([
        api.getFirebaseOverview(),
        listFirebaseBackups(),
      ]);
      setStats(overview);
      setSnapshots(list);
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลจาก Firebase ได้',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadBackupDashboard();
  }, []);

  async function handleDownloadJsonNow() {
    setBusy(true);
    setMessage(null);
    try {
      const { archive } = await api.getBackupSnapshot();
      const now = new Date();
      const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(
        now.getMinutes()
      ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      const fileName = `FM-WH-002_Firebase_Backup_${stamp}.json`;
      downloadJsonObject(archive, fileName);
      setMessage({
        type: 'ok',
        text: `ดาวน์โหลดไฟล์สำรองข้อมูล ${fileName} เรียบร้อยแล้ว (${archive.requisitions.length} ใบเบิก, ${archive.materials.length} วัตถุดิบ)`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ดาวน์โหลดไฟล์สำรองข้อมูลไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleExportAllExcel() {
    setBusy(true);
    setMessage(null);
    try {
      await api.exportRequisitionsExcel();
      setMessage({
        type: 'ok',
        text: 'ส่งออกไฟล์ Excel รวมประวัติใบเบิกทั้งหมดเรียบร้อยแล้ว',
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ส่งออกไฟล์ Excel ไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCloudSnapshot() {
    setBusy(true);
    setMessage(null);
    try {
      const { archive } = await api.getBackupSnapshot();
      const uploaded = await uploadArchiveToFirebase(archive, { trigger: 'manual' });
      await loadBackupDashboard();
      setMessage({
        type: 'ok',
        text: `บันทึกชุดสำรองลง Firebase Cloud สำเร็จ: ${uploaded.fileName} (${uploaded.totalRequisitions} ใบเบิก, ${uploaded.totalMaterials} วัตถุดิบ)`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'บันทึกชุดสำรองบน Firebase ไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadSnapshot(backupId: string) {
    setBusy(true);
    setMessage(null);
    try {
      const { record, archive } = await downloadArchiveFromFirebase(backupId);
      downloadJsonObject(archive, record.fileName || `${backupId}.json`);
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ดาวน์โหลดไฟล์สำรองไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreSnapshot(backupId: string) {
    setBusy(true);
    setMessage(null);
    try {
      const { record, archive } = await downloadArchiveFromFirebase(backupId);
      const res = await api.importBackupArchive(archive);
      setConfirmRestoreId(null);
      await loadBackupDashboard();
      await onRestored();
      setMessage({
        type: 'ok',
        text: `กู้คืนข้อมูลจาก ${record.fileName} เข้าสู่ Firebase เรียบร้อยแล้ว (${res.restored.totalRequisitions} ใบเบิก, ${res.restored.totalMaterials} วัตถุดิบ)`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'กู้คืนข้อมูลไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSnapshot(backupId: string) {
    setBusy(true);
    setMessage(null);
    try {
      await deleteBackupFromFirebase(backupId);
      await loadBackupDashboard();
      setMessage({ type: 'ok', text: 'ลบชุดสำรองข้อมูลเรียบร้อยแล้ว' });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ลบชุดสำรองข้อมูลไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleImportJsonFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupArchiveData;
      const res = await api.importBackupArchive(parsed);
      await loadBackupDashboard();
      await onRestored();
      setMessage({
        type: 'ok',
        text: `นำเข้าข้อมูลจากไฟล์ ${file.name} เข้าสู่ Firebase เรียบร้อยแล้ว (${res.restored.totalRequisitions} ใบเบิก, ${res.restored.totalMaterials} วัตถุดิบ)`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'นำเข้าไฟล์สำรองข้อมูลไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
        ฟังก์ชันดาวน์โหลดและจัดการสำรองข้อมูลสงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {message ? (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {message.text}
        </div>
      ) : null}

      {/* Direct Firebase Backup & Admin Manual Download */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Cloud className="w-5 h-5 text-blue-600" />
              <span>ฐานข้อมูลกลาง Firebase Cloud และการดาวน์โหลดไฟล์สำรอง (Admin)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ข้อมูลใบเบิก วัตถุดิบ และผู้ใช้งานทั้งหมดถูกจัดเก็บบน Firebase Firestore โดยตรง
              ผู้ดูแลระบบสามารถดาวน์โหลดไฟล์สำรอง (.json) หรือ Excel เก็บไว้เพิ่มเติมได้ทุกเมื่อ
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadBackupDashboard()}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 self-start cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>รีเฟรชข้อมูล</span>
          </button>
        </div>

        {/* Overview KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="text-xs text-slate-500">รายการวัตถุดิบทั้งหมด</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
              {stats ? stats.totalMaterials.toLocaleString('th-TH') : '-'}
            </div>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="text-xs text-slate-500">ใบเบิกวัตถุดิบในระบบ</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
              {stats ? stats.totalRequisitions.toLocaleString('th-TH') : '-'}
            </div>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="text-xs text-slate-500">บัญชีผู้ใช้งาน Google</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
              {stats ? stats.totalUsers.toLocaleString('th-TH') : '-'}
            </div>
          </div>
        </div>

        {/* Admin Actions */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDownloadJsonNow()}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>ดาวน์โหลดไฟล์สำรองข้อมูลทั้งหมด (.json)</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExportAllExcel()}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>ส่งออกรายงาน Excel ทั้งหมด (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveCloudSnapshot()}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-2 cursor-pointer"
          >
            <CloudUpload className="w-4 h-4" />
            <span>บันทึกจุดสำรอง Snapshot บน Firebase</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg inline-flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>นำเข้า/กู้คืนจากไฟล์ .json</span>
          </button>
        </div>
      </div>

      {/* Saved Cloud Snapshot History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-slate-600" />
            <h3 className="text-base font-bold text-slate-900">
              ประวัติจุดสำรอง Snapshot บน Firebase ({snapshots.length} ชุด)
            </h3>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">วันที่สำรอง</th>
                <th className="py-3 px-4">ชื่อชุดสำรอง</th>
                <th className="py-3 px-4">ผู้บันทึก</th>
                <th className="py-3 px-4 text-right">วัตถุดิบ / ใบเบิก</th>
                <th className="py-3 px-4 text-right">ขนาด</th>
                <th className="py-3 px-4 text-right">ดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    กำลังโหลดข้อมูลชุดสำรองจาก Firebase...
                  </td>
                </tr>
              ) : snapshots.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    ยังไม่มีจุดสำรอง Snapshot (สามารถกด &quot;ดาวน์โหลดไฟล์สำรองข้อมูลทั้งหมด (.json)&quot; หรือ &quot;บันทึกจุดสำรอง Snapshot&quot; ด้านบนได้ทันที)
                  </td>
                </tr>
              ) : (
                snapshots.map((snap) => (
                  <tr key={snap.backupId} className="hover:bg-slate-50/75">
                    <td className="py-2.5 px-4 font-mono-tabular whitespace-nowrap text-slate-700">
                      <div>{snap.folderName}</div>
                      <div className="text-[11px] text-slate-400">
                        {formatThaiDateTime(snap.createdAtIso)}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-900">
                      {snap.fileName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{snap.ownerEmail || '-'}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                      {snap.totalMaterials} / {snap.totalRequisitions}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-600 whitespace-nowrap">
                      {formatBytes(snap.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDownloadSnapshot(snap.backupId)}
                          className="px-2.5 py-1 text-slate-700 hover:bg-slate-100 rounded inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>ดาวน์โหลด .json</span>
                        </button>

                        {confirmRestoreId === snap.backupId ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRestoreSnapshot(snap.backupId)}
                              className="px-2.5 py-1 text-white bg-rose-600 hover:bg-rose-700 rounded font-semibold cursor-pointer"
                            >
                              ยืนยันกู้คืน
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreId(null)}
                              className="px-2.5 py-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmRestoreId(snap.backupId)}
                            className="px-2.5 py-1 text-amber-700 hover:bg-amber-50 rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>กู้คืน</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteSnapshot(snap.backupId)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          title="ลบชุดสำรองนี้"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
    </div>
  );
}
