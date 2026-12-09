import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  FilePlus2,
  LogOut,
  Search,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  fetchStudentComplaints,
  formatFirestoreTimestamp,
  updateStudentOwnProfile,
} from '../lib/firestoreService';
import type { ComplaintRecord, HostelRecord } from '../types/hostelcare';
import type { AppView } from './InstitutionalHeader';
import { CollegeLogo } from './CollegeLogo';
import { PriorityLabel, StatusLabel } from './StatusIndicator';

interface StudentDashboardProps {
  hostels: HostelRecord[];
  onNavigate: (view: AppView, refNumber?: string) => void;
}

export function StudentDashboard({ hostels, onNavigate }: StudentDashboardProps) {
  const {
    profile,
    notifications,
    unreadCount,
    markNotificationAsRead,
    refreshProfile,
    logout,
  } = useAuth();

  const [tab, setTab] = useState<'history' | 'notifications' | 'profile'>('history');
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [editName, setEditName] = useState(profile?.fullName || '');
  const [editMobile, setEditMobile] = useState(profile?.mobile || '');
  const [editHostel, setEditHostel] = useState(profile?.hostelId || 'visvesvaraya');
  const [editRoom, setEditRoom] = useState(profile?.roomNumber || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');

  useEffect(() => {
    if (!profile || profile.role !== 'student') return;
    setEditName(profile.fullName);
    setEditMobile(profile.mobile);
    setEditHostel(profile.hostelId);
    setEditRoom(profile.roomNumber);

    let active = true;
    setLoading(true);
    fetchStudentComplaints(profile.uid)
      .then((list) => {
        if (active) setComplaints(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile]);

  if (!profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 text-center">
        <p className="text-sm text-[#64748B] mb-4">Please sign in to access your Student Dashboard.</p>
        <button
          type="button"
          onClick={() => onNavigate('student-login')}
          className="px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold"
        >
          Go to Student Login
        </button>
      </div>
    );
  }

  const hostelName = hostels.find((h) => h.hostelId === profile.hostelId)?.name || profile.hostelId;
  const pendingCount = complaints.filter((c) =>
    ['Submitted', 'Under Review', 'Assigned', 'Reopened'].includes(c.status)
  ).length;
  const inProgressCount = complaints.filter((c) => c.status === 'In Progress').length;
  const resolvedCount = complaints.filter(
    (c) => c.status === 'Resolved' || c.status === 'Closed'
  ).length;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMessage('');
    try {
      await updateStudentOwnProfile(profile.uid, {
        fullName: editName,
        mobile: editMobile,
        hostelId: editHostel,
        roomNumber: editRoom,
      });
      await refreshProfile();
      setProfileMessage('Student profile updated successfully.');
    } catch {
      setProfileMessage('Unable to update profile. Please verify all fields.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="bg-[#FFF9F3] min-h-[calc(100vh-180px)] py-10 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Welcome Header */}
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <CollegeLogo priority className="h-12 sm:h-16 w-auto" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#A8430C]">
                BEC HostelCare · Student Dashboard · {hostelName} · Room {profile.roomNumber}
              </p>
              <h1 className="font-display text-2xl font-bold text-[#31251D] mt-1">
                Welcome, {profile.fullName}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B] mt-2">
                <span className="font-mono font-semibold text-[#31251D] tabular-nums">
                  USN: {profile.usn}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Verification:{' '}
                  <strong
                    className={
                      profile.verificationStatus === 'approved'
                        ? 'text-[#15803D]'
                        : 'text-[#A16207]'
                    }
                  >
                    {profile.verificationStatus === 'approved' ? 'Verified Resident' : 'Pending Warden Approval'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('raise-complaint')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
            >
              <FilePlus2 className="w-4 h-4" />
              Raise New Complaint
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E8DCCF] bg-white text-sm font-medium text-[#31251D] hover:bg-[#FFF9F3]"
            >
              <LogOut className="w-4 h-4 text-[#64748B]" />
              Logout
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
            <p className="text-xs text-[#64748B]">Total Complaints</p>
            <p className="font-display text-2xl font-bold text-[#31251D] mt-1 tabular-nums">
              {complaints.length}
            </p>
          </div>
          <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
            <p className="text-xs text-[#64748B]">Pending / Assigned</p>
            <p className="font-display text-2xl font-bold text-[#A8430C] mt-1 tabular-nums">
              {pendingCount}
            </p>
          </div>
          <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
            <p className="text-xs text-[#64748B]">In Progress</p>
            <p className="font-display text-2xl font-bold text-[#A16207] mt-1 tabular-nums">
              {inProgressCount}
            </p>
          </div>
          <div className="bg-white border border-[#E8DCCF] rounded-xl p-5">
            <p className="text-xs text-[#64748B]">Resolved & Closed</p>
            <p className="font-display text-2xl font-bold text-[#15803D] mt-1 tabular-nums">
              {resolvedCount}
            </p>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="inline-flex p-1 rounded-lg bg-white border border-[#E8DCCF] gap-1">
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
              tab === 'history'
                ? 'bg-[#A8430C] text-white'
                : 'text-[#64748B] hover:text-[#31251D]'
            }`}
          >
            My Complaint History
          </button>
          <button
            type="button"
            onClick={() => setTab('notifications')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
              tab === 'notifications'
                ? 'bg-[#A8430C] text-white'
                : 'text-[#64748B] hover:text-[#31251D]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            Notifications
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] rounded bg-white text-[#A8430C] tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
              tab === 'profile'
                ? 'bg-[#A8430C] text-white'
                : 'text-[#64748B] hover:text-[#31251D]'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            Profile
          </button>
        </div>

        {/* Tab Content */}
        {tab === 'history' && (
          <div className="bg-white border border-[#E8DCCF] rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-sm text-[#64748B]">Loading complaint history...</div>
            ) : complaints.length === 0 ? (
              <div className="p-10 text-center">
                <Clock className="w-9 h-9 text-[#D65C13] mx-auto mb-2" />
                <p className="text-sm font-semibold text-[#31251D]">No complaints registered yet</p>
                <p className="text-xs text-[#64748B] mt-1">
                  All complaints submitted from your account are strictly private to you and your
                  assigned hostel warden.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#FFF9F3] border-b border-[#E8DCCF] text-xs font-semibold text-[#31251D]">
                      <th className="py-3.5 px-4">Reference No.</th>
                      <th className="py-3.5 px-4">Category & Subject</th>
                      <th className="py-3.5 px-4">Priority</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Updated</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8DCCF] text-sm">
                    {complaints.map((c) => (
                      <tr key={c.complaintId} className="hover:bg-[#FFF9F3]/60">
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#A8430C] tabular-nums whitespace-nowrap">
                          {c.referenceNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-[#31251D]">{c.subject}</p>
                          <p className="text-xs text-[#64748B]">{c.category}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <PriorityLabel priority={c.priority} />
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel status={c.status} />
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatFirestoreTimestamp(c.updatedAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onNavigate('track-complaint', c.referenceNumber)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8DCCF] text-xs font-semibold text-[#31251D] hover:bg-[#FCEBD9]"
                          >
                            <Search className="w-3.5 h-3.5 text-[#A8430C]" />
                            View & Track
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

        {tab === 'notifications' && (
          <div className="bg-white border border-[#E8DCCF] rounded-xl divide-y divide-[#E8DCCF]">
            {notifications.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#64748B]">
                No notifications yet. Status updates and complaint resolutions will appear here.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.notificationId}
                  className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    n.read ? 'bg-white' : 'bg-[#FFF9F3]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#64748B]">
                      <span className="font-mono font-semibold text-[#A8430C] tabular-nums">
                        {n.referenceNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatFirestoreTimestamp(n.createdAt)}</span>
                      {!n.read && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#A8430C]">Unread</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[#31251D] mt-1">{n.title}</p>
                    <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{n.message}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('track-complaint', n.referenceNumber)}
                      className="px-3 py-1.5 rounded-lg border border-[#E8DCCF] text-xs font-semibold text-[#31251D] hover:bg-[#FCEBD9]"
                    >
                      Open Complaint
                    </button>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => void markNotificationAsRead(n.notificationId)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#A8430C] text-white text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'profile' && (
          <div className="bg-white border border-[#E8DCCF] rounded-xl p-6 max-w-2xl">
            <h2 className="font-display text-lg font-bold text-[#31251D] mb-4">
              Verified Resident Profile
            </h2>
            {profileMessage && (
              <div className="mb-4 p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {profileMessage}
              </div>
            )}
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">
                    USN (Locked)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={profile.usn}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] bg-[#FFF9F3] text-sm font-mono text-[#64748B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#64748B] mb-1">
                    Verified Email (Locked)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={profile.email}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] bg-[#FFF9F3] text-sm text-[#64748B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#31251D] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#31251D] mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm font-mono text-[#31251D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#31251D] mb-1">
                    Hostel Block
                  </label>
                  <select
                    value={editHostel}
                    onChange={(e) => setEditHostel(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D] bg-white"
                  >
                    {hostels.map((h) => (
                      <option key={h.hostelId} value={h.hostelId}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#31251D] mb-1">
                    Room Number
                  </label>
                  <input
                    type="text"
                    required
                    value={editRoom}
                    onChange={(e) => setEditRoom(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709] disabled:opacity-60"
              >
                {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
