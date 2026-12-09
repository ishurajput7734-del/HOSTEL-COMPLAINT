import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Lock, LogIn, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { registerStudentAccount } from '../lib/firestoreService';
import { INSTITUTION_INFO } from '../data/officialHostels';
import type { HostelRecord } from '../types/hostelcare';
import type { AppView } from './InstitutionalHeader';
import { CollegeLogo } from './CollegeLogo';

interface StudentAuthViewProps {
  hostels: HostelRecord[];
  onNavigate: (view: AppView) => void;
}

export function StudentAuthView({ hostels, onNavigate }: StudentAuthViewProps) {
  const {
    firebaseUser,
    profile,
    loadingAuthAction,
    signInStudentGoogle,
    refreshProfile,
    logout,
  } = useAuth();

  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [usn, setUsn] = useState('');
  const [hostelId, setHostelId] = useState(hostels[0]?.hostelId || 'visvesvaraya');
  const [roomNumber, setRoomNumber] = useState('');
  const [mobile, setMobile] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    try {
      const result = await signInStudentGoogle();
      if (result.profile) {
        if (result.profile.role === 'student') {
          onNavigate('student-dashboard');
        } else {
          onNavigate('warden-dashboard');
        }
      } else if (firebaseUser?.displayName && !fullName) {
        setFullName(firebaseUser.displayName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !firebaseUser.email) return;
    setError('');

    const normalizedUsn = usn.trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (!/^[1-4][A-Z]{2}[0-9]{2}[A-Z]{2,3}[0-9]{3}$|^[0-9A-Z]{6,16}$/.test(normalizedUsn)) {
      setError(
        'Please enter a valid uppercase BEC USN (6–16 alphanumeric characters, e.g., 2BA23CS045).'
      );
      return;
    }
    if (fullName.trim().length < 2) {
      setError('Please enter your full name as per college records.');
      return;
    }
    if (!/^[6-9][0-9]{9}$/.test(mobile.trim().replace(/\s+/g, '').replace(/^\+91/, ''))) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!roomNumber.trim()) {
      setError('Please enter your hostel room number.');
      return;
    }

    setSubmitting(true);
    try {
      await registerStudentAccount({
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        fullName: fullName.trim(),
        usn: normalizedUsn,
        mobile: mobile.trim(),
        hostelId,
        roomNumber: roomNumber.trim(),
      });
      await refreshProfile();
      onNavigate('student-dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Missing or insufficient permissions')) {
        setError(
          'This USN may already be registered to another account, or registration validation failed. Please contact your hostel warden.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-8 text-center">
          <CollegeLogo className="h-14 w-auto mx-auto mb-3" />
          <CheckCircle2 className="w-8 h-8 text-[#15803D] mx-auto mb-2" />
          <h1 className="font-display text-2xl font-bold text-[#31251D]">
            Signed In as {profile.fullName}
          </h1>
          <p className="text-sm text-[#64748B] mt-2">
            {profile.role === 'student'
              ? `USN ${profile.usn} · Verification Status: ${profile.verificationStatus}`
              : 'Warden Administration Session Active'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                onNavigate(profile.role === 'student' ? 'student-dashboard' : 'warden-dashboard')
              }
              className="px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
            >
              Open Dashboard
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="px-5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm font-medium text-[#31251D] hover:bg-[#FFF9F3]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FFF9F3] min-h-[calc(100vh-180px)] py-12 px-4 sm:px-6">
      <div className="max-w-xl mx-auto bg-white border border-[#E8DCCF] rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="mb-6 pb-5 border-b border-[#E8DCCF]">
          <div className="flex items-center gap-3.5 mb-4">
            <CollegeLogo priority className="h-14 sm:h-16 w-auto" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#31251D] leading-snug">
                {INSTITUTION_INFO.fullCollegeName}
              </p>
              <p className="text-xs font-semibold text-[#A8430C] mt-0.5">
                {INSTITUTION_INFO.platformName} · Student Welfare Access
              </p>
            </div>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#31251D]">
            {firebaseUser ? 'Complete Student Hostel Registration' : 'Student Sign In & Verification'}
          </h1>
          <p className="text-sm text-[#64748B] mt-1.5 leading-relaxed">
            {firebaseUser
              ? 'Bind your verified Google account to your institutional USN and allotted BEC hostel block.'
              : 'Sign in with a verified Google account to register your USN, submit private hostel complaints, and track resolution status.'}
          </p>
        </div>

        {error && (
          <div className="mb-5 p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-3 text-sm text-[#B91C1C]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!firebaseUser ? (
          <div className="space-y-5">
            <button
              type="button"
              disabled={loadingAuthAction}
              onClick={() => void handleGoogleSignIn()}
              className="w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709] disabled:opacity-60 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {loadingAuthAction ? 'Connecting to Google...' : 'Continue with Verified Google Account'}
            </button>

            <div className="p-4 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] space-y-2 text-xs text-[#64748B]">
              <div className="flex items-center gap-2 font-semibold text-[#31251D]">
                <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                How Student Verification Works
              </div>
              <p>
                1. Authenticate using your verified Google account (no password stored in browser).
              </p>
              <p>
                2. Enter your institutional USN, hostel block, and room number once. USNs are
                uniquely locked to prevent impersonation.
              </p>
              <p>
                3. If your USN and email match the warden&apos;s approved resident roster, access is
                activated immediately; otherwise, your block warden reviews and approves your account.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCompleteRegistration} className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] flex items-center justify-between gap-3">
              <div className="text-xs">
                <p className="text-[#64748B]">Verified Account Email</p>
                <p className="font-semibold text-[#31251D]">{firebaseUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="text-xs font-medium text-[#A8430C] hover:underline whitespace-nowrap"
              >
                Switch Account
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                Full Name (as per BEC records) *
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Rahul S. Patil"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D] focus:outline-none focus:border-[#A8430C]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                  University Seat Number (USN) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={usn}
                  onChange={(e) => setUsn(e.target.value.toUpperCase())}
                  placeholder="e.g., 2BA23CS045"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm font-mono uppercase text-[#31251D] focus:outline-none focus:border-[#A8430C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={16}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm font-mono text-[#31251D] focus:outline-none focus:border-[#A8430C]"
                />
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
                      {h.name} ({h.type})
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
                  placeholder="e.g., 214"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm text-[#31251D] focus:outline-none focus:border-[#A8430C]"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] flex items-start gap-2.5 text-xs text-[#64748B]">
              <Lock className="w-4 h-4 text-[#A8430C] shrink-0 mt-0.5" />
              <span>
                Your USN is permanently bound to this account after registration. Role assignments
                are controlled strictly by hostel administration.
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709] disabled:opacity-60 transition-colors"
            >
              {submitting ? (
                <>
                  <Clock className="w-4 h-4 animate-spin" />
                  Verifying & Creating Student Profile...
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  Complete Student Registration
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
