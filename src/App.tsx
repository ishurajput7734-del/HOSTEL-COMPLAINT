import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppView, InstitutionalHeader } from './components/InstitutionalHeader';
import { InstitutionalFooter } from './components/InstitutionalFooter';
import { PublicPortal } from './components/PublicPortal';
import { StudentAuthView } from './components/StudentAuthView';
import { RaiseComplaintView } from './components/RaiseComplaintView';
import { TrackComplaintView } from './components/TrackComplaintView';
import { StudentDashboard } from './components/StudentDashboard';
import { WardenLoginView } from './components/WardenLoginView';
import { WardenDashboard } from './components/WardenDashboard';
import { OFFICIAL_CONTACTS, OFFICIAL_HOSTELS } from './data/officialHostels';
import { fetchPublicContacts, fetchPublicHostels } from './lib/firestoreService';
import type { HostelContactRecord, HostelRecord } from './types/hostelcare';

function HostelCareShell() {
  const { authReady } = useAuth();
  const [currentView, setCurrentView] = useState<AppView>('home');
  const [preselectedHostelId, setPreselectedHostelId] = useState<string | undefined>(undefined);
  const [trackRefNumber, setTrackRefNumber] = useState<string>('');
  const [hostels, setHostels] = useState<HostelRecord[]>(OFFICIAL_HOSTELS);
  const [contacts, setContacts] = useState<HostelContactRecord[]>(OFFICIAL_CONTACTS);

  const loadPublicDirectory = useCallback(async () => {
    try {
      const [hList, cList] = await Promise.all([
        fetchPublicHostels(),
        fetchPublicContacts(),
      ]);
      if (hList.length > 0) setHostels(hList);
      if (cList.length > 0) setContacts(cList);
    } catch {
      // Fall back to static official defaults if Firestore hasn't been seeded yet
    }
  }, []);

  useEffect(() => {
    void loadPublicDirectory();
  }, [loadPublicDirectory]);

  const handleNavigate = (view: AppView, param?: string) => {
    if (view === 'raise-complaint' && param) {
      setPreselectedHostelId(param);
    }
    if (view === 'track-complaint' && param) {
      setTrackRefNumber(param);
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FFF9F3] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#A8430C] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#31251D]">Loading BEC HostelCare...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#31251D]">
      <InstitutionalHeader currentView={currentView} onNavigate={handleNavigate} />

      <div className="flex-1">
        {(currentView === 'home' ||
          currentView === 'about' ||
          currentView === 'facilities' ||
          currentView === 'contact') && (
          <PublicPortal
            section={currentView}
            hostels={hostels}
            contacts={contacts}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'student-login' && (
          <StudentAuthView hostels={hostels} onNavigate={handleNavigate} />
        )}

        {currentView === 'raise-complaint' && (
          <RaiseComplaintView
            hostels={hostels}
            initialHostelId={preselectedHostelId}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'track-complaint' && (
          <TrackComplaintView
            hostels={hostels}
            initialReference={trackRefNumber}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'student-dashboard' && (
          <StudentDashboard hostels={hostels} onNavigate={handleNavigate} />
        )}

        {currentView === 'warden-login' && <WardenLoginView onNavigate={handleNavigate} />}

        {currentView === 'warden-dashboard' && (
          <WardenDashboard
            hostels={hostels}
            onNavigate={handleNavigate}
            onHostelsChanged={loadPublicDirectory}
          />
        )}
      </div>

      {currentView !== 'warden-dashboard' && (
        <InstitutionalFooter onNavigate={handleNavigate} />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <HostelCareShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
