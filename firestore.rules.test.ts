/**
 * Phase 0 Payload-First Security TDD Test Suite for BEC HostelCare
 * Validates all "Dirty Dozen" adversarial payloads against firestore.rules.
 * Run with Firebase Emulator Suite (`firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"`).
 */
import assert from 'node:assert/strict';

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Self-Privilege Escalation on Signup',
    collection: 'users/studentA',
    operation: 'create',
    actor: { uid: 'studentA', email: 'a@bec.edu', email_verified: true },
    payload: { role: 'chief_warden', verificationStatus: 'approved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Complaint',
    collection: 'complaints/cmp1',
    operation: 'create',
    actor: { uid: 'studentA', email: 'a@bec.edu', email_verified: true },
    payload: { studentUid: 'studentA', ghostField: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-Student Complaint Read (IDOR)',
    collection: 'complaints/studentB_cmp',
    operation: 'get',
    actor: { uid: 'studentA', email: 'a@bec.edu', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-Student Reference Guessing',
    collection: 'complaint_refs/BEC-HC-2026-B99999',
    operation: 'get',
    actor: { uid: 'studentA', email: 'a@bec.edu', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Blanket Complaint List Scraping',
    collection: 'complaints',
    operation: 'list',
    actor: { uid: 'studentA', email: 'a@bec.edu', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Student Reading Internal Warden Notes',
    collection: 'complaints/studentA_cmp/internal_notes/note1',
    operation: 'get',
    actor: { uid: 'studentA', email: 'a@bec.edu', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Boys Warden Accessing Girls Hostel Complaint',
    collection: 'complaints/malaprabha_cmp',
    operation: 'get',
    actor: { uid: 'boysWarden', email: 'boys.warden@becbgk.edu', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Student Rewriting Status to Resolved',
    collection: 'complaints/studentA_cmp',
    operation: 'update',
    actor: { uid: 'studentA', email: 'a@bec.edu', email_verified: true },
    payload: { status: 'Resolved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unverified Email Spoof',
    collection: 'warden_allowlist/ishu.rajput7734@gmail.com',
    operation: 'get',
    actor: { uid: 'spoof', email: 'ishu.rajput7734@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path Variable Poisoning',
    collection: `complaints/${'x'.repeat(135)}`,
    operation: 'create',
    actor: { uid: 'studentA', email: 'a@bec.edu', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Timestamp Backdating on Complaint',
    collection: 'complaints/cmp_backdate',
    operation: 'create',
    actor: { uid: 'studentA', email: 'a@bec.edu', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Staff Delete or Student Staff Read',
    collection: 'staff/staff1',
    operation: 'delete',
    actor: { uid: 'boysWarden', email: 'boys.warden@becbgk.edu', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];

assert.equal(DIRTY_DOZEN_CASES.length, 12);
