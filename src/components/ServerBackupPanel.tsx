import React, { useEffect, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  Check,
  Cloud,
  CloudUpload,
  Copy,
  Download,
  FolderOpen,
  FolderSync,
  HardDrive,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Unplug,
  Upload,
} from 'lucide-react';
import { api } from '../api.ts';
import {
  COMPANY_SERVER_FOLDER,
  formatBytes,
  formatThaiDateTime,
  RM_DATA_FOLDER,
} from '../constants.ts';
import type { SharedFolderStatus } from '../offlineEngine.ts';
import {
  deleteBackupFromFirebase,
  downloadArchiveFromFirebase,
  type FirebaseBackupRecord,
  listFirebaseBackups,
  signInFirebaseGoogle,
  signOutFirebaseGoogle,
  subscribeFirebaseUser,
  uploadArchiveToFirebase,
} from '../services/firebaseBackup.ts';
import type { BackupMetadata, ServerFolderInfo, UserRole } from '../types.ts';

interface ServerBackupPanelProps {
  userRole: UserRole;
  onRestored: () => Promise<void>;
}

export function ServerBackupPanel({ userRole, onRestored }: ServerBackupPanelProps) {
  const isAdmin = userRole === 'admin';
  const isStandalone = api.getRuntimeMode() === 'standalone';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [info, setInfo] = useState<ServerFolderInfo | null>(null);
  const [backups, setBackups] = useState<BackupMetadata[]>([]);
  const [sharedStatus, setSharedStatus] = useState<SharedFolderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [autoHour, setAutoHour] = useState(18);
  const [retentionDays, setRetentionDays] = useState(90);
  const [busy, setBusy] = useState(false);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);

  // Firebase Cloud Backup State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseBackups, setFirebaseBackups] = useState<FirebaseBackupRecord[]>([]);
  const [firebaseLoading, setFirebaseLoading] = useState(false);
  const [firebaseBusy, setFirebaseBusy] = useState(false);
  const [confirmFbRestoreId, setConfirmFbRestoreId] = useState<string | null>(null);

  async function refreshFirebaseBackups(activeUser: FirebaseUser | null = firebaseUser) {
    if (!activeUser || !activeUser.emailVerified) {
      setFirebaseBackups([]);
      return;
    }
    setFirebaseLoading(true);
    try {
      const list = await listFirebaseBackups();
      setFirebaseBackups(list);
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถโหลดรายการสำรองบน Firebase ได้',
      });
    } finally {
      setFirebaseLoading(false);
    }
  }

  async function loadInfo() {
    setLoading(true);
    try {
      const [res, folderRes] = await Promise.all([
        api.getServerInfo(),
        isStandalone ? api.getSharedFolderStatus() : Promise.resolve(null),
      ]);
      setInfo(res.info);
      setBackups(res.backups);
      setAutoEnabled(res.info.autoBackupEnabled);
      setAutoHour(res.info.autoBackupHour);
      setRetentionDays(res.info.retentionDays);
      if (folderRes) setSharedStatus(folderRes);
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลการจัดเก็บได้',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInfo();
  }, []);

  useEffect(() => {
    const unsub = subscribeFirebaseUser((user) => {
      setFirebaseUser(user);
      if (user) {
        void refreshFirebaseBackups(user);
      } else {
        setFirebaseBackups([]);
      }
    });
    return unsub;
  }, []);

  async function handleConnectGoogleFirebase() {
    setFirebaseBusy(true);
    setMessage(null);
    try {
      const user = await signInFirebaseGoogle();
      setFirebaseUser(user);
      await refreshFirebaseBackups(user);
      setMessage({
        type: 'ok',
        text: `เชื่อมต่อบัญชี Firebase สำเร็จ (${user.email || user.displayName}) พร้อมสำรองข้อมูลขึ้นคลาวด์แล้ว`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'เชื่อมต่อบัญชี Google Firebase ไม่สำเร็จ',
      });
    } finally {
      setFirebaseBusy(false);
    }
  }

  async function handleSignOutFirebase() {
    setFirebaseBusy(true);
    try {
      await signOutFirebaseGoogle();
      setFirebaseUser(null);
      setFirebaseBackups([]);
    } finally {
      setFirebaseBusy(false);
    }
  }

  async function handleUploadToFirebaseOnly() {
    setFirebaseBusy(true);
    setMessage(null);
    try {
      const snap = await api.getBackupSnapshot();
      const uploaded = await uploadArchiveToFirebase(snap.archive, {
        trigger: 'manual',
      });
      await refreshFirebaseBackups(firebaseUser);
      setMessage({
        type: 'ok',
        text: `อัปโหลดข้อมูลสำรองขึ้น Firebase สำเร็จ: ${uploaded.fileName} (${uploaded.totalRequisitions} ใบเบิก, ${uploaded.totalMaterials} วัตถุดิบ)`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'อัปโหลดสำรองขึ้น Firebase ไม่สำเร็จ',
      });
    } finally {
      setFirebaseBusy(false);
    }
  }

  async function handleRestoreFromFirebase(backupId: string) {
    setFirebaseBusy(true);
    setMessage(null);
    try {
      const { record, archive } = await downloadArchiveFromFirebase(backupId);
      const res = await api.importBackupArchive(archive);
      setConfirmFbRestoreId(null);
      await loadInfo();
      await onRestored();
      setMessage({
        type: 'ok',
        text: `กู้คืนข้อมูลจาก Firebase (${record.fileName}) และบันทึกลง ${RM_DATA_FOLDER} เรียบร้อยแล้ว (${res.restored.totalRequisitions} ใบเบิก)`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'กู้คืนข้อมูลจาก Firebase ไม่สำเร็จ',
      });
    } finally {
      setFirebaseBusy(false);
    }
  }

  async function handleDownloadFromFirebase(backupId: string) {
    setFirebaseBusy(true);
    setMessage(null);
    try {
      const { record, archive } = await downloadArchiveFromFirebase(backupId);
      const blob = new Blob([JSON.stringify(archive, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = record.fileName || `${backupId}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ดาวน์โหลดไฟล์สำรองจาก Firebase ไม่สำเร็จ',
      });
    } finally {
      setFirebaseBusy(false);
    }
  }

  async function handleDeleteFirebaseBackup(backupId: string) {
    setFirebaseBusy(true);
    setMessage(null);
    try {
      await deleteBackupFromFirebase(backupId);
      await refreshFirebaseBackups(firebaseUser);
      setMessage({ type: 'ok', text: 'ลบไฟล์สำรองบน Firebase เรียบร้อยแล้ว' });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ลบไฟล์สำรองบน Firebase ไม่สำเร็จ',
      });
    } finally {
      setFirebaseBusy(false);
    }
  }

  async function handleConnectSharedFolder(reconnectOnly: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      const next = reconnectOnly
        ? await api.reconnectSharedFolder()
        : await api.connectSharedFolder();
      setSharedStatus(next);
      await loadInfo();
      await onRestored();
      setMessage({
        type: 'ok',
        text: `เชื่อมต่อโฟลเดอร์เซิร์ฟเวอร์กลาง (${next.folderName}) เรียบร้อยแล้ว ข้อมูลทั้งหมดจะบันทึกลงโฟลเดอร์นี้โดยอัตโนมัติ`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'เชื่อมต่อโฟลเดอร์ไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnectSharedFolder() {
    setBusy(true);
    setMessage(null);
    try {
      await api.disconnectSharedFolder();
      await loadInfo();
      setMessage({
        type: 'ok',
        text: 'ยกเลิกการเชื่อมโฟลเดอร์กลางแล้ว (ระบบยังเก็บรักษาข้อมูลล่าสุดไว้ในเบราว์เซอร์)',
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'ยกเลิกการเชื่อมต่อไม่สำเร็จ',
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
      if (isStandalone) {
        const meta = await api.importBackupFile(file);
        await loadInfo();
        await onRestored();
        setMessage({
          type: 'ok',
          text: `นำเข้าข้อมูลจากไฟล์ ${file.name} (${meta.totalMaterials} วัตถุดิบ, ${meta.totalRequisitions} ใบเบิก) เรียบร้อยแล้ว`,
        });
      } else {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const res = await api.importBackupArchive(parsed);
        await loadInfo();
        await onRestored();
        setMessage({
          type: 'ok',
          text: `นำเข้าข้อมูลจากไฟล์ ${file.name} (${res.restored.totalMaterials} วัตถุดิบ, ${res.restored.totalRequisitions} ใบเบิก) เรียบร้อยแล้ว`,
        });
      }
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'นำเข้าไฟล์สำรองข้อมูลไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRunBackupNow() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.runManualBackup();
      setBackups(res.backups);
      await loadInfo();

      let cloudSuffix = '';
      if (firebaseUser && firebaseUser.emailVerified) {
        const snap = await api.getBackupSnapshot();
        const uploaded = await uploadArchiveToFirebase(snap.archive, {
          fileName: res.backup.fileName,
          folderName: res.backup.folderName,
          trigger: 'manual',
        });
        await refreshFirebaseBackups(firebaseUser);
        cloudSuffix = ` + ซิงก์ขึ้น Firebase (${uploaded.chunkCount} ส่วน) เรียบร้อย`;
      }

      setMessage({
        type: 'ok',
        text: `สำรองข้อมูลลง 7. DATA raw material\\RM (${res.backup.fileName})${cloudSuffix}`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'สำรองข้อมูลไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.updateServerSettings({
        autoBackupEnabled: autoEnabled,
        autoBackupHour: autoHour,
        retentionDays,
      });
      setInfo(res.info);
      setMessage({ type: 'ok', text: 'บันทึกการตั้งค่าระบบสำรองข้อมูลอัตโนมัติรายวันเรียบร้อยแล้ว' });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'บันทึกการตั้งค่าไม่สำเร็จ',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(backupId: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.restoreBackup(backupId);
      setConfirmRestoreId(null);
      await loadInfo();
      await onRestored();
      setMessage({
        type: 'ok',
        text: `กู้คืนข้อมูลจาก ${res.restored.fileName} เรียบร้อยแล้ว`,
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

  if (loading && !info) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        กำลังอ่านโครงสร้างโฟลเดอร์จัดเก็บข้อมูล...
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

      {/* Firebase Cloud Backup Section */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Cloud className="w-4 h-4 text-blue-600" />
              <span>สำรองข้อมูลบน Firebase Cloud + โฟลเดอร์ 7. DATA raw material\RM</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              สำรองฐานข้อมูลวัตถุดิบ ใบเบิก และผู้ใช้งานเก็บไว้ทั้งบน Firebase Firestore และโฟลเดอร์กลางของบริษัทควบคู่กัน
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {firebaseUser ? (
              <>
                <span className="text-xs px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 font-medium">
                  Google: {firebaseUser.email || firebaseUser.displayName}
                </span>
                <button
                  type="button"
                  disabled={firebaseBusy}
                  onClick={() => void handleUploadToFirebaseOnly()}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{firebaseBusy ? 'กำลังอัปโหลด...' : 'สำรองขึ้น Firebase ทันที'}</span>
                </button>
                <button
                  type="button"
                  disabled={firebaseBusy}
                  onClick={() => void handleSignOutFirebase()}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>ออก Google</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={firebaseBusy}
                onClick={() => void handleConnectGoogleFirebase()}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>
                  {firebaseBusy ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อ Google เพื่อสำรอง/กู้คืนบน Firebase'}
                </span>
              </button>
            )}
          </div>
        </div>

        {firebaseUser ? (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>รายการสำรองข้อมูลบน Firebase Firestore ({firebaseBackups.length} ชุด)</span>
              <button
                type="button"
                disabled={firebaseLoading}
                onClick={() => void refreshFirebaseBackups()}
                className="text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${firebaseLoading ? 'animate-spin' : ''}`} />
                <span>รีเฟรช</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-white border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                    <th className="py-2 px-4">วันที่สำรอง</th>
                    <th className="py-2 px-4">ชื่อชุดสำรอง</th>
                    <th className="py-2 px-4">ผู้อัปโหลด</th>
                    <th className="py-2 px-4 text-right">วัตถุดิบ / ใบเบิก</th>
                    <th className="py-2 px-4 text-right">ขนาด</th>
                    <th className="py-2 px-4 text-right">ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {firebaseBackups.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        {firebaseLoading
                          ? 'กำลังโหลดประวัติสำรองข้อมูลบน Firebase...'
                          : 'ยังไม่มีประวัติสำรองข้อมูลบน Firebase (กด "สำรองขึ้น Firebase ทันที" เพื่อเริ่มบันทึก)'}
                      </td>
                    </tr>
                  ) : (
                    firebaseBackups.map((fb) => (
                      <tr key={fb.backupId} className="hover:bg-slate-50">
                        <td className="py-2 px-4 font-mono-tabular whitespace-nowrap text-slate-700">
                          <div>{fb.folderName}</div>
                          <div className="text-[11px] text-slate-400">
                            {formatThaiDateTime(fb.createdAtIso)}
                          </div>
                        </td>
                        <td className="py-2 px-4 font-mono-tabular text-slate-900">
                          {fb.fileName}
                        </td>
                        <td className="py-2 px-4 text-slate-600">{fb.ownerEmail || '-'}</td>
                        <td className="py-2 px-4 text-right font-mono-tabular text-slate-700">
                          {fb.totalMaterials} / {fb.totalRequisitions}
                        </td>
                        <td className="py-2 px-4 text-right font-mono-tabular text-slate-600">
                          {formatBytes(fb.sizeBytes)}
                        </td>
                        <td className="py-2 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={firebaseBusy}
                              onClick={() => void handleDownloadFromFirebase(fb.backupId)}
                              className="px-2 py-1 text-slate-700 hover:bg-slate-100 rounded inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>โหลด .json</span>
                            </button>
                            {isAdmin ? (
                              confirmFbRestoreId === fb.backupId ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={firebaseBusy}
                                    onClick={() => void handleRestoreFromFirebase(fb.backupId)}
                                    className="px-2 py-1 text-white bg-rose-600 hover:bg-rose-700 rounded font-semibold cursor-pointer"
                                  >
                                    ยืนยันกู้คืน
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmFbRestoreId(null)}
                                    className="px-2 py-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                                  >
                                    ยกเลิก
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={firebaseBusy}
                                  onClick={() => setConfirmFbRestoreId(fb.backupId)}
                                  className="px-2 py-1 text-amber-700 hover:bg-amber-50 rounded inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>กู้คืนเข้า Server</span>
                                </button>
                              )
                            ) : null}
                            <button
                              type="button"
                              disabled={firebaseBusy}
                              onClick={() => void handleDeleteFirebaseBackup(fb.backupId)}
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
        ) : null}
      </div>

      {/* Zero-Install Shared Company Folder Connector */}
      {isStandalone ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                เชื่อมโฟลเดอร์เซิร์ฟเวอร์กลางของบริษัท (โหมดไม่ต้องติดตั้งโปรแกรม)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                เลือกโฟลเดอร์ปลายทาง {RM_DATA_FOLDER} เพื่อบันทึกไฟล์ฐานข้อมูลและไฟล์สำรองให้ทุกแผนกเปิดใช้ร่วมกันได้
              </p>
              <div className="mt-2 inline-flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs">
                <span className="text-slate-500">โฟลเดอร์หลัก:</span>
                <code className="font-mono-tabular font-semibold text-slate-900">
                  {RM_DATA_FOLDER}
                </code>
                <span className="text-slate-400">·</span>
                <code className="font-mono-tabular text-slate-700">{COMPANY_SERVER_FOLDER}</code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(RM_DATA_FOLDER);
                    setCopiedPath(true);
                    setTimeout(() => setCopiedPath(false), 2000);
                  }}
                  className="text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedPath ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPath ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {sharedStatus?.needsPermission ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConnectSharedFolder(true)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderSync className="w-3.5 h-3.5" />
                  <span>อนุญาตเชื่อมต่อโฟลเดอร์เดิม ({sharedStatus.folderName})</span>
                </button>
              ) : null}
              {sharedStatus?.supported ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConnectSharedFolder(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderSync className="w-3.5 h-3.5" />
                  <span>
                    {sharedStatus.connected ? 'เปลี่ยนโฟลเดอร์เซิร์ฟเวอร์กลาง' : 'เลือกโฟลเดอร์เซิร์ฟเวอร์กลาง'}
                  </span>
                </button>
              ) : null}
              {sharedStatus?.connected ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDisconnectSharedFolder()}
                  className="px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Unplug className="w-3.5 h-3.5" />
                  <span>ยกเลิกเชื่อมโฟลเดอร์</span>
                </button>
              ) : null}
            </div>
          </div>
          {sharedStatus && !sharedStatus.supported ? (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
              เบราว์เซอร์หรือ URL นี้จำกัดสิทธิ์การเข้าถึงโฟลเดอร์เครื่องอัตโนมัติ
              ระบบจะบันทึกข้อมูลในเครื่องนี้อย่างปลอดภัย และผู้ดูแลระบบสามารถสำรองขึ้น Firebase หรือนำเข้า/ส่งออกไฟล์ (.json) ได้ทันที
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Server Storage Folder Overview */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              พื้นที่จัดเก็บข้อมูล 7. DATA raw material\RM และเซิร์ฟเวอร์กลาง
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ข้อมูลผู้ใช้งาน วัตถุดิบ และใบเบิกทั้งหมดถูกจัดเก็บบนเซิร์ฟเวอร์กลางเดียวกัน และสำรองลงโฟลเดอร์ 7. DATA raw material\RM
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadInfo()}
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>รีเฟรช</span>
            </button>
            {isAdmin ? (
              <>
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
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>นำเข้าไฟล์สำรอง (.json)</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRunBackupNow}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  <span>
                    {busy
                      ? 'กำลังสำรองข้อมูล...'
                      : firebaseUser
                      ? 'สำรองข้อมูลทันที (RM + Firebase)'
                      : 'สำรองข้อมูลลง RM ทันที'}
                  </span>
                </button>
              </>
            ) : null}
          </div>
        </div>

        {info ? (
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
            <div>
              <span className="text-slate-500">เส้นทางโฟลเดอร์เซิร์ฟเวอร์: </span>
              <span className="font-mono-tabular font-semibold text-slate-900 break-all">
                {info.rootDir}
              </span>
            </div>
            <div>
              <span className="text-slate-500">โฟลเดอร์เก็บไฟล์สำรอง RM: </span>
              <span className="font-mono-tabular font-semibold text-emerald-800 break-all">
                {info.rmMirrorDir || RM_DATA_FOLDER}
              </span>
            </div>
            <div className="pt-1 flex flex-wrap items-center gap-3 text-slate-600">
              <span>
                สถานะสำรองข้อมูลวันนี้:{' '}
                <strong
                  className={info.todayBackupExists ? 'text-emerald-700' : 'text-amber-700'}
                >
                  {info.todayBackupExists ? 'สำรองประจำวันเรียบร้อยแล้ว' : 'ยังไม่สำรองวันนี้'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                สำรองล่าสุด:{' '}
                {info.lastBackupAt ? formatThaiDateTime(info.lastBackupAt) : 'ยังไม่มีประวัติ'}
              </span>
            </div>
          </div>
        ) : null}

        {info ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {info.subfolders.map((sub) => (
              <div
                key={sub.name}
                className="p-3.5 border border-slate-200 rounded-lg bg-white space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono-tabular text-xs font-bold text-slate-900">
                    <FolderOpen className="w-4 h-4 text-slate-500" />
                    <span>/{sub.name}</span>
                  </div>
                  <span className="text-xs font-mono-tabular text-slate-600">
                    {sub.fileCount} ไฟล์
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-snug">{sub.description}</p>
                <p className="text-[11px] font-mono-tabular text-slate-400 truncate">
                  {sub.path}
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Auto-backup Schedule Settings (Admin) */}
      {isAdmin ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-bold text-slate-900 mb-3">
            ตั้งค่าระบบสำรองข้อมูลอัตโนมัติทุกวัน
          </h3>
          <form
            onSubmit={handleSaveSettings}
            className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
          >
            <div>
              <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEnabled}
                  onChange={(e) => setAutoEnabled(e.target.checked)}
                />
                <span>เปิดสำรองข้อมูลอัตโนมัติทุกวัน</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เวลาสำรองข้อมูลประจำวัน (ชั่วโมง)
              </label>
              <select
                value={autoHour}
                onChange={(e) => setAutoHour(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
              >
                {Array.from({ length: 24 }).map((_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00 น.
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เก็บรักษาไฟล์สำรอง (วัน)
              </label>
              <input
                type="number"
                min={7}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={busy}
                className="w-full px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>บันทึกตั้งค่า</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Backup Snapshots History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-900">
            ประวัติไฟล์สำรองข้อมูลบน Server / 7. DATA raw material\RM ({backups.length} ชุด)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">วันที่ / โฟลเดอร์</th>
                <th className="py-3 px-4">ชื่อไฟล์สำรอง</th>
                <th className="py-3 px-4">ประเภท</th>
                <th className="py-3 px-4 text-right">วัตถุดิบ / ใบเบิก</th>
                <th className="py-3 px-4 text-right">ขนาดไฟล์</th>
                {isAdmin ? <th className="py-3 px-4 text-right">ดำเนินการ</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                    ยังไม่มีรายการไฟล์สำรองข้อมูล
                  </td>
                </tr>
              ) : (
                backups.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/75">
                    <td className="py-2.5 px-4 text-xs font-mono-tabular text-slate-700 whitespace-nowrap">
                      <div>{b.folderName}</div>
                      <div className="text-[11px] text-slate-400">
                        {formatThaiDateTime(b.createdAt)}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono-tabular text-slate-900">
                      {b.fileName}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {b.trigger === 'auto' ? 'อัตโนมัติรายวัน' : 'สั่งสำรองด้วยตนเอง'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                      {b.totalMaterials} / {b.totalRequisitions}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                      {formatBytes(b.sizeBytes)}
                    </td>
                    {isAdmin ? (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => api.downloadBackup(b.id, b.fileName)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>ดาวน์โหลด</span>
                          </button>

                          {confirmRestoreId === b.id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRestore(b.id)}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer"
                              >
                                ยืนยันกู้คืน
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRestoreId(null)}
                                className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                              >
                                ยกเลิก
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreId(b.id)}
                              className="px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-50 rounded inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>กู้คืน</span>
                            </button>
                          )}
                        </div>
                      </td>
                    ) : null}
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
