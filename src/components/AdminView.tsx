import React, { useState, useMemo, useEffect } from 'react';
import supabaseSchemaSql from '../data/supabase_schema.sql?raw';
import { CloudSyncLogEntry, subscribeCloudSyncLogs, clearCloudSyncLogs } from '../utils/cloudSyncLog';
import {
  UsersSheetImportModal,
  BulkImportUserPayload,
  downloadUsersExcelTemplate,
} from './UsersSheetImportModal';
import { 
  Users, 
  Tag as TagIcon, 
  Volume2, 
  FileSpreadsheet, 
  FolderTree, 
  Zap, 
  Cloud, 
  Star, 
  History, 
  Plus, 
  Trash2, 
  Play, 
  Download, 
  Check, 
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  KeyRound,
  CheckSquare,
  Square,
  SlidersHorizontal,
  Sliders,
  Database,
  Radio,
  Globe,
  RefreshCw,
  MessageSquare,
  Mail,
  Wifi,
  WifiOff,
  Lock,
  Eye,
  EyeOff,
  X,
  Copy,
  CheckCircle2,
  ExternalLink,
  Info,
  Key,
  Search,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  LayoutGrid,
  Layers,
  Activity,
  PanelRightClose,
  PanelRightOpen,
  Clock,
  ArrowLeft,
  Calendar,
  Paperclip,
  BarChart3,
  Edit3,
  Camera,
} from 'lucide-react';
import { UserAvatar, compressAvatarToDataUrl, isAvatarImageUrl } from './UserAvatar';
import { ToolLogoMark } from './ToolLogoMark';
import { AmanToolLogo } from './AmanToolLogo';
import { uploadAttachmentToSupabaseStorage } from '../utils/cloudSyncLog';
import { AppUser, CategoryRule, SoundSettings, SupabaseConfig, AuditLog, Issue, Priority, GeneralSettings, SystemBackupData, ExternalVendor, CabBusinessActivity, CrisisIncident, PersonalTask, SlaSettings } from '../types';
import { SyncConnectionStatus, ActiveUserPresence } from '../utils/realtimeSync';
import { exportTicketsToCSV, exportTicketsToJSON } from '../utils/export';
import { ALL_PERMISSIONS, getDefaultPermissionsForRole } from '../utils/permissions';
import { CategoriesManagementView } from './CategoriesManagementView';
import { GeneralSettingsTab } from './GeneralSettingsTab';
import { BackupRestoreTab } from './BackupRestoreTab';
import { ScheduledReportsView } from './ScheduledReportsView';
import { AttachmentCenterTab } from './AttachmentCenterTab';
import { ConfirmActionModal } from './ConfirmActionModal';
import { AdminAnalyticsDashboard } from './AdminAnalyticsDashboard';
import { CloudSyncImportModal } from './CloudSyncImportModal';
import { TableEditorTab } from './TableEditorTab';
import { PasswordResetRequestsPanel } from './PasswordResetRequestsPanel';
import { SupabaseSecurityPanel } from './SupabaseSecurityPanel';
import { CloudAutoSyncState } from './CloudAutoSyncBar';
import { SystemHealthStack } from './SystemHealthStack';
import { UserLoginHistoryModal } from './UserLoginHistoryModal';
import { EmployeeLoginHistoryTab } from './EmployeeLoginHistoryTab';
import { getDefaultPasswordForRole, hashPassword, maskPasswordDisplay, verifyPassword } from '../utils/password';
import { authFetch } from '../utils/authSession';
import { showToast } from '../utils/toast';

interface AdminViewProps {
  users: AppUser[];
  onAddUser: (user: Omit<AppUser, 'id'>) => void;
  onBulkImportUsers?: (payload: BulkImportUserPayload) => void;
  onUpdateUser?: (userId: string, updates: Partial<AppUser>) => void;
  onDeleteUser: (userId: string) => void;
  onUpdateUserPermissions: (userId: string, permissions: string[]) => void;
  onUpdateUserPassword: (userId: string, newPassword: string) => void;
  tags: string[];
  onAddTag: (tag: string) => void;
  onDeleteTag: (tag: string) => void;
  categories: CategoryRule[];
  onAddCategory: (category: Omit<CategoryRule, 'id'>) => void;
  onUpdateCategory: (category: CategoryRule) => void;
  onDeleteCategory: (categoryId: string) => void;
  onBulkDeleteCategories: (categoryIds: string[]) => void;
  onToggleCategoryActive?: (categoryId: string, active: boolean) => void;
  onBulkToggleCategoryActive?: (categoryIds: string[], active: boolean) => void;
  onUpdateSlaRules: (categoryId: string, rules: Record<Priority, number>) => void;
  cannedResponses: string[];
  onAddCannedResponse: (text: string) => void;
  onDeleteCannedResponse: (index: number) => void;
  soundSettings: SoundSettings;
  onUpdateSoundSettings: (settings: SoundSettings) => void;
  supabaseConfig: SupabaseConfig;
  onSaveSupabaseConfig: (url: string, key: string) => void;
  onSyncSupabaseNow: () => void;
  onPullSupabaseNow?: () => void;
  onImportCloudData?: (data: any) => void;
  onTestSupabaseConnection?: (url: string, key: string) => Promise<{ success: boolean; message: string }>;
  auditLogs: AuditLog[];
  onClearAuditLogs: () => void;
  issues: Issue[];
  generalSettings?: GeneralSettings;
  onUpdateGeneralSettings?: (settings: GeneralSettings) => void;
  onRestoreBackup?: (backup: SystemBackupData, mode: 'overwrite' | 'merge') => void;
  onResetSystemToDefault?: () => void;
  initialTab?: 'general' | 'backup' | 'users' | 'login_history' | 'tags' | 'audio' | 'reports' | 'categories' | 'canned' | 'supabase' | 'csat' | 'audit' | 'vendors' | 'sla_page' | 'attachments' | 'analytics' | 'table_editor';
  realtimeStatus?: SyncConnectionStatus;
  onlineUsers?: ActiveUserPresence[];
  totalConnections?: number;
  latencyMs?: number;
  onRefreshRealtime?: () => void;
  currentUser?: AppUser;
  externalVendors?: ExternalVendor[];
  onAddExternalVendor?: (vendor: Omit<ExternalVendor, 'id'>) => void;
  onUpdateExternalVendor?: (id: string, updates: Partial<ExternalVendor>) => void;
  onDeleteExternalVendor?: (id: string) => void;
  onNavigateToSla?: () => void;
  cabActivities?: CabBusinessActivity[];
  crisisIncidents?: CrisisIncident[];
  personalTasks?: PersonalTask[];
  savedPresentations?: any[];
  slaSettings?: SlaSettings;
  onLogout?: () => void;
  cloudAutoSyncState?: CloudAutoSyncState;
}

