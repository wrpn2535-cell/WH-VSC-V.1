import { useState } from 'react';
import { Cloud, LogIn, ShieldCheck } from 'lucide-react';
import { api } from '../api.ts';
import type { PublicUser } from '../types.ts';
import { OfflineIndicator } from './OfflineIndicator.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface AuthGateProps {
  initialError?: string;
  onAuthenticated: (user: PublicUser) => void;
}

export function AuthGate({ initialError = '', onAuthenticated }: AuthGateProps) {
  const [error, setError] = useState(initialError);
  const [submitting, setSubmitting] = useState(false);

  async function handleGoogleLogin() {
    setError('');
    setSubmitting(true);
    try {
      const user = await api.signInWithGoogle();
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-xl p-8 space-y-6">
        <div className="flex items-center gap-3 text-slate-900">
          <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 leading-tight">
              ระบบใบเบิกวัตถุดิบทางตรง FM-WH-002
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              ระบบออนไลน์ฐานข้อมูลกลาง Firebase · ใช้งานได้ทุกเครื่อง
            </p>
          </div>
        </div>

        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed space-y-1.5">
          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>ระบบปิดสำหรับพนักงานที่ได้รับอนุญาตจาก Admin เท่านั้น</span>
          </div>
          <p className="text-slate-600">
            ข้อมูลสูตร/ใบเบิกและวัตถุดิบเป็นความลับของบริษัท บุคคลภายนอกหรือบัญชี Google ที่ยังไม่ได้รับการอนุมัติสิทธิ์จากผู้ดูแลระบบ (Admin) จะไม่สามารถเข้าดูข้อมูลใดๆ ได้
          </p>
        </div>

        {error || initialError ? (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
            {error || initialError}
          </div>
        ) : null}

        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleGoogleLogin()}
          className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          <span>{submitting ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google (Firebase)'}</span>
        </button>

        <div className="pt-4 border-t border-slate-100">
          <PWAInstallButton compact />
        </div>
      </div>
      <OfflineIndicator />
    </div>
  );
}
