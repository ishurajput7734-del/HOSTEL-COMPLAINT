import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { STAFF_DESIGNATIONS } from '../data/officialHostels';
import {
  addApprovedResident,
  formatFirestoreTimestamp,
  initializeOfficialHostelsAndContacts,
  removeApprovedResident,
  saveStaffRecord,
  saveWardenAllowlistEntry,
  toDateMs,
  updateHostelInfo,
  wardenVerifyStudent,
} from '../lib/firestoreService';
import type {
  ApprovedResident,
  AuditLogRecord,
  ComplaintRecord,
  HostelRecord,
  StaffDesignation,
  StaffRecord,
  UserProfile,
  WardenAllowlistEntry,
} from '../types/hostelcare';

// ============================================================================
// 1. Student Management Panel
// ============================================================================
export function StudentManagementPanel({
  students,
  approvedResidents,
  hostels,
  warden,
  onReload,
}: {
  students: UserProfile[];
  approvedResidents: ApprovedResident[];
  hostels: HostelRecord[];
  warden: UserProfile;
  onReload: () => Promise<void>;
}) {
  const [usn, setUsn] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [hostelId, setHostelId] = useState(
    warden.role === 'chief_warden'
      ? hostels[0]?.hostelId || 'visvesvaraya'
      : warden.assignedHostelIds[0] || hostels[0]?.hostelId || 'visvesvaraya'
  );
  const [roomNumber, setRoomNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const allowedHostels =
    warden.role === 'chief_warden'
      ? hostels
      : hostels.filter((h) => warden.assignedHostelIds.includes(h.hostelId));

  const hostelNameMap = new Map(hostels.map((h) => [h.hostelId, h.name]));

  const handleAddResident = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      await addApprovedResident(
        {
          usn,
          fullName,
          emailLower: email,
          hostelId,
          roomNumber,
        },
        warden.uid
      );
      setUsn('');
      setFullName('');
      setEmail('');
      setRoomNumber('');
      setMsg('Resident added to pre-approved hostel list.');
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* Registered Student Verification Table */}
      <div className="bg-white border border-[#E8DCCF] rounded-xl overflow-hidden">
        <div className="px-5 py-4 bg-[#FFF9F3] border-b border-[#E8DCCF] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#31251D]">
              Registered Hostel Students ({students.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              Approve pending resident registrations or suspend inactive accounts.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E8DCCF] text-xs font-semibold text-[#31251D] bg-[#FFF9F3]/60">
                <th className="py-3 px-4">Student & USN</th>
                <th className="py-3 px-4">Hostel & Room</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCCF]">
              {students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-[#64748B]">
                    No registered students in your assigned hostel scope yet.
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr key={s.uid} className="hover:bg-[#FFF9F3]/50">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#31251D]">{s.fullName}</p>
                      <p className="font-mono text-xs text-[#A8430C] tabular-nums">{s.usn}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#31251D]">
                      <p>{hostelNameMap.get(s.hostelId) || s.hostelId}</p>
                      <p className="text-[#64748B]">Room {s.roomNumber}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">
                      <p className="font-mono tabular-nums">{s.mobile}</p>
                      <p>{s.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={`font-semibold ${
                          s.verificationStatus === 'approved'
                            ? 'text-[#15803D]'
                            : s.verificationStatus === 'rejected'
                            ? 'text-[#B91C1C]'
                            : 'text-[#A16207]'
                        }`}
                      >
                        {s.verificationStatus}
                      </span>
                      <span className="block text-[11px] text-[#64748B]">
                        Account: {s.accountStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {s.verificationStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await wardenVerifyStudent(s, 'approved', 'active', warden);
                            await onReload();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#15803D] text-white text-xs font-semibold"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Approve
                        </button>
                      )}
                      {s.accountStatus === 'active' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await wardenVerifyStudent(s, s.verificationStatus, 'suspended', warden);
                            await onReload();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#B91C1C] text-[#B91C1C] text-xs font-semibold"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await wardenVerifyStudent(s, 'approved', 'active', warden);
                            await onReload();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#15803D] text-[#15803D] text-xs font-semibold"
                        >
                          Reactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Approved Hostel Resident Roster */}
      <div className="bg-white border border-[#E8DCCF] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#31251D]">
            Pre-Approved Hostel Resident Roster ({approvedResidents.length})
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Students matching a USN and email in this roster are verified automatically upon
            registration.
          </p>
        </div>

        <form onSubmit={handleAddResident} className="grid grid-cols-1 sm:grid-cols-6 gap-3">
          <input
            type="text"
            required
            placeholder="USN (e.g. 2BA23CS045)"
            value={usn}
            onChange={(e) => setUsn(e.target.value.toUpperCase())}
            className="px-3 py-2 rounded-lg border border-[#E8DCCF] text-xs font-mono uppercase"
          />
          <input
            type="text"
            required
            placeholder="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E8DCCF] text-xs"
          />
          <input
            type="email"
            required
            placeholder="Google Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E8DCCF] text-xs"
          />
          <select
            value={hostelId}
            onChange={(e) => setHostelId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E8DCCF] text-xs bg-white"
          >
            {allowedHostels.map((h) => (
              <option key={h.hostelId} value={h.hostelId}>
                {h.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Room No."
            value={roomNumber}
            onChange={(e) => setRoomNumber(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E8DCCF] text-xs"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#A8430C] text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Resident
          </button>
        </form>

        {approvedResidents.length > 0 && (
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E8DCCF] text-[#31251D] font-semibold">
                  <th className="py-2.5 px-3">USN</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Verified Email</th>
                  <th className="py-2.5 px-3">Hostel & Room</th>
                  <th className="py-2.5 px-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCCF]">
                {approvedResidents.map((r) => (
                  <tr key={r.usn}>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#A8430C]">{r.usn}</td>
                    <td className="py-2.5 px-3">{r.fullName}</td>
                    <td className="py-2.5 px-3 text-[#64748B]">{r.emailLower}</td>
                    <td className="py-2.5 px-3">
                      {hostelNameMap.get(r.hostelId) || r.hostelId} · {r.roomNumber}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await removeApprovedResident(r.usn);
                          await onReload();
                        }}
                        className="text-[#B91C1C] hover:underline"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. Staff & Maintenance Worker Management Panel
// ============================================================================
export function StaffManagementPanel({
  staffList,
  hostels,
  warden,
  onReload,
}: {
  staffList: StaffRecord[];
  hostels: HostelRecord[];
  warden: UserProfile;
  onReload: () => Promise<void>;
}) {
  const allowedHostels =
    warden.role === 'chief_warden'
      ? hostels
      : hostels.filter((h) => warden.assignedHostelIds.includes(h.hostelId));
  const hostelNameMap = new Map(hostels.map((h) => [h.hostelId, h.name]));

  const [search, setSearch] = useState('');
  const [filterDesignation, setFilterDesignation] = useState('all');
  const [filterHostel, setFilterHostel] = useState('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState<StaffDesignation>('Electrician');
  const [contactNumber, setContactNumber] = useState('');
  const [hostelId, setHostelId] = useState(allowedHostels[0]?.hostelId || 'visvesvaraya');
  const [workCategory, setWorkCategory] = useState('Electricity');
  const [active, setActive] = useState(true);
  const [replacedByStaffId, setReplacedByStaffId] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setEmployeeCode('');
    setFullName('');
    setDesignation('Electrician');
    setContactNumber('');
    setHostelId(allowedHostels[0]?.hostelId || 'visvesvaraya');
    setWorkCategory('Electricity');
    setActive(true);
    setReplacedByStaffId('');
  };

  const startEdit = (s: StaffRecord) => {
    setEditingId(s.staffId);
    setEmployeeCode(s.employeeCode);
    setFullName(s.fullName);
    setDesignation(s.designation);
    setContactNumber(s.contactNumber);
    setHostelId(s.hostelId);
    setWorkCategory(s.workCategory);
    setActive(s.active);
    setReplacedByStaffId(s.replacedByStaffId || '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      await saveStaffRecord(
        {
          staffId: editingId || undefined,
          employeeCode,
          fullName,
          designation,
          contactNumber,
          hostelId,
          workCategory,
          active,
          replacedByStaffId,
        },
        warden,
        !editingId
      );
      setMsg(
        editingId
          ? 'Staff record updated permanently in database.'
          : 'New maintenance worker added to database.'
      );
      resetForm();
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  const filteredStaff = staffList.filter((s) => {
    if (filterDesignation !== 'all' && s.designation !== filterDesignation) return false;
    if (filterHostel !== 'all' && s.hostelId !== filterHostel) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        s.contactNumber.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* Add / Edit Staff Form */}
      <div className="bg-white border border-[#E8DCCF] rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#31251D]">
              {editingId ? 'Edit Hostel Worker Record' : 'Add Hostel Worker / Staff'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Workers do not receive login credentials or complaint access. Records are preserved
              permanently for historical audit.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-[#A8430C] hover:underline"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Staff ID / Code *
            </label>
            <input
              type="text"
              required
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
              placeholder="e.g., BEC-STF-04"
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Worker full name"
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Designation *
            </label>
            <select
              value={designation}
              onChange={(e) => setDesignation(e.target.value as StaffDesignation)}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm bg-white"
            >
              {STAFF_DESIGNATIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Contact Number (Private) *
            </label>
            <input
              type="tel"
              required
              minLength={10}
              maxLength={16}
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              placeholder="+91 9XXXXXXXXX"
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Assigned Hostel Block *
            </label>
            <select
              value={hostelId}
              onChange={(e) => setHostelId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm bg-white"
            >
              {allowedHostels.map((h) => (
                <option key={h.hostelId} value={h.hostelId}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Work Category *
            </label>
            <input
              type="text"
              required
              value={workCategory}
              onChange={(e) => setWorkCategory(e.target.value)}
              placeholder="e.g., Electricity / Plumbing"
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Status & Replacement
            </label>
            <select
              value={active ? 'active' : 'inactive'}
              onChange={(e) => setActive(e.target.value === 'active')}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm bg-white"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive / Left</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
            >
              <Save className="w-4 h-4" />
              {editingId ? 'Update Worker' : 'Add Worker'}
            </button>
          </div>
        </form>
      </div>

      {/* Staff Directory Table */}
      <div className="bg-white border border-[#E8DCCF] rounded-xl overflow-hidden">
        <div className="px-5 py-4 bg-[#FFF9F3] border-b border-[#E8DCCF] flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-sm font-bold text-[#31251D]">
            Hostel Maintenance & Support Staff ({filteredStaff.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Search name, code, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E8DCCF] bg-white text-xs"
            />
            <select
              value={filterDesignation}
              onChange={(e) => setFilterDesignation(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E8DCCF] bg-white text-xs"
            >
              <option value="all">All Designations</option>
              {STAFF_DESIGNATIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={filterHostel}
              onChange={(e) => setFilterHostel(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E8DCCF] bg-white text-xs"
            >
              <option value="all">All Assigned Hostels</option>
              {allowedHostels.map((h) => (
                <option key={h.hostelId} value={h.hostelId}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E8DCCF] text-xs font-semibold text-[#31251D]">
                <th className="py-3 px-4">Staff ID</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Designation & Work</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Assigned Hostel</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCCF]">
              {filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[#64748B]">
                    No staff records match your filter. Add hostel electricians, plumbers, or
                    caretakers above.
                  </td>
                </tr>
              ) : (
                filteredStaff.map((s) => (
                  <tr key={s.staffId} className="hover:bg-[#FFF9F3]/50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#A8430C]">
                      {s.employeeCode}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#31251D]">{s.fullName}</td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-medium text-[#31251D]">{s.designation}</span>
                      <span className="block text-[#64748B]">{s.workCategory}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{s.contactNumber}</td>
                    <td className="py-3 px-4 text-xs">
                      {hostelNameMap.get(s.hostelId) || s.hostelId}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={`font-semibold ${
                          s.active ? 'text-[#15803D]' : 'text-[#64748B]'
                        }`}
                      >
                        {s.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => startEdit(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E8DCCF] text-xs font-semibold text-[#31251D] hover:bg-[#FCEBD9]"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#A8430C]" />
                        Edit
                      </button>
                      {s.active && (
                        <button
                          type="button"
                          onClick={async () => {
                            await saveStaffRecord({ ...s, active: false }, warden, false);
                            await onReload();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E8DCCF] text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                        >
                          Deactivate
                        </button>
                      )}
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

// ============================================================================
// 3. Hostel Management Panel
// ============================================================================
export function HostelManagementPanel({
  hostels,
  warden,
  onReload,
}: {
  hostels: HostelRecord[];
  warden: UserProfile;
  onReload: () => Promise<void>;
}) {
  const editableHostels =
    warden.role === 'chief_warden'
      ? hostels
      : hostels.filter((h) => warden.assignedHostelIds.includes(h.hostelId));

  const [selectedId, setSelectedId] = useState(editableHostels[0]?.hostelId || '');
  const current = editableHostels.find((h) => h.hostelId === selectedId) || editableHostels[0];

  const [wardenName, setWardenName] = useState(current?.wardenName || '');
  const [wardenDesignation, setWardenDesignation] = useState(current?.wardenDesignation || '');
  const [wardenPhone, setWardenPhone] = useState(current?.wardenPhone || '');
  const [officePhone, setOfficePhone] = useState(current?.officePhone || '');
  const [officeEmail, setOfficeEmail] = useState(current?.officeEmail || '');
  const [officeTimings, setOfficeTimings] = useState(current?.officeTimings || '');
  const [facilitiesText, setFacilitiesText] = useState(current?.facilities.join('\n') || '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const handleSelectHostel = (id: string) => {
    setSelectedId(id);
    const found = editableHostels.find((h) => h.hostelId === id);
    if (found) {
      setWardenName(found.wardenName);
      setWardenDesignation(found.wardenDesignation);
      setWardenPhone(found.wardenPhone);
      setOfficePhone(found.officePhone);
      setOfficeEmail(found.officeEmail);
      setOfficeTimings(found.officeTimings);
      setFacilitiesText(found.facilities.join('\n'));
    }
  };

  const handleSeedOfficial = async () => {
    setSaving(true);
    try {
      await initializeOfficialHostelsAndContacts(warden.uid);
      setMsg('Official BEC hostels and verified institutional contacts synchronized to database.');
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHostel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current) return;
    setSaving(true);
    setMsg('');
    try {
      await initializeOfficialHostelsAndContacts(warden.uid);
      await updateHostelInfo(
        {
          ...current,
          wardenName,
          wardenDesignation,
          wardenPhone,
          officePhone,
          officeEmail,
          officeTimings,
          facilities: facilitiesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 20),
        },
        warden.uid,
        warden.role === 'chief_warden' ? 'chief_warden' : 'warden'
      );
      setMsg(`Updated public institutional details for ${current.name}.`);
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-[#E8DCCF] rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E8DCCF]">
        <div>
          <h2 className="font-display text-base font-bold text-[#31251D]">
            Hostel & Contact Administration
          </h2>
          <p className="text-xs text-[#64748B]">
            Update verified warden contacts, office timings, and hostel facilities displayed on the
            public portal.
          </p>
        </div>
        {warden.role === 'chief_warden' && (
          <button
            type="button"
            onClick={() => void handleSeedOfficial()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E8DCCF] text-xs font-semibold text-[#31251D] hover:bg-[#FFF9F3]"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#A8430C]" />
            Sync Official BEC Defaults
          </button>
        )}
      </div>

      {msg && (
        <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {editableHostels.map((h) => (
          <button
            key={h.hostelId}
            type="button"
            onClick={() => handleSelectHostel(h.hostelId)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border ${
              current?.hostelId === h.hostelId
                ? 'bg-[#A8430C] text-white border-[#A8430C]'
                : 'bg-[#FFF9F3] text-[#31251D] border-[#E8DCCF]'
            }`}
          >
            {h.name}
          </button>
        ))}
      </div>

      {current && (
        <form onSubmit={handleSaveHostel} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">Warden Name</label>
            <input
              type="text"
              required
              value={wardenName}
              onChange={(e) => setWardenName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Warden Designation
            </label>
            <input
              type="text"
              required
              value={wardenDesignation}
              onChange={(e) => setWardenDesignation(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Official Contact Number
            </label>
            <input
              type="text"
              required
              value={wardenPhone}
              onChange={(e) => setWardenPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Hostel Office Contact
            </label>
            <input
              type="text"
              value={officePhone}
              onChange={(e) => setOfficePhone(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Official Email Address
            </label>
            <input
              type="email"
              value={officeEmail}
              onChange={(e) => setOfficeEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Office Timings
            </label>
            <input
              type="text"
              value={officeTimings}
              onChange={(e) => setOfficeTimings(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#31251D] mb-1">
              Hostel Facilities (one per line)
            </label>
            <textarea
              rows={5}
              value={facilitiesText}
              onChange={(e) => setFacilitiesText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Hostel Details...' : 'Save Hostel Information'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

// ============================================================================
// 4. Reports & CSV Export Panel
// ============================================================================
export function ReportsPanel({
  complaints,
  hostels,
}: {
  complaints: ComplaintRecord[];
  hostels: HostelRecord[];
}) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'all'>('monthly');
  const hostelNameMap = new Map(hostels.map((h) => [h.hostelId, h.name]));

  const filtered = useMemo(() => {
    const now = Date.now();
    const cutoffs: Record<typeof period, number> = {
      daily: now - 24 * 60 * 60 * 1000,
      weekly: now - 7 * 24 * 60 * 60 * 1000,
      monthly: now - 30 * 24 * 60 * 60 * 1000,
      all: 0,
    };
    const minMs = cutoffs[period];
    return complaints.filter((c) => toDateMs(c.createdAt) >= minMs);
  }, [complaints, period]);

  const resolvedCount = filtered.filter(
    (c) => c.status === 'Resolved' || c.status === 'Closed'
  ).length;
  const pendingCount = filtered.length - resolvedCount;

  const avgHours = useMemo(() => {
    const resolvedWithTimes = filtered.filter((c) => c.resolvedAt && c.createdAt);
    if (resolvedWithTimes.length === 0) return '—';
    const totalMs = resolvedWithTimes.reduce(
      (acc, c) => acc + Math.max(0, toDateMs(c.resolvedAt) - toDateMs(c.createdAt)),
      0
    );
    const hrs = totalMs / resolvedWithTimes.length / (1000 * 60 * 60);
    return `${hrs.toFixed(1)} hrs`;
  }, [filtered]);

  const byHostel = useMemo(() => {
    const map = new Map<string, { total: number; resolved: number }>();
    for (const c of filtered) {
      const entry = map.get(c.hostelId) || { total: 0, resolved: 0 };
      entry.total += 1;
      if (c.status === 'Resolved' || c.status === 'Closed') entry.resolved += 1;
      map.set(c.hostelId, entry);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of filtered) {
      map.set(c.category, (map.get(c.category) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const exportCsv = () => {
    const headers = [
      'ReferenceNumber',
      'StudentName',
      'USN',
      'Hostel',
      'Room',
      'Category',
      'Priority',
      'Status',
      'AssignedStaff',
      'SubmittedAt',
      'ResolvedAt',
    ];
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filtered.map((c) =>
      [
        c.referenceNumber,
        c.studentName,
        c.studentUsn,
        hostelNameMap.get(c.hostelId) || c.hostelId,
        c.roomNumber,
        c.category,
        c.priority,
        c.status,
        c.assignedStaffName || 'Unassigned',
        formatFirestoreTimestamp(c.createdAt),
        formatFirestoreTimestamp(c.resolvedAt),
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bec-hostelcare-${period}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E8DCCF] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#31251D]">
            Institutional Complaint Reports & Analytics
          </h2>
          <p className="text-xs text-[#64748B]">
            Private administrative reports restricted to your authorized hostel scope.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] gap-1">
            {(['daily', 'weekly', 'monthly', 'all'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize ${
                  period === p ? 'bg-[#A8430C] text-white' : 'text-[#64748B]'
                }`}
              >
                {p === 'all' ? 'All Time' : p}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A8430C] text-white text-xs font-semibold hover:bg-[#8E3709]"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Complaints in Period</p>
          <p className="font-display text-2xl font-bold text-[#31251D] mt-1 tabular-nums">
            {filtered.length}
          </p>
        </div>
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Resolved / Closed</p>
          <p className="font-display text-2xl font-bold text-[#15803D] mt-1 tabular-nums">
            {resolvedCount}
          </p>
        </div>
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Pending / Active</p>
          <p className="font-display text-2xl font-bold text-[#A8430C] mt-1 tabular-nums">
            {pendingCount}
          </p>
        </div>
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Avg Resolution Time</p>
          <p className="font-display text-2xl font-bold text-[#31251D] mt-1 tabular-nums">
            {avgHours}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[#31251D] mb-3">
            Hostel-Wise Summary
          </h3>
          {byHostel.length === 0 ? (
            <p className="text-xs text-[#64748B]">No complaints recorded in this period.</p>
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#E8DCCF] text-[#64748B]">
                  <th className="py-2">Hostel Block</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2 text-right">Resolved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCCF]">
                {byHostel.map(([hid, counts]) => (
                  <tr key={hid}>
                    <td className="py-2.5 font-medium text-[#31251D]">
                      {hostelNameMap.get(hid) || hid}
                    </td>
                    <td className="py-2.5 text-right tabular-nums">{counts.total}</td>
                    <td className="py-2.5 text-right text-[#15803D] font-semibold tabular-nums">
                      {counts.resolved}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[#31251D] mb-3">
            Category-Wise Summary
          </h3>
          {byCategory.length === 0 ? (
            <p className="text-xs text-[#64748B]">No complaints recorded in this period.</p>
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#E8DCCF] text-[#64748B]">
                  <th className="py-2">Category</th>
                  <th className="py-2 text-right">Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCCF]">
                {byCategory.map(([cat, count]) => (
                  <tr key={cat}>
                    <td className="py-2.5 font-medium text-[#31251D]">{cat}</td>
                    <td className="py-2.5 text-right font-semibold tabular-nums">{count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. Settings, Warden Authorization & Audit Logs Panel
// ============================================================================
export function SettingsAndGovernancePanel({
  warden,
  hostels,
  wardenAllowlist,
  auditLogs,
  externalStatus,
  onReload,
}: {
  warden: UserProfile;
  hostels: HostelRecord[];
  wardenAllowlist: WardenAllowlistEntry[];
  auditLogs: AuditLogRecord[];
  externalStatus: { emailConfigured: boolean; smsConfigured: boolean };
  onReload: () => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('Hostel Warden');
  const [role, setRole] = useState<'warden' | 'chief_warden'>('warden');
  const [selectedHostels, setSelectedHostels] = useState<string[]>(['visvesvaraya']);
  const [saving, setSaving] = useState(false);

  const toggleHostel = (id: string) => {
    setSelectedHostels((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSaveWarden = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedHostels.length === 0) return;
    setSaving(true);
    try {
      await saveWardenAllowlistEntry(
        {
          email,
          fullName,
          designation,
          role,
          assignedHostelIds: selectedHostels,
          active: true,
        },
        warden.uid
      );
      setEmail('');
      setFullName('');
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* External Notification Provider Status */}
      <div className="bg-white border border-[#E8DCCF] rounded-xl p-6">
        <h2 className="font-display text-base font-bold text-[#31251D] mb-2">
          Notification Delivery Configuration
        </h2>
        <p className="text-xs text-[#64748B] mb-4">
          In-app notifications are active via Cloud Firestore. External Email and SMS alerts are
          dispatched only when real provider credentials are configured on the server.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF]">
            <p className="font-semibold text-[#31251D]">Email Gateway (EMAIL_WEBHOOK_URL)</p>
            <p
              className={`mt-1 font-medium ${
                externalStatus.emailConfigured ? 'text-[#15803D]' : 'text-[#A16207]'
              }`}
            >
              {externalStatus.emailConfigured
                ? 'Configured & Active'
                : 'Not configured — using in-app notifications'}
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF]">
            <p className="font-semibold text-[#31251D]">SMS Gateway (SMS_PROVIDER_URL)</p>
            <p
              className={`mt-1 font-medium ${
                externalStatus.smsConfigured ? 'text-[#15803D]' : 'text-[#A16207]'
              }`}
            >
              {externalStatus.smsConfigured
                ? 'Configured & Active'
                : 'Not configured — using in-app notifications'}
            </p>
          </div>
        </div>
      </div>

      {/* Chief Warden Access Provisioning */}
      {warden.role === 'chief_warden' && (
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#A8430C]" />
            <h2 className="font-display text-base font-bold text-[#31251D]">
              Authorized Warden Registry (Chief Warden Only)
            </h2>
          </div>
          <p className="text-xs text-[#64748B]">
            Authorize specific institutional emails for Boys&apos; or Girls&apos; hostel warden
            dashboards.
          </p>

          <form onSubmit={handleSaveWarden} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="email"
              required
              placeholder="Warden Google/Institutional Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
            <input
              type="text"
              required
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
            <input
              type="text"
              required
              placeholder="Designation"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'warden' | 'chief_warden')}
              className="px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm bg-white"
            >
              <option value="warden">Block Warden (Scoped)</option>
              <option value="chief_warden">Chief Warden (All Hostels)</option>
            </select>
            <div className="sm:col-span-2 flex flex-wrap gap-2">
              {hostels.map((h) => (
                <button
                  key={h.hostelId}
                  type="button"
                  onClick={() => toggleHostel(h.hostelId)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    selectedHostels.includes(h.hostelId)
                      ? 'bg-[#FCEBD9] border-[#D65C13] text-[#A8430C]'
                      : 'bg-white border-[#E8DCCF] text-[#64748B]'
                  }`}
                >
                  {h.name}
                </button>
              ))}
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#A8430C] text-white text-xs font-semibold"
              >
                {saving ? 'Authorizing...' : 'Authorize Warden Account'}
              </button>
            </div>
          </form>

          {wardenAllowlist.length > 0 && (
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E8DCCF] text-[#64748B]">
                    <th className="py-2">Email</th>
                    <th className="py-2">Name & Role</th>
                    <th className="py-2">Assigned Hostels</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DCCF]">
                  {wardenAllowlist.map((w) => (
                    <tr key={w.email}>
                      <td className="py-2.5 font-mono text-[#31251D]">{w.email}</td>
                      <td className="py-2.5">
                        {w.fullName} ({w.role})
                      </td>
                      <td className="py-2.5 text-[#64748B]">
                        {w.assignedHostelIds.join(', ')}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await saveWardenAllowlistEntry(
                              { ...w, active: !w.active },
                              warden.uid
                            );
                            await onReload();
                          }}
                          className="font-semibold text-[#A8430C] hover:underline"
                        >
                          {w.active ? 'Active (Revoke)' : 'Revoked (Restore)'}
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

      {/* Security Audit Log */}
      <div className="bg-white border border-[#E8DCCF] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#FFF9F3] border-b border-[#E8DCCF]">
          <h3 className="font-display text-sm font-bold text-[#31251D]">
            Administrative Audit Log ({auditLogs.length})
          </h3>
        </div>
        <div className="divide-y divide-[#E8DCCF] max-h-80 overflow-y-auto text-xs">
          {auditLogs.length === 0 ? (
            <div className="p-6 text-center text-[#64748B]">No audit entries yet.</div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.auditId} className="p-3.5 flex items-start justify-between gap-4">
                <div>
                  <span className="font-mono font-semibold text-[#A8430C]">{log.action}</span>
                  <p className="text-[#31251D] mt-0.5">{log.summary}</p>
                </div>
                <span className="text-[#64748B] tabular-nums whitespace-nowrap">
                  {formatFirestoreTimestamp(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
