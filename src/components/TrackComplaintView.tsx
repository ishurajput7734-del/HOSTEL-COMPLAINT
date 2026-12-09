import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  DecodedAttachment,
  fetchComplaintByReferenceForAuthorizedUser,
  fetchComplaintTimeline,
  fetchPrivateAttachments,
  fetchStudentComplaints,
  formatFirestoreTimestamp,
  studentConfirmComplaintClosed,
  studentReopenComplaint,
} from '../lib/firestoreService';
import type {
  ComplaintRecord,
  ComplaintStatus,
  HostelRecord,
  StatusHistoryEntry,
} from '../types/hostelcare';
import type { AppView } from './InstitutionalHeader';
import { PriorityLabel, StatusLabel } from './StatusIndicator';

interface TrackComplaintViewProps {
  hostels: HostelRecord[];
  initialReference?: string;
  onNavigate: (view: AppView) => void;
}

const PROGRESS_STEPS: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
  'Closed',
];

export function TrackComplaintView({
  hostels,
  initialReference = '',
  onNavigate,
}: TrackComplaintViewProps) {
  const { profile } = useAuth();
  const [searchRef, setSearchRef] = useState(initialReference);
  const [myComplaints, setMyComplaints] = useState<ComplaintRecord[]>([]);
  const [selected, setSelected] = useState<ComplaintRecord | null>(null);
  const [timeline, setTimeline] = useState<StatusHistoryEntry[]>([]);
  const [attachments, setAttachments] = useState<DecodedAttachment[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState('');
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState('');

  const hostelNameMap = new Map(hostels.map((h) => [h.hostelId, h.name]));

  const cleanupAttachmentUrls = useCallback((items: DecodedAttachment[]) => {
    for (const item of items) {
      URL.revokeObjectURL(item.objectUrl);
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupAttachmentUrls(attachments);
    };
  }, [attachments, cleanupAttachmentUrls]);

  const loadComplaintDetails = useCallback(
    async (complaint: ComplaintRecord) => {
      setLoadingDetail(true);
      setError('');
      setActionMessage('');
      setReopenOpen(false);
      try {
        const [hist, media] = await Promise.all([
          fetchComplaintTimeline(complaint.complaintId),
          fetchPrivateAttachments(complaint.complaintId),
        ]);
        setSelected(complaint);
        setTimeline(hist);
        setAttachments((prev) => {
          cleanupAttachmentUrls(prev);
          return media;
        });
      } catch (err) {
        setError(
          err instanceof Error && err.message.includes('Missing or insufficient permissions')
            ? 'Access denied: you are only permitted to view your own hostel complaints.'
            : 'Unable to load complaint details.'
        );
      } finally {
        setLoadingDetail(false);
      }
    },
    [cleanupAttachmentUrls]
  );

  useEffect(() => {
    if (!profile || profile.role !== 'student') return;
    let active = true;
    setLoadingList(true);
    fetchStudentComplaints(profile.uid)
      .then((list) => {
        if (!active) return;
        setMyComplaints(list);
        if (initialReference) {
          const match = list.find(
            (c) => c.referenceNumber.toUpperCase() === initialReference.trim().toUpperCase()
          );
          if (match) void loadComplaintDetails(match);
        } else if (list.length > 0 && !selected) {
          void loadComplaintDetails(list[0]);
        }
      })
      .catch(() => {
        if (active) setError('Unable to load your complaint history.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [profile, initialReference]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-8 text-center">
          <Lock className="w-10 h-10 text-[#A8430C] mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-[#31251D]">
            Sign In to Track Your Complaints
          </h1>
          <p className="text-sm text-[#64748B] mt-2 leading-relaxed">
            For student privacy, complaint numbers alone never grant access. Please sign in with
            your verified student account to track your complaints.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('student-login')}
            className="mt-6 px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
          >
            Student Login
          </button>
        </div>
      </div>
    );
  }

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchRef.trim().toUpperCase();
    if (!trimmed) return;
    setError('');
    setLoadingDetail(true);
    try {
      const found = await fetchComplaintByReferenceForAuthorizedUser(trimmed);
      if (!found) {
        setError(
          'No complaint matching that reference number was found under your account.'
        );
        setLoadingDetail(false);
        return;
      }
      await loadComplaintDetails(found);
    } catch {
      setError(
        'Access denied or complaint not found. You can only access complaints submitted from your own verified USN account.'
      );
      setLoadingDetail(false);
    }
  };

  const handleConfirmClosed = async () => {
    if (!selected || !profile) return;
    setActionBusy(true);
    setError('');
    try {
      await studentConfirmComplaintClosed(selected, profile);
      const updated: ComplaintRecord = { ...selected, status: 'Closed' };
      setMyComplaints((prev) =>
        prev.map((c) => (c.complaintId === selected.complaintId ? updated : c))
      );
      await loadComplaintDetails(updated);
      setActionMessage('Thank you. Your complaint has been confirmed and marked Closed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm closure.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !profile || reopenReason.trim().length < 5) {
      setError('Please explain why the issue still persists (minimum 5 characters).');
      return;
    }
    setActionBusy(true);
    setError('');
    try {
      await studentReopenComplaint(selected, profile, reopenReason.trim());
      const updated: ComplaintRecord = {
        ...selected,
        status: 'Reopened',
        reopenReason: reopenReason.trim(),
      };
      setMyComplaints((prev) =>
        prev.map((c) => (c.complaintId === selected.complaintId ? updated : c))
      );
      setReopenReason('');
      await loadComplaintDetails(updated);
      setActionMessage(
        'Your complaint has been reopened and your hostel warden has been notified.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reopen complaint.');
    } finally {
      setActionBusy(false);
    }
  };

  const currentStepIndex = selected
    ? selected.status === 'Reopened'
      ? 1
      : PROGRESS_STEPS.indexOf(selected.status)
    : 0;

  return (
    <div className="bg-[#FFF9F3] min-h-[calc(100vh-180px)] py-10 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold text-[#A8430C] mb-1">
              Private Student Tracking · USN {profile.usn}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#31251D]">
              Track My Complaints
            </h1>
          </div>

          <form onSubmit={handleLookup} className="flex items-center gap-2 w-full md:w-auto">
            <input
              type="text"
              value={searchRef}
              onChange={(e) => setSearchRef(e.target.value.toUpperCase())}
              placeholder="Enter reference (e.g. BEC-HC-2026-...)"
              className="w-full md:w-72 px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] bg-white text-sm font-mono text-[#31251D] focus:outline-none focus:border-[#A8430C]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709] whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" />
              Lookup
            </button>
          </form>
        </div>

        {error && (
          <div className="mb-5 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-3 text-sm text-[#B91C1C]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {actionMessage && (
          <div className="mb-5 p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-start gap-3 text-sm text-[#15803D]">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{actionMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Private Complaint History List */}
          <div className="lg:col-span-4 bg-white border border-[#E8DCCF] rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 bg-[#FFF9F3] border-b border-[#E8DCCF] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#31251D]">
                My Private History
              </h2>
              <span className="text-xs text-[#64748B] tabular-nums">
                {myComplaints.length} records
              </span>
            </div>

            {loadingList ? (
              <div className="p-6 text-xs text-[#64748B]">Loading your complaints...</div>
            ) : myComplaints.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-[#31251D]">No complaints yet</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Submitted hostel issues will appear privately here.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('raise-complaint')}
                  className="mt-4 px-4 py-2 rounded-lg bg-[#A8430C] text-white text-xs font-semibold"
                >
                  Raise First Complaint
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E8DCCF] max-h-[600px] overflow-y-auto">
                {myComplaints.map((item) => {
                  const isActive = selected?.complaintId === item.complaintId;
                  return (
                    <button
                      key={item.complaintId}
                      type="button"
                      onClick={() => void loadComplaintDetails(item)}
                      className={`w-full text-left p-4 transition-colors ${
                        isActive ? 'bg-[#FCEBD9]/50' : 'hover:bg-[#FFF9F3]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-xs font-semibold text-[#A8430C] tabular-nums">
                          {item.referenceNumber}
                        </span>
                        <StatusLabel status={item.status} />
                      </div>
                      <p className="text-sm font-semibold text-[#31251D] truncate">
                        {item.subject}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-[#64748B] mt-1">
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatFirestoreTimestamp(item.createdAt)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Complaint Detail & Timeline */}
          <div className="lg:col-span-8">
            {loadingDetail ? (
              <div className="bg-white border border-[#E8DCCF] rounded-xl p-10 text-center text-sm text-[#64748B]">
                Loading encrypted complaint record...
              </div>
            ) : !selected ? (
              <div className="bg-white border border-[#E8DCCF] rounded-xl p-10 text-center text-sm text-[#64748B]">
                Select a complaint from your history or enter your complaint reference number above.
              </div>
            ) : (
              <div className="bg-white border border-[#E8DCCF] rounded-xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E8DCCF]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#64748B] mb-2">
                      <span className="font-mono font-bold text-[#A8430C] tabular-nums">
                        {selected.referenceNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selected.category}</span>
                      {selected.subcategory && (
                        <>
                          <span aria-hidden="true">/</span>
                          <span>{selected.subcategory}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <PriorityLabel priority={selected.priority} />
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#31251D]">
                      {selected.subject}
                    </h2>
                  </div>
                  <StatusLabel status={selected.status} />
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] text-xs">
                  <div>
                    <p className="text-[#64748B]">Hostel Block</p>
                    <p className="font-semibold text-[#31251D] mt-0.5">
                      {hostelNameMap.get(selected.hostelId) || selected.hostelId}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Room Number</p>
                    <p className="font-semibold text-[#31251D] mt-0.5">{selected.roomNumber}</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Submitted On</p>
                    <p className="font-semibold text-[#31251D] mt-0.5 tabular-nums">
                      {formatFirestoreTimestamp(selected.createdAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Last Updated</p>
                    <p className="font-semibold text-[#31251D] mt-0.5 tabular-nums">
                      {formatFirestoreTimestamp(selected.updatedAt)}
                    </p>
                  </div>
                </div>

                {/* Visual Progress Timeline */}
                <div>
                  <h3 className="text-xs font-semibold text-[#31251D] mb-3">
                    Complaint Resolution Progress
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    {PROGRESS_STEPS.map((step, idx) => {
                      const reached = idx <= currentStepIndex;
                      return (
                        <div
                          key={step}
                          className={`p-2.5 rounded-lg border text-center ${
                            reached
                              ? 'bg-[#FCEBD9] border-[#D65C13] text-[#A8430C]'
                              : 'bg-white border-[#E8DCCF] text-[#64748B]'
                          }`}
                        >
                          <p className="text-[11px] font-semibold leading-tight">{step}</p>
                        </div>
                      );
                    })}
                  </div>
                  {selected.status === 'Reopened' && (
                    <p className="mt-2 text-xs font-medium text-[#B91C1C]">
                      Reopened by Student: {selected.reopenReason}
                    </p>
                  )}
                </div>

                {/* Complaint Description */}
                <div>
                  <h3 className="text-xs font-semibold text-[#31251D] mb-1.5">
                    Submitted Complaint Description
                  </h3>
                  <p className="text-sm text-[#31251D] leading-relaxed whitespace-pre-line">
                    {selected.description}
                  </p>
                </div>

                {/* Warden Remarks & Resolution Details */}
                {(selected.studentVisibleRemarks || selected.resolutionDetails) && (
                  <div className="p-4 rounded-xl bg-[#FFF9F3] border border-[#E8DCCF] space-y-3">
                    {selected.studentVisibleRemarks && (
                      <div>
                        <p className="text-xs font-semibold text-[#A8430C]">
                          Warden&apos;s Remarks
                        </p>
                        <p className="text-sm text-[#31251D] mt-1">
                          {selected.studentVisibleRemarks}
                        </p>
                      </div>
                    )}
                    {selected.resolutionDetails && (
                      <div className="pt-2 border-t border-[#E8DCCF]">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#15803D]">
                            Resolution Details
                          </p>
                          {selected.resolvedAt ? (
                            <span className="text-[11px] text-[#64748B] tabular-nums">
                              Resolved: {formatFirestoreTimestamp(selected.resolvedAt)}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm text-[#31251D] mt-1">{selected.resolutionDetails}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Student Resolution Confirmation / Reopen Controls */}
                {selected.status === 'Resolved' && (
                  <div className="p-5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] space-y-4">
                    <div className="flex items-start gap-3">
                      <ShieldCheck className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-sm font-semibold text-[#31251D]">
                          Confirm Issue Resolution
                        </h3>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          Please verify whether the issue in your hostel room/block has been
                          resolved satisfactorily.
                        </p>
                      </div>
                    </div>

                    {!reopenOpen ? (
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleConfirmClosed()}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Confirm Resolved & Close
                        </button>
                        <button
                          type="button"
                          onClick={() => setReopenOpen(true)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-[#B91C1C] text-[#B91C1C] text-xs font-semibold hover:bg-[#FEF2F2]"
                        >
                          <RotateCcw className="w-4 h-4" />
                          Issue Still Exists · Request Reopen
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleReopenSubmit} className="space-y-3">
                        <textarea
                          required
                          minLength={5}
                          maxLength={800}
                          rows={3}
                          value={reopenReason}
                          onChange={(e) => setReopenReason(e.target.value)}
                          placeholder="Explain what remains unresolved so the warden can reassign maintenance..."
                          className="w-full px-3.5 py-2 rounded-lg border border-[#E8DCCF] bg-white text-sm text-[#31251D]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={actionBusy}
                            className="px-4 py-2 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold"
                          >
                            Submit Reopen Request
                          </button>
                          <button
                            type="button"
                            onClick={() => setReopenOpen(false)}
                            className="px-4 py-2 rounded-lg border border-[#E8DCCF] bg-white text-xs font-medium text-[#31251D]"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {/* Private Uploaded Photographs */}
                {attachments.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-[#31251D] mb-2.5">
                      Private Complaint Photographs ({attachments.length})
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {attachments.map((att) => (
                        <div
                          key={att.attachmentId}
                          className="border border-[#E8DCCF] rounded-lg overflow-hidden bg-[#FFF9F3]"
                        >
                          <img
                            src={att.objectUrl}
                            alt={`${att.kind} attachment`}
                            className="w-full h-36 object-cover"
                          />
                          <div className="px-2.5 py-1.5 bg-white border-t border-[#E8DCCF] flex items-center justify-between text-[11px] text-[#64748B]">
                            <span>
                              {att.kind === 'resolution' ? 'Resolution Photo' : 'Student Evidence'}
                            </span>
                            <span className="tabular-nums">
                              {Math.round(att.fileSize / 1024)} KB
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Status History Timeline Log */}
                <div className="pt-4 border-t border-[#E8DCCF]">
                  <h3 className="text-xs font-semibold text-[#31251D] mb-3">
                    Timestamped Status History
                  </h3>
                  <div className="space-y-3">
                    {timeline.map((entry) => (
                      <div
                        key={entry.historyId}
                        className="flex items-start justify-between gap-4 p-3 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2 font-semibold text-[#31251D]">
                            <Clock className="w-3.5 h-3.5 text-[#A8430C]" />
                            <span>
                              {entry.previousStatus
                                ? `${entry.previousStatus} → ${entry.newStatus}`
                                : entry.newStatus}
                            </span>
                          </div>
                          {entry.studentRemarks && (
                            <p className="text-[#64748B] mt-1">{entry.studentRemarks}</p>
                          )}
                          <p className="text-[11px] text-[#64748B] mt-1">
                            Updated by {entry.updatedByName} ({entry.updatedByRole})
                          </p>
                        </div>
                        <span className="text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatFirestoreTimestamp(entry.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
