import React, { useEffect, useState } from 'react';
import { Check, Copy, FolderSync, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { api, setAuthToken } from '../api.ts';
import { COMPANY_SERVER_FOLDER } from '../constants.ts';
import type { SharedFolderStatus } from '../offlineEngine.ts';
import type { PublicUser } from '../types.ts';
import { OfflineIndicator } from './OfflineIndicator.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface AuthGateProps {
  needsBootstrap: boolean;
  hasEnvAdminPasscode: boolean;
  onSharedFolderChanged?: () => Promise<void>;
  onAuthenticated: (user: PublicUser) => void;
}

export function AuthGate({
  needsBootstrap,
  hasEnvAdminPasscode,
  onSharedFolderChanged,
  onAuthenticated,
}: AuthGateProps) {
  const isStandalone = api.getRuntimeMode() === 'standalone';
  const [isBootstrapMode, setIsBootstrapMode] = useState(needsBootstrap);
  const [username, setUsername] = useState(needsBootstrap ? 'admin' : '');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sharedStatus, setSharedStatus] = useState<SharedFolderStatus | null>(null);
  const [folderBusy, setFolderBusy] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);

  useEffect(() => {
    setIsBootstrapMode(needsBootstrap);
    if (needsBootstrap) {
      setUsername((prev) => prev || 'admin');
    }
  }, [needsBootstrap]);

  useEffect(() => {
    if (!isStandalone) return;
    void api.getSharedFolderStatus().then(setSharedStatus).catch(() => undefined);
  }, [isStandalone]);

  async function handleConnectFolder(reconnectOnly: boolean) {
    setError('');
    setFolderBusy(true);
    try {
      const next = reconnectOnly
        ? await api.reconnectSharedFolder()
        : await api.connectSharedFolder();
      setSharedStatus(next);
      if (onSharedFolderChanged) {
        await onSharedFolderChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อโฟลเดอร์เซิร์ฟเวอร์กลางได้');
    } finally {
      setFolderBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (isBootstrapMode) {
      if (password !== confirmPassword) {
        setError('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
        return;
      }
      if (password.length < 8) {
        setError('รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร');
        return;
      }
      setSubmitting(true);
      try {
        const res = await api.bootstrapAdmin({
          username: username.trim(),
          displayName: displayName.trim(),
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'ไม่สามารถตั้งค่าผู้ดูแลระบบได้');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.login({
        username: username.trim(),
        password,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-xl p-8">
        <div className="mb-6">
          <div className="flex items-center gap-2.5 text-slate-900 mb-2">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              {isBootstrapMode ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 leading-tight">
                {isBootstrapMode
                  ? 'ตั้งค่าผู้ดูแลระบบครั้งแรก'
                  : 'ระบบใบเบิกวัตถุดิบทางตรง FM-WH-002'}
              </h1>
              <p className="text-xs text-slate-500">
                {isStandalone
                  ? 'โหมดไฟล์เครื่องเฉพาะจุด / โฟลเดอร์กลาง'
                  : 'ระบบออนไลน์ภายในองค์กร · เซิร์ฟเวอร์กลางเดียวกัน'}
              </p>
              {isStandalone && typeof window !== 'undefined' && window.location.protocol !== 'file:' ? (
                <button
                  type="button"
                  onClick={() => {
                    api.enableServerMode();
                    if (onSharedFolderChanged) {
                      void onSharedFolderChanged();
                    }
                  }}
                  className="text-[11px] text-blue-700 hover:underline mt-0.5 cursor-pointer"
                >
                  สลับกลับไปเชื่อมต่อเซิร์ฟเวอร์กลางออนไลน์
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {isBootstrapMode ? (
          <div className="mb-5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed">
            ไม่พบบัญชีผู้ดูแลระบบ กรุณากำหนดบัญชีผู้ดูแลระบบคนแรกเพื่อเริ่มต้นใช้งาน
            จากนั้นสามารถเพิ่มบัญชี ฝ่ายคลังวัตถุดิบ ฝ่ายผลิต และ QA ได้ภายในระบบ
          </div>
        ) : null}

        {isStandalone && sharedStatus?.supported ? (
          <div className="mb-5 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <FolderSync className="w-3.5 h-3.5 text-slate-600" />
                <span>โฟลเดอร์เซิร์ฟเวอร์กลางของบริษัท</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(COMPANY_SERVER_FOLDER);
                  setCopiedPath(true);
                  setTimeout(() => setCopiedPath(false), 2000);
                }}
                className="text-[11px] text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedPath ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedPath ? 'คัดลอกแล้ว' : 'คัดลอกเส้นทาง'}</span>
              </button>
            </div>
            <div className="font-mono-tabular text-[11px] text-slate-600 break-all bg-white border border-slate-200 rounded px-2 py-1">
              {COMPANY_SERVER_FOLDER}
            </div>
            {sharedStatus.connected ? (
              <div className="flex items-center justify-between gap-2 text-emerald-700">
                <span>เชื่อมต่อแล้ว: {sharedStatus.folderName}</span>
                <button
                  type="button"
                  disabled={folderBusy}
                  onClick={() => void handleConnectFolder(false)}
                  className="text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  เปลี่ยนโฟลเดอร์
                </button>
              </div>
            ) : sharedStatus.needsPermission ? (
              <button
                type="button"
                disabled={folderBusy}
                onClick={() => void handleConnectFolder(true)}
                className="w-full py-1.5 px-3 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold rounded-md cursor-pointer"
              >
                อนุญาตเชื่อมต่อโฟลเดอร์เดิม ({sharedStatus.folderName})
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 text-slate-600">
                <span>เชื่อมโฟลเดอร์กลางเพื่อใช้ข้อมูลร่วมกัน</span>
                <button
                  type="button"
                  disabled={folderBusy}
                  onClick={() => void handleConnectFolder(false)}
                  className="py-1 px-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold rounded-md cursor-pointer shrink-0"
                >
                  เลือกโฟลเดอร์
                </button>
              </div>
            )}
          </div>
        ) : null}

        {error ? (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              ชื่อผู้ใช้งาน (Username)
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={isBootstrapMode ? 'เช่น admin หรือ it_manager' : 'กรอกชื่อผู้ใช้งาน'}
              required
              autoComplete="username"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />
          </div>

          {isBootstrapMode ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                ชื่อ-นามสกุลผู้ดูแลระบบ
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="เช่น ผู้ดูแลระบบคลังสินค้า"
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              รหัสผ่าน
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isBootstrapMode ? 'อย่างน้อย 8 ตัวอักษร' : 'กรอกรหัสผ่าน'}
              required
              autoComplete={isBootstrapMode ? 'new-password' : 'current-password'}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />
          </div>

          {isBootstrapMode ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                ยืนยันรหัสผ่าน
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="กรอกรหัสผ่านอีกครั้ง"
                required
                autoComplete="new-password"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            <span>
              {submitting
                ? 'กำลังตรวจสอบ...'
                : isBootstrapMode
                ? 'บันทึกผู้ดูแลระบบและเข้าใช้งาน'
                : 'เข้าสู่ระบบ'}
            </span>
          </button>
        </form>

        {!isBootstrapMode && hasEnvAdminPasscode ? (
          <p className="mt-4 text-xs text-slate-500 text-center">
            ผู้ดูแลระบบหลักสามารถเข้าสู่ระบบด้วยชื่อผู้ใช้ <span className="font-mono-tabular">admin</span>
          </p>
        ) : null}

        {isBootstrapMode && !needsBootstrap ? (
          <button
            type="button"
            onClick={() => setIsBootstrapMode(false)}
            className="mt-3 w-full text-xs text-slate-500 hover:text-slate-900"
          >
            กลับไปหน้าเข้าสู่ระบบ
          </button>
        ) : null}

        <div className="mt-5 pt-4 border-t border-slate-100">
          <PWAInstallButton compact />
        </div>
      </div>
      <OfflineIndicator />
    </div>
  );
}
