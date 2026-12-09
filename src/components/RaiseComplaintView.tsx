import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FilePlus2,
  ImagePlus,
  Lock,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { COMPLAINT_CATEGORIES, INSTITUTION_INFO } from '../data/officialHostels';
import { auth } from '../lib/firebase';
import {
  AttachmentUploadPayload,
  submitStudentComplaint,
} from '../lib/firestoreService';
import type { ComplaintPriority, ComplaintRecord, HostelRecord } from '../types/hostelcare';
import type { AppView } from './InstitutionalHeader';
import { CollegeLogo } from './CollegeLogo';
import { StatusLabel } from './StatusIndicator';

interface RaiseComplaintViewProps {
  hostels: HostelRecord[];
  initialHostelId?: string;
  onNavigate: (view: AppView, refNumber?: string) => void;
}

interface PendingImage {
  localId: string;
  name: string;
  previewUrl: string;
  progress: 'uploading' | 'ready' | 'error';
  errorMsg?: string;
  payload?: AttachmentUploadPayload;
}

export function RaiseComplaintView({
  hostels,
  initialHostelId,
  onNavigate,
}: RaiseComplaintViewProps) {
  const { profile } = useAuth();

  const [hostelId, setHostelId] = useState(
    profile?.hostelId || initialHostelId || hostels[0]?.hostelId || 'visvesvaraya'
  );
  const [roomNumber, setRoomNumber] = useState(profile?.roomNumber || '');
  const [category, setCategory] = useState(COMPLAINT_CATEGORIES[0].category);
  const [subcategory, setSubcategory] = useState(COMPLAINT_CATEGORIES[0].subcategories[0]);
  const [priority, setPriority] = useState<ComplaintPriority>('Normal');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  const [images, setImages] = useState<PendingImage[]>([]);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<ComplaintRecord | null>(null);
  const [copied, setCopied] = useState(false);

  const subcategories = useMemo(() => {
    return (
      COMPLAINT_CATEGORIES.find((c) => c.category === category)?.subcategories || ['General']
    );
  }, [category]);

  const handleCategoryChange = (nextCat: string) => {
    setCategory(nextCat);
    const nextSubs = COMPLAINT_CATEGORIES.find((c) => c.category === nextCat)?.subcategories || [];
    setSubcategory(nextSubs[0] || '');
  };

  if (!profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-8 text-center">
          <Lock className="w-10 h-10 text-[#A8430C] mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-[#31251D]">
            Student Authentication Required
          </h1>
          <p className="text-sm text-[#64748B] mt-2 leading-relaxed">
            Please sign in with your verified student account to submit a confidential hostel
            complaint linked to your USN.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('student-login')}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
          >
            Sign In as Student
          </button>
        </div>
      </div>
    );
  }

  if (profile.role !== 'student') {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-[#A8430C] mx-auto mb-3" />
          <h1 className="font-display text-xl font-bold text-[#31251D]">
            Warden Session Active
          </h1>
          <p className="text-sm text-[#64748B] mt-2">
            You are currently signed in with a Warden account. Only verified student residents can
            submit student complaints.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('warden-dashboard')}
            className="mt-6 px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
          >
            Return to Warden Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (profile.verificationStatus !== 'approved' || profile.accountStatus !== 'active') {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-8">
          <div className="flex items-center gap-3 text-[#A16207] mb-3">
            <Clock className="w-6 h-6 shrink-0" />
            <h1 className="font-display text-xl font-bold text-[#31251D]">
              Account Verification Pending
            </h1>
          </div>
          <p className="text-sm text-[#64748B] leading-relaxed">
            Your student profile (<span className="font-mono font-semibold">{profile.usn}</span>)
            currently has status{' '}
            <span className="font-semibold text-[#31251D]">{profile.verificationStatus}</span>.
            Once your hostel warden verifies your residency, you can submit and track complaints.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('student-dashboard')}
            className="mt-6 px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
          >
            Go to Student Dashboard
          </button>
        </div>
      </div>
    );
  }

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');

    const remainingSlots = 5 - images.length;
    if (remainingSlots <= 0) {
      setError('You can attach up to 5 photographs per complaint.');
      return;
    }

    const chosen = Array.from(fileList).slice(0, remainingSlots);
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) {
      setError('Session expired. Please sign in again.');
      return;
    }

    for (const file of chosen) {
      const localId = crypto.randomUUID();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setError(`"${file.name}" rejected: only JPG, JPEG, PNG, and WebP images are supported.`);
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError(`"${file.name}" exceeds the 5 MB maximum file size limit.`);
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      setImages((prev) => [
        ...prev,
        { localId, name: file.name, previewUrl, progress: 'uploading' },
      ]);

      try {
        const formData = new FormData();
        formData.append('photo', file);
        const resp = await fetch('/api/attachments/process', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` },
          body: formData,
        });
        const data = (await resp.json()) as AttachmentUploadPayload & { error?: string };
        if (!resp.ok) {
          throw new Error(data.error || 'Image validation failed on server.');
        }
        setImages((prev) =>
          prev.map((img) =>
            img.localId === localId ? { ...img, progress: 'ready', payload: data } : img
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        setImages((prev) =>
          prev.map((img) =>
            img.localId === localId ? { ...img, progress: 'error', errorMsg: msg } : img
          )
        );
      }
    }
  };

  const removeImage = (localId: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.localId !== localId);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (images.some((i) => i.progress === 'uploading')) {
      setError('Please wait for all photographs to finish secure upload and metadata stripping.');
      return;
    }
    if (images.some((i) => i.progress === 'error')) {
      setError('Please remove failed photographs before submitting.');
      return;
    }
    if (subject.trim().length < 3) {
      setError('Please provide a clear complaint subject (minimum 3 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please describe the hostel issue in detail (minimum 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Authentication expired. Please sign in again.');

      const prepareResp = await fetch('/api/complaints/prepare', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          hostelId,
          roomNumber: roomNumber.trim() || profile.roomNumber,
          category,
          subcategory,
          subject: subject.trim(),
          description: description.trim(),
          priority,
          idempotencyKey,
        }),
      });

      const prepared = (await prepareResp.json()) as {
        complaintId: string;
        referenceNumber: string;
        sanitized?: {
          hostelId: string;
          roomNumber: string;
          category: string;
          subcategory: string;
          subject: string;
          description: string;
          priority: ComplaintPriority;
        };
        error?: string;
      };

      if (!prepareResp.ok || !prepared.sanitized) {
        throw new Error(prepared.error || 'Could not validate complaint submission.');
      }

      const readyAttachments = images
        .map((i) => i.payload)
        .filter((p): p is AttachmentUploadPayload => Boolean(p));

      const created = await submitStudentComplaint({
        student: profile,
        complaintId: prepared.complaintId,
        referenceNumber: prepared.referenceNumber,
        hostelId: prepared.sanitized.hostelId,
        roomNumber: prepared.sanitized.roomNumber,
        category: prepared.sanitized.category,
        subcategory: prepared.sanitized.subcategory,
        subject: prepared.sanitized.subject,
        description: prepared.sanitized.description,
        priority: prepared.sanitized.priority,
        attachments: readyAttachments,
      });

      setSubmittedRecord(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRecord) {
    return (
      <div className="bg-[#FFF9F3] min-h-[calc(100vh-180px)] py-12 px-4">
        <div className="max-w-xl mx-auto bg-white border border-[#E8DCCF] rounded-xl p-6 sm:p-8">
          <div className="flex items-center gap-3.5 pb-4 mb-5 border-b border-[#E8DCCF]">
            <CollegeLogo priority className="h-14 w-auto" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#31251D] leading-snug">
                {INSTITUTION_INFO.fullCollegeName}
              </p>
              <p className="text-xs font-semibold text-[#A8430C] mt-0.5">
                {INSTITUTION_INFO.platformName} · Official Complaint Receipt
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-[#15803D] mb-4">
            <CheckCircle2 className="w-7 h-7 shrink-0" />
            <h1 className="font-display text-2xl font-bold text-[#31251D]">
              Complaint Registered Successfully
            </h1>
          </div>
          <p className="text-sm text-[#64748B] leading-relaxed mb-6">
            Your complaint and private evidence photographs have been securely stored and routed to
            your hostel block warden.
          </p>

          <div className="bg-[#FFF9F3] border border-[#E8DCCF] rounded-xl p-5 space-y-3 mb-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#64748B]">Unique Complaint Number</span>
              <span className="font-mono text-base font-bold text-[#A8430C] tabular-nums">
                {submittedRecord.referenceNumber}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#64748B]">Submission Date & Time</span>
              <span className="text-xs font-medium text-[#31251D] tabular-nums">
                {new Date().toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#64748B]">Current Status</span>
              <StatusLabel status={submittedRecord.status} />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(submittedRecord.referenceNumber);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E8DCCF] bg-white text-sm font-medium text-[#31251D] hover:bg-[#FFF9F3]"
            >
              {copied ? <Check className="w-4 h-4 text-[#15803D]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied Number' : 'Copy Complaint Number'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track-complaint', submittedRecord.referenceNumber)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
            >
              <Search className="w-4 h-4" />
              Track Complaint
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FFF9F3] min-h-[calc(100vh-180px)] py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        {/* Emergency safety instruction */}
        <div className="mb-6 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-[#31251D] leading-relaxed">
            <span className="font-semibold text-[#B91C1C]">Emergency Safety Notice:</span> For
            serious safety, medical, fire, or live electrical hazards, contact your authorized hostel
            warden or emergency services immediately instead of waiting for an online complaint
            response.
          </div>
        </div>

        <div className="bg-white border border-[#E8DCCF] rounded-xl p-6 sm:p-8 shadow-xs">
          <div className="mb-6 pb-5 border-b border-[#E8DCCF]">
            <p className="text-xs font-semibold text-[#A8430C] mb-1">
              Confidential Student Grievance Submission
            </p>
            <h1 className="font-display text-2xl font-bold text-[#31251D]">
              Raise a Hostel Complaint
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Your identity is automatically populated from your verified resident profile.
            </p>
          </div>

          {error && (
            <div className="mb-5 p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Verified profile snapshot */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF]">
              <div>
                <label className="block text-[11px] font-medium text-[#64748B]">
                  Student Name (Verified)
                </label>
                <p className="text-sm font-semibold text-[#31251D] mt-0.5">{profile.fullName}</p>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#64748B]">
                  Institutional USN (Locked)
                </label>
                <p className="text-sm font-mono font-semibold text-[#31251D] mt-0.5 tabular-nums">
                  {profile.usn}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                  Hostel Block *
                </label>
                <select
                  value={hostelId}
                  onChange={(e) => setHostelId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D] bg-white focus:outline-none focus:border-[#A8430C]"
                >
                  {hostels.map((h) => (
                    <option key={h.hostelId} value={h.hostelId}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                  Room Number *
                </label>
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D] focus:outline-none focus:border-[#A8430C]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                  Complaint Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D] bg-white focus:outline-none focus:border-[#A8430C]"
                >
                  {COMPLAINT_CATEGORIES.map((c) => (
                    <option key={c.category} value={c.category}>
                      {c.category}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                  Subcategory
                </label>
                <select
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D] bg-white focus:outline-none focus:border-[#A8430C]"
                >
                  {subcategories.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                Priority Level *
              </label>
              <div className="inline-flex p-1 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] gap-1">
                {(['Normal', 'Important', 'Urgent'] as ComplaintPriority[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      priority === p
                        ? 'bg-[#A8430C] text-white'
                        : 'text-[#64748B] hover:text-[#31251D]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                Complaint Subject *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={140}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue (e.g., Ceiling fan regulator sparking in Room 214)"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D] focus:outline-none focus:border-[#A8430C]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                Detailed Complaint Description *
              </label>
              <textarea
                required
                rows={4}
                minLength={10}
                maxLength={2500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe exact location, duration of the issue, and any observations helpful for maintenance staff..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D] focus:outline-none focus:border-[#A8430C]"
              />
            </div>

            {/* Private Photo Upload Section */}
            <div className="pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label className="text-xs font-semibold text-[#31251D]">
                  Evidence Photographs (Optional · Up to 5 · JPG, PNG, WebP · Max 5 MB each)
                </label>
                <span className="text-[11px] text-[#64748B] tabular-nums">
                  {images.length}/5 attached
                </span>
              </div>

              <div className="flex flex-wrap gap-2.5 mb-3">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D65C13] bg-[#FFF9F3] text-xs font-semibold text-[#A8430C] cursor-pointer hover:bg-[#FCEBD9] transition-colors">
                  <ImagePlus className="w-4 h-4" />
                  Select Photographs
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={images.length >= 5}
                    onChange={(e) => {
                      void handleFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>

                <label className="sm:hidden inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E8DCCF] bg-white text-xs font-semibold text-[#31251D] cursor-pointer">
                  <Camera className="w-4 h-4 text-[#A8430C]" />
                  Capture with Camera
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={images.length >= 5}
                    onChange={(e) => {
                      void handleFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
                  {images.map((img) => (
                    <div
                      key={img.localId}
                      className="relative border border-[#E8DCCF] rounded-lg overflow-hidden bg-[#FFF9F3]"
                    >
                      <img
                        src={img.previewUrl}
                        alt={img.name}
                        className="w-full h-28 object-cover"
                      />
                      <div className="p-2 flex items-center justify-between gap-2 bg-white border-t border-[#E8DCCF]">
                        <span className="text-[11px] truncate text-[#31251D]">
                          {img.progress === 'uploading' && 'Stripping EXIF & optimizing...'}
                          {img.progress === 'ready' && 'Private · EXIF stripped'}
                          {img.progress === 'error' && (img.errorMsg || 'Failed')}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeImage(img.localId)}
                          className="text-[#B91C1C] hover:bg-[#FEF2F2] p-1 rounded"
                          aria-label={`Remove ${img.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-[#64748B] mt-2">
                Uploaded images are validated on the server, stripped of location (EXIF/GPS)
                metadata, and stored privately for only you and your authorized warden.
              </p>
            </div>

            <div className="pt-4 border-t border-[#E8DCCF] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => onNavigate('student-dashboard')}
                className="px-4 py-2.5 rounded-lg border border-[#E8DCCF] text-sm font-medium text-[#31251D] hover:bg-[#FFF9F3]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709] disabled:opacity-60 transition-colors"
              >
                <FilePlus2 className="w-4 h-4" />
                {submitting ? 'Submitting Complaint...' : 'Submit Complaint'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
