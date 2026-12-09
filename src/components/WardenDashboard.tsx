import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileBarChart2,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } from '../data/officialHostels';
import {
  fetchApprovedResidents,
  fetchAuditLogs,
  fetchAuthorizedComplaints,
  fetchAuthorizedStaff,
  fetchAuthorizedStudents,
  fetchWardenAllowlist,
  formatFirestoreTimestamp,
  toDateMs,
} from '../lib/firestoreService';
import type {
  ApprovedResident,
  AuditLogRecord,
  ComplaintRecord,
  HostelRecord,
  StaffRecord,
  UserProfile,
  WardenAllowlistEntry,
} from '../types/hostelcare';
import type { AppView } from './InstitutionalHeader';
import { CollegeLogo } from './CollegeLogo';
import { PriorityLabel, StatusLabel } from './StatusIndicator';
import { WardenComplaintModal } from './WardenComplaintModal';
import {
  HostelManagementPanel,
  ReportsPanel,
  SettingsAndGovernancePanel,
  StaffManagementPanel,
  StudentManagementPanel,
} from './WardenManagementTabs';

type WardenSection =
  | 'dashboard'
  | 'all'
  | 'new'
  | 'pending'
  | 'in_progress'
  | 'resolved'
  | 'students'
  | 'staff'
  | 'hostels'
  | 'notifications'
  | 'reports'
  | 'settings';

