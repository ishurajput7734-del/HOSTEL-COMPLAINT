import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let displayMessage = 'An unexpected error occurred while loading BEC HostelCare.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error) {
        displayMessage = parsed.error.includes('Missing or insufficient permissions')
          ? 'Access denied: you do not have permission to view or modify this record.'
          : parsed.error;
      }
    } catch {
      if (error.message) displayMessage = error.message;
    }
    return { hasError: true, message: displayMessage };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFF9F3] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E8DCCF] rounded-xl p-8 shadow-sm">
            <div className="flex items-center gap-3 text-[#B91C1C] mb-4">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h2 className="text-xl font-semibold text-[#31251D]">
                Protected Access Notice
              </h2>
            </div>
            <p className="text-sm text-[#64748B] leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A8430C] text-white text-sm font-medium hover:bg-[#8E3709] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
