import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ImagePlus,
  Lock,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { COMPLAINT_STATUSES } from '../data/officialHostels';
import { auth } from '../lib/firebase';
import {
  AttachmentUploadPayload,
  DecodedAttachment,
  fetchComplaintTimeline,
  fetchInternalNotes,
  fetchPrivateAttachments,
  formatFirestoreTimestamp,
  wardenUpdateComplaint,
} from '../lib/firestoreService';
import type {
  ComplaintPriority,
  ComplaintRecord,
  ComplaintStatus,
  HostelRecord,
  InternalNoteEntry,
  StaffRecord,
  StatusHistoryEntry,
  UserProfile,
} from '../types/hostelcare';
import { PriorityLabel, StatusLabel } from './StatusIndicator';

interface WardenComplaintModalProps {
  complaint: ComplaintRecord;
  warden: UserProfile;
  hostels: HostelRecord[];
  staffList: StaffRecord[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function WardenComplaintModal({
  complaint,
  warden,
  hostels,
  staffList,
  onClose,
  onUpdated,
}: WardenComplaintModalProps) {
  const [status, setStatus] = useState<ComplaintStatus>(complaint.status);
  const [priority, setPriority] = useState<ComplaintPriority>(complaint.priority);
  const [assignedStaffId, setAssignedStaffId] = useState(complaint.assignedStaffId || '');
  const [studentRemarks, setStudentRemarks] = useState(complaint.studentVisibleRemarks || '');
  const [resolutionDetails, setResolutionDetails] = useState(complaint.resolutionDetails || '');
  const [internalNote, setInternalNote] = useState('');

  const [timeline, setTimeline] = useState<StatusHistoryEntry[]>([]);
  const [notes, setNotes] = useState<InternalNoteEntry[]>([]);
  const [attachments, setAttachments] = useState<DecodedAttachment[]>([]);
  const [newResolutionPhotos, setNewResolutionPhotos] = useState<
    { localId: string; name: string; previewUrl: string; payload: AttachmentUploadPayload }[]
  >([]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const hostelName =
    hostels.find((h) => h.hostelId === complaint.hostelId)?.name || complaint.hostelId;
  const eligibleStaff = staffList.filter(
    (s) => s.active && (s.hostelId === complaint.hostelId || warden.role === 'chief_warden')
  );

  useEffect(() => {
    let active = true;
    const urlsToRevoke: string[] = [];
    Promise.all([
      fetchComplaintTimeline(complaint.complaintId),
      fetchInternalNotes(complaint.complaintId),
      fetchPrivateAttachments(complaint.complaintId),
    ])
      .then(([hist, noteItems, media]) => {
        if (!active) {
          for (const m of media) URL.revokeObjectURL(m.objectUrl);
          return;
        }
        for (const m of media) urlsToRevoke.push(m.objectUrl);
        setTimeline(hist);
        setNotes(noteItems);
        setAttachments(media);
      })
      .catch(() => {
        if (active) setError('Unable to load full complaint records.');
      });

    return () => {
      active = false;
      for (const u of urlsToRevoke) URL.revokeObjectURL(u);
    };
  }, [complaint.complaintId]);

  const handleResolutionPhotoSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError('');
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;

    const remaining = 3 - newResolutionPhotos.length;
    for (const file of Array.from(files).slice(0, remaining)) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setError('Only JPG, PNG, and WebP images are supported.');
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError('Resolution photograph exceeds 5 MB.');
        continue;
      }
      try {
        const fd = new FormData();
        fd.append('photo', file);
        const resp = await fetch('/api/attachments/process', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        });
        const data = (await resp.json()) as AttachmentUploadPayload & { error?: string };
        if (!resp.ok) throw new Error(data.error || 'Upload failed.');
        setNewResolutionPhotos((prev) => [
          ...prev,
          {
            localId: crypto.randomUUID(),
            name: file.name,
            previewUrl: URL.createObjectURL(file),
            payload: data,
          },
        ]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Photo upload failed.');
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (status === 'Resolved' && resolutionDetails.trim().length < 5) {
      setError('Please enter resolution details before marking the complaint as Resolved.');
      return;
    }

    const chosenStaff = staffList.find((s) => s.staffId === assignedStaffId);
    setSaving(true);
    try {
      const result = await wardenUpdateComplaint({
        complaint,
        warden,
        nextStatus: status,
        nextPriority: priority,
        assignedStaffId: chosenStaff ? chosenStaff.staffId : assignedStaffId,
        assignedStaffName: chosenStaff ? `${chosenStaff.fullName} (${chosenStaff.designation})` : '',
        studentVisibleRemarks: studentRemarks,
        resolutionDetails,
        internalNote,
        resolutionAttachments: newResolutionPhotos.map((p) => p.payload),
      });

      let msg = 'Complaint updated and audit trail saved.';
      if (status === 'Resolved') {
        const ext = result.externalDispatchInfo;
        if (ext && (ext.emailSent || ext.smsSent)) {
          msg = 'Complaint resolved. Private in-app and external notifications dispatched.';
        } else {
          msg =
            'Complaint marked Resolved and private student in-app notification delivered. (External Email/SMS gateways are not configured on server.)';
        }
      }
      setFeedback(msg);
      setInternalNote('');
      setNewResolutionPhotos([]);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating complaint.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#E8DCCF] rounded-xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-lg">
        <div className="sticky top-0 bg-white border-b border-[#E8DCCF] px-6 py-4 flex items-center justify-between gap-4 z-10">
          <div>
            <div className="flex items-center gap-2.5 text-xs text-[#64748B]">
              <span className="font-mono font-bold text-[#A8430C] tabular-nums">
                {complaint.referenceNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span>{hostelName}</span>
              <span aria-hidden="true">·</span>
              <span>Room {complaint.roomNumber}</span>
            </div>
            <h2 className="font-display text-lg font-bold text-[#31251D] mt-0.5">
              {complaint.subject}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-[#E8DCCF] flex items-center justify-center text-[#31251D] hover:bg-[#FFF9F3]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {error}
            </div>
          )}
          {feedback && (
            <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Student & Complaint Immutable Original Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-[#FFF9F3] border border-[#E8DCCF] text-xs">
            <div>
              <p className="text-[#64748B]">Student Resident</p>
              <p className="font-semibold text-[#31251D] mt-0.5">{complaint.studentName}</p>
              <p className="font-mono text-[#A8430C] tabular-nums">{complaint.studentUsn}</p>
            </div>
            <div>
              <p className="text-[#64748B]">Category & Priority</p>
              <p className="font-semibold text-[#31251D] mt-0.5">
                {complaint.category} {complaint.subcategory ? `/ ${complaint.subcategory}` : ''}
              </p>
              <div className="mt-1">
                <PriorityLabel priority={complaint.priority} />
              </div>
            </div>
            <div>
              <p className="text-[#64748B]">Status & Submitted</p>
              <div className="mt-1">
                <StatusLabel status={complaint.status} />
              </div>
              <p className="text-[#64748B] mt-1 tabular-nums">
                {formatFirestoreTimestamp(complaint.createdAt)}
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#31251D] mb-1">
              Original Student Description (Immutable Record)
            </p>
            <div className="p-4 rounded-lg border border-[#E8DCCF] bg-white text-sm text-[#31251D] leading-relaxed whitespace-pre-line">
              {complaint.description}
            </div>
            {complaint.reopenReason && (
              <div className="mt-3 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                <strong>Student Reopen Reason:</strong> {complaint.reopenReason}
              </div>
            )}
          </div>

          {/* Private Uploaded Photographs */}
          {attachments.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[#31251D] mb-2">
                Private Uploaded Photographs ({attachments.length})
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {attachments.map((att) => (
                  <div
                    key={att.attachmentId}
                    className="border border-[#E8DCCF] rounded-lg overflow-hidden bg-[#FFF9F3]"
                  >
                    <img
                      src={att.objectUrl}
                      alt={`${att.kind} photograph`}
                      className="w-full h-32 object-cover"
                    />
                    <div className="px-2.5 py-1 bg-white border-t border-[#E8DCCF] text-[11px] text-[#64748B] flex justify-between">
                      <span>{att.kind === 'resolution' ? 'Resolution' : 'Evidence'}</span>
                      <span className="tabular-nums">{Math.round(att.fileSize / 1024)} KB</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Warden Administrative Action Form */}
          <form onSubmit={handleSave} className="space-y-4 pt-4 border-t border-[#E8DCCF]">
            <h3 className="font-display text-base font-bold text-[#31251D]">
              Warden Action & Assignment
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1">
                  Update Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ComplaintStatus)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm bg-white"
                >
                  {COMPLAINT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1">
                  Review Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm bg-white"
                >
                  <option value="Normal">Normal</option>
                  <option value="Important">Important</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1">
                  Assign Maintenance Staff (Internal)
                </label>
                <select
                  value={assignedStaffId}
                  onChange={(e) => setAssignedStaffId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm bg-white"
                >
                  <option value="">Unassigned</option>
                  {eligibleStaff.map((s) => (
                    <option key={s.staffId} value={s.staffId}>
                      {s.fullName} — {s.designation}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1">
                  Student-Visible Remarks
                </label>
                <textarea
                  rows={3}
                  maxLength={1500}
                  value={studentRemarks}
                  onChange={(e) => setStudentRemarks(e.target.value)}
                  placeholder="Visible to the submitting student on their tracking timeline..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1">
                  Resolution Details (Required when Resolving)
                </label>
                <textarea
                  rows={3}
                  maxLength={1500}
                  value={resolutionDetails}
                  onChange={(e) => setResolutionDetails(e.target.value)}
                  placeholder="Describe repair/action completed before marking Resolved..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#31251D] mb-1">
                <Lock className="w-3.5 h-3.5 text-[#A8430C]" />
                Add Warden-Only Internal Note (Strictly Hidden from Students)
              </label>
              <textarea
                rows={2}
                maxLength={1500}
                value={internalNote}
                onChange={(e) => setInternalNote(e.target.value)}
                placeholder="Internal remarks, vendor/material notes, or follow-up instructions..."
                className="w-full px-3 py-2 rounded-lg border border-[#E8DCCF] bg-[#FFF9F3] text-sm"
              />
            </div>

            {/* Optional Resolution Photos */}
            <div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E8DCCF] bg-[#FFF9F3] text-xs font-semibold text-[#31251D] cursor-pointer hover:bg-[#FCEBD9]">
                <ImagePlus className="w-4 h-4 text-[#A8430C]" />
                Attach Optional Resolution Photo (Max 3)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={newResolutionPhotos.length >= 3}
                  onChange={(e) => {
                    void handleResolutionPhotoSelect(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
              {newResolutionPhotos.length > 0 && (
                <div className="flex flex-wrap gap-3 mt-2">
                  {newResolutionPhotos.map((p) => (
                    <div
                      key={p.localId}
                      className="relative w-28 border border-[#E8DCCF] rounded-lg overflow-hidden"
                    >
                      <img src={p.previewUrl} alt={p.name} className="w-full h-20 object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setNewResolutionPhotos((prev) =>
                            prev.filter((item) => item.localId !== p.localId)
                          )
                        }
                        className="absolute top-1 right-1 bg-white/90 rounded p-1 text-[#B91C1C]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-[#E8DCCF] text-sm font-medium text-[#31251D]"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709] disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving Update...' : 'Save Administrative Update'}
              </button>
            </div>
          </form>

          {/* Warden Internal Notes History */}
          {notes.length > 0 && (
            <div className="pt-4 border-t border-[#E8DCCF]">
              <p className="text-xs font-semibold text-[#31251D] mb-2">
                Internal Warden Notes ({notes.length})
              </p>
              <div className="space-y-2">
                {notes.map((n) => (
                  <div
                    key={n.noteId}
                    className="p-3 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] text-xs flex justify-between gap-3"
                  >
                    <div>
                      <p className="text-[#31251D]">{n.note}</p>
                      <p className="text-[11px] text-[#64748B] mt-1">— {n.authorName}</p>
                    </div>
                    <span className="text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                      {formatFirestoreTimestamp(n.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Status History */}
          <div className="pt-4 border-t border-[#E8DCCF]">
            <p className="text-xs font-semibold text-[#31251D] mb-2">Status Change History</p>
            <div className="space-y-2">
              {timeline.map((h) => (
                <div
                  key={h.historyId}
                  className="p-3 rounded-lg border border-[#E8DCCF] text-xs flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-[#31251D]">
                      <Clock className="w-3.5 h-3.5 text-[#A8430C]" />
                      <span>
                        {h.previousStatus ? `${h.previousStatus} → ${h.newStatus}` : h.newStatus}
                      </span>
                    </div>
                    {h.studentRemarks && <p className="text-[#64748B] mt-1">{h.studentRemarks}</p>}
                  </div>
                  <span className="text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                    {formatFirestoreTimestamp(h.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