export const AdminView: React.FC<AdminViewProps> = ({
  users,
  onAddUser,
  onBulkImportUsers,
  onUpdateUser,
  onDeleteUser,
  onUpdateUserPermissions,
  onUpdateUserPassword,
  tags,
  onAddTag,
  onDeleteTag,
  categories,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onBulkDeleteCategories,
  onToggleCategoryActive,
  onBulkToggleCategoryActive,
  onUpdateSlaRules,
  cannedResponses,
  onAddCannedResponse,
  onDeleteCannedResponse,
  soundSettings,
  onUpdateSoundSettings,
  supabaseConfig,
  onSaveSupabaseConfig,
  onSyncSupabaseNow,
  onPullSupabaseNow,
  onTestSupabaseConnection,
  auditLogs,
  onClearAuditLogs,
  issues,
  generalSettings,
  onUpdateGeneralSettings,
  onRestoreBackup,
  onResetSystemToDefault,
  initialTab,
  realtimeStatus = 'connected',
  onlineUsers = [],
  totalConnections = 1,
  latencyMs = 0,
  onRefreshRealtime,
  currentUser,
  externalVendors = [],
  onAddExternalVendor,
  onUpdateExternalVendor,
  onDeleteExternalVendor,
  onNavigateToSla,
  cabActivities = [],
  crisisIncidents = [],
  personalTasks = [],
  savedPresentations = [],
  slaSettings,
  onLogout,
  onImportCloudData,
  cloudAutoSyncState,
}) => {
  const [adminTab, setAdminTab] = useState<'general' | 'backup' | 'users' | 'login_history' | 'tags' | 'audio' | 'reports' | 'categories' | 'canned' | 'supabase' | 'csat' | 'audit' | 'vendors' | 'sla_page' | 'attachments' | 'analytics' | 'table_editor'>(
    initialTab || 'general'
  );

  const [selectedLoginHistoryUserId, setSelectedLoginHistoryUserId] = useState<string>('ALL');

  const [isCloudImportModalOpen, setIsCloudImportModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
 } | null>(null);

  React.useEffect(() => {
    if (initialTab) {
      setAdminTab(initialTab);
 }
 }, [initialTab]);

  const [cloudSyncLogs, setCloudSyncLogs] = useState<CloudSyncLogEntry[]>([]);
  useEffect(() => {
    return subscribeCloudSyncLogs(setCloudSyncLogs);
  }, []);

  // External Vendors State
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState<ExternalVendor | null>(null);
  const [vName, setVName] = useState('');
  const [vCompany, setVCompany] = useState('');
  const [vRole, setVRole] = useState('مورد معتمد (Vendor)');
  const [vPhone, setVPhone] = useState('');
  const [vEmail, setVEmail] = useState('');
  const [vNotes, setVNotes] = useState('');
  const [vendorSearch, setVendorSearch] = useState('');

  const handleOpenAddVendor = () => {
    setEditingVendor(null);
    setVName('');
    setVCompany('');
    setVRole('مورد معتمد (Vendor)');
    setVPhone('');
    setVEmail('');
    setVNotes('');
    setShowVendorModal(true);
 };

  const handleOpenEditVendor = (vendor: ExternalVendor) => {
    setEditingVendor(vendor);
    setVName(vendor.name);
    setVCompany(vendor.company);
    setVRole(vendor.role);
    setVPhone(vendor.phone || '');
    setVEmail(vendor.email || '');
    setVNotes(vendor.notes || '');
    setShowVendorModal(true);
 };

  const handleSaveVendorForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim()) {
      showToast('يرجى إدخال اسم المسؤول أو جهة الاتصال!', 'warning');
      return;
 }
    if (editingVendor && onUpdateExternalVendor) {
      onUpdateExternalVendor(editingVendor.id, {
        name: vName.trim(),
        company: vCompany.trim(),
        role: vRole,
        phone: vPhone.trim() || undefined,
        email: vEmail.trim() || undefined,
        notes: vNotes.trim() || undefined,
 });
 } else if (onAddExternalVendor) {
      onAddExternalVendor({
        name: vName.trim(),
        company: vCompany.trim() || 'جهة خارجية',
        role: vRole,
        phone: vPhone.trim() || undefined,
        email: vEmail.trim() || undefined,
        notes: vNotes.trim() || undefined,
 });
 }
    setShowVendorModal(false);
 };

  // User Login History Oversight Modal State
  const [loginHistoryUser, setLoginHistoryUser] = useState<AppUser | null>(null);

  // New Tag State
  const [newTagInput, setNewTagInput] = useState('');

  // New User State
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showUsersImportModal, setShowUsersImportModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserUsername, setNewUserUsername] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserAvatar, setNewUserAvatar] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [newUserPassword, setNewUserPassword] = useState('123');
  const [showNewUserPassword, setShowNewUserPassword] = useState(false);
  const [newUserRole, setNewUserRole] = useState<'Admin' | 'Supervisor' | 'Agent'>('Agent');
  const [newUserDept, setNewUserDept] = useState('الدعم الفني والعمليات');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>(() =>
    getDefaultPermissionsForRole('Agent')
  );

  // Edit Existing User Permissions Modal
  const [permissionModalUser, setPermissionModalUser] = useState<AppUser | null>(null);
  const [editUserPermissions, setEditUserPermissions] = useState<string[]>([]);
  const [activePermCat, setActivePermCat] = useState<string>('ALL');

  // Edit Existing User Password Modal
  const [passwordModalUser, setPasswordModalUser] = useState<AppUser | null>(null);
  const [editPasswordInput, setEditPasswordInput] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [oldPasswordCheckInput, setOldPasswordCheckInput] = useState('');
  const [showOldPasswordCheck, setShowOldPasswordCheck] = useState(false);
  const [isCheckingOldPassword, setIsCheckingOldPassword] = useState(false);
  const [oldPasswordCheckResult, setOldPasswordCheckResult] = useState<'valid' | 'invalid' | null>(null);

  // Edit Full Employee Data Modal
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editEmpName, setEditEmpName] = useState('');
  const [editEmpUsername, setEditEmpUsername] = useState('');
  const [editEmpEmail, setEditEmpEmail] = useState('');
  const [editEmpDept, setEditEmpDept] = useState('');
  const [editEmpRole, setEditEmpRole] = useState<'Admin' | 'Supervisor' | 'Agent'>('Agent');
  const [editEmpAvatar, setEditEmpAvatar] = useState('');
  const [editEmpPassword, setEditEmpPassword] = useState('');
  const [showEditEmpPassword, setShowEditEmpPassword] = useState(false);
  const [editEmpSyncPermsOnRoleChange, setEditEmpSyncPermsOnRoleChange] = useState(true);
  const [editEmpError, setEditEmpError] = useState('');

  // New Canned Response State
  const [newCannedInput, setNewCannedInput] = useState('');

  // Supabase Inputs
  const [sbUrl, setSbUrl] = useState(supabaseConfig.url || '');
  const [sbKey, setSbKey] = useState(supabaseConfig.key || '');
  const [showSbKey, setShowSbKey] = useState(false);
  const [isTestingSb, setIsTestingSb] = useState(false);
  const [sbTestResult, setSbTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [showSqlHelper, setShowSqlHelper] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const isEditingSbRef = React.useRef(false);
  const lastSbConfigRef = React.useRef({ url: supabaseConfig?.url || '', key: supabaseConfig?.key || '' });

  React.useEffect(() => {
    if (supabaseConfig) {
      const urlChanged = supabaseConfig.url !== lastSbConfigRef.current.url;
      const keyChanged = supabaseConfig.key !== lastSbConfigRef.current.key;
      if (urlChanged || keyChanged) {
        lastSbConfigRef.current = { url: supabaseConfig.url || '', key: supabaseConfig.key || '' };
        if (!isEditingSbRef.current) {
          if (supabaseConfig.url) setSbUrl(supabaseConfig.url);
          if (supabaseConfig.key) setSbKey(supabaseConfig.key);
 }
 }
 }
 }, [supabaseConfig?.url, supabaseConfig?.key]);

  // Sound URL state
  const [soundUrlInput, setSoundUrlInput] = useState(soundSettings.alarmUrl);

  const handleRoleChange = (role: 'Admin' | 'Supervisor' | 'Agent') => {
    setNewUserRole(role);
    setSelectedPermissions(getDefaultPermissionsForRole(role));
 };

  const handleTestSound = () => {
    try {
      const audio = new Audio(soundSettings.alarmUrl);
      audio.volume = soundSettings.volume || 0.8;
      audio.play();
 } catch {
      showToast('تعذر تشغيل الصوت، تأكد من صحة الرابط وسماح المتصفح بالصوت.', 'error');
 }
 };

  const handleSaveSound = () => {
    onUpdateSoundSettings({
      ...soundSettings,
      alarmUrl: soundUrlInput,
 });
    showToast('تم حفظ إعدادات الصوت والشكل بنجاح!', 'success');
 };

  const handleEmployeeAvatarUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onResult: (value: string) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('يرجى اختيار ملف صورة صالح (PNG, JPG, WebP)!', 'warning');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('الحد الأقصى لحجم صورة الموظف هو 5 ميجابايت!', 'warning');
      return;
    }
    setIsUploadingAvatar(true);
    try {
      const uploaded = await uploadAttachmentToSupabaseStorage(file, 'avatars');
      if (uploaded?.url) {
        onResult(uploaded.url);
        showToast('تم رفع صورة الموظف سحابياً بنجاح', 'success');
        return;
      }
      const compressed = await compressAvatarToDataUrl(file, 256);
      onResult(compressed);
      showToast('تم تجهيز صورة الموظف وحفظها محلياً', 'success');
    } catch {
      showToast('تعذر معالجة الصورة، يرجى المحاولة مرة أخرى', 'error');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserUsername.trim()) {
      showToast('يرجى إدخال اسم الموظف واسم المستخدم للدخول!', 'warning');
      return;
    }
    const rawPassword = newUserPassword.trim() || getDefaultPasswordForRole(newUserRole);
    const hashedPassword = await hashPassword(rawPassword);
    onAddUser({
      name: newUserName.trim(),
      username: newUserUsername.trim(),
      email: newUserEmail.trim(),
      role: newUserRole,
      department: newUserDept,
      avatar: newUserAvatar.trim() || newUserName.trim().charAt(0),
      permissions: selectedPermissions,
      password: hashedPassword,
    });
    setNewUserName('');
    setNewUserUsername('');
    setNewUserEmail('');
    setNewUserAvatar('');
    setNewUserPassword('123');
    setSelectedPermissions(getDefaultPermissionsForRole('Agent'));
    setShowAddUserModal(false);
  };

  const handleSaveUserPermissions = () => {
    if (!permissionModalUser) return;
    if (onUpdateUserPermissions) {
      onUpdateUserPermissions(permissionModalUser.id, editUserPermissions);
 }
    setPermissionModalUser(null);
 };

  const handleVerifyOldPassword = async () => {
    if (!passwordModalUser || !oldPasswordCheckInput.trim()) {
      showToast('أدخل كلمة المرور القديمة أولاً للتحقق منها.', 'warning');
      return;
    }
    setIsCheckingOldPassword(true);
    setOldPasswordCheckResult(null);
    try {
      const res = await authFetch('/api/auth/verify-user-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: passwordModalUser.id,
          candidatePassword: oldPasswordCheckInput.trim(),
        }),
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json().catch(() => ({}));
        setOldPasswordCheckResult(data.valid ? 'valid' : 'invalid');
        return;
      }

      const fallbackValid = await verifyPassword(
        oldPasswordCheckInput.trim(),
        passwordModalUser.password,
        passwordModalUser.role
      );
      setOldPasswordCheckResult(fallbackValid ? 'valid' : 'invalid');
    } finally {
      setIsCheckingOldPassword(false);
    }
  };

  const handleSaveUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModalUser) return;
    if (!editPasswordInput.trim()) {
      showToast('يرجى إدخال كلمة المرور الجديدة!', 'warning');
      return;
 }
    if (onUpdateUserPassword) {
      const hashedPassword = await hashPassword(editPasswordInput.trim());
      onUpdateUserPassword(passwordModalUser.id, hashedPassword);
 }
    setPasswordModalUser(null);
    setOldPasswordCheckInput('');
    setOldPasswordCheckResult(null);
 };

  const handleOpenEditUser = (u: AppUser) => {
    setEditingUser(u);
    setEditEmpName(u.name || '');
    setEditEmpUsername(u.username || '');
    setEditEmpEmail(u.email || '');
    setEditEmpDept(u.department || '');
    setEditEmpRole(u.role);
    setEditEmpAvatar(u.avatar || u.name?.trim().charAt(0) || 'م');
    setEditEmpPassword('');
    setShowEditEmpPassword(false);
    setEditEmpSyncPermsOnRoleChange(true);
    setEditEmpError('');
 };

  const handleSaveEditUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    const trimmedName = editEmpName.trim();
    const trimmedUsername = editEmpUsername.trim();
    const trimmedEmail = editEmpEmail.trim();
    const trimmedDept = editEmpDept.trim() || 'الدعم الفني والعمليات';
    const trimmedAvatar = editEmpAvatar.trim() || trimmedName.charAt(0);
    const trimmedPassword = editEmpPassword.trim();

    if (!trimmedName || !trimmedUsername) {
      setEditEmpError('يرجى تعبئة الاسم الكامل واسم المستخدم.');
      return;
    }

    const duplicateUsername = users.some(
      (u) => u.id !== editingUser.id && u.username.trim().toLowerCase() === trimmedUsername.toLowerCase()
    );
    if (duplicateUsername) {
      setEditEmpError('اسم المستخدم مسجل مسبقاً لموظف آخر، يرجى اختيار اسم مستخدم مختلف.');
      return;
    }

    if (trimmedEmail) {
      const duplicateEmail = users.some(
        (u) => u.id !== editingUser.id && (u.email || '').trim().toLowerCase() === trimmedEmail.toLowerCase()
      );
      if (duplicateEmail) {
        setEditEmpError('البريد الإلكتروني مسجل مسبقاً لموظف آخر.');
        return;
      }
    }

    const updates: Partial<AppUser> = {
      name: trimmedName,
      username: trimmedUsername,
      email: trimmedEmail,
      department: trimmedDept,
      role: editEmpRole,
      avatar: trimmedAvatar,
 };

    if (trimmedPassword) {
      updates.password = trimmedPassword;
 }

    if (editEmpSyncPermsOnRoleChange && editEmpRole !== editingUser.role) {
      updates.permissions = getDefaultPermissionsForRole(editEmpRole);
 }

    if (onUpdateUser) {
      onUpdateUser(editingUser.id, updates);
 }
    setEditingUser(null);
 };

  // Layout mode: 'sidebar' (default enterprise split) vs 'ribbon' (top cards deck)
  const [navLayout, setNavLayout] = useState<'sidebar' | 'ribbon'>(() => {
    try {
      const saved = localStorage.getItem('ADMIN_VIEW_LAYOUT');
      if (saved === 'sidebar' || saved === 'ribbon') return saved;
 } catch {}
    return 'sidebar';
 });

  const handleSelectNavLayout = (layout: 'sidebar' | 'ribbon') => {
    setNavLayout(layout);
    try {
      localStorage.setItem('ADMIN_VIEW_LAYOUT', layout);
 } catch {}
 };

  // Search input within Admin Settings
  const [adminSearchQuery, setAdminSearchQuery] = useState('');

  // Performance & Key Metrics
  const ratedIssues = issues.filter((i) => i.csat && i.csat > 0);
  const avgCsat =
    ratedIssues.length > 0
      ? (ratedIssues.reduce((acc, curr) => acc + curr.csat, 0) / ratedIssues.length).toFixed(1)
      : '4.8';

  // Grouped Navigation Data for Professional Organization
  const adminNavGroups = [
    {
      groupTitle: 'إعدادات النظام والبيانات',
      groupKey: 'system',
      icon: Database,
      items: [
        {
          id: 'general',
          label: 'الإعدادات العامة والهوية',
          desc: 'اسم المنظومة، الشعار، والخيارات الأساسية',
          icon: Sliders,
          badge: 'عام',
          badgeColor: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300',
 },
        {
          id: 'backup',
          label: 'النسخ الاحتياطي والاستعادة',
          desc: 'تصدير واستيراد قاعدة البيانات JSON',
          icon: Database,
          badge: 'JSON',
          badgeColor: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300',
 },
        {
          id: 'supabase',
          label: 'المزامنة السحابية (Supabase)',
          desc: 'ربط السحابة، المفاتيح، والنسخ الحي',
          icon: Cloud,
          badge: supabaseConfig.connected ? 'متصل' : 'غير متصل',
          badgeColor: supabaseConfig.connected
            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-500',
 },
        {
          id: 'table_editor',
          label: 'محرر ومستعرض الجداول (Table Editor)',
          desc: 'إدارة جداول Supabase واستعراض كود SQL المحدث',
          icon: Database,
          badge: 'Table Editor',
          badgeColor: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300',
 },
      ],
 },
    {
      groupTitle: 'فريق العمل والأمان',
      groupKey: 'access',
      icon: Users,
      items: [
        {
          id: 'users',
          label: 'إدارة الحسابات والموظفين',
          desc: 'إضافة وتعديل المستخدمين والصلاحيات',
          icon: Users,
          badge: `${users.length} موظف`,
          badgeColor: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300',
 },
        {
          id: 'login_history',
          label: 'سجل دخول وحضور الموظفين',
          desc: 'مراقبة أوقات الدخول والخروج ومدة جلسات كل موظف',
          icon: Clock,
          badge: `${onlineUsers.length} متصل`,
          badgeColor: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300',
 },
        {
          id: 'vendors',
          label: 'الجهات والشركاء الخارجيين',
          desc: 'دليل الموردين، مقاولي الصيانة ومزودي الخدمات',
          icon: Globe,
          badge: `${externalVendors.length} جهة`,
          badgeColor: 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300',
 },
        {
          id: 'audit',
          label: 'سجل التدقيق الأمني (Audit)',
          desc: 'تتبع كافة الحركات والعمليات بالوقت',
          icon: History,
          badge: `${auditLogs.length} سجل`,
          badgeColor: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
 },
      ],
 },
    {
      groupTitle: 'قواعد التشغيل و SLA',
      groupKey: 'rules',
      icon: FolderTree,
      items: [
        {
          id: 'sla_page',
          label: 'صفحة منظومة SLA المتخصصة ⏱',
          desc: 'شاشة متكاملة للمصفوفة والرقابة وساعات الدوام والتجميد',
          icon: Clock,
          badge: 'صفحة متخصصة',
          badgeColor: 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300',
 },
        {
          id: 'categories',
          label: 'الأقسام وقواعد SLA',
          desc: 'توجيه البلاغات وفرق الدعم والمهل',
          icon: FolderTree,
          badge: `${categories.length} قسم`,
          badgeColor: 'bg-cyan-100 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300',
 },
        {
          id: 'canned',
          label: 'الردود السريعة الذكية',
          desc: 'قوالب الردود الجاهزة على التذاكر',
          icon: Zap,
          badge: `${cannedResponses.length} قالب`,
          badgeColor: 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300',
 },
        {
          id: 'tags',
          label: 'الوسوم المخصصة (Tags)',
          desc: 'تصنيفات العملاء والأولويات المخصصة',
          icon: TagIcon,
          badge: `${tags.length} وسم`,
          badgeColor: 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300',
 },
        {
          id: 'audio',
          label: 'التنبيهات الصوتية والإنذار',
          desc: 'نغمات انتهاء SLA وتخصيص الصوت',
          icon: Volume2,
          badge: soundSettings.muted ? 'صامت' : 'مفعل',
          badgeColor: soundSettings.muted
            ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
            : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300',
 },
      ],
 },
    {
      groupTitle: 'التقارير ومؤشرات الجودة',
      groupKey: 'insights',
      icon: FileSpreadsheet,
      items: [
        {
          id: 'analytics',
          label: 'تحليلات ورسوم التوزيع (Recharts)',
          desc: 'رسوم بيانية تفاعلية لتوزيع التذاكر حسب الأقسام والأولويات لهذا الشهر',
          icon: BarChart3,
          badge: 'Recharts',
          badgeColor: 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300',
 },
        {
          id: 'reports',
          label: 'واتساب والتقارير اليومية التلقائية',
          desc: 'اربط الواتساب بكود QR مرة واحدة وحدد الوقت ليُجهَّز التقرير ويُرسل تلقائياً كل يوم',
          icon: FileSpreadsheet,
          badge: 'واتساب QR',
          badgeColor: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300',
 },
        {
          id: 'csat',
          label: 'تقييمات رضا العملاء (CSAT)',
          desc: 'سجل آراء وتقييمات العملاء والنجوم',
          icon: Star,
          badge: `${avgCsat}`,
          badgeColor: 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300',
 },
        {
          id: 'attachments',
          label: 'مركز الملفات والمرفقات (Attachment Center)',
          desc: 'استعراض وتحميل كافة الصور والمرفقات المركزية',
          icon: Paperclip,
          badge: 'ملفات',
          badgeColor: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300',
 },
      ],
 },
  ];

  // Active item info
  const allNavItems = adminNavGroups.flatMap((g) => g.items);
  const activeNavItem = allNavItems.find((item) => item.id === adminTab) || allNavItems[0];
  const activeGroup = adminNavGroups.find((g) => g.items.some((item) => item.id === adminTab));

  // Filtered Navigation based on search
  const filteredNavGroups = adminNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.label.toLowerCase().includes(adminSearchQuery.toLowerCase()) ||
          item.desc.toLowerCase().includes(adminSearchQuery.toLowerCase()) ||
          group.groupTitle.toLowerCase().includes(adminSearchQuery.toLowerCase())
      ),
 }))
    .filter((group) => group.items.length > 0);

  const connectionMetrics = useMemo(() => {
    const isRealtimeLive = realtimeStatus === 'connected';
    const isCloudLive = Boolean(supabaseConfig.connected);
    if (!isCloudLive && !isRealtimeLive) {
      return { percent: 0, label: 'غير متصل', colorClass: 'text-rose-400', latencyText: '—' };
    }
    if (realtimeStatus === 'connecting') {
      return { percent: 42, label: 'جارٍ الاتصال...', colorClass: 'text-amber-400', latencyText: latencyMs > 0 ? `${latencyMs}ms` : '—' };
    }
    const ms = latencyMs > 0 ? latencyMs : 40;
    let pct = 100;
    if (ms <= 40) pct = 100;
    else if (ms <= 80) pct = Math.round(98 - ((ms - 40) / 40) * 6);
    else if (ms <= 150) pct = Math.round(92 - ((ms - 80) / 70) * 14);
    else if (ms <= 300) pct = Math.round(78 - ((ms - 150) / 150) * 20);
    else if (ms <= 600) pct = Math.round(58 - ((ms - 300) / 300) * 23);
    else pct = Math.max(15, Math.round(35 - ((ms - 600) / 600) * 20));

    if (!isCloudLive && isRealtimeLive) {
      pct = Math.min(pct, 65);
    }

    const label =
      pct >= 90 ? 'ممتاز' :
      pct >= 75 ? 'جيد جداً' :
      pct >= 55 ? 'متوسط' :
      pct >= 30 ? 'ضعيف' : 'ضعيف جداً';

    const colorClass =
      pct >= 80 ? 'text-sky-400' :
      pct >= 60 ? 'text-yellow-300' :
      pct >= 40 ? 'text-orange-400' : 'text-rose-400';

    return {
      percent: pct,
      label,
      colorClass,
      latencyText: latencyMs > 0 ? `${latencyMs}ms` : 'مباشر',
    };
  }, [supabaseConfig.connected, realtimeStatus, latencyMs]);

  const uniqueOnlineUsers = useMemo(() => {
    const seen = new Map<string, ActiveUserPresence & { tabs: number }>();
    for (const u of onlineUsers) {
      if (!u?.name) continue;
      const key = `${u.name.trim().toLowerCase()}|${(u.department || u.role || '').trim().toLowerCase()}`;
      const existing = seen.get(key);
      if (existing) {
        existing.tabs += 1;
      } else {
        seen.set(key, { ...u, tabs: 1 });
      }
    }
    if (seen.size === 0 && currentUser?.name) {
      seen.set(`self|${currentUser.name}`, {
        name: currentUser.name,
        role: currentUser.role,
        department: currentUser.department,
        joinedAt: new Date().toISOString(),
        tabs: 1,
      });
    }
    return Array.from(seen.values());
  }, [onlineUsers, currentUser]);

  const renderSegmentedConnectionBar = (darkSurface = true) => {
    const totalSegments = 36;
    const filledSegments = Math.round((connectionMetrics.percent / 100) * totalSegments);
    return (
      <div className="flex flex-wrap items-center gap-3">
        <div
          dir="ltr"
          className={`inline-flex items-center gap-[3px] px-1.5 py-1 rounded-lg border shadow-inner ${
            darkSurface
              ? 'bg-slate-950/90 border-slate-700/80'
              : 'bg-white dark:bg-slate-950/90 border-slate-300 dark:border-slate-700'
          }`}
          role="progressbar"
          aria-valuenow={connectionMetrics.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`نسبة الاتصال ${connectionMetrics.percent}%`}
        >
          {Array.from({ length: totalSegments }).map((_, idx) => {
            const isFilled = idx < filledSegments;
            const ratio = idx / (totalSegments - 1);
            let segmentColor = '';
            if (isFilled) {
              if (ratio < 0.54) {
                segmentColor = 'bg-gradient-to-b from-sky-300 via-sky-500 to-blue-600 shadow-[0_0_4px_rgba(56,189,248,0.45)]';
              } else if (ratio < 0.80) {
                segmentColor = 'bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-400 shadow-[0_0_4px_rgba(250,204,21,0.4)]';
              } else if (ratio < 0.93) {
                segmentColor = 'bg-gradient-to-b from-amber-400 via-orange-500 to-orange-600 shadow-[0_0_4px_rgba(249,115,22,0.45)]';
              } else {
                segmentColor = 'bg-gradient-to-b from-red-500 to-red-700 shadow-[0_0_4px_rgba(239,68,68,0.5)]';
              }
            } else {
              segmentColor = darkSurface
                ? 'bg-rose-300/20'
                : 'bg-rose-200/70 dark:bg-slate-700/60';
            }
            return (
              <span
                key={idx}
                className={`w-[5px] sm:w-[6px] h-[16px] rounded-[2px] transition-all duration-300 ${segmentColor}`}
              />
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <strong className={`font-mono text-sm font-black ${darkSurface ? connectionMetrics.colorClass : 'text-slate-900 dark:text-white'}`}>
            {connectionMetrics.percent}%
          </strong>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              connectionMetrics.percent >= 80
                ? 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                : connectionMetrics.percent >= 60
                ? 'bg-yellow-500/15 text-yellow-300 border-yellow-400/30'
                : connectionMetrics.percent >= 35
                ? 'bg-orange-500/15 text-orange-300 border-orange-400/30'
                : 'bg-rose-500/15 text-rose-300 border-rose-400/30'
            }`}
          >
            {connectionMetrics.label}
          </span>
          <span className={`font-mono text-[11px] ${darkSurface ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>
            ({connectionMetrics.latencyText})
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* ======================================================== */}
      {/* Clean Structured Executive Header — أمان | TOOL Identity */}
      {/* ======================================================== */}
      <section className="relative rounded-2xl bg-white dark:bg-gradient-to-br dark:from-[#03233B] dark:via-[#02192D] dark:to-[#011322] border border-[#00518A]/18 dark:border-[#00B5C5]/30 shadow-[0_8px_28px_-12px_rgba(0,81,138,0.16)] dark:shadow-[0_14px_34px_-12px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Top AMAN Orange -> TOOL Turquoise -> Electric Blue Brand Bar */}
        <div className="h-[3px] w-full bg-gradient-to-r from-[#F36B32] via-[#00B5C5] to-[#0866FF]" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -end-16 w-60 h-60 rounded-full bg-[#00B5C5]/10 dark:bg-[#00D5E5]/10 blur-3xl"
        />

        {/* Primary Header Row: Brand & Title + Single-Line Toolbar */}
        <div className="relative z-10 px-5 sm:px-6 py-4 sm:py-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Title Zone */}
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            {/* Branded TOOL 3D Medallion */}
            <div className="relative w-12 h-12 rounded-xl bg-gradient-to-br from-[#02213A] via-[#003E6B] to-[#00518A] border border-[#00D5E5]/40 shadow-[0_8px_20px_-6px_rgba(0,181,197,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] flex items-center justify-center shrink-0">
              <ToolLogoMark className="w-7 h-6 drop-shadow-[0_2px_6px_rgba(0,213,229,0.45)]" />
              <svg
                viewBox="0 0 12 12"
                className="absolute top-1.5 end-1.5 w-2 h-2"
                aria-hidden="true"
              >
                <polygon points="0,6 12,0 12,12" fill="#F36B32" />
              </svg>
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <AmanToolLogo variant="light" size="sm" systemName="TOOL" className="dark:hidden" />
                <AmanToolLogo variant="dark" size="sm" systemName="TOOL" className="hidden dark:inline-flex" />
                <span aria-hidden="true" className="text-slate-300 dark:text-[#00B5C5]/40 text-xs">
                  ·
                </span>
                <span className="text-[11px] font-bold text-[#0082B8] dark:text-[#69E8F0]">
                  مركز الإدارة والحوكمة
                </span>
              </div>

              <h2 className="text-lg sm:text-xl font-black text-[#003B66] dark:text-white tracking-tight text-balance leading-snug">
                إدارة المنظومة، المستخدمين، واتفاقيات SLA
              </h2>
              <p className="text-xs text-slate-600 dark:text-sky-100/75 leading-relaxed max-w-2xl">
                إعدادات التوجيه الآلي، الصلاحيات، النسخ الاحتياطي، والمزامنة السحابية في مساحة واحدة منظمة.
              </p>
            </div>
          </div>

          {/* Single-Line Action Controls */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Segmented Layout Switcher */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#021728]/90 border border-slate-200 dark:border-[#00B5C5]/25 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectNavLayout('sidebar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  navLayout === 'sidebar'
                    ? 'bg-[#00518A] dark:bg-[#0082B8] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#00518A] dark:hover:text-white'
                }`}
                title="عرض القائمة الجانبية المصنفة"
              >
                <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
                <span>قائمة جانبية</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectNavLayout('ribbon')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  navLayout === 'ribbon'
                    ? 'bg-[#00518A] dark:bg-[#0082B8] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#00518A] dark:hover:text-white'
                }`}
                title="عرض الشريط العلوي المجمع"
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>شريط علوي</span>
              </button>
            </div>

            <div className="hidden sm:block w-px h-6 bg-slate-200 dark:bg-[#00B5C5]/20" aria-hidden="true" />

            {/* Cloud Sync Trigger */}
            <button
              type="button"
              disabled={isTestingSb}
              onClick={async () => {
                setIsTestingSb(true);
                try {
                  await Promise.resolve(onSyncSupabaseNow());
                } finally {
                  setIsTestingSb(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#00518A]/20 dark:border-[#00B5C5]/30 bg-slate-50 dark:bg-[#04243D]/85 hover:bg-[#00B5C5]/10 dark:hover:bg-[#00B5C5]/18 text-xs font-bold text-[#00518A] dark:text-[#69E8F0] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              title="مزامنة الآن"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isTestingSb ? 'animate-spin' : ''}`} />
              <span>{isTestingSb ? 'جارٍ المزامنة...' : 'مزامنة الآن'}</span>
            </button>

            {/* Export JSON */}
            <button
              type="button"
              onClick={() => exportTicketsToJSON(issues)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00518A] hover:bg-[#003F6B] dark:bg-[#0082B8] dark:hover:bg-[#009AD6] text-white text-xs font-bold transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
              title="تصدير نسخة احتياطية بصيغة JSON"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>نسخة JSON</span>
            </button>

            {/* Export CSV */}
            <button
              type="button"
              onClick={() => exportTicketsToCSV(issues)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
              title="تصدير التقرير الشامل بصيغة CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>تقرير CSV</span>
            </button>
          </div>
        </div>

        {/* Bottom Utility Strip: Unboxed Telemetry + Online Team Presence */}
        <div className="relative z-10 border-t border-slate-200/80 dark:border-[#00B5C5]/20 bg-slate-50/75 dark:bg-[#011322]/70 px-5 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          {/* Unboxed Typographic Metadata & Sync Details */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-slate-600 dark:text-sky-100/75">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span>المستخدمون</span>
              <strong className="font-mono tabular-nums font-bold text-[#003B66] dark:text-white">
                {users.length}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-[#00B5C5]/35">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span>الأقسام</span>
              <strong className="font-mono tabular-nums font-bold text-[#003B66] dark:text-white">
                {categories.length}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-[#00B5C5]/35">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span>مؤشر CSAT</span>
              <strong className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-300">
                {avgCsat}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-[#00B5C5]/35">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              {supabaseConfig.connected ? (
                <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <span>السحابة:</span>
              <strong
                className={`font-bold ${
                  supabaseConfig.connected
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {supabaseConfig.connected ? 'متصلة وتلقائية' : 'وضع محلي'}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-[#00B5C5]/35">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-[#69E8F0]/70 shrink-0" />
              <span>آخر مزامنة:</span>
              <strong className="font-mono tabular-nums font-semibold text-slate-800 dark:text-sky-100">
                {supabaseConfig.lastSync || 'لم تتم بعد'}
              </strong>
            </span>
          </div>

          {/* Inline Online Team Members */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-sky-100/80 whitespace-nowrap">
              <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>الفريق المتصل</span>
              <span className="font-mono tabular-nums text-[#00518A] dark:text-[#69E8F0]">
                ({uniqueOnlineUsers.length})
              </span>
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {uniqueOnlineUsers.slice(0, 6).map((u, idx) => {
                const isSelf = currentUser && u.name === currentUser.name;
                return (
                  <button
                    key={`${u.name}-${idx}`}
                    type="button"
                    onClick={() => setAdminTab('supabase')}
                    title={`${u.name} — ${u.department || u.role}${u.location ? ` • ${u.location}` : ''}`}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-0.5 rounded-lg bg-white dark:bg-[#04243D] hover:bg-slate-100 dark:hover:bg-[#073152] border border-slate-200 dark:border-[#00B5C5]/25 text-[11px] font-semibold text-slate-800 dark:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="w-5 h-5 rounded-md bg-gradient-to-br from-[#00518A] to-[#00B5C5] text-white flex items-center justify-center text-[10px] font-black shrink-0">
                      {u.name.charAt(0)}
                    </span>
                    <span className="max-w-[110px] truncate">
                      {u.name}
                      {isSelf ? ' (أنت)' : ''}
                    </span>
                  </button>
                );
              })}
              {uniqueOnlineUsers.length > 6 && (
                <button
                  type="button"
                  onClick={() => setAdminTab('supabase')}
                  className="px-2 py-0.5 rounded-lg bg-[#00518A]/10 dark:bg-[#00B5C5]/15 border border-[#00518A]/20 dark:border-[#00B5C5]/30 text-[11px] font-bold text-[#00518A] dark:text-[#69E8F0] hover:bg-[#00518A]/15 dark:hover:bg-[#00B5C5]/25 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  +{uniqueOnlineUsers.length - 6} آخرين
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================== */}
      {/* Navigation & Tab Content Layout (Sidebar vs Ribbon)     */}
      {/* ======================================================== */}
      <div className={navLayout === 'sidebar' ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'space-y-5'}>
        
        {/* ---------------------------------------------------- */}
        {/* OPTION A: SIDEBAR NAVIGATION (Modern Enterprise 280px) */}
        {/* ---------------------------------------------------- */}
        {navLayout === 'sidebar' ? (
          <aside className="lg:col-span-4 xl:col-span-3 space-y-4">
            {/* Search Box in Settings */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={adminSearchQuery}
                onChange={(e) => setAdminSearchQuery(e.target.value)}
                placeholder="بحث في الإعدادات والأقسام..."
                className="w-full bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-2xl pr-9 pl-8 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
              />
              {adminSearchQuery && (
                <button
                  type="button"
                  onClick={() => setAdminSearchQuery('')}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Categorized Navigation Accordion/List */}
            <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-3 shadow-xs space-y-4">
              {filteredNavGroups.map((group) => {
                const GroupIcon = group.icon;
                return (
                  <div key={group.groupKey} className="space-y-1.5">
                    {/* Category Title */}
                    <div className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-extrabold text-slate-400 dark:text-slate-400 uppercase tracking-wider">
                      <GroupIcon className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{group.groupTitle}</span>
                    </div>

                    {/* Group Items */}
                    <div className="space-y-1">
                      {group.items.map((item) => {
                        const ItemIcon = item.icon;
                        const isActive = adminTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setAdminTab(item.id as any)}
                            className={`w-full text-right p-2.5 rounded-2xl transition-all flex items-center justify-between group cursor-pointer ${
                              isActive
                                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-300'
 }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                  isActive
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400'
 }`}
                              >
                                <ItemIcon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <span className="font-bold text-xs block truncate">{item.label}</span>
                                <span
                                  className={`text-[10px] block truncate ${
                                    isActive ? 'text-indigo-100' : 'text-slate-400'
 }`}
                                >
                                  {item.desc}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 mr-1.5">
                              {item.badge && (
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    isActive
                                      ? 'bg-white/20 text-white'
                                      : item.badgeColor
 }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                              <ChevronLeft
                                className={`w-3.5 h-3.5 transition-transform ${
                                  isActive ? 'text-white translate-x-0.5' : 'text-slate-400 opacity-40'
 }`}
                              />
                            </div>
                          </button>
                        );
 })}
                    </div>
                  </div>
                );
 })}
            </div>

            {/* Quick Helper Tip Card */}
            <div className="bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/40 dark:to-slate-800/40 border border-indigo-200/80 dark:border-indigo-800/50 p-4 rounded-2xl text-xs space-y-1 text-slate-700 dark:text-slate-300">
              <span className="font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5 text-xs">
                <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>إدارة فورية متزامنة</span>
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                أي تعديلات تجريها على الصلاحيات أو الأقسام تطبق فوراً لجميع أعضاء الفريق عبر البث المباشر.
              </p>
            </div>
          </aside>
        ) : (
          /* ---------------------------------------------------- */
          /* OPTION B: RIBBON DOCK (Top Segmented Navigation)     */
          /* ---------------------------------------------------- */
          <div className="space-y-3">
            {/* Group Tabs Dock */}
            <div className="bg-white dark:bg-slate-800/90 p-2 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {adminNavGroups.map((group) => {
                  const GroupIcon = group.icon;
                  const isGroupActive = group.items.some((i) => i.id === adminTab);
                  return (
                    <div
                      key={group.groupKey}
                      className={`p-3 rounded-2xl border transition-all ${
                        isGroupActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700/80 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
 }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs mb-2 text-slate-800 dark:text-slate-200">
                        <GroupIcon className={`w-4 h-4 ${isGroupActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`} />
                        <span>{group.groupTitle}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {group.items.map((item) => {
                          const isActive = adminTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setAdminTab(item.id as any)}
                              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                                isActive
                                  ? 'bg-indigo-600 text-white shadow-xs'
                                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700'
 }`}
                            >
                              <span>{item.label.split(' ')[0]} {item.label.split(' ')[1] || ''}</span>
                            </button>
                          );
 })}
                      </div>
                    </div>
                  );
 })}
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* Main Content Area for the Active Tab                */}
        {/* ---------------------------------------------------- */}
        <div className={navLayout === 'sidebar' ? 'lg:col-span-8 xl:col-span-9 min-w-0 space-y-4' : 'w-full space-y-4'}>
          {/* Breadcrumb & Section Header Card */}
          <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold shadow-xs">
                {React.createElement(activeNavItem.icon, { className: 'w-5 h-5' })}
              </div>
              <div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400 font-medium">
                  <span>لوحة الإدارة</span>
                  <span>/</span>
                  <span className="text-slate-600 dark:text-slate-300 font-bold">{activeGroup?.groupTitle}</span>
                </div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white tracking-tight">
                  {activeNavItem.label}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                {activeNavItem.desc}
              </span>
              {activeNavItem.badge && (
                <span className={`text-xs font-bold px-3 py-1 rounded-xl shadow-2xs ${activeNavItem.badgeColor}`}>
                  {activeNavItem.badge}
                </span>
              )}
            </div>
          </div>

          {/* Active Tab View Body */}
          <div className="space-y-4">

      {/* 0. GENERAL SETTINGS TAB */}
      {adminTab === 'general' && generalSettings && onUpdateGeneralSettings && (
        <GeneralSettingsTab
          generalSettings={generalSettings}
          onUpdateGeneralSettings={onUpdateGeneralSettings}
        />
      )}

      {/* 0. ANALYTICS & DISTRIBUTION DASHBOARD (RECHARTS) */}
      {adminTab === 'analytics' && (
        <AdminAnalyticsDashboard
          issues={issues}
          categories={categories}
        />
      )}

      {/* 0.1 BACKUP & RESTORE TAB */}
      {adminTab === 'backup' && onRestoreBackup && onResetSystemToDefault && generalSettings && (
        <BackupRestoreTab
          issues={issues}
          users={users}
          categories={categories}
          tags={tags}
          cannedResponses={cannedResponses}
          soundSettings={soundSettings}
          generalSettings={generalSettings}
          auditLogs={auditLogs}
          externalVendors={externalVendors}
          slaSettings={slaSettings}
          cabActivities={cabActivities}
          crisisIncidents={crisisIncidents}
          personalTasks={personalTasks}
          savedPresentations={savedPresentations}
          onRestoreBackup={onRestoreBackup}
          onResetSystemToDefault={onResetSystemToDefault}
        />
      )}

      {/* 1. USERS TAB */}
      {adminTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">حسابات الموظفين والمشرفين المسجلة</h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={downloadUsersExcelTemplate}
                className="px-3.5 py-1.5 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 rounded-xl text-xs font-bold transition border border-sky-200 dark:border-sky-800 flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="تحميل شيت Excel نموذج جاهز لملء بيانات الموظفين"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل شيت نموذج</span>
              </button>
              <button
                type="button"
                onClick={() => setShowUsersImportModal(true)}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow flex items-center gap-1.5 cursor-pointer"
                title="رفع شيت Excel أو CSV لإنشاء حسابات الموظفين دفعة واحدة"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>رفع شيت اليوزرات</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedLoginHistoryUserId('ALL');
                  setAdminTab('login_history');
 }}
                className="px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold transition border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="الانتقال إلى تبويب سجل حضور ودخول فريق العمل"
              >
                <Clock className="w-3.5 h-3.5 text-emerald-500" />
                <span>سجل الدخول والرقابة</span>
              </button>
              <button
                onClick={() => setShowAddUserModal(true)}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إنشاء حساب موظف جديد</span>
              </button>
            </div>
          </div>

          <PasswordResetRequestsPanel
            onPasswordUpdated={(userId, hashedPassword) => {
              onUpdateUserPassword?.(userId, hashedPassword);
            }}
            showToast={showToast}
          />

          <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm overflow-hidden">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold">
                <tr>
                  <th className="p-3.5">الاسم الكامل</th>
                  <th className="p-3.5">اسم المستخدم</th>
                  <th className="p-3.5">كلمة المرور للدخول</th>
                  <th className="p-3.5">البريد الإلكتروني</th>
                  <th className="p-3.5">القسم</th>
                  <th className="p-3.5">الدور والصلاحيات</th>
                  <th className="p-3.5 text-center">سجل الدخول والرقابة ⏱</th>
                  <th className="p-3.5 text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition">
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          avatar={u.avatar}
                          name={u.name}
                          className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-xs shadow-xs"
                        />
                        <span className="font-bold text-slate-900 dark:text-white">{u.name}</span>
                      </div>
                    </td>
                    <td className="p-3.5 font-mono text-slate-600 dark:text-slate-300">{u.username}</td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-2 py-0.5 rounded text-[11px]">
                          {maskPasswordDisplay(u.password)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPasswordModalUser(u);
                            setEditPasswordInput('');
                            setShowEditPassword(false);
                            setOldPasswordCheckInput('');
                            setShowOldPasswordCheck(false);
                            setOldPasswordCheckResult(null);
 }}
                          className="px-2 py-0.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 rounded-lg text-[10px] font-bold border border-indigo-200 dark:border-indigo-800 transition flex items-center gap-1 cursor-pointer"
                          title="تعديل أو إعادة ضبط كلمة المرور"
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>تعديل</span>
                        </button>
                      </div>
                    </td>
                    <td className="p-3.5 text-slate-500 dark:text-slate-400">{u.email || '—'}</td>
                    <td className="p-3.5 text-slate-700 dark:text-slate-300">{u.department}</td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            u.role === 'Admin'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
                              : u.role === 'Supervisor'
                              ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30'
                              : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30'
 }`}
                        >
                          {u.role}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPermissionModalUser(u);
                            setEditUserPermissions(
                              u.permissions && u.permissions.length > 0
                                ? u.permissions
                                : getDefaultPermissionsForRole(u.role)
                            );
 }}
                          className="px-2 py-0.5 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-full text-[10px] font-bold transition flex items-center gap-1 shadow-2xs"
                          title="عرض وتعديل الصلاحيات المخصصة"
                        >
                          <KeyRound className="w-2.5 h-2.5 text-indigo-500" />
                          <span>
                            {(u.permissions && u.permissions.length > 0
                              ? u.permissions.length
                              : getDefaultPermissionsForRole(u.role).length)}{' '}
                            صلاحية
                          </span>
                        </button>
                      </div>
                    </td>
                    <td className="p-3.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLoginHistoryUserId(u.id);
                          setAdminTab('login_history');
 }}
                        className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-xl text-[11px] font-bold border border-emerald-200 dark:border-emerald-800 transition flex items-center justify-center gap-1.5 mx-auto cursor-pointer shadow-2xs"
                        title="استعراض سجل أوقات الدخول والخروج في التبويب المخصص"
                      >
                        <Clock className="w-3.5 h-3.5 text-emerald-500" />
                        <span>سجل الدخول</span>
                      </button>
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditUser(u)}
                          className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 rounded-xl text-[11px] font-bold border border-indigo-200 dark:border-indigo-800 transition flex items-center gap-1 cursor-pointer shadow-2xs"
                          title="تعديل بيانات الموظف"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        {users.length > 1 && (() => {
                          const isCurrentAccount = currentUser?.id === u.id;
                          const isLastAdmin =
                            u.role === 'Admin' &&
                            users.filter((item) => item.role === 'Admin').length <= 1;
                          const cannotDelete = isCurrentAccount || isLastAdmin;
                          const disabledReason = isCurrentAccount
                            ? 'لا يمكنك حذف حسابك الحالي أثناء تسجيل الدخول'
                            : 'لا يمكن حذف آخر حساب مدير نظام (Admin)';
                          return (
                            <button
                              type="button"
                              disabled={cannotDelete}
                              onClick={() => {
                                if (cannotDelete) return;
                                setConfirmState({
                                  title: `حذف الحساب (${u.name})`,
                                  message: `هل أنت متأكد من حذف الحساب (${u.name} - ${u.username}) نهائياً؟ سيتم منع دخوله مجدداً من جميع الأجهزة.`,
                                  confirmLabel: 'حذف الحساب نهائياً',
                                  onConfirm: () => onDeleteUser(u.id),
                                });
                              }}
                              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition flex items-center gap-1 shadow-2xs ${
                                cannotDelete
                                  ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-60'
                                  : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800/80 cursor-pointer'
                              }`}
                              title={cannotDelete ? disabledReason : 'حذف الحساب نهائياً'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف</span>
                            </button>
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <UsersSheetImportModal
            isOpen={showUsersImportModal}
            onClose={() => setShowUsersImportModal(false)}
            existingUsers={users}
            onImportUsers={(payload) => {
              if (onBulkImportUsers) {
                onBulkImportUsers(payload);
 } else {
                for (const u of payload.toAdd) onAddUser(u);
                if (onUpdateUser) {
                  for (const upd of payload.toUpdate) onUpdateUser(upd.userId, upd.updates);
 }
 }
 }}
          />
        </div>
      )}

      {/* 1.5 EMPLOYEE LOGIN & ATTENDANCE OVERSIGHT TAB */}
      {adminTab === 'login_history' && (
        <EmployeeLoginHistoryTab
          users={users}
          auditLogs={auditLogs}
          onlineUsers={onlineUsers}
          initialSelectedUserId={selectedLoginHistoryUserId}
        />
      )}

      {/* 2. EXTERNAL VENDORS & PARTNERS DIRECTORY TAB */}
      {adminTab === 'vendors' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-700/80 pb-4">
              <div>
                <h4 className="font-black text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Globe className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  <span>دليل الجهات والشركاء الخارجيين (External Partners & Vendors)</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
                  قاعدة بيانات معتمدة للشركات والموردين الخارجيين، مقاولي الصيانة، ومزودي الخدمات السحابية. تمكّنك من تكليف مسؤول خارجي بالتذكرة بضغطة زر والتواصل معه فورياً عبر واتساب وإيميل.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddVendor}
                className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-purple-600/20"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة جهة / شريك خارجي جديد</span>
              </button>
            </div>

            {/* Quick KPI Stats & Search Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60">
                  إجمالي الشركاء: {externalVendors.length}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                  تذاكر قيد المتابعة مع أطراف خارجية: {issues.filter((i) => i.isExternalOwner && i.status !== 'Resolved' && i.status !== 'Closed').length}
                </span>
              </div>

              <div className="relative min-w-[240px]">
                <Search className="w-3.5 h-3.5 absolute right-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={vendorSearch}
                  onChange={(e) => setVendorSearch(e.target.value)}
                  placeholder="بحث باسم الشريك، الشركة، أو الهاتف..."
                  className="w-full pr-9 pl-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            {/* Vendors Table */}
            <div className="border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-2xs">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3">المسؤول / جهة الاتصال</th>
                    <th className="p-3">الشركة أو المؤسسة</th>
                    <th className="p-3">الصفة / الدور</th>
                    <th className="p-3">بيانات التواصل المباشر</th>
                    <th className="p-3">ملاحظات التنسيق</th>
                    <th className="p-3 text-center">التذاكر النشطة</th>
                    <th className="p-3 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {externalVendors
                    .filter(
                      (v) =>
                        !vendorSearch.trim() ||
                        v.name.toLowerCase().includes(vendorSearch.toLowerCase()) ||
                        v.company.toLowerCase().includes(vendorSearch.toLowerCase()) ||
                        (v.phone && v.phone.includes(vendorSearch))
                    )
                    .map((vendor) => {
                      const activeTicketsCount = issues.filter(
                        (i) =>
                          i.isExternalOwner &&
                          (i.externalOwnerDetails?.vendorId === vendor.id ||
                            i.owner.includes(vendor.name) ||
                            (i.externalOwnerDetails?.company && i.externalOwnerDetails.company === vendor.company)) &&
                          i.status !== 'Resolved' &&
                          i.status !== 'Closed'
                      ).length;

                      return (
                        <tr
                          key={vendor.id}
                          className="hover:bg-purple-50/30 dark:hover:bg-purple-950/20 transition-colors"
                        >
                          <td className="p-3 font-bold text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center font-black text-xs">
                                {vendor.name.charAt(0)}
                              </div>
                              <span>{vendor.name}</span>
                            </div>
                          </td>
                          <td className="p-3 font-semibold text-slate-700 dark:text-slate-300">
                            {vendor.company}
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              {vendor.role}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              {vendor.phone && (
                                <a
                                  href={`https://wa.me/${vendor.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
 `السلام عليكم أستاذ ${vendor.name}، تواصل مباشر من فريق الدعم الفني والعمليات.`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800/60"
                                  title="فتح محادثة واتساب فورية"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  <span dir="ltr">{vendor.phone}</span>
                                </a>
                              )}
                              {vendor.email && (
                                <a
                                  href={`mailto:${vendor.email}`}
                                  className="text-slate-500 hover:text-indigo-600 transition"
                                  title={`إرسال بريد إلى ${vendor.email}`}
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="p-3 max-w-xs truncate text-slate-500 dark:text-slate-400 text-[11px]" title={vendor.notes}>
                            {vendor.notes || '—'}
                          </td>
                          <td className="p-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                activeTicketsCount > 0
                                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
 }`}
                            >
                              {activeTicketsCount} تذكرة
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditVendor(vendor)}
                                className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition"
                                title="تعديل بيانات الشريك"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmState({
                                    title: 'حذف شريك خارجي',
                                    message: `هل أنت متأكد من حذف الشريك (${vendor.name} - ${vendor.company}) من الدليل؟`,
                                    confirmLabel: 'حذف الشريك',
                                    onConfirm: () => onDeleteExternalVendor?.(vendor.id),
 });
 }}
                                className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
                                title="حذف من الدليل"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
 })}
                  {externalVendors.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-400">
                        لا توجد جهات خارجية مسجلة حتى الآن. انقر على "+ إضافة جهة / شريك خارجي جديد" لإضافة أول جهة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add / Edit Vendor Modal */}
          {showVendorModal && (
            <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl animate-fadeIn">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-purple-900 dark:text-purple-300 font-bold">
                    <Globe className="w-5 h-5 text-purple-600" />
                    <span>{editingVendor ? 'تعديل بيانات الشريك / المورد' : 'إضافة جهة أو شريك خارجي جديد'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowVendorModal(false)}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveVendorForm} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        اسم المسؤول / جهة الاتصال <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={vName}
                        onChange={(e) => setVName(e.target.value)}
                        placeholder="مثال: م/ أحمد مصطفى أو خدمة العملاء"
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        الجهة أو الشركة الخارجية
                      </label>
                      <input
                        type="text"
                        value={vCompany}
                        onChange={(e) => setVCompany(e.target.value)}
                        placeholder="مثال: فودافون / AWS / بنك الراجحي"
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        صفة الطرف الخارجي
                      </label>
                      <select
                        value={vRole}
                        onChange={(e) => setVRole(e.target.value)}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="مورد معتمد (Vendor)">مورد معتمد (Vendor)</option>
                        <option value="مزود خدمة سحابية / تقنية">مزود خدمة سحابية / تقنية (Service Provider)</option>
                        <option value="مقاول صيانة / دعم خارجي">مقاول صيانة / دعم خارجي (Contractor)</option>
                        <option value="شريك تقني متكامل">شريك تقني متكامل (Tech Partner)</option>
                        <option value="ممثل طرف العميل">ممثل طرف العميل (Client Representative)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        هاتف / واتساب للتواصل
                      </label>
                      <input
                        type="text"
                        value={vPhone}
                        onChange={(e) => setVPhone(e.target.value)}
                        placeholder="+966 5x xxx xxxx أو +20 10 xxx xxxx"
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono focus:ring-2 focus:ring-purple-500"
                        dir="ltr"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      البريد الإلكتروني الرسمي
                    </label>
                    <input
                      type="email"
                      value={vEmail}
                      onChange={(e) => setVEmail(e.target.value)}
                      placeholder="support@vendor-company.com"
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono focus:ring-2 focus:ring-purple-500"
                      dir="ltr"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      ملاحظات التنسيق ومواعيد العمل
                    </label>
                    <textarea
                      rows={2}
                      value={vNotes}
                      onChange={(e) => setVNotes(e.target.value)}
                      placeholder="مثال: الدعم متوفر 24/7 للخطوط الساخنة، يرجى تزويدهم برقم الحساب التعاقدي..."
                      className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowVendorModal(false)}
                      className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold hover:bg-slate-200 transition"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition shadow-md shadow-purple-600/20"
                    >
                      {editingVendor ? 'حفظ التعديلات' : 'حفظ الشريك في الدليل'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. TAGS TAB */}
      {adminTab === 'tags' && (
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <TagIcon className="w-4 h-4 text-amber-500" />
            <span>إدارة وتخصيص الوسوم (Tags)</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            تُستخدم الوسوم لتمييز التذاكر (مثل VIP Client, Cloud Server, Software Bug) وتسهيل الفلترة السريعة.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              placeholder="اسم الوسم الجديد (مثال: Payment Gateway, VIP Client...)"
              className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              onClick={() => {
                if (!newTagInput.trim()) return;
                onAddTag(newTagInput.trim());
                setNewTagInput('');
 }}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow"
            >
              إضافة الوسم
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
            {tags.map((t) => (
              <div
                key={t}
                className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold shadow-2xs"
              >
                <span className="text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <TagIcon className="w-3.5 h-3.5" />
                  <span>{t}</span>
                </span>
                <button
                  onClick={() => onDeleteTag(t)}
                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 transition"
                  title="حذف الوسم"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. AUDIO & ALERT STYLE TAB */}
      {adminTab === 'audio' && (
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-5">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-rose-500" />
            <span>التحكم في صوت وشكل التنبيهات والبلاغات الحرجة (SLA Alarm)</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            يمكنك تخصيص نغمة التحذير ومظهر الشريط العلوي الذي يظهر لفرق الدعم عند وجود تذاكر متأخرة.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
              <h5 className="font-bold text-xs text-slate-900 dark:text-white">إعدادات ملف الصوت:</h5>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">رابط ملف الصوت (Audio URL):</label>
                <input
                  type="text"
                  value={soundUrlInput}
                  onChange={(e) => setSoundUrlInput(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={handleTestSound}
                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>تجربة الصوت الآن</span>
                </button>
                <button
                  onClick={() =>
                    onUpdateSoundSettings({
                      ...soundSettings,
                      muted: !soundSettings.muted,
 })
 }
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                    soundSettings.muted
                      ? 'bg-rose-600 text-white'
                      : 'bg-emerald-600 text-white'
 }`}
                >
                  {soundSettings.muted ? 'الصوت حالياً: مكتوم' : 'الصوت حالياً: مفعّل'}
                </button>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
              <h5 className="font-bold text-xs text-slate-900 dark:text-white">طابع بطاقة تنبيه SLA العلوية:</h5>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'pulse-red', label: 'وردي حديث (Rose Glow)', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700' },
                  { id: 'dark-rose', label: 'بنفسجي زجاجي (Berry Glass)', cls: 'bg-purple-950/20 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800' },
                  { id: 'amber-warning', label: 'ذهبي تحذيري (Warm Amber)', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700' },
                ].map((st) => (
                  <button
                    key={st.id}
                    onClick={() =>
                      onUpdateSoundSettings({
                        ...soundSettings,
                        alarmStyle: st.id as any,
 })
 }
                    className={`p-2.5 rounded-xl text-xs font-bold transition ${st.cls} ${
                      soundSettings.alarmStyle === st.id ? 'ring-2 ring-indigo-500 scale-102 shadow-xs' : 'opacity-80 hover:opacity-100'
 }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <button
                onClick={handleSaveSound}
                className="w-full mt-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition shadow"
              >
                حفظ إعدادات الصوت والشكل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SLA PAGE QUICK ACCESS */}
      {adminTab === 'sla_page' && (
        <div className="bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 text-white p-6 sm:p-8 rounded-2xl shadow-xl border border-indigo-500/30 space-y-5 animate-fadeIn">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-400">
                <Clock className="w-8 h-8" />
              </div>
              <div>
                <h3 className="font-black text-xl text-white">
                  منظومة اتفاقيات مستوى الخدمة (SLA Management Center)
                </h3>
                <p className="text-xs text-indigo-200 mt-0.5">
                  صفحة مستقلة وكاملة مخصصة لـ SLA بجميع خياراتها
                </p>
              </div>
            </div>

            {onNavigateToSla && (
              <button
                type="button"
                onClick={onNavigateToSla}
                className="px-5 py-2.5 bg-indigo-500 hover:bg-indigo-400 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-lg shadow-indigo-500/30 cursor-pointer"
              >
                <span>فتح صفحة الـ SLA بكامل خياراتها</span>
                <ArrowLeft className="w-4 h-4 rtl:rotate-0" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
              <div className="flex items-center gap-2 text-indigo-300 font-bold text-xs">
                <Layers className="w-4 h-4 text-indigo-400" />
                <span>مصفوفة مهل الأقسام</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                تحديد مهل الحل القصوى لكل قسم مصنفاً حسب الأولويات (حرجة، مرتفعة، متوسطة، منخفضة) مع باقات جاهزة.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
              <div className="flex items-center gap-2 text-purple-300 font-bold text-xs">
                <Globe className="w-4 h-4 text-purple-400" />
                <span>تجميد العداد مع الأطراف الخارجية</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                إيقاف احتساب الوقت تلقائياً عند إسناد التذكرة لمورد أو مقاول خارجي لضمان دقة وعدالة التقييم.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs">
                <Calendar className="w-4 h-4 text-emerald-400" />
                <span>ساعات الدوام والإنذار المبكر</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                احتساب ساعات العمل الرسمية فقط، نغمات تنبيه صوتية، وتصعيد تلقائي للأولويات عند اقتراب المهلة.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ATTACHMENT CENTER TAB */}
      {adminTab === 'attachments' && (
        <AttachmentCenterTab
          issues={issues}
        />
      )}

      {/* 4. CATEGORIES & SLA RULES */}
      {adminTab === 'categories' && (
        <CategoriesManagementView
          categories={categories}
          users={users}
          issues={issues}
          onAddCategory={onAddCategory}
          onUpdateCategory={onUpdateCategory}
          onDeleteCategory={onDeleteCategory}
          onBulkDeleteCategories={onBulkDeleteCategories}
          onToggleCategoryActive={onToggleCategoryActive}
          onBulkToggleActive={onBulkToggleCategoryActive}
          onUpdateSlaRules={onUpdateSlaRules}
          onAddUser={onAddUser}
          onNavigateToUsersTab={() => setAdminTab('users')}
        />
      )}

      {/* 5. CANNED RESPONSES */}
      {adminTab === 'canned' && (
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-yellow-500" />
            <span>الردود والأنماط الجاهزة (Canned Responses)</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            تساعد موظفي الدعم على الرد بضغطة زر واحدة أثناء التعليق أو إغلاق التذاكر لحفظ الوقت.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={newCannedInput}
              onChange={(e) => setNewCannedInput(e.target.value)}
              placeholder="اكتب نص الرد السريع الجديد..."
              className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              onClick={() => {
                if (!newCannedInput.trim()) return;
                onAddCannedResponse(newCannedInput.trim());
                setNewCannedInput('');
 }}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow"
            >
              إضافة الرد
            </button>
          </div>

          <div className="space-y-2 pt-2">
            {cannedResponses.map((res, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-medium shadow-2xs"
              >
                <span className="text-slate-700 dark:text-slate-200">{res}</span>
                <button
                  onClick={() => onDeleteCannedResponse(i)}
                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 transition"
                  title="حذف الرد"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. REPORTS TAB: PERIODIC SCHEDULES & MTTR/CSAT ANALYTICS */}
      {adminTab === 'reports' && (
        <div className="space-y-6">
          <ScheduledReportsView
            issues={issues}
            categories={categories}
            generalSettings={generalSettings}
            onExportCSV={() => exportTicketsToCSV(issues)}
            onRequestRelogin={onLogout}
          />

          {/* Quick Instant Export Tools Box */}
          <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs space-y-4">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
              <span>أدوات التصدير الفوري وسحب الملفات المباشر</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              يمكنك سحب تقارير تفصيلية جاهزة للفتح مباشرة في Microsoft Excel مع ترميز UTF-8 سليم للغة العربية.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-3 shadow-2xs">
                <div>
                  <h5 className="font-bold text-xs text-indigo-600 dark:text-indigo-400">التقرير الشامل لكافة التذاكر</h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    سجل كامل بجميع الحالات، أوقات العمل الفعلية، مواعيد الـ SLA، وتقييمات العملاء.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => exportTicketsToCSV(issues)}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>سحب التقرير الكامل (CSV)</span>
                </button>
              </div>

              <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-3 shadow-2xs">
                <div>
                  <h5 className="font-bold text-xs text-rose-600 dark:text-rose-400">تقرير المتأخرات فقط (SLA Breached)</h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    تصفية وتصدير فوري للتذاكر التي تجاوزت وقت المعالجة المسموح به لتقييم الالتزام.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const breached = issues.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed');
                    exportTicketsToCSV(breached, `SLA_Breached_Report_${new Date().toISOString().slice(0, 10)}.csv`);
 }}
                  className="w-full py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>سحب تقرير المتأخرات</span>
                </button>
              </div>

              <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-3 shadow-2xs">
                <div>
                  <h5 className="font-bold text-xs text-amber-600 dark:text-amber-400">نسخة احتياطية برمجية (JSON)</h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    نسخة رقمية كاملة تحتوي على السجلات والتايم لاين والتعليقات لاستعادتها أو نقلها لأي نظام آخر.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => exportTicketsToJSON(issues)}
                  className="w-full py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-amber-600 dark:text-amber-300 rounded-xl text-xs font-bold transition shadow-xs flex items-center justify-center gap-2 border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير نسخة JSON</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. MULTI-REGION REAL-TIME & CLOUD SYNC */}
      {adminTab === 'supabase' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Main Real-Time Branch Sync Card (منقولة من الترويسة للإعدادات) */}
          <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm p-6 space-y-5">
            {/* Header & Status Indicator */}
            <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-200 dark:border-slate-700/80 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.35)]">
                  <Radio className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-black text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <span>المزامنة اللحظية بين الفروع</span>
                  </h4>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span
                      className={`text-xs font-bold flex items-center gap-1.5 ${
                        supabaseConfig.connected
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full inline-block ${
                          supabaseConfig.connected ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      {supabaseConfig.connected
                        ? 'السحابة متصلة • الحفظ التلقائي الفوري نشط بين جميع الأجهزة'
                        : 'وضع العمل المحلي نشط • ستُعاد المزامنة تلقائياً عند توفر الاتصال'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      <Clock className="w-3 h-3 text-emerald-500" />
                      <span>آخر مزامنة:</span>
                      <span className="font-mono">{supabaseConfig.lastSync || 'لم تتم بعد'}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Instant Sync Action */}
              <button
                type="button"
                onClick={() => {
                  if (onRefreshRealtime) onRefreshRealtime();
                  onSyncSupabaseNow();
 }}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold flex items-center gap-2 transition shadow-md shadow-emerald-600/25 text-xs active:scale-95 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>مزامنة فورية للكل</span>
              </button>
            </div>

            {/* Explanation Card */}
            <div className="p-4 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-black text-xs">
                <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>تزامن مباشر متعدد المناطق (Multi-Region)</span>
              </div>
              <p className="text-xs text-emerald-900 dark:text-emerald-200/90 leading-relaxed font-medium">
                أي تذكرة تنشأ أو تعدل أو تُعلّق عليها تظهر فوراً لدى جميع أفراد الفريق في مختلف المدن والمناطق دون الحاجة لتحديث الصفحة!
              </p>
            </div>

            {/* Unified Stacked System Health Monitor */}
            <SystemHealthStack
              realtimeStatus={realtimeStatus}
              latencyMs={latencyMs}
              totalConnections={totalConnections}
              supabaseConnected={supabaseConfig.connected}
              cloudAutoSyncState={cloudAutoSyncState}
              onSyncSupabaseNow={() => onSyncSupabaseNow()}
            />

            {/* Online Team Members Roster Across Branches */}
            <div className="space-y-3">
              <div className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-indigo-500" />
                  <span>المتصلون الآن من الفريق ({uniqueOnlineUsers.length})</span>
                </span>
                <span className="text-xs text-slate-400 font-normal">متصلون عبر الفروع والمناطق</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {onlineUsers.length > 0 ? (
                  onlineUsers.map((u, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="relative">
                          <UserAvatar
                            avatar={users.find((x) => x.name === u.name || x.id === (u as any).id)?.avatar}
                            name={u.name}
                            className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-sm"
                          />
                          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900"></span>
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white text-xs">
                            {u.name} {currentUser && u.name === currentUser.name && <span className="text-[10px] text-indigo-500 font-bold">(أنت)</span>}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {u.department || u.role} {u.location ? `• ${u.location}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800/40">
                        نشط الآن
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 text-center text-xs col-span-full">
                    أنت متصل بالمنظومة السحابية حالياً
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Secondary: External Supabase Configuration via Publishable API Key */}
          <div className="bg-white dark:bg-slate-800/90 p-6 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-5 max-w-3xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-700/60 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
                  <Cloud className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-black text-base text-slate-900 dark:text-white">
                      الربط بواسطة Publishable API Key
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                      أحدث معيار موصى به من Supabase
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    الربط المباشر مع Supabase عبر مفتاح الـ API القابل للنشر (Publishable Key) كبديل متطور لمفتاح Anon Key القديم
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowGuide(!showGuide)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{showGuide ? 'إخفاء الشرح' : 'طريقة الحصول على المفتاح'}</span>
                </button>
              </div>
            </div>

            {/* Quick Guide on where to find Publishable API Key in Supabase */}
            {showGuide && (
              <div className="p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 text-xs space-y-2 text-indigo-950 dark:text-indigo-200">
                <div className="font-bold flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300">
                  <ExternalLink className="w-4 h-4" />
                  <span>خطوات استخراج Publishable API Key من لوحة تحكم Supabase:</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 leading-relaxed pr-1 font-medium text-slate-700 dark:text-slate-300">
                  <li>
                    سجل دخول إلى <strong className="text-indigo-600 dark:text-indigo-400">Supabase Dashboard</strong> وافتح مشروعك.
                  </li>
                  <li>
                    من القائمة الجانبية اليسرى، اضغط على <strong>Project Settings</strong> (أيقونة الترس).
                  </li>
                  <li>
                    اختر قسم <strong>API Keys</strong> أو <strong>API</strong>.
                  </li>
                  <li>
                    ستجد <strong>Project URL</strong> انسخه إلى الحقل الأول أدناه.
                  </li>
                  <li>
                    في خانة المفاتيح ستجد <strong>Publishable API Key</strong> (غالباً يبدأ بـ <code className="bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono text-[11px] text-emerald-600 font-bold">sbp_...</code>) أو مفتاح <strong>Anon Key</strong> القديم (يبدأ بـ <code className="bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono text-[11px] text-sky-600 font-bold">eyJ...</code>) — وكلاهما مدعوم ومقبول تماماً!
                  </li>
                </ol>
              </div>
            )}

            <div className="space-y-4 text-xs">
              {/* Project URL */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  رابط المشروع (Project URL)
                </label>
                <input
                  type="text"
                  value={sbUrl}
                  onChange={(e) => {
                    setSbUrl(e.target.value);
                    setSbTestResult(null);
 }}
                  placeholder="https://your-project-id.supabase.co"
                  className="w-full bg-slate-50 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
                  dir="ltr"
                />
              </div>

              {/* Publishable API Key Input with Eye Toggle & Key Indicator */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    Publishable API Key (مفتاح الـ API القابل للنشر)
                  </label>
                  {sbKey.trim().length > 0 && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                      sbKey.trim().startsWith('sb_publishable_') || sbKey.trim().startsWith('sbp_')
                        ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-800'
                        : sbKey.trim().startsWith('eyJ')
                        ? 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/70 border-sky-300 dark:border-sky-800'
                        : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-800'
 }`}>
                      <Key className="w-3 h-3" />
                      {sbKey.trim().startsWith('sb_publishable_') || sbKey.trim().startsWith('sbp_') 
                        ? 'Publishable API Key موثق' 
                        : sbKey.trim().startsWith('eyJ') 
                        ? 'مفتاح عام صالح (JWT / Anon Key)' 
                        : 'مفتاح اتصال سحابي'}
                    </span>
                  )}
                </div>

                <div className="relative">
                  <input
                    type={showSbKey ? 'text' : 'password'}
                    value={sbKey}
                    onChange={(e) => {
                      setSbKey(e.target.value);
                      setSbTestResult(null);
 }}
                    placeholder="sbp_xxxxxxxxxxxxxxxxx أو eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                    className="w-full bg-slate-50 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 pl-10 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSbKey(!showSbKey)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition p-1 cursor-pointer"
                    title={showSbKey ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                  >
                    {showSbKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <span>المفتاح الآمن للواجهة الأمامية في Supabase. يمكنك لصق مفتاح Publishable الجديد أو مفتاح Anon القديم مباشرةً.</span>
                </p>
              </div>

              {/* Live Test Result Banner */}
              {sbTestResult && (
                <div className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 transition animate-in fade-in duration-200 ${
                  sbTestResult.success
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
 }`}>
                  {sbTestResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="font-medium leading-relaxed">
                    {sbTestResult.message}
                  </div>
                </div>
              )}

              {/* Comprehensive Cloud Entities Status Cards */}
              <div className="bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-indigo-500" />
                    <span>البيانات المشمولة في المزامنة السحابية الكاملة:</span>
                  </span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-300 dark:border-emerald-800">
                    مزامنة ثنائية (رفع واسترجاع)
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-center">
                  <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">التذاكر والبلاغات</span>
                    <strong className="text-sm text-indigo-600 dark:text-indigo-400 block font-mono mt-0.5">{issues.length} تذكرة</strong>
                    <span className="text-[9px] text-slate-400">جدول issues</span>
                  </div>

                  <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">المستخدمين والصلاحيات</span>
                    <strong className="text-sm text-emerald-600 dark:text-emerald-400 block font-mono mt-0.5">{users.length} مستخدم</strong>
                    <span className="text-[9px] text-slate-400">جدول app_users</span>
                  </div>

                  <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">اعتماد التغيير (CAB)</span>
                    <strong className="text-sm text-cyan-600 dark:text-cyan-400 block font-mono mt-0.5">{cabActivities.length} نشاط</strong>
                    <span className="text-[9px] text-slate-400">جدول cab_activities</span>
                  </div>

                  <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">مركز إدارة الأزمات</span>
                    <strong className="text-sm text-rose-600 dark:text-rose-400 block font-mono mt-0.5">{crisisIncidents.length} أزمة</strong>
                    <span className="text-[9px] text-slate-400">جدول crisis_incidents</span>
                  </div>

                  <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الأقسام وقواعد SLA</span>
                    <strong className="text-sm text-amber-600 dark:text-amber-400 block font-mono mt-0.5">{categories.length} قسم</strong>
                    <span className="text-[9px] text-slate-400">متجر السحابة</span>
                  </div>

                  <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الوسوم والردود والإعدادات</span>
                    <strong className="text-sm text-purple-600 dark:text-purple-400 block font-mono mt-0.5">{tags.length} وسم</strong>
                    <span className="text-[9px] text-slate-400">متجر السحابة</span>
                  </div>
                </div>
              </div>

              {/* Direct Cloud Import & Explorer Highlight Banner */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-50 via-indigo-50 to-blue-50 dark:from-slate-900 dark:via-indigo-950/60 dark:to-slate-900 border border-sky-300 dark:border-sky-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-sky-600 to-blue-600 text-white flex items-center justify-center shadow-md shadow-sky-600/30 shrink-0">
                    <Cloud className="w-6 h-6" />
                  </div>
                  <div>
                    <h5 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <span>استعراض واسترجاع كافة بيانات السحابة (Cloud Data Explorer)</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                        مباشر
                      </span>
                    </h5>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-medium leading-relaxed">
                      اضغط هنا لفتح نافذة فحص واسترجاع كل ما هو مسجل في السحابة (التذاكر، المستخدمين، أنشطة CAB، مركز الأزمات، الإعدادات) وتطبيقها فوراً لجهازك.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsCloudImportModalOpen(true)}
                  className="px-5 py-2.5 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white rounded-xl text-xs font-black transition flex items-center gap-2 shadow-lg shadow-sky-600/30 cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>استيراد واسترجاع الكل من السحابة ⬇</span>
                </button>
              </div>

              {/* In-App Supabase Security & RLS Management Panel */}
              <SupabaseSecurityPanel
                supabaseUrl={sbUrl || supabaseConfig.url}
                supabaseKey={sbKey || supabaseConfig.key}
                lastSyncLabel={supabaseConfig.lastSync}
                autoSyncEnabledProp={supabaseConfig.autoSyncEnabled}
              />

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!sbUrl.trim() || !sbKey.trim()) {
                      setSbTestResult({
                        success: false,
                        message: 'يرجى إدخال كل من Project URL و Publishable API Key أولاً لإجراء الفحص.'
 });
                      return;
 }
                    setIsTestingSb(true);
                    setSbTestResult(null);
                    try {
                      if (onTestSupabaseConnection) {
                        const res = await onTestSupabaseConnection(sbUrl, sbKey);
                        setSbTestResult(res);
 } else {
                        // Fallback check
                        const cleanUrl = sbUrl.trim().replace(/\/+$/, '');
                        const res = await fetch(`${cleanUrl}/rest/v1/`, {
                          headers: {
                            apikey: sbKey.trim(),
                            Authorization: `Bearer ${sbKey.trim()}`
 }
 });
                        if (res.ok || res.status === 404 || res.status === 200) {
                          setSbTestResult({
                            success: true,
                            message: 'تم التحقق من Publishable API Key بنجاح! الاتصال يعمل بصورة ممتازة'
 });
 } else {
                          setSbTestResult({
                            success: false,
                            message: `فشل التحقق: رمز الاستجابة ${res.status}`
 });
 }
 }
 } catch (err: any) {
                      setSbTestResult({
                        success: false,
                        message: `تعذر الاتصال بـ Supabase: ${err?.message || 'تأكد من صحة الرابط ومفتاح الـ API'}`
 });
 } finally {
                      setIsTestingSb(false);
 }
 }}
                  disabled={isTestingSb}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-xl font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer text-xs"
                >
                  {isTestingSb ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>جارِ فحص الاتصال...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5" />
                      <span>فحص واختبار الاتصال بالمفتاح</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSaveSupabaseConfig(sbUrl, sbKey)}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer text-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>حفظ بيانات الاتصال</span>
                </button>

                <button
                  type="button"
                  disabled={isTestingSb}
                  onClick={async () => {
                    setIsTestingSb(true);
                    try {
                      await Promise.resolve(onSyncSupabaseNow());
                    } finally {
                      setIsTestingSb(false);
                    }
                  }}
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white rounded-xl font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer text-xs"
                  title="رفع وحفظ جميع التذاكر والمستخدمين والإعدادات في السحابة"
                >
                  {isTestingSb ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>جارِ الرفع والمزامنة...</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>رفع ومزامنة الكل سحابياً ⬆</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsCloudImportModalOpen(true)}
                  className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer text-xs"
                  title="استيراد وسحب واستعراض جميع التذاكر والمستخدمين والإعدادات من السحابة"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>استيراد واسترجاع الكل من السحابة ⬇</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSqlHelper(!showSqlHelper)}
                  className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-semibold transition flex items-center gap-1.5 cursor-pointer text-xs ml-auto"
                >
                  <Database className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{showSqlHelper ? 'إخفاء كود الجداول' : 'مخطط SQL الشامل للجداول'}</span>
                </button>
              </div>

              {/* Collapsible SQL Schema Helper */}
              {showSqlHelper && (
                <div className="mt-3 p-4 rounded-2xl bg-slate-900 text-slate-100 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-xs text-slate-300 flex items-center gap-1.5">
                      <Database className="w-4 h-4 text-emerald-400" />
                      <span>كود SQL الشامل والمحدث (Schema v10.0 — شامل مركز الأزمات و closed_by وكل التحديثات):</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(supabaseSchemaSql);
                        setCopiedSql(true);
                        setTimeout(() => setCopiedSql(false), 2500);
 }}
                      className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      {copiedSql ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">تم النسخ بنجاح!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ الكود الكامل</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 rounded-xl bg-slate-950 font-mono text-[11px] text-emerald-300 overflow-x-auto max-h-72 leading-relaxed border border-slate-800" dir="ltr">
                    {supabaseSchemaSql}
                  </pre>
                  <p className="text-[11px] text-slate-400 font-normal">
                    انسخ هذا الكود والصقه في <strong>SQL Editor</strong> داخل مشروعك على Supabase ثم اضغط <strong>Run</strong> لإنشاء الجداول وحفظ كل شيء (التذاكر، المستخدمين، الأقسام، والإعدادات).
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Cloud Sync Error & Status Log */}
          <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4 max-w-3xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700/60 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-500" />
                <h5 className="font-black text-sm text-slate-900 dark:text-white">
                  سجل حالة وأخطاء المزامنة السحابية ({cloudSyncLogs.length})
                </h5>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setIsTestingSb(true);
                    try {
                      await Promise.resolve(onSyncSupabaseNow());
                    } finally {
                      setIsTestingSb(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isTestingSb ? 'animate-spin' : ''}`} />
                  <span>إعادة المحاولة الآن</span>
                </button>
                {cloudSyncLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => clearCloudSyncLogs()}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition cursor-pointer"
                  >
                    مسح السجل
                  </button>
                )}
              </div>
            </div>

            {cloudSyncLogs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                لا توجد أحداث مزامنة مسجلة بعد. سيظهر هنا كل نجاح أو خطأ مع السبب الدقيق.
              </p>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {cloudSyncLogs.map((log) => (
                  <div
                    key={log.id}
                    className={`p-3 rounded-xl border text-xs flex flex-wrap items-start justify-between gap-2 ${
                      log.status === 'ok'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                        : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            log.status === 'ok'
                              ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {log.status === 'ok' ? 'نجاح' : 'خطأ'}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">{log.action}</span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{log.target}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 break-words">{log.message}</p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{log.timestamp}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TABLE EDITOR TAB */}
      {adminTab === 'table_editor' && (
        <TableEditorTab
          supabaseConfig={{ url: sbUrl, key: sbKey }}
          onSyncNow={onSyncSupabaseNow}
        />
      )}

      {/* 8. CSAT RATINGS */}
      {adminTab === 'csat' && (
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-500" />
            <span>سجل تقييمات رضا العملاء (CSAT Feedback)</span>
          </h4>

          <div className="space-y-2">
            {issues
              .filter((i) => i.status === 'Resolved' || i.status === 'Closed')
              .map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs shadow-2xs"
                >
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block">
                      {item.id} • {item.client}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      المسؤول: {item.owner} • سبب الحل: {item.resolutionReason || 'تم الحل بكفاءة'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-amber-500 dark:text-amber-400 font-black">
                    {'★★★★★'.split('').map((s, idx) => (
                      <span key={idx} className={idx < (item.csat || 5) ? 'text-amber-500 dark:text-amber-400' : 'text-slate-300 dark:text-slate-600'}>
                        {s}
                      </span>
                    ))}
                    <span className="mr-1 text-slate-900 dark:text-white">({item.csat || 5}/5)</span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 9. AUDIT LOGS */}
      {adminTab === 'audit' && (
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>سجل العمليات والتدقيق الأمني (Audit Trail)</span>
            </h4>
            <button
              onClick={onClearAuditLogs}
              className="text-rose-600 dark:text-rose-400 hover:underline text-xs font-bold"
            >
              مسح السجل
            </button>
          </div>

          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 font-bold text-slate-600 dark:text-slate-400">
                <tr>
                  <th className="p-2.5">الوقت</th>
                  <th className="p-2.5">المستخدم</th>
                  <th className="p-2.5">نوع العملية</th>
                  <th className="p-2.5">تفاصيل الإجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                    <td className="p-2.5 font-mono text-slate-500 dark:text-slate-400">{log.time}</td>
                    <td className="p-2.5 font-bold text-slate-900 dark:text-white">{log.user}</td>
                    <td className="p-2.5 text-indigo-600 dark:text-indigo-400 font-semibold">{log.action}</td>
                    <td className="p-2.5 text-slate-700 dark:text-slate-300">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

          </div>
        </div>
      </div>

      {/* Add User Modal */}
      {showAddUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 w-full max-w-2xl rounded-2xl shadow-xl p-5 sm:p-6 space-y-4 text-xs text-slate-900 dark:text-white my-auto max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">إضافة موظف جديد وتحديد الصلاحيات</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">سجل بيانات الموظف وحدد الصلاحيات التشغيلية عبر المربعات أدناه</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddUserModal(false)}
                className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 overflow-y-auto pr-1 flex-grow">
              {/* Employee Avatar Picker */}
              <div className="flex flex-wrap items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70">
                <UserAvatar
                  avatar={newUserAvatar}
                  name={newUserName || 'م'}
                  className="w-12 h-12 rounded-2xl bg-indigo-600 text-white font-black text-base flex items-center justify-center shadow-sm"
                />
                <div className="flex-1 min-w-[160px] space-y-1">
                  <p className="font-bold text-slate-800 dark:text-slate-100 text-xs">صورة الموظف (اختياري)</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">تظهر بجانب اسم الموظف في النظام بالكامل</p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer transition">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{isUploadingAvatar ? 'جارٍ الرفع...' : newUserAvatar ? 'تغيير الصورة' : 'رفع صورة'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={isUploadingAvatar}
                      onChange={(e) => handleEmployeeAvatarUpload(e, setNewUserAvatar)}
                    />
                  </label>
                  {newUserAvatar && (
                    <button
                      type="button"
                      onClick={() => setNewUserAvatar('')}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer transition"
                    >
                      إزالة
                    </button>
                  )}
                </div>
              </div>

              {/* Personal Info Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">الاسم الكامل</label>
                  <input
                    type="text"
                    required
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="مثال: خالد محمود"
                    className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">اسم المستخدم للدخول (Username)</label>
                  <input
                    type="text"
                    required
                    value={newUserUsername}
                    onChange={(e) => setNewUserUsername(e.target.value)}
                    placeholder="مثال: khaled"
                    className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">البريد الإلكتروني (اختياري)</label>
                  <input
                    type="email"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="اختياري — مثال: khaled@company.com"
                    className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">القسم أو الفريق الفني</label>
                  <input
                    type="text"
                    value={newUserDept}
                    onChange={(e) => setNewUserDept(e.target.value)}
                    placeholder="الدعم الفني والعمليات"
                    className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Employee Password Field */}
                <div className="sm:col-span-2 bg-indigo-50/70 dark:bg-indigo-950/40 p-3 rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="block text-indigo-900 dark:text-indigo-200 font-bold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>كلمة المرور الخاصة بالموظف (Password للدخول للمنظومة)</span>
                    </label>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">
                      مطلوبة لفتح وتسجيل دخول الموظف للنظام
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type={showNewUserPassword ? 'text' : 'password'}
                      required
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      placeholder="أدخل كلمة مرور الموظف (مثال: pass@1234)"
                      className="w-full bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 rounded-xl px-3 py-2 pl-24 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold text-xs"
                    />
                    <div className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowNewUserPassword(!showNewUserPassword)}
                        className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                        title={showNewUserPassword ? 'إخفاء' : 'إظهار'}
                      >
                        {showNewUserPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const rand = 'Emp@' + Math.floor(1000 + Math.random() * 9000);
                          setNewUserPassword(rand);
                          setShowNewUserPassword(true);
 }}
                        className="px-2 py-0.5 bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 rounded text-[10px] font-bold transition cursor-pointer"
                        title="توليد كلمة سر عشوائية"
                      >
                        توليد
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Role Presets */}
              <div className="space-y-1.5 pt-1">
                <label className="block text-slate-700 dark:text-slate-300 font-bold">
                  الدور الوظيفي الأساسي (Role):
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { role: 'Agent' as const, label: 'موظف دعم (Agent)', desc: 'صلاحيات تشغيلية للتذاكر' },
                    { role: 'Supervisor' as const, label: 'مشرف (Supervisor)', desc: 'متابعة وإشراف وتقارير' },
                    { role: 'Admin' as const, label: 'مدير نظام (Admin)', desc: 'كامل الصلاحيات والإدارة' },
                  ].map((item) => (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => handleRoleChange(item.role)}
                      className={`p-2.5 rounded-xl border text-right transition flex flex-col justify-between ${
                        newUserRole === item.role
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 dark:border-indigo-400 text-indigo-900 dark:text-indigo-200 ring-1 ring-indigo-500'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300'
 }`}
                    >
                      <span className="font-bold text-xs block">{item.label}</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">{item.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Permission Boxes Grid Section */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-slate-900 dark:text-white font-black text-xs flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>تحديد الصلاحيات الممنوحة في شكل مربعات (Permissions Grid):</span>
                    </label>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      تم تحديد ({selectedPermissions.length} من أصل {ALL_PERMISSIONS.length}) صلاحية للموظف
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedPermissions(ALL_PERMISSIONS.map((p) => p.id))}
                      className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg font-bold border border-indigo-200 dark:border-indigo-800 transition text-[11px]"
                    >
                      تحديد الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPermissions([])}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg font-bold border border-slate-200 dark:border-slate-700 transition text-[11px]"
                    >
                      إلغاء الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPermissions(getDefaultPermissionsForRole(newUserRole))}
                      className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-lg font-bold border border-amber-200 dark:border-amber-800 transition text-[11px]"
                    >
                      استعادة الافتراضي
                    </button>
                  </div>
                </div>

                {/* Category Filter Pills Bar */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                  {[
                    { id: 'ALL', label: 'الكل' },
                    { id: 'تذاكر وعمليات', label: 'تذاكر وعمليات' },
                    { id: 'وقت ومتابعة', label: '⏱ وقت ومتابعة' },
                    { id: 'إدارة وتقارير', label: 'إدارة وتقارير' },
                    { id: 'عناصر الصفحة والواجهة', label: 'عناصر الصفحة والواجهة' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActivePermCat(cat.id)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition shrink-0 border cursor-pointer ${
                        activePermCat === cat.id
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
 }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Grid of Permission Squares */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto p-1.5 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-950/50">
                  {ALL_PERMISSIONS.filter(p => activePermCat === 'ALL' || p.category === activePermCat).map((perm) => {
                    const isChecked = selectedPermissions.includes(perm.id);
                    return (
                      <div
                        key={perm.id}
                        onClick={() => {
                          setSelectedPermissions((prev) =>
                            isChecked ? prev.filter((id) => id !== perm.id) : [...prev, perm.id]
                          );
 }}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer select-none flex flex-col justify-between gap-1.5 shadow-2xs ${
                          isChecked
                            ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-500 dark:border-indigo-500/70 text-slate-900 dark:text-white ring-1 ring-indigo-500/30'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600'
 }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-5 h-5 rounded-lg flex items-center justify-center transition border ${
                                isChecked
                                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                  : 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-transparent'
 }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                            <span
                              className={`font-bold text-xs ${
                                isChecked ? 'text-indigo-950 dark:text-indigo-200' : 'text-slate-800 dark:text-slate-200'
 }`}
                            >
                              {perm.name}
                            </span>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                            {perm.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 pr-7 leading-relaxed">
                          {perm.desc}
                        </p>
                      </div>
                    );
 })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition shadow flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>حفظ الحساب والصلاحيات</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Existing User Permissions Modal */}
      {permissionModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 w-full max-w-2xl rounded-2xl shadow-xl p-5 sm:p-6 space-y-4 text-xs text-slate-900 dark:text-white my-auto max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <UserAvatar
                  avatar={permissionModalUser.avatar}
                  name={permissionModalUser.name}
                  className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-600/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold"
                />
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    تعديل صلاحيات الموظف: {permissionModalUser.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    الدور: {permissionModalUser.role} • القسم: {permissionModalUser.department}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPermissionModalUser(null)}
                className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto pr-1 flex-grow">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    مربعات الصلاحيات ({editUserPermissions.length} من {ALL_PERMISSIONS.length})
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    انقر على أي مربع لتفعيل أو سحب الصلاحية فوراً
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditUserPermissions(ALL_PERMISSIONS.map((p) => p.id))}
                    className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-lg font-bold border border-indigo-200 dark:border-indigo-800 text-[11px]"
                  >
                    تحديد الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditUserPermissions([])}
                    className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-lg font-bold border border-slate-200 dark:border-slate-700 text-[11px]"
                  >
                    إلغاء الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditUserPermissions(getDefaultPermissionsForRole(permissionModalUser.role))}
                    className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 rounded-lg font-bold border border-amber-200 dark:border-amber-800 text-[11px]"
                  >
                    الافتراضي للدور
                  </button>
                </div>
              </div>

              {/* Category Filter Pills Bar */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                {[
                  { id: 'ALL', label: 'الكل' },
                  { id: 'تذاكر وعمليات', label: 'تذاكر وعمليات' },
                  { id: 'وقت ومتابعة', label: '⏱ وقت ومتابعة' },
                  { id: 'إدارة وتقارير', label: 'إدارة وتقارير' },
                  { id: 'عناصر الصفحة والواجهة', label: 'عناصر الصفحة والواجهة' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActivePermCat(cat.id)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition shrink-0 border cursor-pointer ${
                      activePermCat === cat.id
                        ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
 }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Grid of Permission Squares */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto p-1.5 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-950/50">
                {ALL_PERMISSIONS.filter(p => activePermCat === 'ALL' || p.category === activePermCat).map((perm) => {
                  const isChecked = editUserPermissions.includes(perm.id);
                  return (
                    <div
                      key={perm.id}
                      onClick={() => {
                        setEditUserPermissions((prev) =>
                          isChecked ? prev.filter((id) => id !== perm.id) : [...prev, perm.id]
                        );
 }}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer select-none flex flex-col justify-between gap-1.5 shadow-2xs ${
                        isChecked
                          ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-500 dark:border-indigo-500/70 text-slate-900 dark:text-white ring-1 ring-indigo-500/30'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600'
 }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-5 h-5 rounded-lg flex items-center justify-center transition border ${
                              isChecked
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-transparent'
 }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </div>
                          <span
                            className={`font-bold text-xs ${
                              isChecked ? 'text-indigo-950 dark:text-indigo-200' : 'text-slate-800 dark:text-slate-200'
 }`}
                          >
                            {perm.name}
                          </span>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                          {perm.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 pr-7 leading-relaxed">
                        {perm.desc}
                      </p>
                    </div>
                  );
 })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPermissionModalUser(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSaveUserPermissions}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition shadow flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>حفظ التعديلات على الصلاحيات</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit User Password Modal */}
      {passwordModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-2xl shadow-xl p-5 sm:p-6 space-y-4 text-xs text-slate-900 dark:text-white animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">تعديل كلمة المرور للموظف</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    الحساب: {passwordModalUser.name} ({passwordModalUser.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModalUser(null)}
                className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUserPassword} className="space-y-4">
              {/* Current / Old Password Status & Verification Box */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>كلمة المرور الحالية (القديمة):</span>
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    {maskPasswordDisplay(passwordModalUser.password)} • مشفرة على الخادم
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  لحماية الحسابات، تُخزَّن كلمات المرور بتشفير أحادي لا يمكن فكّه لعرضها كنص صريح؛ يمكنك التحقق من كلمة المرور القديمة أدناه أو تعيين كلمة جديدة مباشرة:
                </p>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showOldPasswordCheck ? 'text' : 'password'}
                      value={oldPasswordCheckInput}
                      onChange={(e) => {
                        setOldPasswordCheckInput(e.target.value);
                        if (oldPasswordCheckResult) setOldPasswordCheckResult(null);
                      }}
                      placeholder="اختبر كلمة المرور القديمة للتأكد منها (اختياري)"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 pl-8 text-slate-900 dark:text-white font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldPasswordCheck(!showOldPasswordCheck)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      title={showOldPasswordCheck ? 'إخفاء' : 'إظهار'}
                    >
                      {showOldPasswordCheck ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={isCheckingOldPassword || !oldPasswordCheckInput.trim()}
                    onClick={handleVerifyOldPassword}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-bold text-[11px] transition cursor-pointer shrink-0"
                  >
                    {isCheckingOldPassword ? 'جارٍ الفحص...' : 'تحقق'}
                  </button>
                </div>
                {oldPasswordCheckResult === 'valid' && (
                  <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>كلمة المرور القديمة المدخلة صحيحة ومتطابقة مع الحساب.</span>
                  </p>
                )}
                {oldPasswordCheckResult === 'invalid' && (
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>كلمة المرور المدخلة غير مطابقة لكلمة المرور الحالية.</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                  كلمة المرور الجديدة:
                </label>
                <div className="relative">
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    required
                    autoFocus
                    value={editPasswordInput}
                    onChange={(e) => setEditPasswordInput(e.target.value)}
                    placeholder="أدخل كلمة المرور الجديدة"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 pl-24 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs"
                  />
                  <div className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowEditPassword(!showEditPassword)}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                      title={showEditPassword ? 'إخفاء' : 'إظهار'}
                    >
                      {showEditPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const rand = 'Emp@' + Math.floor(1000 + Math.random() * 9000);
                        setEditPasswordInput(rand);
                        setShowEditPassword(true);
 }}
                      className="px-2 py-0.5 bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 rounded text-[10px] font-bold transition cursor-pointer"
                      title="توليد كلمة سر عشوائية"
                    >
                      توليد
                    </button>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                  سيحتاج الموظف لاستخدام هذه الكلمة لفتح المنظومة وتسجيل الدخول.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPasswordModalUser(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition shadow flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>تحديث كلمة المرور</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Full Employee Data Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 w-full max-w-xl rounded-2xl shadow-xl p-5 sm:p-6 space-y-4 text-xs text-slate-900 dark:text-white my-auto max-h-[92vh] flex flex-col animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <UserAvatar
                  avatar={editEmpAvatar.trim() || editingUser.avatar}
                  name={editEmpName.trim() || editingUser.name}
                  className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shadow"
                />
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    تعديل بيانات الموظف: {editingUser.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    تحديث الاسم، اسم المستخدم، البريد، القسم، الدور الوظيفي أو كلمة المرور
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditUser} className="space-y-4 overflow-y-auto pr-1 flex-grow">
              {editEmpError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 font-bold text-[11px] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{editEmpError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">الاسم الكامل</label>
                  <input
                    type="text"
                    required
                    value={editEmpName}
                    onChange={(e) => {
                      setEditEmpName(e.target.value);
                      if (editEmpError) setEditEmpError('');
 }}
                    placeholder="مثال: سارة خالد"
                    className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">اسم المستخدم للدخول (Username)</label>
                  <input
                    type="text"
                    required
                    value={editEmpUsername}
                    onChange={(e) => {
                      setEditEmpUsername(e.target.value);
                      if (editEmpError) setEditEmpError('');
 }}
                    placeholder="مثال: agent2"
                    className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">البريد الإلكتروني (اختياري)</label>
                  <input
                    type="email"
                    value={editEmpEmail}
                    onChange={(e) => {
                      setEditEmpEmail(e.target.value);
                      if (editEmpError) setEditEmpError('');
                    }}
                    placeholder="اختياري — user@company.com"
                    className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">القسم أو الفريق الفني</label>
                  <input
                    type="text"
                    value={editEmpDept}
                    onChange={(e) => setEditEmpDept(e.target.value)}
                    placeholder="الدعم الفني والعمليات"
                    className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">صورة الموظف أو الرمز التعريفي</label>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition">
                      <Camera className="w-3.5 h-3.5" />
                      <span>{isUploadingAvatar ? 'جارٍ الرفع...' : isAvatarImageUrl(editEmpAvatar) ? 'تغيير الصورة' : 'رفع صورة'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={isUploadingAvatar}
                        onChange={(e) => handleEmployeeAvatarUpload(e, setEditEmpAvatar)}
                      />
                    </label>
                    {isAvatarImageUrl(editEmpAvatar) ? (
                      <button
                        type="button"
                        onClick={() => setEditEmpAvatar(editEmpName.trim().charAt(0) || 'م')}
                        className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-[11px] cursor-pointer"
                      >
                        إزالة
                      </button>
                    ) : (
                      <input
                        type="text"
                        maxLength={4}
                        value={editEmpAvatar}
                        onChange={(e) => setEditEmpAvatar(e.target.value)}
                        placeholder="حرف"
                        className="w-16 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-2 text-slate-900 dark:text-white font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-semibold">كلمة المرور الجديدة (اختياري)</label>
                  <div className="relative">
                    <input
                      type={showEditEmpPassword ? 'text' : 'password'}
                      value={editEmpPassword}
                      onChange={(e) => setEditEmpPassword(e.target.value)}
                      placeholder="اتركها فارغة بدون تغيير"
                      className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 pl-24 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs"
                    />
                    <div className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowEditEmpPassword(!showEditEmpPassword)}
                        className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                        title={showEditEmpPassword ? 'إخفاء' : 'إظهار'}
                      >
                        {showEditEmpPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const rand = 'Emp@' + Math.floor(1000 + Math.random() * 9000);
                          setEditEmpPassword(rand);
                          setShowEditEmpPassword(true);
 }}
                        className="px-2 py-0.5 bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 rounded text-[10px] font-bold transition cursor-pointer"
                        title="توليد كلمة سر عشوائية"
                      >
                        توليد
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="block text-slate-700 dark:text-slate-300 font-bold">
                  الدور الوظيفي الأساسي (Role):
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { role: 'Agent' as const, label: 'موظف دعم (Agent)', desc: 'صلاحيات تشغيلية للتذاكر' },
                    { role: 'Supervisor' as const, label: 'مشرف (Supervisor)', desc: 'متابعة وإشراف وتقارير' },
                    { role: 'Admin' as const, label: 'مدير نظام (Admin)', desc: 'كامل الصلاحيات والإدارة' },
                  ].map((item) => (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => setEditEmpRole(item.role)}
                      className={`p-2.5 rounded-xl border text-right transition flex flex-col justify-between cursor-pointer ${
                        editEmpRole === item.role
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 dark:border-indigo-400 text-indigo-900 dark:text-indigo-200 ring-1 ring-indigo-500'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300'
 }`}
                    >
                      <span className="font-bold text-xs block">{item.label}</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">{item.desc}</span>
                    </button>
                  ))}
                </div>

                {editEmpRole !== editingUser.role && (
                  <label className="flex items-center gap-2 pt-1 text-[11px] text-amber-700 dark:text-amber-300 font-semibold cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editEmpSyncPermsOnRoleChange}
                      onChange={(e) => setEditEmpSyncPermsOnRoleChange(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>تحديث الصلاحيات الافتراضية تلقائياً لتناسب الدور الجديد ({editEmpRole})</span>
                  </label>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  {users.length > 1 &&
                    currentUser?.id !== editingUser.id &&
                    !(
                      editingUser.role === 'Admin' &&
                      users.filter((item) => item.role === 'Admin').length <= 1
                    ) && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = editingUser;
                          setEditingUser(null);
                          setConfirmState({
                            title: `حذف الحساب (${target.name})`,
                            message: `هل أنت متأكد من حذف الحساب (${target.name} - ${target.username}) نهائياً؟ سيتم منع دخوله مجدداً من جميع الأجهزة.`,
                            confirmLabel: 'حذف الحساب نهائياً',
                            onConfirm: () => onDeleteUser(target.id),
                          });
                        }}
                        className="px-4 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>حذف الحساب</span>
                      </button>
                    )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition shadow flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>حفظ التعديلات</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cloud Sync & Import Explorer Modal */}
      <CloudSyncImportModal
        isOpen={isCloudImportModalOpen}
        onClose={() => setIsCloudImportModalOpen(false)}
        supabaseConfig={supabaseConfig}
        currentStats={{
          issuesCount: issues.length,
          usersCount: users.length,
          cabCount: cabActivities?.length || 0,
          crisisCount: crisisIncidents?.length || 0,
          categoriesCount: categories.length,
 }}
        onImportComplete={(imported) => {
          if (onImportCloudData) {
            onImportCloudData(imported);
 }
 }}
      />

      {/* Employee Login & Attendance Oversight Modal */}
      {loginHistoryUser && (
        <UserLoginHistoryModal
          user={loginHistoryUser}
          auditLogs={auditLogs}
          onlineUsers={onlineUsers}
          onClose={() => setLoginHistoryUser(null)}
        />
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