export function WardenDashboard({
  hostels,
  onNavigate,
  onHostelsChanged,
}: {
  hostels: HostelRecord[];
  onNavigate: (view: AppView) => void;
  onHostelsChanged: () => Promise<void>;
}) {
  const {
    profile,
    notifications,
    unreadCount,
    markNotificationAsRead,
    logout,
  } = useAuth();

  const [section, setSection] = useState<WardenSection>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [approvedResidents, setApprovedResidents] = useState<ApprovedResident[]>([]);
  const [wardenAllowlist, setWardenAllowlist] = useState<WardenAllowlistEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [externalStatus, setExternalStatus] = useState({
    emailConfigured: false,
    smsConfigured: false,
  });

  const [loading, setLoading] = useState(true);
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintRecord | null>(null);

  // Complaint filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterHostel, setFilterHostel] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'priority'>('newest');

  const isWarden =
    profile && (profile.role === 'warden' || profile.role === 'chief_warden');
  const isChief = profile?.role === 'chief_warden';
  const assignedHostels = useMemo(
    () => (isChief ? ['visvesvaraya', 'netaji', 'malaprabha', 'pg-boys'] : profile?.assignedHostelIds || []),
    [isChief, profile?.assignedHostelIds]
  );

  const loadAll = useCallback(async () => {
    if (!profile || !isWarden) return;
    setLoading(true);
    try {
      const [cmpData, stfData, stuData, resData, audData, healthData] = await Promise.all([
        fetchAuthorizedComplaints(assignedHostels, Boolean(isChief)),
        fetchAuthorizedStaff(assignedHostels, Boolean(isChief)),
        fetchAuthorizedStudents(assignedHostels, Boolean(isChief)),
        fetchApprovedResidents(assignedHostels, Boolean(isChief)),
        fetchAuditLogs(assignedHostels, Boolean(isChief)),
        fetch('/api/health')
          .then((r) => r.json())
          .catch(() => ({ notifications: { emailConfigured: false, smsConfigured: false } })),
      ]);

      setComplaints(cmpData);
      setStaffList(stfData);
      setStudents(stuData);
      setApprovedResidents(resData);
      setAuditLogs(audData);
      if (healthData?.notifications) setExternalStatus(healthData.notifications);

      if (isChief) {
        const allow = await fetchWardenAllowlist();
        setWardenAllowlist(allow);
      }
    } finally {
      setLoading(false);
    }
  }, [profile, isWarden, assignedHostels, isChief]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const hostelNameMap = useMemo(
    () => new Map(hostels.map((h) => [h.hostelId, h.name])),
    [hostels]
  );

  const stats = useMemo(() => {
    const newCount = complaints.filter(
      (c) => c.status === 'Submitted' || c.status === 'Reopened'
    ).length;
    const pendingCount = complaints.filter(
      (c) => c.status === 'Under Review' || c.status === 'Assigned'
    ).length;
    const inProgressCount = complaints.filter((c) => c.status === 'In Progress').length;
    const resolvedCount = complaints.filter(
      (c) => c.status === 'Resolved' || c.status === 'Closed'
    ).length;
    const urgentCount = complaints.filter(
      (c) => c.priority === 'Urgent' && c.status !== 'Closed' && c.status !== 'Resolved'
    ).length;

    const resolvedWithTimes = complaints.filter((c) => c.resolvedAt && c.createdAt);
    let avgResolution = '—';
    if (resolvedWithTimes.length > 0) {
      const totalMs = resolvedWithTimes.reduce(
        (acc, c) => acc + Math.max(0, toDateMs(c.resolvedAt) - toDateMs(c.createdAt)),
        0
      );
      avgResolution = `${(totalMs / resolvedWithTimes.length / 3_600_000).toFixed(1)} hrs`;
    }

    return {
      total: complaints.length,
      newCount,
      pendingCount,
      inProgressCount,
      resolvedCount,
      urgentCount,
      avgResolution,
    };
  }, [complaints]);

  const categoryChartData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of complaints) {
      counts.set(c.category, (counts.get(c.category) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name: name.slice(0, 14), count }))
      .slice(0, 8);
  }, [complaints]);

  const hostelChartData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of complaints) {
      const label = hostels.find((h) => h.hostelId === c.hostelId)?.shortCode || c.hostelId;
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [complaints, hostels]);

  const displayedComplaints = useMemo(() => {
    let list = [...complaints];

    if (section === 'new') {
      list = list.filter((c) => c.status === 'Submitted' || c.status === 'Reopened');
    } else if (section === 'pending') {
      list = list.filter((c) => c.status === 'Under Review' || c.status === 'Assigned');
    } else if (section === 'in_progress') {
      list = list.filter((c) => c.status === 'In Progress');
    } else if (section === 'resolved') {
      list = list.filter((c) => c.status === 'Resolved' || c.status === 'Closed');
    }

    if (filterHostel !== 'all') list = list.filter((c) => c.hostelId === filterHostel);
    if (filterCategory !== 'all') list = list.filter((c) => c.category === filterCategory);
    if (filterPriority !== 'all') list = list.filter((c) => c.priority === filterPriority);
    if (filterStatus !== 'all') list = list.filter((c) => c.status === filterStatus);
    if (filterDateFrom) {
      const minMs = new Date(filterDateFrom).getTime();
      list = list.filter((c) => toDateMs(c.createdAt) >= minMs);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (c) =>
          c.referenceNumber.toLowerCase().includes(q) ||
          c.studentUsn.toLowerCase().includes(q) ||
          c.roomNumber.toLowerCase().includes(q) ||
          c.subject.toLowerCase().includes(q) ||
          c.studentName.toLowerCase().includes(q)
      );
    }

    const priorityRank = { Urgent: 3, Important: 2, Normal: 1 };
    list.sort((a, b) => {
      if (sortBy === 'oldest') return toDateMs(a.createdAt) - toDateMs(b.createdAt);
      if (sortBy === 'priority') return priorityRank[b.priority] - priorityRank[a.priority];
      return toDateMs(b.createdAt) - toDateMs(a.createdAt);
    });

    return list;
  }, [
    complaints,
    section,
    filterHostel,
    filterCategory,
    filterPriority,
    filterStatus,
    filterDateFrom,
    searchQuery,
    sortBy,
  ]);

  if (!profile || !isWarden) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <Shield className="w-10 h-10 text-[#A8430C] mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-[#31251D]">
          Warden Authorization Required
        </h1>
        <p className="text-sm text-[#64748B] mt-2 mb-6">
          Sign in through the dedicated Warden Portal with an authorized BEC institutional account.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('warden-login')}
          className="px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold"
        >
          Go to Warden Login
        </button>
      </div>
    );
  }

  const sidebarItems: { id: WardenSection; label: string; Icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'all', label: 'All Authorized Complaints', Icon: ClipboardList, badge: stats.total },
    { id: 'new', label: 'New Complaints', Icon: Inbox, badge: stats.newCount },
    { id: 'pending', label: 'Pending Complaints', Icon: Clock, badge: stats.pendingCount },
    { id: 'in_progress', label: 'In Progress', Icon: Wrench, badge: stats.inProgressCount },
    { id: 'resolved', label: 'Resolved Complaints', Icon: CheckCircle2, badge: stats.resolvedCount },
    { id: 'students', label: 'Student Management', Icon: Users },
    { id: 'staff', label: 'Staff Management', Icon: Wrench },
    { id: 'hostels', label: 'Hostel Management', Icon: Building2 },
    { id: 'notifications', label: 'Notifications', Icon: Bell, badge: unreadCount },
    { id: 'reports', label: 'Reports', Icon: FileBarChart2 },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ];

  const showComplaintList = ['all', 'new', 'pending', 'in_progress', 'resolved'].includes(section);

  return (
    <div className="bg-[#FFF9F3] min-h-[calc(100vh-120px)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 shrink-0 flex-col bg-white border-r border-[#E8DCCF] p-4">
        <div className="pb-4 mb-4 border-b border-[#E8DCCF]">
          <div className="flex items-center gap-2.5 pb-3 mb-3 border-b border-[#E8DCCF]">
            <CollegeLogo priority className="h-12 w-auto" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#31251D] leading-tight">
                BEC Bagalkote
              </p>
              <p className="text-xs font-semibold text-[#A8430C] leading-tight mt-0.5">
                BEC HostelCare
              </p>
            </div>
          </div>
          <p className="text-xs font-semibold text-[#A8430C]">
            {isChief ? 'Chief Warden Console' : 'Block Warden Console'}
          </p>
          <p className="font-display text-sm font-bold text-[#31251D] mt-0.5 truncate">
            {profile.fullName}
          </p>
          <p className="text-[11px] text-[#64748B] truncate">{profile.email}</p>
        </div>

        <nav className="space-y-1 flex-1">
          {sidebarItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#A8430C] text-white font-semibold'
                    : 'text-[#31251D] hover:bg-[#FFF9F3]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <item.Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[11px] tabular-nums ${
                      active ? 'bg-white text-[#A8430C]' : 'bg-[#FCEBD9] text-[#A8430C]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => void logout()}
          className="mt-4 w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-[#E8DCCF] text-xs font-semibold text-[#31251D] hover:bg-[#FFF9F3]"
        >
          <LogOut className="w-4 h-4 text-[#64748B]" />
          Logout
        </button>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/50 flex">
          <aside className="w-72 bg-white h-full p-4 flex flex-col overflow-y-auto">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E8DCCF]">
              <div className="flex items-center gap-2.5 min-w-0">
                <CollegeLogo className="h-10 w-auto" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#31251D] leading-tight">BEC Bagalkote</p>
                  <p className="font-display text-xs font-bold text-[#A8430C] truncate">
                    Warden Navigation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1.5 rounded border border-[#E8DCCF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1 flex-1">
              {sidebarItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium ${
                    section === item.id ? 'bg-[#A8430C] text-white' : 'text-[#31251D]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <item.Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="tabular-nums">{item.badge}</span>
                  )}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="mt-4 w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border border-[#E8DCCF] text-xs font-semibold"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-white border border-[#E8DCCF]"
              aria-label="Open warden navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#31251D]">
                {sidebarItems.find((i) => i.id === section)?.label}
              </h1>
              <p className="text-xs text-[#64748B]">
                Scope:{' '}
                {isChief
                  ? 'All BEC Hostels'
                  : assignedHostels.map((id) => hostelNameMap.get(id) || id).join(', ')}
              </p>
            </div>
          </div>
        </div>

        {/* Dashboard Overview */}
        {section === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: 'Total', value: stats.total, color: 'text-[#31251D]' },
                { label: 'New', value: stats.newCount, color: 'text-[#A8430C]' },
                { label: 'Pending', value: stats.pendingCount, color: 'text-[#A16207]' },
                { label: 'In Progress', value: stats.inProgressCount, color: 'text-[#A16207]' },
                { label: 'Resolved', value: stats.resolvedCount, color: 'text-[#15803D]' },
                { label: 'Urgent Active', value: stats.urgentCount, color: 'text-[#B91C1C]' },
                { label: 'Avg Resolution', value: stats.avgResolution, color: 'text-[#31251D]' },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-white border border-[#E8DCCF] rounded-xl p-4"
                >
                  <p className="text-[11px] text-[#64748B] truncate">{kpi.label}</p>
                  <p className={`font-display text-xl font-bold mt-1 tabular-nums ${kpi.color}`}>
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
                <h2 className="font-display text-sm font-bold text-[#31251D] mb-4">
                  Complaints by Category
                </h2>
                {categoryChartData.length === 0 ? (
                  <p className="text-xs text-[#64748B] py-12 text-center">
                    Charts populate automatically from live database complaint records.
                  </p>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categoryChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8DCCF" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#D65C13" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
                <h2 className="font-display text-sm font-bold text-[#31251D] mb-4">
                  Complaints by Assigned Hostel Block
                </h2>
                {hostelChartData.length === 0 ? (
                  <p className="text-xs text-[#64748B] py-12 text-center">
                    No complaint distribution records yet.
                  </p>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={hostelChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8DCCF" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#A8430C" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Complaints Queue (Dashboard preview or dedicated complaint lists) */}
        {(section === 'dashboard' || showComplaintList) && (
          <div className="bg-white border border-[#E8DCCF] rounded-xl overflow-hidden">
            <div className="p-4 bg-[#FFF9F3] border-b border-[#E8DCCF] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#31251D]">
                  {section === 'dashboard'
                    ? 'Recent Authorized Complaints'
                    : `${sidebarItems.find((i) => i.id === section)?.label} (${displayedComplaints.length})`}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <input
                  type="text"
                  placeholder="Search Ref, USN, Room, Subject..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[#E8DCCF] bg-white text-xs lg:col-span-2"
                />
                <select
                  value={filterHostel}
                  onChange={(e) => setFilterHostel(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E8DCCF] bg-white text-xs"
                >
                  <option value="all">All Hostels</option>
                  {hostels
                    .filter((h) => isChief || assignedHostels.includes(h.hostelId))
                    .map((h) => (
                      <option key={h.hostelId} value={h.hostelId}>
                        {h.name}
                      </option>
                    ))}
                </select>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E8DCCF] bg-white text-xs"
                >
                  <option value="all">All Categories</option>
                  {COMPLAINT_CATEGORIES.map((c) => (
                    <option key={c.category} value={c.category}>
                      {c.category}
                    </option>
                  ))}
                </select>
                <select
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E8DCCF] bg-white text-xs"
                >
                  <option value="all">All Priorities</option>
                  <option value="Urgent">Urgent</option>
                  <option value="Important">Important</option>
                  <option value="Normal">Normal</option>
                </select>
                <div className="flex gap-2">
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E8DCCF] bg-white text-xs"
                  >
                    <option value="all">All Status</option>
                    {COMPLAINT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'priority')}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E8DCCF] bg-white text-xs"
                  >
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                    <option value="priority">Priority</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <span>From Date:</span>
                <input
                  type="date"
                  value={filterDateFrom}
                  onChange={(e) => setFilterDateFrom(e.target.value)}
                  className="px-2.5 py-1 rounded border border-[#E8DCCF] bg-white text-xs text-[#31251D]"
                />
                {filterDateFrom && (
                  <button
                    type="button"
                    onClick={() => setFilterDateFrom('')}
                    className="text-[#A8430C] hover:underline"
                  >
                    Clear Date
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="p-8 text-xs text-[#64748B]">Loading authorized complaints...</div>
            ) : displayedComplaints.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#64748B]">
                No complaints match the current filter in your authorized hostel scope.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E8DCCF] text-xs font-semibold text-[#31251D]">
                      <th className="py-3 px-4">Ref No.</th>
                      <th className="py-3 px-4">Student & Room</th>
                      <th className="py-3 px-4">Category & Subject</th>
                      <th className="py-3 px-4">Priority</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Submitted</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8DCCF]">
                    {displayedComplaints.map((c) => (
                      <tr key={c.complaintId} className="hover:bg-[#FFF9F3]/60">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-[#A8430C] tabular-nums whitespace-nowrap">
                          {c.referenceNumber}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <p className="font-medium text-[#31251D]">{c.studentName}</p>
                          <p className="text-[#64748B] font-mono tabular-nums">
                            {c.studentUsn} · {hostels.find((h) => h.hostelId === c.hostelId)?.shortCode || c.hostelId} #{c.roomNumber}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <p className="font-semibold text-[#31251D]">{c.subject}</p>
                          <p className="text-[#64748B]">{c.category}</p>
                        </td>
                        <td className="py-3 px-4">
                          <PriorityLabel priority={c.priority} />
                        </td>
                        <td className="py-3 px-4">
                          <StatusLabel status={c.status} />
                        </td>
                        <td className="py-3 px-4 text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatFirestoreTimestamp(c.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedComplaint(c)}
                            className="px-3 py-1.5 rounded-lg bg-[#A8430C] text-white text-xs font-semibold hover:bg-[#8E3709]"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'students' && (
          <StudentManagementPanel
            students={students}
            approvedResidents={approvedResidents}
            hostels={hostels}
            warden={profile}
            onReload={loadAll}
          />
        )}

        {section === 'staff' && (
          <StaffManagementPanel
            staffList={staffList}
            hostels={hostels}
            warden={profile}
            onReload={loadAll}
          />
        )}

        {section === 'hostels' && (
          <HostelManagementPanel
            hostels={hostels}
            warden={profile}
            onReload={async () => {
              await onHostelsChanged();
              await loadAll();
            }}
          />
        )}

        {section === 'notifications' && (
          <div className="bg-white border border-[#E8DCCF] rounded-xl divide-y divide-[#E8DCCF]">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#64748B]">
                No warden notifications at this time.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.notificationId}
                  className={`p-4 flex items-center justify-between gap-4 ${
                    n.read ? 'bg-white' : 'bg-[#FFF9F3]'
                  }`}
                >
                  <div>
                    <p className="text-xs font-mono font-semibold text-[#A8430C]">
                      {n.referenceNumber} · {formatFirestoreTimestamp(n.createdAt)}
                    </p>
                    <p className="text-sm font-semibold text-[#31251D] mt-0.5">{n.title}</p>
                    <p className="text-xs text-[#64748B] mt-0.5">{n.message}</p>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => void markNotificationAsRead(n.notificationId)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#A8430C] text-white text-xs font-semibold shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark Read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {section === 'reports' && <ReportsPanel complaints={complaints} hostels={hostels} />}

        {section === 'settings' && (
          <SettingsAndGovernancePanel
            warden={profile}
            hostels={hostels}
            wardenAllowlist={wardenAllowlist}
            auditLogs={auditLogs}
            externalStatus={externalStatus}
            onReload={loadAll}
          />
        )}
      </main>

      {selectedComplaint && (
        <WardenComplaintModal
          complaint={selectedComplaint}
          warden={profile}
          hostels={hostels}
          staffList={staffList}
          onClose={() => setSelectedComplaint(null)}
          onUpdated={loadAll}
        />
      )}
    </div>
  );
}
