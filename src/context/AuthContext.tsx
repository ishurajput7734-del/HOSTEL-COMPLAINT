import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ensureWardenProfileInitialized,
  getUserProfile,
  getWardenAllowlistByEmail,
  markNotificationRead,
  toDateMs,
} from '../lib/firestoreService';
import { BOOTSTRAP_CHIEF_WARDEN_EMAIL } from '../data/officialHostels';
import type { NotificationRecord, UserProfile } from '../types/hostelcare';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  wardenSessionToken: string | null;
  setWardenSessionToken: (token: string | null) => void;
  notifications: NotificationRecord[];
  unreadCount: number;
  loadingAuthAction: boolean;
  signInStudentGoogle: () => Promise<{ needsRegistration: boolean; profile: UserProfile | null }>;
  signInWardenGoogle: () => Promise<UserProfile>;
  refreshProfile: () => Promise<UserProfile | null>;
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [wardenSessionToken, setWardenSessionToken] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loadingAuthAction, setLoadingAuthAction] = useState(false);

  const loadProfileForUser = useCallback(async (user: User | null): Promise<UserProfile | null> => {
    if (!user) {
      setProfile(null);
      setWardenSessionToken(null);
      return null;
    }
    const existing = await getUserProfile(user.uid);
    if (existing) {
      // Sync warden allowlist scopes dynamically if warden
      if (existing.role === 'warden' && user.email) {
        try {
          const allow = await getWardenAllowlistByEmail(user.email.toLowerCase());
          if (allow && allow.active) {
            const synced: UserProfile = {
              ...existing,
              role: allow.role,
              assignedHostelIds: allow.assignedHostelIds,
            };
            setProfile(synced);
            return synced;
          }
        } catch {
          // keep existing profile
        }
      }
      setProfile(existing);
      return existing;
    }
    setProfile(null);
    return null;
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      try {
        await loadProfileForUser(user);
      } catch (err) {
        console.error('Failed loading user profile:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [loadProfileForUser]);

  // Real-time notifications listener gated on authenticated profile
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile) {
      setNotifications([]);
      return;
    }
    if (profile.role === 'student') {
      const q = query(
        collection(db, 'notifications'),
        where('recipientType', '==', 'student'),
        where('recipientUid', '==', profile.uid),
        limit(30)
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs
            .map((d) => d.data() as NotificationRecord)
            .sort((a, b) => toDateMs(b.createdAt) - toDateMs(a.createdAt));
          setNotifications(items);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'notifications');
        }
      );
      return unsub;
    }

    // Warden notifications for primary assigned hostel (or all for chief warden)
    const primaryHostel =
      profile.role === 'chief_warden'
        ? 'visvesvaraya'
        : profile.assignedHostelIds[0] || profile.hostelId;
    if (!primaryHostel) return;
    const q = query(
      collection(db, 'notifications'),
      where('recipientType', '==', 'warden'),
      where('hostelId', '==', primaryHostel),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as NotificationRecord)
          .sort((a, b) => toDateMs(b.createdAt) - toDateMs(a.createdAt));
        setNotifications(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );
    return unsub;
  }, [authReady, firebaseUser, profile]);

  const signInStudentGoogle = useCallback(async () => {
    setLoadingAuthAction(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred.user.emailVerified) {
        await signOut(auth);
        throw new Error('Your Google account email must be verified.');
      }
      const loaded = await loadProfileForUser(cred.user);
      if (loaded && loaded.role !== 'student') {
        return { needsRegistration: false, profile: loaded };
      }
      return { needsRegistration: !loaded, profile: loaded };
    } finally {
      setLoadingAuthAction(false);
    }
  }, [loadProfileForUser]);

  const signInWardenGoogle = useCallback(async () => {
    setLoadingAuthAction(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = (cred.user.email || '').toLowerCase();
      if (!cred.user.emailVerified || !email) {
        await signOut(auth);
        throw new Error('Verified institutional email is required for Warden access.');
      }
      const isBootstrap = email === BOOTSTRAP_CHIEF_WARDEN_EMAIL;
      if (!isBootstrap) {
        const allow = await getWardenAllowlistByEmail(email);
        if (!allow || !allow.active) {
          await signOut(auth);
          setProfile(null);
          throw new Error(
            'Access denied: this email is not listed in the authorized BEC Hostel Warden registry.'
          );
        }
      }
      const wardenProfile = await ensureWardenProfileInitialized(
        cred.user.uid,
        email,
        cred.user.displayName || 'Authorized Warden'
      );
      setProfile(wardenProfile);
      return wardenProfile;
    } finally {
      setLoadingAuthAction(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    return loadProfileForUser(auth.currentUser);
  }, [loadProfileForUser]);

  const markNotificationAsRead = useCallback(async (notificationId: string) => {
    await markNotificationRead(notificationId);
  }, []);

  const logout = useCallback(async () => {
    setWardenSessionToken(null);
    setProfile(null);
    setNotifications([]);
    await signOut(auth);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        wardenSessionToken,
        setWardenSessionToken,
        notifications,
        unreadCount,
        loadingAuthAction,
        signInStudentGoogle,
        signInWardenGoogle,
        refreshProfile,
        markNotificationAsRead,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
