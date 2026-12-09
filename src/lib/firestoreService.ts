import {
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  BOOTSTRAP_CHIEF_WARDEN_EMAIL,
  OFFICIAL_CONTACTS,
  OFFICIAL_HOSTELS,
} from '../data/officialHostels';
import type {
  ApprovedResident,
  AuditLogRecord,
  ComplaintPriority,
  ComplaintRecord,
  ComplaintStatus,
  HostelContactRecord,
  HostelRecord,
  InternalNoteEntry,
  NotificationRecord,
  StaffRecord,
  StatusHistoryEntry,
  UserProfile,
  WardenAllowlistEntry,
} from '../types/hostelcare';

export interface AttachmentUploadPayload {
  attachmentId: string;
  mimeType: 'image/webp' | 'image/jpeg' | 'image/png';
  fileSize: number;
  width: number;
  height: number;
  base64: string;
}

export interface DecodedAttachment {
  attachmentId: string;
  kind: 'evidence' | 'resolution';
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
  objectUrl: string;
  createdAt?: unknown;
}

function makeId(prefix: string): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function formatFirestoreTimestamp(ts: unknown): string {
  if (!ts) return '—';
  let date: Date | null = null;
  if (ts instanceof Timestamp) {
    date = ts.toDate();
  } else if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'string' || typeof ts === 'number') {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toDateMs(ts: unknown): number {
  if (!ts) return 0;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const t = new Date(ts).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

// ============================================================================
// Public Hostels & Contacts
// ============================================================================
export async function fetchPublicHostels(): Promise<HostelRecord[]> {
  try {
    const q = query(collection(db, 'hostels'), where('active', '==', true), limit(20));
    const snap = await getDocs(q);
    if (snap.empty) return OFFICIAL_HOSTELS;
    const list = snap.docs.map((d) => d.data() as HostelRecord);
    const orderMap = new Map(OFFICIAL_HOSTELS.map((h, i) => [h.hostelId, i]));
    return list.sort((a, b) => (orderMap.get(a.hostelId) ?? 99) - (orderMap.get(b.hostelId) ?? 99));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'hostels');
  }
}

export async function fetchPublicContacts(): Promise<HostelContactRecord[]> {
  try {
    const q = query(
      collection(db, 'hostel_contacts'),
      where('isPublic', '==', true),
      limit(30)
    );
    const snap = await getDocs(q);
    if (snap.empty) return OFFICIAL_CONTACTS;
    const list = snap.docs.map((d) => d.data() as HostelContactRecord);
    return list.sort((a, b) => a.displayOrder - b.displayOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'hostel_contacts');
  }
}

export async function initializeOfficialHostelsAndContacts(actorUid: string): Promise<void> {
  try {
    const existingHostels = await getDocs(query(collection(db, 'hostels'), limit(1)));
    const batch = writeBatch(db);
    if (existingHostels.empty) {
      for (const hostel of OFFICIAL_HOSTELS) {
        batch.set(doc(db, 'hostels', hostel.hostelId), {
          ...hostel,
          updatedAt: serverTimestamp(),
          updatedBy: actorUid,
        });
      }
    }
    const existingContacts = await getDocs(query(collection(db, 'hostel_contacts'), limit(1)));
    if (existingContacts.empty) {
      for (const contact of OFFICIAL_CONTACTS) {
        batch.set(doc(db, 'hostel_contacts', contact.contactId), {
          ...contact,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'hostels');
  }
}

export async function updateHostelInfo(
  hostel: HostelRecord,
  actorUid: string,
  actorRole: 'warden' | 'chief_warden'
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'hostels', hostel.hostelId), {
      name: hostel.name.trim().slice(0, 140),
      facilities: hostel.facilities.slice(0, 20),
      wardenName: hostel.wardenName.trim().slice(0, 100),
      wardenDesignation: hostel.wardenDesignation.trim().slice(0, 100),
      wardenPhone: hostel.wardenPhone.trim().slice(0, 24),
      officePhone: hostel.officePhone.trim().slice(0, 24),
      officeEmail: hostel.officeEmail.trim().slice(0, 120),
      officeTimings: hostel.officeTimings.trim().slice(0, 120),
      imageUrl: hostel.imageUrl.trim().slice(0, 300),
      isIllustration: Boolean(hostel.isIllustration),
      active: Boolean(hostel.active),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
    const auditId = makeId('aud');
    batch.set(doc(db, 'audit_logs', auditId), {
      auditId,
      actorUid,
      actorRole,
      hostelId: hostel.hostelId,
      action: 'HOSTEL_UPDATED',
      targetPath: `hostels/${hostel.hostelId}`,
      summary: `Updated hostel information & warden contact for ${hostel.name}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hostels/${hostel.hostelId}`);
  }
}

// ============================================================================
// Authentication, Warden Allowlist & Student Registration
// ============================================================================
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function getWardenAllowlistByEmail(
  emailLower: string
): Promise<WardenAllowlistEntry | null> {
  try {
    const snap = await getDoc(doc(db, 'warden_allowlist', emailLower));
    return snap.exists() ? (snap.data() as WardenAllowlistEntry) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `warden_allowlist/${emailLower}`);
  }
}

export async function registerStudentAccount(input: {
  uid: string;
  email: string;
  fullName: string;
  usn: string;
  mobile: string;
  hostelId: string;
  roomNumber: string;
}): Promise<UserProfile> {
  const normalizedUsn = input.usn.trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
  const emailLower = input.email.trim().toLowerCase();

  // Check if USN is pre-approved by warden in approved_residents
  let autoApproved = false;
  try {
    const approvedSnap = await getDoc(doc(db, 'approved_residents', normalizedUsn));
    if (approvedSnap.exists()) {
      const resident = approvedSnap.data() as ApprovedResident;
      if (resident.active && resident.emailLower.toLowerCase() === emailLower) {
        autoApproved = true;
      }
    }
  } catch {
    // Not pre-approved or no read permission when email doesn't match
    autoApproved = false;
  }

  const verificationStatus = autoApproved ? 'approved' : 'pending';
  const profile: UserProfile = {
    uid: input.uid,
    fullName: input.fullName.trim().slice(0, 100),
    usn: normalizedUsn,
    mobile: input.mobile.trim().slice(0, 16),
    email: emailLower,
    role: 'student',
    accountStatus: 'active',
    verificationStatus,
    hostelId: input.hostelId,
    roomNumber: input.roomNumber.trim().slice(0, 20),
    assignedHostelIds: [],
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', input.uid), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'usn_registry', normalizedUsn), {
      usn: normalizedUsn,
      uid: input.uid,
      hostelId: input.hostelId,
      createdAt: serverTimestamp(),
    });
    const auditId = makeId('aud');
    batch.set(doc(db, 'audit_logs', auditId), {
      auditId,
      actorUid: input.uid,
      actorRole: 'student',
      hostelId: input.hostelId,
      action: autoApproved ? 'STUDENT_REGISTERED_AUTO_APPROVED' : 'STUDENT_REGISTERED_PENDING',
      targetPath: `users/${input.uid}`,
      summary: `Student ${normalizedUsn} registered (${verificationStatus})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${input.uid}`);
  }
}

export async function updateStudentOwnProfile(
  uid: string,
  updates: { fullName: string; mobile: string; hostelId: string; roomNumber: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: updates.fullName.trim().slice(0, 100),
      mobile: updates.mobile.trim().slice(0, 16),
      hostelId: updates.hostelId,
      roomNumber: updates.roomNumber.trim().slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function ensureWardenProfileInitialized(
  uid: string,
  email: string,
  displayName: string
): Promise<UserProfile> {
  const emailLower = email.trim().toLowerCase();
  const isBootstrap = emailLower === BOOTSTRAP_CHIEF_WARDEN_EMAIL;

  let role: 'warden' | 'chief_warden' = isBootstrap ? 'chief_warden' : 'warden';
  let assignedHostelIds: string[] = isBootstrap
    ? ['visvesvaraya', 'netaji', 'malaprabha', 'pg-boys']
    : [];
  let fullName = displayName || 'Hostel Warden';

  if (!isBootstrap) {
    const allow = await getWardenAllowlistByEmail(emailLower);
    if (!allow || !allow.active) {
      throw new Error(
        'This account is not authorized as a BEC Hostel Warden. Please contact the Chief Warden.'
      );
    }
    role = allow.role;
    assignedHostelIds = allow.assignedHostelIds;
    fullName = allow.fullName;
  }

  const existing = await getUserProfile(uid);
  if (existing) {
    return existing;
  }

  const profile: UserProfile = {
    uid,
    fullName: fullName.slice(0, 100),
    usn: '',
    mobile: '+91 94486 93600',
    email: emailLower,
    role,
    accountStatus: 'active',
    verificationStatus: 'approved',
    hostelId: assignedHostelIds[0] || 'visvesvaraya',
    roomNumber: 'Warden Office',
    assignedHostelIds,
  };

  try {
    await setDoc(doc(db, 'users', uid), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (isBootstrap) {
      await initializeOfficialHostelsAndContacts(uid);
    }
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }
}

// ============================================================================
// Complaints (Student Create, Track, Confirm/Reopen + Warden Management)
// ============================================================================
export async function submitStudentComplaint(params: {
  student: UserProfile;
  complaintId: string;
  referenceNumber: string;
  hostelId: string;
  roomNumber: string;
  category: string;
  subcategory: string;
  subject: string;
  description: string;
  priority: ComplaintPriority;
  attachments: AttachmentUploadPayload[];
}): Promise<ComplaintRecord> {
  const { student, complaintId, referenceNumber } = params;
  const record: ComplaintRecord = {
    complaintId,
    referenceNumber,
    studentUid: student.uid,
    studentName: student.fullName,
    studentUsn: student.usn,
    hostelId: params.hostelId,
    roomNumber: params.roomNumber,
    category: params.category,
    subcategory: params.subcategory,
    subject: params.subject,
    description: params.description,
    priority: params.priority,
    status: 'Submitted',
    assignedStaffId: '',
    assignedStaffName: '',
    studentVisibleRemarks: '',
    resolutionDetails: '',
    reopenReason: '',
    attachmentCount: params.attachments.length,
    resolutionAttachmentCount: 0,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'complaints', complaintId), {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'complaint_refs', referenceNumber), {
      referenceNumber,
      complaintId,
      studentUid: student.uid,
      hostelId: params.hostelId,
      createdAt: serverTimestamp(),
    });
    const historyId = makeId('hist');
    batch.set(doc(db, 'complaints', complaintId, 'status_history', historyId), {
      historyId,
      complaintId,
      hostelId: params.hostelId,
      studentUid: student.uid,
      previousStatus: '',
      newStatus: 'Submitted',
      updatedByUid: student.uid,
      updatedByName: student.fullName,
      updatedByRole: 'student',
      studentRemarks: 'Complaint submitted via BEC HostelCare student portal.',
      createdAt: serverTimestamp(),
    });

    for (const att of params.attachments) {
      batch.set(doc(db, 'complaints', complaintId, 'private_attachments', att.attachmentId), {
        attachmentId: att.attachmentId,
        complaintId,
        hostelId: params.hostelId,
        studentUid: student.uid,
        uploadedByUid: student.uid,
        kind: 'evidence',
        mimeType: att.mimeType,
        fileSize: att.fileSize,
        width: att.width,
        height: att.height,
        content: Bytes.fromUint8Array(base64ToUint8Array(att.base64)),
        createdAt: serverTimestamp(),
      });
    }

    const notifId = makeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      notificationId: notifId,
      recipientType: 'warden',
      recipientUid: '',
      hostelId: params.hostelId,
      complaintId,
      referenceNumber,
      title: `New ${params.priority} Complaint · ${referenceNumber}`,
      message: `${params.category} reported in Room ${params.roomNumber}: ${params.subject}`,
      read: false,
      createdAt: serverTimestamp(),
    });

    const auditId = makeId('aud');
    batch.set(doc(db, 'audit_logs', auditId), {
      auditId,
      actorUid: student.uid,
      actorRole: 'student',
      hostelId: params.hostelId,
      action: 'COMPLAINT_SUBMITTED',
      targetPath: `complaints/${complaintId}`,
      summary: `Submitted ${referenceNumber} (${params.category}, ${params.priority})`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `complaints/${complaintId}`);
  }
}

export async function fetchStudentComplaints(studentUid: string): Promise<ComplaintRecord[]> {
  try {
    const q = query(
      collection(db, 'complaints'),
      where('studentUid', '==', studentUid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ComplaintRecord)
      .sort((a, b) => toDateMs(b.createdAt) - toDateMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaints');
  }
}

export async function fetchComplaintByReferenceForAuthorizedUser(
  referenceNumber: string
): Promise<ComplaintRecord | null> {
  const refUpper = referenceNumber.trim().toUpperCase();
  try {
    const refSnap = await getDoc(doc(db, 'complaint_refs', refUpper));
    if (!refSnap.exists()) return null;
    const { complaintId } = refSnap.data() as { complaintId: string };
    const cmpSnap = await getDoc(doc(db, 'complaints', complaintId));
    return cmpSnap.exists() ? (cmpSnap.data() as ComplaintRecord) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `complaint_refs/${refUpper}`);
  }
}

export async function fetchComplaintTimeline(complaintId: string): Promise<StatusHistoryEntry[]> {
  try {
    const q = query(
      collection(db, 'complaints', complaintId, 'status_history'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StatusHistoryEntry);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.LIST,
      `complaints/${complaintId}/status_history`
    );
  }
}

export async function fetchPrivateAttachments(complaintId: string): Promise<DecodedAttachment[]> {
  try {
    const q = query(
      collection(db, 'complaints', complaintId, 'private_attachments'),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data() as {
        attachmentId: string;
        kind: 'evidence' | 'resolution';
        mimeType: string;
        fileSize: number;
        width: number;
        height: number;
        content: Bytes;
        createdAt?: unknown;
      };
      const uint8 = raw.content.toUint8Array();
      const copy = new Uint8Array(uint8.byteLength);
      copy.set(uint8);
      const blob = new Blob([copy.buffer], { type: raw.mimeType });
      return {
        attachmentId: raw.attachmentId,
        kind: raw.kind,
        mimeType: raw.mimeType,
        fileSize: raw.fileSize,
        width: raw.width,
        height: raw.height,
        objectUrl: URL.createObjectURL(blob),
        createdAt: raw.createdAt,
      };
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.LIST,
      `complaints/${complaintId}/private_attachments`
    );
  }
}

export async function studentConfirmComplaintClosed(
  complaint: ComplaintRecord,
  student: UserProfile
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'complaints', complaint.complaintId), {
      status: 'Closed',
      closedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const historyId = makeId('hist');
    batch.set(doc(db, 'complaints', complaint.complaintId, 'status_history', historyId), {
      historyId,
      complaintId: complaint.complaintId,
      hostelId: complaint.hostelId,
      studentUid: complaint.studentUid,
      previousStatus: complaint.status,
      newStatus: 'Closed',
      updatedByUid: student.uid,
      updatedByName: student.fullName,
      updatedByRole: 'student',
      studentRemarks: 'Student confirmed that the hostel issue has been satisfactorily resolved.',
      createdAt: serverTimestamp(),
    });
    const auditId = makeId('aud');
    batch.set(doc(db, 'audit_logs', auditId), {
      auditId,
      actorUid: student.uid,
      actorRole: 'student',
      hostelId: complaint.hostelId,
      action: 'COMPLAINT_CLOSED_BY_STUDENT',
      targetPath: `complaints/${complaint.complaintId}`,
      summary: `Student confirmed resolution and closed ${complaint.referenceNumber}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.complaintId}`);
  }
}

export async function studentReopenComplaint(
  complaint: ComplaintRecord,
  student: UserProfile,
  reason: string
): Promise<void> {
  const cleanReason = reason.trim().slice(0, 800);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'complaints', complaint.complaintId), {
      status: 'Reopened',
      reopenReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
    const historyId = makeId('hist');
    batch.set(doc(db, 'complaints', complaint.complaintId, 'status_history', historyId), {
      historyId,
      complaintId: complaint.complaintId,
      hostelId: complaint.hostelId,
      studentUid: complaint.studentUid,
      previousStatus: complaint.status,
      newStatus: 'Reopened',
      updatedByUid: student.uid,
      updatedByName: student.fullName,
      updatedByRole: 'student',
      studentRemarks: `Student reported issue persists: ${cleanReason}`,
      createdAt: serverTimestamp(),
    });
    const notifId = makeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      notificationId: notifId,
      recipientType: 'warden',
      recipientUid: '',
      hostelId: complaint.hostelId,
      complaintId: complaint.complaintId,
      referenceNumber: complaint.referenceNumber,
      title: `Complaint Reopened · ${complaint.referenceNumber}`,
      message: `Resident ${student.usn} reopened ${complaint.referenceNumber}: ${cleanReason.slice(0, 140)}`,
      read: false,
      createdAt: serverTimestamp(),
    });
    const auditId = makeId('aud');
    batch.set(doc(db, 'audit_logs', auditId), {
      auditId,
      actorUid: student.uid,
      actorRole: 'student',
      hostelId: complaint.hostelId,
      action: 'COMPLAINT_REOPENED_BY_STUDENT',
      targetPath: `complaints/${complaint.complaintId}`,
      summary: `Student reopened ${complaint.referenceNumber}: ${cleanReason.slice(0, 100)}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.complaintId}`);
  }
}

// ============================================================================
// Warden Operations (Scoped to Authorized Hostel IDs)
// ============================================================================
export async function fetchAuthorizedComplaints(
  hostelIds: string[],
  isChief: boolean
): Promise<ComplaintRecord[]> {
  try {
    if (isChief) {
      const q = query(collection(db, 'complaints'), limit(250));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => d.data() as ComplaintRecord)
        .sort((a, b) => toDateMs(b.createdAt) - toDateMs(a.createdAt));
    }
    if (hostelIds.length === 0) return [];
    const results: ComplaintRecord[] = [];
    for (const hid of hostelIds.slice(0, 10)) {
      const q = query(collection(db, 'complaints'), where('hostelId', '==', hid), limit(150));
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        results.push(d.data() as ComplaintRecord);
      }
    }
    return results.sort((a, b) => toDateMs(b.createdAt) - toDateMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaints');
  }
}

