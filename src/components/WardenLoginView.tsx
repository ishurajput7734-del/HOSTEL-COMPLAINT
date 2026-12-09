import React, { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, Lock, LogIn, Shield, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auth } from '../lib/firebase';
import { BOOTSTRAP_CHIEF_WARDEN_EMAIL, INSTITUTION_INFO } from '../data/officialHostels';
import type { AppView } from './InstitutionalHeader';
import { CollegeLogo } from './CollegeLogo';

interface WardenLoginViewProps {
  onNavigate: (view: AppView) => void;
}

export function WardenLoginView({ onNavigate }: WardenLoginViewProps) {
  const {
    profile,
    wardenSessionToken,
    setWardenSessionToken,
    loadingAuthAction,
    signInWardenGoogle,
    logout,
  } = useAuth();

  const [passcodeStatus, setPasscodeStatus] = useState<{
    configured: boolean;
    source: 'env' | 'claimed' | 'unclaimed';
  } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/warden/passcode-status')
      .then((r) => r.json())
      .then((d) => setPasscodeStatus(d))
      .catch(() => setPasscodeStatus({ configured: false, source: 'unclaimed' }));
  }, []);

  const isWardenUser =
    profile && (profile.role === 'warden' || profile.role === 'chief_warden');

  const handleGoogleWardenSignIn = async () => {
    setError('');
    try {
      await signInWardenGoogle();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Authorization failed. Only pre-approved BEC Hostel Wardens may access this portal.'
      );
    }
  };

  const handleClaimPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (passcode.length < 8) {
      setError('Security passcode must be at least 8 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setError('Passcodes do not match.');
      return;
    }
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/warden/claim-passcode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ passcode }),
      });
      const data = (await resp.json()) as { wardenSessionToken?: string; error?: string };
      if (!resp.ok || !data.wardenSessionToken) {
        throw new Error(data.error || 'Could not claim initial warden passcode.');
      }
      setWardenSessionToken(data.wardenSessionToken);
      setPasscodeStatus({ configured: true, source: 'claimed' });
      onNavigate('warden-dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed setting passcode.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/warden/verify-passcode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ passcode }),
      });
      const data = (await resp.json()) as { wardenSessionToken?: string; error?: string };
      if (!resp.ok || !data.wardenSessionToken) {
        throw new Error(data.error || 'Invalid warden security passcode.');
      }
      setWardenSessionToken(data.wardenSessionToken);
      onNavigate('warden-dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  if (isWardenUser && wardenSessionToken) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14">
        <div className="bg-white border border-[#E8DCCF] rounded-xl p-8 text-center">
          <ShieldCheck className="w-10 h-10 text-[#15803D] mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-[#31251D]">
            Warden Session Verified
          </h1>
          <p className="text-sm text-[#64748B] mt-2">
            Signed in as {profile.fullName} ({profile.role === 'chief_warden' ? 'Chief Warden' : 'Hostel Warden'}).
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('warden-dashboard')}
              className="px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
            >
              Open Warden Console
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="px-5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm font-medium text-[#31251D]"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FFF9F3] min-h-[calc(100vh-180px)] py-12 px-4 sm:px-6">
      <div className="max-w-lg mx-auto bg-white border border-[#E8DCCF] rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="flex items-center gap-3.5 pb-4 mb-4 border-b border-[#E8DCCF]">
          <CollegeLogo priority className="h-14 sm:h-16 w-auto" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#31251D] leading-snug">
              {INSTITUTION_INFO.fullCollegeName}
            </p>
            <p className="text-xs font-semibold text-[#A8430C] mt-0.5 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>{INSTITUTION_INFO.platformName} · Restricted Administration</span>
            </p>
            <h1 className="font-display text-2xl font-bold text-[#31251D] mt-1">
              Warden Portal Login
            </h1>
          </div>
        </div>

        <p className="text-sm text-[#64748B] leading-relaxed mb-6">
          Authorized access for Chief Warden and assigned Boys&apos; &amp; Girls&apos; Hostel
          Wardens. Public warden self-registration is disabled.
        </p>

        {error && (
          <div className="mb-5 p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-3 text-sm text-[#B91C1C]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {profile && profile.role === 'student' && (
          <div className="mb-5 p-4 rounded-lg bg-[#FEFCE8] border border-[#FDE68A] text-xs text-[#31251D] space-y-2">
            <p className="font-semibold text-[#A16207]">Student Session Active</p>
            <p>
              You are currently signed in as student <span className="font-mono">{profile.usn}</span>.
              Please sign out before signing in with an authorized Warden Google account.
            </p>
            <button
              type="button"
              onClick={() => void logout()}
              className="px-3 py-1.5 rounded bg-[#A8430C] text-white font-semibold"
            >
              Sign Out Student Session
            </button>
          </div>
        )}

        {!isWardenUser ? (
          <div className="space-y-5">
            <button
              type="button"
              disabled={loadingAuthAction || profile?.role === 'student'}
              onClick={() => void handleGoogleWardenSignIn()}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709] disabled:opacity-50 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {loadingAuthAction
                ? 'Verifying Institutional Authorization...'
                : 'Sign In with Authorized Warden Account'}
            </button>

            <div className="p-4 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] space-y-2 text-xs text-[#64748B]">
              <div className="flex items-center gap-2 font-semibold text-[#31251D]">
                <Lock className="w-4 h-4 text-[#A8430C]" />
                Institutional Access Governance
              </div>
              <p>
                • Boys&apos; and Girls&apos; hostel wardens are provisioned exclusively by the
                Chief Warden in the Warden Access Registry.
              </p>
              <p>
                • Permissions are enforced on both Firestore Security Rules and backend APIs
                scoped to assigned hostel blocks.
              </p>
            </div>
          </div>
        ) : passcodeStatus?.source === 'unclaimed' &&
          profile.email.toLowerCase() === BOOTSTRAP_CHIEF_WARDEN_EMAIL ? (
          <form onSubmit={handleClaimPasscode} className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] text-xs text-[#31251D]">
              <p className="font-semibold text-[#A8430C]">
                First-Run Chief Warden Security Setup
              </p>
              <p className="text-[#64748B] mt-1">
                Set an institutional warden portal security passcode (stored securely hashed on the
                server; overrideable via <span className="font-mono">WARDEN_PORTAL_PASSCODE</span>).
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                Create Portal Security Passcode (min 8 chars) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                Confirm Passcode *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
            >
              <KeyRound className="w-4 h-4" />
              {busy ? 'Activating Security Key...' : 'Claim Passcode & Enter Warden Console'}
            </button>
          </form>
        ) : passcodeStatus?.configured ? (
          <form onSubmit={handleVerifyPasscode} className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#FFF9F3] border border-[#E8DCCF] text-xs">
              <p className="text-[#64748B]">Authorized Warden Identity Verified</p>
              <p className="font-semibold text-[#31251D] mt-0.5">
                {profile.fullName} ({profile.email})
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#31251D] mb-1.5">
                Warden Portal Security Passcode *
              </label>
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter institutional portal passcode"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8DCCF] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
            >
              <KeyRound className="w-4 h-4" />
              {busy ? 'Verifying...' : 'Verify & Open Warden Console'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-[#64748B]">
              Verified as <span className="font-semibold text-[#31251D]">{profile.fullName}</span>.
              Secondary portal passcode has not yet been configured by Chief Warden.
            </p>
            <button
              type="button"
              onClick={() => {
                setWardenSessionToken('authorized-google-session');
                onNavigate('warden-dashboard');
              }}
              className="w-full px-5 py-3 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709]"
            >
              Proceed to Warden Console
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
