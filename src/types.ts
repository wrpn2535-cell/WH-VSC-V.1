export type UserRole = 'admin' | 'warehouse' | 'production' | 'qa';

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  department: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AllowedEmailEntry {
  emailKey: string;
  email: string;
  role: UserRole;
  department: string;
  active: boolean;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialItem {
  id: string;
  code: string;
  name: string;
  unit: string;
  category: string;
  stockQty: number;
  minStock: number;
  location: string;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export type DepartmentType = 'production' | 'rd' | 'other';
export type FormVariant = 'long' | 'short';
export type RequisitionStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'issued'
  | 'qa_verified'
  | 'cancelled';

export interface RequisitionLineItem {
  lineNo: number;
  materialCode: string;
  materialName: string;
  quantity: string;
  unit: string;
  sets: string;
  lot: string;
  weigherSign: string;
  qaLineSign: string;
}

export interface SignatureBlock {
  name: string;
  date: string;
}

export interface RequisitionSignatures {
  requester: SignatureBlock;
  approver: SignatureBlock;
  issuer: SignatureBlock;
  inspector: SignatureBlock;
}

export interface RequisitionRecord {
  id: string;
  docNumber: string;
  issueDate: string;
  departmentType: DepartmentType;
  departmentOther: string;
  mac5DocNo: string;
  mac5Job: string;
  productCode: string;
  forProductName: string;
  produceQty: string;
  chartOrderQty: string;
  customTotalQty?: string;
  customTotalUnit?: string;
  customTotalSets?: string;
  productionRef: string;
  formVariant: FormVariant;
  items: RequisitionLineItem[];
  remark: string;
  status: RequisitionStatus;
  signatures: RequisitionSignatures;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackupMetadata {
  id: string;
  folderName: string;
  fileName: string;
  createdAt: string;
  trigger: 'auto' | 'manual';
  totalMaterials: number;
  totalRequisitions: number;
  totalUsers: number;
  sizeBytes: number;
}

export interface BackupArchiveData {
  version: number;
  createdAt: string;
  trigger: 'auto' | 'manual';
  materials: MaterialItem[];
  requisitions: RequisitionRecord[];
  users?: unknown[];
  settings?: {
    autoBackupEnabled: boolean;
    autoBackupHour: number;
    retentionDays: number;
  };
}

export interface ServerFolderInfo {
  rootDir: string;
  rmMirrorDir?: string | null;
  subfolders: {
    name: string;
    path: string;
    fileCount: number;
    description: string;
  }[];
  autoBackupEnabled: boolean;
  autoBackupHour: number;
  retentionDays: number;
  lastBackupAt: string | null;
  todayBackupExists: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  username: string;
  role: string;
  action: string;
  target: string;
  detail: string;
}

export interface MaterialStickerData {
  selected: boolean;
  lineNo: number;
  forProductName: string;
  referenceDocNo: string;
  materialCode: string;
  productName: string;
  lotNumber: string;
  netWeight: string;
  netUnit: string;
  grossWeight: string;
  grossUnit: string;
  weighedBy: string;
  weighedByExtra: string;
  checkedBy: string;
  checkedByExtra: string;
}
