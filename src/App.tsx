import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Database,
  FilePlus2,
  FileText,
  History,
  LogOut,
  Menu,
  PackageSearch,
  Users,
  X,
} from 'lucide-react';
import { api } from './api.ts';
import { auth } from './firebase.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary.tsx';
import { FmWh002Document } from './components/FmWh002Document.tsx';
import { MaterialsCatalog } from './components/MaterialsCatalog.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import {
  createEmptyRequisitionDraft,
  getTodayBuddhistDate,
  RequisitionBuilder,
} from './components/RequisitionBuilder.tsx';
import { RequisitionHistory } from './components/RequisitionHistory.tsx';
import { ServerBackupPanel } from './components/ServerBackupPanel.tsx';
import { StickerBatchDocument } from './components/StickerBatchDocument.tsx';
import { type ManualSectionFilter, UserManualDocument } from './components/UserManualDocument.tsx';
import { UserManualModal } from './components/UserManualModal.tsx';
import { UserAdminPanel } from './components/UserAdminPanel.tsx';
import { normalizeUnit, ROLE_LABELS } from './constants.ts';
import type {
  MaterialItem,
  MaterialStickerData,
  PublicUser,
  RequisitionRecord,
} from './types.ts';

type ActiveTab = 'builder' | 'history' | 'materials' | 'server' | 'users';

