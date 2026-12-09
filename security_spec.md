# BEC HostelCare — Security Specification (Phase 0)

## 1. Data Invariants

1. **Identity Integrity**: A student profile (`users/{uid}`) can only be created by `request.auth.uid == uid` with `role == 'student'` and `accountStatus == 'active'`. Students cannot assign themselves `warden`, `chief_warden`, or `assignedHostelIds`.
2. **USN Uniqueness & Non-Impersonation**: Claiming a USN requires atomically writing `/usn_registry/{usn}` (`!exists` prior) alongside `/users/{uid}`. A student cannot claim an existing USN or modify their USN after registration.
3. **Hostel Isolation (Student)**: A student can read/list ONLY complaints where `resource.data.studentUid == request.auth.uid`. Even students in the same room or hostel block cannot view each other's complaints.
4. **Hostel Scope (Warden)**: A warden can read/list/update complaints, staff, and student records ONLY for `hostelId`s present in their verified `warden_allowlist/{email}.assignedHostelIds` (unless they are `chief_warden`).
5. **Private Media Containment**: Complaint attachments in `/complaints/{complaintId}/private_attachments/{attachmentId}` can ONLY be read by the submitting student (`studentUid == request.auth.uid`) or an authorized warden for that `hostelId`.
6. **Internal Notes Isolation**: `/complaints/{complaintId}/internal_notes/{noteId}` is strictly inaccessible to students; only authorized wardens for that `hostelId` may read/write internal notes.
7. **Complaint Immutability**: Once submitted, `studentUid`, `studentUsn`, `studentName`, `referenceNumber`, `description`, `subject`, `category`, and `createdAt` cannot be rewritten by wardens or students.
8. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`.
9. **Staff & Contact Privacy**: Worker records (`/staff/{staffId}`) and non-public contacts (`/hostel_contacts/{contactId}` where `isPublic == false`) are strictly restricted to authorized wardens.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Self-Privilege Escalation on Signup**: `POST users/{uid}` with `{ role: 'chief_warden', verificationStatus: 'approved' }` -> **PERMISSION_DENIED**
2. **Shadow Field Injection on Complaint**: `POST complaints/{id}` with `{ ..., isAdminApproved: true }` -> **PERMISSION_DENIED**
3. **Cross-Student Complaint Read (IDOR)**: Student A attempts `GET complaints/{studentBComplaintId}` -> **PERMISSION_DENIED**
4. **Cross-Student Reference Guessing**: Student A attempts `GET complaint_refs/BEC-HC-2026-XYZ123` belonging to Student B -> **PERMISSION_DENIED**
5. **Blanket List Scraping**: Student A runs `list(complaints)` without `where('studentUid', '==', uid)` -> **PERMISSION_DENIED**
6. **Student Reading Warden Internal Note**: Student A attempts `GET complaints/{ownId}/internal_notes/{noteId}` -> **PERMISSION_DENIED**
7. **Boys Warden Accessing Girls Hostel Complaint**: Netaji Block Warden attempts `GET complaints/{malaprabhaComplaintId}` -> **PERMISSION_DENIED**
8. **Student Rewriting Complaint Status to Resolved**: Student attempts `UPDATE complaints/{ownId}` with `{ status: 'Resolved', resolutionDetails: 'Done' }` -> **PERMISSION_DENIED**
9. **Unverified Email Spoof**: User with `email_verified: false` attempts write or warden access -> **PERMISSION_DENIED**
10. **Path Variable Poisoning**: Request targeting `complaints/invalid..id/with/slashes` or >128 chars -> **PERMISSION_DENIED**
11. **Timestamp Backdating**: Creating complaint with `createdAt: 2020-01-01` instead of `request.time` -> **PERMISSION_DENIED**
12. **Worker Record Deletion / Student Staff Scrape**: Student reads `/staff/{staffId}` or Warden attempts `DELETE /staff/{staffId}` -> **PERMISSION_DENIED**
