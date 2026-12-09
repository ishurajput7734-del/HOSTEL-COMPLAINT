import { INSTITUTION_INFO } from '../data/officialHostels';
import { CollegeLogo } from './CollegeLogo';
import type { AppView } from './InstitutionalHeader';

export function InstitutionalFooter({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  return (
    <footer className="bg-[#FFF9F3] border-t border-[#E8DCCF] text-[#31251D]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-8 border-b border-[#E8DCCF]">
          <div className="flex items-start gap-3.5">
            <CollegeLogo className="h-16 w-auto mt-0.5" />
            <div>
              <p className="text-xs font-medium text-[#31251D]">
                {INSTITUTION_INFO.fullCollegeName}
              </p>
              <h3 className="font-display text-base font-bold text-[#A8430C] mt-0.5">
                {INSTITUTION_INFO.platformName}
              </h3>
              <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
                {INSTITUTION_INFO.tagline} Dedicated student welfare and hostel maintenance
                grievance portal.
              </p>
            </div>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold text-[#31251D] mb-3">
              Portal Navigation
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs text-[#64748B]">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="text-left hover:text-[#A8430C]"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="text-left hover:text-[#A8430C]"
              >
                About Hostel
              </button>
              <button
                type="button"
                onClick={() => onNavigate('facilities')}
                className="text-left hover:text-[#A8430C]"
              >
                Hostel Facilities
              </button>
              <button
                type="button"
                onClick={() => onNavigate('raise-complaint')}
                className="text-left hover:text-[#A8430C]"
              >
                Raise Complaint
              </button>
              <button
                type="button"
                onClick={() => onNavigate('track-complaint')}
                className="text-left hover:text-[#A8430C]"
              >
                Track Complaint
              </button>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="text-left hover:text-[#A8430C]"
              >
                Contact Information
              </button>
            </div>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold text-[#31251D] mb-3">
              Institutional Notice & Emergency
            </h4>
            <p className="text-xs text-[#64748B] leading-relaxed">
              For urgent safety, medical, or electrical emergencies, contact your hostel warden or
              college office directly instead of waiting for an online response.
            </p>
            <p className="text-[11px] text-[#64748B] mt-3 leading-relaxed">
              This platform is an independent student welfare system customized for BEC Bagalkote
              and does not claim formal college endorsement prior to institutional approval.
            </p>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <p>
            © {new Date().getFullYear()} {INSTITUTION_INFO.platformName} ·{' '}
            {INSTITUTION_INFO.collegeName}
          </p>
          <p>Confidential student complaint data is encrypted and access-controlled.</p>
        </div>
      </div>
    </footer>
  );
}