const TAB_TITLES: Record<ActiveTab, string> = {
  builder: 'สร้างใบเบิกวัตถุดิบทางตรง (FM-WH-002)',
  history: 'ประวัติการเบิกและส่งออก Excel',
  materials: 'ค้นหาและจัดการรายการวัตถุดิบคลังสินค้า',
  server: 'สำรองและดาวน์โหลดข้อมูล Firebase (Admin)',
  users: 'จัดการผู้ใช้งานและสิทธิ์ความปลอดภัย',
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('builder');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [materialsLoading, setMaterialsLoading] = useState(false);

  const [requisitions, setRequisitions] = useState<RequisitionRecord[]>([]);
  const [requisitionsLoading, setRequisitionsLoading] = useState(false);

  const [draftRecord, setDraftRecord] = useState<RequisitionRecord | null>(null);
  const [builderNotice, setBuilderNotice] = useState<string | null>(null);
  const [printTarget, setPrintTarget] = useState<RequisitionRecord | null>(null);
  const [stickerPrintTarget, setStickerPrintTarget] = useState<MaterialStickerData[] | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualPrintSection, setManualPrintSection] = useState<ManualSectionFilter | null>(null);

  useEffect(() => {
    const unsubscribe = api.subscribeSession((state) => {
      setAuthReady(state.ready);
      setCurrentUser(state.user);
      setAuthError(state.error || '');
    });
    return unsubscribe;
  }, []);

  const loadMaterials = useCallback(async (silent = false) => {
    if (!auth.currentUser) return;
    if (!silent) setMaterialsLoading(true);
    try {
      const res = await api.getMaterials({ includeInactive: true });
      if (!auth.currentUser) return;
      setMaterials(res.materials);
      setCategories(res.categories);
    } catch {
      // surfaced in UI if needed
    } finally {
      if (!silent) setMaterialsLoading(false);
    }
  }, []);

  const loadRequisitions = useCallback(async (silent = false) => {
    if (!auth.currentUser) return;
    if (!silent) setRequisitionsLoading(true);
    try {
      const res = await api.getRequisitions();
      if (!auth.currentUser) return;
      setRequisitions(res.requisitions);
    } catch {
      // surfaced in UI if needed
    } finally {
      if (!silent) setRequisitionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!currentUser || !auth.currentUser) return;
    setDraftRecord((prev) => prev || createEmptyRequisitionDraft(currentUser));
    void loadMaterials();
    void loadRequisitions();
  }, [currentUser, loadMaterials, loadRequisitions]);

  useEffect(() => {
    if (!currentUser || !auth.currentUser) return;
    if (activeTab === 'builder' || activeTab === 'materials') {
      void loadMaterials(true);
    } else if (activeTab === 'history') {
      void loadRequisitions(true);
    }
  }, [activeTab, currentUser, loadMaterials, loadRequisitions]);

  useEffect(() => {
    if (!currentUser || !auth.currentUser) return;
    const handleSyncNow = () => {
      if (!auth.currentUser) return;
      void loadMaterials(true);
      void loadRequisitions(true);
    };
    window.addEventListener('focus', handleSyncNow);
    window.addEventListener('online', handleSyncNow);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && auth.currentUser) {
        void loadMaterials(true);
        void loadRequisitions(true);
      }
    }, 30000);
    return () => {
      window.removeEventListener('focus', handleSyncNow);
      window.removeEventListener('online', handleSyncNow);
      window.clearInterval(intervalId);
    };
  }, [currentUser, loadMaterials, loadRequisitions]);

  async function handleLogout() {
    setCurrentUser(null);
    setDraftRecord(null);
    setBuilderNotice(null);
    setPrintTarget(null);
    setStickerPrintTarget(null);
    setManualOpen(false);
    setManualPrintSection(null);
    setMaterials([]);
    setRequisitions([]);
    setActiveTab('builder');
    await api.logout();
  }

  function handleCopyRequisition(source: RequisitionRecord) {
    if (!currentUser) return;
    const today = getTodayBuddhistDate();
    const nowIso = new Date().toISOString();
    const copiedDraft: RequisitionRecord = {
      id: '',
      docNumber: '',
      issueDate: today,
      departmentType: source.departmentType,
      departmentOther: source.departmentOther,
      mac5DocNo: source.mac5DocNo,
      mac5Job: source.mac5Job,
      productCode: source.productCode,
      forProductName: source.forProductName,
      produceQty: source.produceQty,
      chartOrderQty: source.chartOrderQty,
      customTotalQty: source.customTotalQty || '',
      customTotalUnit: source.customTotalUnit || '',
      customTotalSets: source.customTotalSets || '',
      productionRef: source.productionRef,
      formVariant: source.formVariant,
      items: (source.items || []).map((it, idx) => ({
        lineNo: idx + 1,
        materialCode: it.materialCode,
        materialName: it.materialName,
        quantity: it.quantity,
        unit: normalizeUnit(it.unit),
        sets: it.sets,
        lot: '',
        weigherSign: '',
        qaLineSign: '',
      })),
      remark: source.remark,
      status: 'pending_approval',
      signatures: {
        requester: { name: currentUser.displayName, date: today },
        approver: { name: '', date: '' },
        issuer: { name: '', date: '' },
        inspector: { name: '', date: '' },
      },
      createdBy: currentUser.id,
      createdByName: currentUser.displayName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setDraftRecord(copiedDraft);
    setBuilderNotice(
      `คัดลอกรายการจากใบเบิกเลขที่ ${source.docNumber} แล้ว (สร้างเป็นใบเบิกใหม่ กรุณาตรวจสอบจำนวนและกดบันทึก)`
    );
    setActiveTab('builder');
  }

  function handleSelectMaterialForRequisition(mat: MaterialItem) {
    if (!currentUser) return;
    const base = draftRecord || createEmptyRequisitionDraft(currentUser);
    const nextItems = [
      ...base.items,
      {
        lineNo: base.items.length + 1,
        materialCode: mat.code,
        materialName: mat.name,
        quantity: '',
        unit: normalizeUnit(mat.unit),
        sets: '',
        lot: '',
        weigherSign: '',
        qaLineSign: '',
      },
    ];
    setDraftRecord({
      ...base,
      formVariant: nextItems.length > 10 ? 'long' : base.formVariant,
      items: nextItems,
    });
    setActiveTab('builder');
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        กำลังเชื่อมต่อระบบ Firebase...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthGate
        initialError={authError}
        onAuthenticated={(user) => {
          setAuthError('');
          setCurrentUser(user);
        }}
      />
    );
  }

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode; visible: boolean }[] = [
    {
      id: 'builder',
      label: 'สร้างใบเบิกวัตถุดิบ',
      icon: <FileText className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'history',
      label: 'ประวัติและส่งออก Excel',
      icon: <History className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'materials',
      label: 'ค้นหาและคลังวัตถุดิบ',
      icon: <PackageSearch className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'server',
      label: 'สำรองและดาวน์โหลดข้อมูล',
      icon: <Database className="w-4 h-4" />,
      visible: currentUser.role === 'admin',
    },
    {
      id: 'users',
      label: 'ผู้ใช้งานและสิทธิ์ระบบ',
      icon: <Users className="w-4 h-4" />,
      visible: currentUser.role === 'admin',
    },
  ];

  const activeDraft = draftRecord || createEmptyRequisitionDraft(currentUser);

  return (
    <FirebaseErrorBoundary>
      <div className="no-print min-h-screen bg-slate-50 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0">
          <div className="px-5 py-5 border-b border-slate-200">
            <div className="text-base font-bold text-slate-900 leading-tight">
              ระบบใบเบิกวัตถุดิบ
            </div>
            <div className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
              FM-WH-002 Rev.03
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {navItems
              .filter((item) => item.visible)
              .map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors text-left cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
          </nav>

          <div className="p-4 border-t border-slate-200 space-y-3">
            <div className="text-xs">
              <div className="font-semibold text-slate-900 truncate">
                {currentUser.displayName}
              </div>
              <div className="text-slate-500 truncate mt-0.5">
                {ROLE_LABELS[currentUser.role]}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {currentUser.username}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="w-full px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>คู่มือการใช้งาน (PDF)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-64 bg-white h-full flex flex-col border-r border-slate-200 z-10">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <span className="font-bold text-slate-900">FM-WH-002</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1">
                {navItems
                  .filter((item) => item.visible)
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2.5 text-left ${
                        activeTab === item.id
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
              </nav>
              <div className="p-4 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-900">
                  {currentUser.displayName}
                </div>
                <div className="text-xs text-slate-500 mb-3">
                  {ROLE_LABELS[currentUser.role]}
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg"
                >
                  ออกจากระบบ
                </button>
              </div>
            </aside>
          </div>
        ) : null}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar */}
          <header className="bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                aria-label="เปิดเมนู"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 truncate">
                  คลังวัตถุดิบและฝ่ายผลิต · ระบบฐานข้อมูลออนไลน์ Firebase Cloud
                </div>
                <h1 className="text-base font-bold text-slate-900 truncate">
                  {TAB_TITLES[activeTab]}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                className="px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>คู่มือการใช้งาน (PDF)</span>
              </button>
              <PWAInstallButton />
              {activeTab !== 'builder' ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftRecord(createEmptyRequisitionDraft(currentUser));
                    setBuilderNotice(null);
                    setActiveTab('builder');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>สร้างใบเบิกใหม่</span>
                </button>
              ) : null}
            </div>
          </header>

          {/* Content Viewport */}
          <main className="flex-1 p-5 lg:p-6 max-w-[1400px] w-full mx-auto">
            {activeTab === 'builder' ? (
              <RequisitionBuilder
                currentUser={currentUser}
                materials={materials}
                draftRecord={activeDraft}
                infoNotice={builderNotice}
                onDismissNotice={() => setBuilderNotice(null)}
                onChangeDraft={setDraftRecord}
                onResetDraft={() => {
                  setDraftRecord(createEmptyRequisitionDraft(currentUser));
                  setBuilderNotice(null);
                }}
                onSaved={async () => {
                  setBuilderNotice(null);
                  await loadRequisitions(true);
                }}
                onPrintDirect={(rec) => {
                  setManualPrintSection(null);
                  setStickerPrintTarget(null);
                  setPrintTarget(rec);
                }}
              />
            ) : null}

            {activeTab === 'history' ? (
              <RequisitionHistory
                currentUser={currentUser}
                requisitions={requisitions}
                loading={requisitionsLoading}
                onRefresh={loadRequisitions}
                onEditRequisition={(rec) => {
                  setDraftRecord(rec);
                  setBuilderNotice(null);
                  setActiveTab('builder');
                }}
                onCopyRequisition={handleCopyRequisition}
                onPrintDirect={(rec) => {
                  setManualPrintSection(null);
                  setStickerPrintTarget(null);
                  setPrintTarget(rec);
                }}
                onPrintStickers={(stickers) => {
                  setManualPrintSection(null);
                  setPrintTarget(null);
                  setStickerPrintTarget(stickers);
                }}
              />
            ) : null}

            {activeTab === 'materials' ? (
              <MaterialsCatalog
                materials={materials}
                categories={categories}
                userRole={currentUser.role}
                loading={materialsLoading}
                onRefresh={loadMaterials}
                onSelectForRequisition={handleSelectMaterialForRequisition}
              />
            ) : null}

            {activeTab === 'server' && currentUser.role === 'admin' ? (
              <ServerBackupPanel
                userRole={currentUser.role}
                onRestored={async () => {
                  await Promise.all([loadMaterials(), loadRequisitions()]);
                }}
              />
            ) : null}

            {activeTab === 'users' && currentUser.role === 'admin' ? <UserAdminPanel /> : null}
          </main>
        </div>
      </div>

      {manualOpen ? (
        <UserManualModal
          defaultRole={currentUser.role}
          onClose={() => setManualOpen(false)}
          onRequestPrintManual={(section) => {
            setPrintTarget(null);
            setStickerPrintTarget(null);
            setManualPrintSection(section);
          }}
        />
      ) : null}

      {/* Print-Only Exact FM-WH-002 / Sticker / User Manual Document Container */}
      <div className="print-only-root hidden print:block">
        {manualPrintSection ? (
          <UserManualDocument sectionFilter={manualPrintSection} />
        ) : stickerPrintTarget && stickerPrintTarget.length > 0 ? (
          <StickerBatchDocument stickers={stickerPrintTarget} />
        ) : printTarget ? (
          <FmWh002Document requisition={printTarget} />
        ) : null}
      </div>

      <OfflineIndicator />
    </FirebaseErrorBoundary>
  );
}
