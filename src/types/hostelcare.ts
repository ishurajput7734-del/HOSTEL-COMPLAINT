export type UserRole = 'student' | 'warden' | 'chief_warden';
export type AccountStatus = 'active' | 'suspended';
export type VerificationStatus = 'pending' | 'approved' | 'rejected';

export type ComplaintPriority = 'Normal' | 'Important' | 'Urgent';

export type ComplaintStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Closed'
  | 'Reopened';

export type StaffDesignation =
  | 'Electrician'
  | 'Plumber'
  | 'Housekeeping'
  | 'Mess Supervisor'
  | 'Security Staff'
  | 'Maintenance Worker'
  | 'Hostel Caretaker'
  | 'Other Hostel Staff';

export interface HostelRecord {
  hostelId: string;
  name: string;
  shortCode: string;
  type:
    | 'Senior Boys Hostel'
    | 'First-Year Boys Hostel'
    | 'Girls Hostel'
    | 'PG & Research Boys Hostel';
  establishedYear: number;
  capacityStudents: number;
  capacityRooms: number;
  facilities: string[];
  wardenName: string;
  wardenDesignation: string;
  wardenPhone: string;
  officePhone: string;
  officeEmail: string;
  officeTimings: string;
  imageUrl: string;
  isIllustration: boolean;
  active: boolean;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface HostelContactRecord {
  contactId: string;
  name: string;
  designation: string;
  contactNumber: string;
  email: string;
  hostelId: string;
  isPublic: boolean;
  displayOrder: number;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  usn: string;
  mobile: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  verificationStatus: VerificationStatus;
  hostelId: string;
  roomNumber: string;
  assignedHostelIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApprovedResident {
  usn: string;
  fullName: string;
  emailLower: string;
  hostelId: string;
  roomNumber: string;
  active: boolean;
  addedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WardenAllowlistEntry {
  email: string;
  fullName: string;
  designation: string;
  role: 'warden' | 'chief_warden';
  assignedHostelIds: string[];
  active: boolean;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface ComplaintRecord {
  complaintId: string;
  referenceNumber: string;
  studentUid: string;
  studentName: string;
  studentUsn: string;
  hostelId: string;
  roomNumber: string;
  category: string;
  subcategory: string;
  subject: string;
  description: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  assignedStaffId: string;
  assignedStaffName: string;
  studentVisibleRemarks: string;
  resolutionDetails: string;
  reopenReason: string;
  attachmentCount: number;
  resolutionAttachmentCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  resolvedAt?: unknown;
  closedAt?: unknown;
}

export interface StatusHistoryEntry {
  historyId: string;
  complaintId: string;
  hostelId: string;
  studentUid: string;
  previousStatus: string;
  newStatus: ComplaintStatus;
  updatedByUid: string;
  updatedByName: string;
  updatedByRole: UserRole;
  studentRemarks: string;
  createdAt?: unknown;
}

export interface InternalNoteEntry {
  noteId: string;
  complaintId: string;
  hostelId: string;
  authorUid: string;
  authorName: string;
  note: string;
  createdAt?: unknown;
}

export interface StaffRecord {
  staffId: string;
  employeeCode: string;
  fullName: string;
  designation: StaffDesignation;
  contactNumber: string;
  hostelId: string;
  workCategory: string;
  active: boolean;
  replacedByStaffId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedByUid?: string;
}

export interface NotificationRecord {
  notificationId: string;
  recipientType: 'student' | 'warden';
  recipientUid: string;
  hostelId: string;
  complaintId: string;
  referenceNumber: string;
  title: string;
  message: string;
  read: boolean;
  createdAt?: unknown;
}

export interface AuditLogRecord {
  auditId: string;
  actorUid: string;
  actorRole: UserRole;
  hostelId: string;
  action: string;
  targetPath: string;
  summary: string;
  createdAt?: unknown;
}
