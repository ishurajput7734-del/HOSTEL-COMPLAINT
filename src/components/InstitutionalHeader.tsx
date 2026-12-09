import { useState } from 'react';
import { Bell, LogIn, LogOut, Menu, Shield, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CollegeLogo } from './CollegeLogo';

export type AppView =
  | 'home'
  | 'about'
  | 'facilities'
  | 'raise-complaint'
  | 'track-complaint'
  | 'contact'
  | 'student-login'
  | 'student-dashboard'
  | 'warden-login'
  | 'warden-dashboard';

interface InstitutionalHeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
}

export function InstitutionalHeader({ currentView, onNavigate }: InstitutionalHeaderProps) {
  const { profile, unreadCount, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { label: string; view: AppView }[] = [
    { label: 'Home', view: 'home' },
    { label: 'About Hostel', view: 'about' },
    { label: 'Hostel Facilities', view: 'facilities' },
    { label: 'Raise Complaint', view: 'raise-complaint' },
    { label: 'Track Complaint', view: 'track-complaint' },
    { label: 'Contact Information', view: 'contact' },
  ];

  const handleNav = (view: AppView) => {
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header className="w-full bg-white border-b border-[#E8DCCF] sticky top-0 z-40">
      {/* Top white institutional identity bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-3 sm:gap-4 text-left focus-visible:outline-2 focus-visible:outline-[#A8430C] rounded-md min-w-0"
          aria-label="BEC HostelCare Home"
        >
          <CollegeLogo
            priority
            className="h-[52px] sm:h-[60px] lg:h-[84px] w-auto"
          />
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-[#31251D] leading-tight">
              B.V.V. Sangha&apos;s
            </p>
            <p className="font-display text-sm sm:text-base lg:text-lg font-bold text-[#31251D] leading-snug">
              Basaveshwar Engineering College, Bagalkote
            </p>
            <p className="font-display text-xs sm:text-sm font-semibold text-[#A8430C] leading-snug mt-0.5">
              BEC HostelCare – Hostel Complaint Management System
            </p>
          </div>
        </button>

        {/* Right account / login controls */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          {profile ? (
            <>
              <button
                type="button"
                onClick={() =>
                  handleNav(profile.role === 'student' ? 'student-dashboard' : 'warden-dashboard')
                }
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E8DCCF] bg-[#FFF9F3] text-sm font-medium text-[#31251D] hover:bg-[#FCEBD9] transition-colors whitespace-nowrap shrink-0"
              >
                <Bell className="w-4 h-4 text-[#A8430C]" />
                <span>{profile.role === 'student' ? 'Student Dashboard' : 'Warden Console'}</span>
                {unreadCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-xs font-semibold bg-[#A8430C] text-white rounded tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E8DCCF] text-sm font-medium text-[#31251D] hover:bg-[#FFF9F3] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-4 h-4 text-[#64748B]" />
                Logout
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleNav('student-login')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A8430C] text-white text-sm font-medium hover:bg-[#8E3709] transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4" />
                Student Login
              </button>
              <button
                type="button"
                onClick={() => handleNav('warden-login')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#A8430C] text-[#A8430C] bg-white text-sm font-medium hover:bg-[#FFF9F3] transition-colors whitespace-nowrap shrink-0"
              >
                <Shield className="w-4 h-4" />
                Warden Login
              </button>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#E8DCCF] text-[#31251D] hover:bg-[#FFF9F3]"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Deep Orange Institutional Navigation Bar */}
      <nav
        aria-label="Main navigation"
        className="hidden lg:block w-full bg-[#A8430C] text-white"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-1">
            {navItems.map((item) => {
              const active = currentView === item.view;
              return (
                <button
                  key={item.view}
                  type="button"
                  onClick={() => handleNav(item.view)}
                  className={`px-4 py-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-white bg-[#8E3709] text-white'
                      : 'border-transparent text-white/95 hover:bg-[#933A0A] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          {profile && (
            <div className="text-xs text-white/90 py-2 whitespace-nowrap shrink-0">
              Signed in as <span className="font-semibold">{profile.fullName}</span>
              {profile.usn ? ` · ${profile.usn}` : ''}
            </div>
          )}
        </div>
      </nav>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#A8430C] text-white border-t border-[#8E3709]">
          <div className="px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                className={`block w-full text-left px-3 py-2.5 rounded-md text-sm font-medium ${
                  currentView === item.view
                    ? 'bg-[#8E3709] text-white'
                    : 'text-white/95 hover:bg-[#933A0A]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="pt-3 mt-3 border-t border-white/20 flex flex-col gap-2">
              {profile ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleNav(
                        profile.role === 'student' ? 'student-dashboard' : 'warden-dashboard'
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#A8430C] text-sm font-semibold"
                  >
                    <LogIn className="w-4 h-4" />
                    {profile.role === 'student' ? 'Student Dashboard' : 'Warden Console'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void logout();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-white/40 text-white text-sm font-medium"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleNav('student-login')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#A8430C] text-sm font-semibold"
                  >
                    <User className="w-4 h-4" />
                    Student Login
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('warden-login')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-white/40 text-white text-sm font-medium"
                  >
                    <Shield className="w-4 h-4" />
                    Warden Login
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