export async function fetchInternalNotes(complaintId: string): Promise<InternalNoteEntry[]> {
  try {
    const q = query(
      collection(db, 'complaints', complaintId, 'internal_notes'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as InternalNoteEntry);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.LIST,
      `complaints/${complaintId}/internal_notes`
    );
  }
}

export async function wardenUpdateComplaint(params: {
  complaint: ComplaintRecord;
  warden: UserProfile;
  nextStatus: ComplaintStatus;
  nextPriority: ComplaintPriority;
  assignedStaffId: string;
  assignedStaffName: string;
  studentVisibleRemarks: string;
  resolutionDetails: string;
  internalNote: string;
  resolutionAttachments: AttachmentUploadPayload[];
}): Promise<{ externalDispatchInfo?: { emailSent: boolean; smsSent: boolean; configured: { email: boolean; sms: boolean } } }> {
  const { complaint, warden } = params;
  const isResolving = params.nextStatus === 'Resolved' && complaint.status !== 'Resolved';

  try {
    const batch = writeBatch(db);
    const updatePayload: Record<string, unknown> = {
      status: params.nextStatus,
      priority: params.nextPriority,
      assignedStaffId: params.assignedStaffId.trim().slice(0, 64),
      assignedStaffName: params.assignedStaffName.trim().slice(0, 100),
      studentVisibleRemarks: params.studentVisibleRemarks.trim().slice(0, 1500),
      resolutionDetails: params.resolutionDetails.trim().slice(0, 1500),
      resolutionAttachmentCount:
        (complaint.resolutionAttachmentCount || 0) + params.resolutionAttachments.length,
      updatedAt: serverTimestamp(),
    };
    if (isResolving) {
      updatePayload.resolvedAt = serverTimestamp();
    }

    batch.update(doc(db, 'complaints', complaint.complaintId), updatePayload);

    const historyId = makeId('hist');
    batch.set(doc(db, 'complaints', complaint.complaintId, 'status_history', historyId), {
      historyId,
      complaintId: complaint.complaintId,
      hostelId: complaint.hostelId,
      studentUid: complaint.studentUid,
      previousStatus: complaint.status,
      newStatus: params.nextStatus,
      updatedByUid: warden.uid,
      updatedByName: warden.fullName,
      updatedByRole: warden.role,
      studentRemarks:
        params.nextStatus === 'Resolved'
          ? params.resolutionDetails.trim() || params.studentVisibleRemarks.trim() || 'Resolved by hostel administration.'
          : params.studentVisibleRemarks.trim() || `Status updated to ${params.nextStatus}`,
      createdAt: serverTimestamp(),
    });

    if (params.internalNote.trim()) {
      const noteId = makeId('note');
      batch.set(doc(db, 'complaints', complaint.complaintId, 'internal_notes', noteId), {
        noteId,
        complaintId: complaint.complaintId,
        hostelId: complaint.hostelId,
        authorUid: warden.uid,
        authorName: warden.fullName,
        note: params.internalNote.trim().slice(0, 1500),
        createdAt: serverTimestamp(),
      });
    }

    for (const att of params.resolutionAttachments) {
      batch.set(
        doc(db, 'complaints', complaint.complaintId, 'private_attachments', att.attachmentId),
        {
          attachmentId: att.attachmentId,
          complaintId: complaint.complaintId,
          hostelId: complaint.hostelId,
          studentUid: complaint.studentUid,
          uploadedByUid: warden.uid,
          kind: 'resolution',
          mimeType: att.mimeType,
          fileSize: att.fileSize,
          width: att.width,
          height: att.height,
          content: Bytes.fromUint8Array(base64ToUint8Array(att.base64)),
          createdAt: serverTimestamp(),
        }
      );
    }

    // Create private student notification on status change or resolution
    if (
      params.nextStatus !== complaint.status ||
      params.studentVisibleRemarks.trim() !== complaint.studentVisibleRemarks.trim()
    ) {
      const notifId = makeId('ntf');
      const message =
        params.nextStatus === 'Resolved'
          ? `Dear Student, your hostel complaint ${complaint.referenceNumber} has been resolved by the hostel administration. Please sign in to BEC HostelCare to view the resolution details.`
          : `Complaint ${complaint.referenceNumber} status updated to ${params.nextStatus}.${
              params.studentVisibleRemarks.trim()
                ? ` Remarks: ${params.studentVisibleRemarks.trim().slice(0, 200)}`
                : ''
            }`;
      batch.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        recipientType: 'student',
        recipientUid: complaint.studentUid,
        hostelId: complaint.hostelId,
        complaintId: complaint.complaintId,
        referenceNumber: complaint.referenceNumber,
        title:
          params.nextStatus === 'Resolved'
            ? `Complaint Resolved · ${complaint.referenceNumber}`
            : `Status Update (${params.nextStatus}) · ${complaint.referenceNumber}`,
        message: message.slice(0, 600),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    const auditId = makeId('aud');
    batch.set(doc(db, 'audit_logs', auditId), {
      auditId,
      actorUid: warden.uid,
      actorRole: warden.role,
      hostelId: complaint.hostelId,
      action: `COMPLAINT_${params.nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
      targetPath: `complaints/${complaint.complaintId}`,
      summary: `${warden.fullName} updated ${complaint.referenceNumber} (${complaint.status} -> ${params.nextStatus})`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    // Optional real external email/SMS dispatch (never pretends sent if unconfigured)
    let externalDispatchInfo:
      | { emailSent: boolean; smsSent: boolean; configured: { email: boolean; sms: boolean } }
      | undefined;

    if (params.nextStatus === 'Resolved') {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (token) {
          const studentSnap = await getDoc(doc(db, 'users', complaint.studentUid));
          const studentData = studentSnap.exists() ? (studentSnap.data() as UserProfile) : null;
          const resp = await fetch('/api/notifications/dispatch-external', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              referenceNumber: complaint.referenceNumber,
              status: params.nextStatus,
              recipientEmail: studentData?.email || '',
              recipientMobile: studentData?.mobile || '',
            }),
          });
          if (resp.ok) {
            externalDispatchInfo = (await resp.json()) as {
              emailSent: boolean;
              smsSent: boolean;
              configured: { email: boolean; sms: boolean };
            };
          }
        }
      } catch {
        // Non-blocking: in-app notification already persisted in Firestore
      }
    }

    return { externalDispatchInfo };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.complaintId}`);
  }
}

// ============================================================================
// Staff Management (Warden-only, permanent audit, soft deactivate)
// ============================================================================
export async function fetchAuthorizedStaff(
  hostelIds: string[],
  isChief: boolean
): Promise<StaffRecord[]> {
  try {
    if (isChief) {
      const snap = await getDocs(query(collection(db, 'staff'), limit(150)));
      return snap.docs.map((d) => d.data() as StaffRecord);
    }
    const list: StaffRecord[] = [];
    for (const hid of hostelIds.slice(0, 10)) {
      const snap = await getDocs(
        query(collection(db, 'staff'), where('hostelId', '==', hid), limit(100))
      );
      for (const d of snap.docs) list.push(d.data() as StaffRecord);
    }
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staff');
  }
}

export async function saveStaffRecord(
  staff: Omit<StaffRecord, 'staffId'> & { staffId?: string },
  warden: UserProfile,
  isNew: boolean
): Promise<string> {
  const staffId = staff.staffId || makeId('stf');
  try {
    const batch = writeBatch(db);
    if (isNew) {
      batch.set(doc(db, 'staff', staffId), {
        staffId,
        employeeCode: staff.employeeCode.trim().toUpperCase().slice(0, 32),
        fullName: staff.fullName.trim().slice(0, 100),
        designation: staff.designation,
        contactNumber: staff.contactNumber.trim().slice(0, 16),
        hostelId: staff.hostelId,
        workCategory: staff.workCategory.trim().slice(0, 64),
        active: staff.active,
        replacedByStaffId: staff.replacedByStaffId || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedByUid: warden.uid,
      });
    } else {
      batch.update(doc(db, 'staff', staffId), {
        employeeCode: staff.employeeCode.trim().toUpperCase().slice(0, 32),
        fullName: staff.fullName.trim().slice(0, 100),
        designation: staff.designation,
        contactNumber: staff.contactNumber.trim().slice(0, 16),
        hostelId: staff.hostelId,
        workCategory: staff.workCategory.trim().slice(0, 64),
        active: staff.active,
        replacedByStaffId: staff.replacedByStaffId || '',
        updatedAt: serverTimestamp(),
        updatedByUid: warden.uid,
      });
    }

    const auditId = makeId('aud');
    batch.set(doc(db, 'audit_logs', auditId), {
      auditId,
      actorUid: warden.uid,
      actorRole: warden.role,
      hostelId: staff.hostelId,
      action: isNew ? 'STAFF_CREATED' : 'STAFF_UPDATED',
      targetPath: `staff/${staffId}`,
      summary: `${isNew ? 'Added' : 'Updated'} staff ${staff.fullName} (${staff.designation})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return staffId;
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `staff/${staffId}`);
  }
}

// ============================================================================
// Student Verification & Approved Residents Management
// ============================================================================
export async function fetchAuthorizedStudents(
  hostelIds: string[],
  isChief: boolean
): Promise<UserProfile[]> {
  try {
    if (isChief) {
      const snap = await getDocs(query(collection(db, 'users'), limit(250)));
      return snap.docs
        .map((d) => d.data() as UserProfile)
        .filter((u) => u.role === 'student');
    }
    const students: UserProfile[] = [];
    for (const hid of hostelIds.slice(0, 10)) {
      const snap = await getDocs(
        query(collection(db, 'users'), where('hostelId', '==', hid), limit(150))
      );
      for (const d of snap.docs) {
        const u = d.data() as UserProfile;
        if (u.role === 'student') students.push(u);
      }
    }
    return students;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function wardenVerifyStudent(
  student: UserProfile,
  verificationStatus: 'approved' | 'rejected' | 'pending',
  accountStatus: 'active' | 'suspended',
  warden: UserProfile
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', student.uid), {
      verificationStatus,
      accountStatus,
      updatedAt: serverTimestamp(),
    });
    const auditId = makeId('aud');
    batch.set(doc(db, 'audit_logs', auditId), {
      auditId,
      actorUid: warden.uid,
      actorRole: warden.role,
      hostelId: student.hostelId,
      action: `STUDENT_${verificationStatus.toUpperCase()}`,
      targetPath: `users/${student.uid}`,
      summary: `${warden.fullName} set student ${student.usn} verification=${verificationStatus}, account=${accountStatus}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${student.uid}`);
  }
}

export async function fetchApprovedResidents(
  hostelIds: string[],
  isChief: boolean
): Promise<ApprovedResident[]> {
  try {
    if (isChief) {
      const snap = await getDocs(query(collection(db, 'approved_residents'), limit(250)));
      return snap.docs.map((d) => d.data() as ApprovedResident);
    }
    const list: ApprovedResident[] = [];
    for (const hid of hostelIds.slice(0, 10)) {
      const snap = await getDocs(
        query(collection(db, 'approved_residents'), where('hostelId', '==', hid), limit(150))
      );
      for (const d of snap.docs) list.push(d.data() as ApprovedResident);
    }
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'approved_residents');
  }
}

export async function addApprovedResident(
  resident: { usn: string; fullName: string; emailLower: string; hostelId: string; roomNumber: string },
  wardenUid: string
): Promise<void> {
  const usn = resident.usn.trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
  try {
    await setDoc(doc(db, 'approved_residents', usn), {
      usn,
      fullName: resident.fullName.trim().slice(0, 100),
      emailLower: resident.emailLower.trim().toLowerCase().slice(0, 120),
      hostelId: resident.hostelId,
      roomNumber: resident.roomNumber.trim().slice(0, 20),
      active: true,
      addedBy: wardenUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `approved_residents/${usn}`);
  }
}

export async function removeApprovedResident(usn: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'approved_residents', usn));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `approved_residents/${usn}`);
  }
}

// ============================================================================
// Warden Allowlist Management (Chief Warden Only)
// ============================================================================
export async function fetchWardenAllowlist(): Promise<WardenAllowlistEntry[]> {
  try {
    const snap = await getDocs(query(collection(db, 'warden_allowlist'), limit(50)));
    return snap.docs.map((d) => d.data() as WardenAllowlistEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'warden_allowlist');
  }
}

export async function saveWardenAllowlistEntry(
  entry: Omit<WardenAllowlistEntry, 'updatedAt' | 'updatedBy'>,
  chiefUid: string
): Promise<void> {
  const emailLower = entry.email.trim().toLowerCase();
  try {
    await setDoc(doc(db, 'warden_allowlist', emailLower), {
      email: emailLower,
      fullName: entry.fullName.trim().slice(0, 100),
      designation: entry.designation.trim().slice(0, 100),
      role: entry.role,
      assignedHostelIds: entry.assignedHostelIds.slice(0, 10),
      active: entry.active,
      updatedAt: serverTimestamp(),
      updatedBy: chiefUid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `warden_allowlist/${emailLower}`);
  }
}

// ============================================================================
// Notifications & Audit Logs
// ============================================================================
export async function fetchNotifications(
  user: UserProfile
): Promise<NotificationRecord[]> {
  try {
    if (user.role === 'student') {
      const q = query(
        collection(db, 'notifications'),
        where('recipientType', '==', 'student'),
        where('recipientUid', '==', user.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => d.data() as NotificationRecord)
        .sort((a, b) => toDateMs(b.createdAt) - toDateMs(a.createdAt));
    }

    const hostelIds =
      user.role === 'chief_warden'
        ? ['visvesvaraya', 'netaji', 'malaprabha', 'pg-boys']
        : user.assignedHostelIds;
    const list: NotificationRecord[] = [];
    for (const hid of hostelIds.slice(0, 10)) {
      const q = query(
        collection(db, 'notifications'),
        where('recipientType', '==', 'warden'),
        where('hostelId', '==', hid),
        limit(30)
      );
      const snap = await getDocs(q);
      for (const d of snap.docs) list.push(d.data() as NotificationRecord);
    }
    return list.sort((a, b) => toDateMs(b.createdAt) - toDateMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function fetchAuditLogs(
  hostelIds: string[],
  isChief: boolean
): Promise<AuditLogRecord[]> {
  try {
    if (isChief) {
      const snap = await getDocs(query(collection(db, 'audit_logs'), limit(100)));
      return snap.docs
        .map((d) => d.data() as AuditLogRecord)
        .sort((a, b) => toDateMs(b.createdAt) - toDateMs(a.createdAt));
    }
    const list: AuditLogRecord[] = [];
    for (const hid of hostelIds.slice(0, 10)) {
      const snap = await getDocs(
        query(collection(db, 'audit_logs'), where('hostelId', '==', hid), limit(50))
      );
      for (const d of snap.docs) list.push(d.data() as AuditLogRecord);
    }
    return list.sort((a, b) => toDateMs(b.createdAt) - toDateMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'audit_logs');
  }
}
