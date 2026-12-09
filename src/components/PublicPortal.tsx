import {
  Activity,
  Building2,
  Droplets,
  FilePlus2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Search,
  Shield,
  ShieldCheck,
  Sun,
  Trophy,
  Utensils,
  Wifi,
  Zap,
  ExternalLink,
} from 'lucide-react';
import { INSTITUTION_INFO, VERIFIED_FACILITIES } from '../data/officialHostels';
import type { HostelContactRecord, HostelRecord } from '../types/hostelcare';
import type { AppView } from './InstitutionalHeader';

interface PublicPortalProps {
  section: 'home' | 'about' | 'facilities' | 'contact';
  hostels: HostelRecord[];
  contacts: HostelContactRecord[];
  onNavigate: (view: AppView, preselectedHostelId?: string) => void;
}

const FACILITY_ICONS: Record<string, typeof Utensils> = {
  utensils: Utensils,
  droplets: Droplets,
  sun: Sun,
  wifi: Wifi,
  zap: Zap,
  trophy: Trophy,
  activity: Activity,
  shield: ShieldCheck,
  building: Building2,
};

export function ResilientImage({
  src,
  alt,
  caption,
  className = '',
}: {
  src: string;
  alt: string;
  caption?: string;
  className?: string;
}) {
  return (
    <figure className="h-full flex flex-col">
      <div className="relative overflow-hidden rounded-xl border border-[#E8DCCF] bg-[#FFF9F3] flex-1">
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover ${className}`}
          onError={(e) => {
            const target = e.currentTarget;
            target.style.display = 'none';
            const fallback = target.nextElementSibling as HTMLElement | null;
            if (fallback) fallback.style.display = 'flex';
          }}
        />
        <div
          style={{ display: 'none' }}
          className="w-full h-full min-h-[220px] flex-col items-center justify-center p-6 text-center bg-[#FFF9F3] text-[#64748B]"
        >
          <Building2 className="w-10 h-10 text-[#D65C13] mb-2" />
          <p className="text-sm font-medium text-[#31251D]">{alt}</p>
        </div>
      </div>
      {caption && (
        <figcaption className="mt-2 text-xs text-[#64748B] leading-snug">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

export function PublicPortal({
  section,
  hostels,
  contacts,
  onNavigate,
}: PublicPortalProps) {
  const showHero = section === 'home';
  const showAbout = section === 'home' || section === 'about';
  const showFacilities = section === 'home' || section === 'facilities';
  const showContacts = section === 'home' || section === 'contact';

  return (
    <div className="bg-white">
      {/* Hero Section */}
      {showHero && (
        <section className="bg-[#FFF9F3] border-b border-[#E8DCCF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-semibold tracking-wide text-[#A8430C] mb-3">
                  {INSTITUTION_INFO.fullCollegeName} · Student Welfare Portal
                </p>
                <h1
                  className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#31251D] leading-tight mb-5"
                  style={{ textWrap: 'balance' }}
                >
                  A Better Hostel. A Better Student Life.
                </h1>
                <p className="text-base text-[#64748B] leading-relaxed max-w-xl mb-8">
                  Report hostel-related problems securely, track your complaints and connect with
                  hostel administration through a dedicated student welfare platform.
                </p>

                <div className="flex flex-wrap items-center gap-3 mb-7">
                  <button
                    type="button"
                    onClick={() => onNavigate('raise-complaint')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#A8430C] text-white text-sm font-semibold hover:bg-[#8E3709] transition-colors whitespace-nowrap shrink-0 shadow-sm"
                  >
                    <FilePlus2 className="w-4 h-4" />
                    Raise a Complaint
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('track-complaint')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white border border-[#D65C13] text-[#A8430C] text-sm font-semibold hover:bg-[#FCEBD9] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Search className="w-4 h-4" />
                    Track My Complaint
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('warden-login')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white border border-[#E8DCCF] text-[#31251D] text-sm font-medium hover:bg-[#FCEBD9]/60 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Shield className="w-4 h-4 text-[#A8430C]" />
                    Warden Login
                  </button>
                </div>

                <div className="flex items-start gap-3 p-4 rounded-lg bg-white border border-[#E8DCCF]">
                  <Lock className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                  <p className="text-sm text-[#31251D] leading-relaxed">
                    Your complaints are confidential and accessible only to you and your
                    authorized hostel warden.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                <div className="w-full min-h-[280px] lg:min-h-[380px]">
                  <ResilientImage
                    src="/src/assets/images/bec_hostel_hero_illustration_1796803100210.jpg"
                    alt="Representative BEC Bagalkote Hostel Campus Courtyard Illustration"
                    caption="Representative campus hostel illustration · Official institutional photographs can be uploaded via Warden Hostel Management."
                    className="lg:h-full"
                  />
                </div>
              </div>
            </div>

            {/* Institutional Overview Strip */}
            <div className="mt-10 pt-8 border-t border-[#E8DCCF] grid grid-cols-2 md:grid-cols-4 gap-6">
              <div>
                <p className="text-2xl font-display font-bold text-[#31251D] tabular-nums">4</p>
                <p className="text-xs text-[#64748B] mt-1">Residential Hostel Blocks</p>
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-[#31251D] tabular-nums">1,764</p>
                <p className="text-xs text-[#64748B] mt-1">Total Student Capacity</p>
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-[#31251D] tabular-nums">642</p>
                <p className="text-xs text-[#64748B] mt-1">Residential Hostel Rooms</p>
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-[#A8430C]">Private & Verified</p>
                <p className="text-xs text-[#64748B] mt-1">USN-Bound Complaint Confidentiality</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Official Hostel Blocks */}
      {showAbout && (
        <section className="py-14 lg:py-16 bg-white border-b border-[#E8DCCF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-semibold text-[#A8430C] mb-2">
                Residential Hostels · BEC Bagalkote
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#31251D]">
                Official Hostel Blocks & Administration
              </h2>
              <p className="text-sm text-[#64748B] mt-2 leading-relaxed">
                Select your assigned residential block to view verified hostel details, authorized
                warden contact information, or submit a confidential maintenance complaint.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
              {hostels.map((hostel) => (
                <article
                  key={hostel.hostelId}
                  className="bg-white border border-[#E8DCCF] rounded-xl overflow-hidden shadow-xs flex flex-col"
                >
                  <div className="h-52 w-full bg-[#FFF9F3] border-b border-[#E8DCCF] overflow-hidden">
                    <img
                      src={hostel.imageUrl}
                      alt={`${hostel.name} illustration`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#64748B] mb-2">
                        <span className="font-semibold text-[#A8430C]">{hostel.type}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Est. {hostel.establishedYear}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {hostel.capacityStudents} Students ({hostel.capacityRooms} Rooms)
                        </span>
                      </div>
                      <h3 className="font-display text-xl font-bold text-[#31251D] mb-3">
                        {hostel.name}
                      </h3>

                      <p className="text-xs font-semibold text-[#31251D] mb-2">
                        Verified Facilities
                      </p>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[#64748B] mb-5">
                        {hostel.facilities.slice(0, 6).map((fac, idx) => (
                          <li key={idx} className="truncate">
                            · {fac}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-4 border-t border-[#E8DCCF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs text-[#64748B]">{hostel.wardenDesignation}</p>
                        <p className="text-sm font-semibold text-[#31251D]">{hostel.wardenName}</p>
                        <p className="text-xs font-mono text-[#A8430C] tabular-nums mt-0.5">
                          {hostel.wardenPhone}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('raise-complaint', hostel.hostelId)}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#A8430C] text-white text-xs font-semibold hover:bg-[#8E3709] transition-colors whitespace-nowrap shrink-0"
                      >
                        <FilePlus2 className="w-4 h-4" />
                        Raise Complaint
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Hostel Facilities Section */}
      {showFacilities && (
        <section className="py-14 lg:py-16 bg-[#FFF9F3] border-b border-[#E8DCCF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-semibold text-[#A8430C] mb-2">
                Campus Infrastructure & Student Welfare
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#31251D]">
                Verified Hostel Facilities
              </h2>
              <p className="text-sm text-[#64748B] mt-2 leading-relaxed">
                Essential dining, water purification, solar hot water, connectivity, security, and
                recreation infrastructure maintained across BEC hostels.
              </p>
            </div>

            {/* Featured visual overview strip */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
              <ResilientImage
                src="/src/assets/images/bec_mess_dining_illustration_1796803100045.jpg"
                alt="Hostel Pure Vegetarian Dining Hall and Kitchen Illustration"
                caption="Pure vegetarian hostel mess & hygienic dining hall illustration"
              />
              <ResilientImage
                src="/src/assets/images/bec_utilities_water_illustration_1796803099811.jpg"
                alt="RO Drinking Water and Solar Water Heater Systems Illustration"
                caption="RO purified drinking water & solar water heating systems illustration"
              />
              <ResilientImage
                src="/src/assets/images/bec_sports_campus_illustration_1796803099947.jpg"
                alt="Hostel Volleyball Ground and Indoor Recreation Facilities Illustration"
                caption="Volleyball ground & indoor sports recreation hall illustration"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {VERIFIED_FACILITIES.map((facility) => {
                const Icon = FACILITY_ICONS[facility.iconKey] || Building2;
                return (
                  <div
                    key={facility.id}
                    className="bg-white border border-[#E8DCCF] rounded-xl p-5 flex items-start gap-4"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#FCEBD9] text-[#A8430C] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#31251D]">
                        {facility.title}
                      </h3>
                      <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                        {facility.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Contact Information Section */}
      {showContacts && (
        <section className="py-14 lg:py-16 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-4 space-y-5">
                <div>
                  <p className="text-xs font-semibold text-[#A8430C] mb-2">
                    Official Institutional Directory
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#31251D]">
                    Hostel Office & Warden Contacts
                  </h2>
                  <p className="text-sm text-[#64748B] mt-2 leading-relaxed">
                    Verified BEC hostel administration contacts for boys&apos; and girls&apos;
                    residential blocks. Private maintenance worker phone numbers are restricted to
                    authorized wardens.
                  </p>
                </div>

                <div className="bg-[#FFF9F3] border border-[#E8DCCF] rounded-xl p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-[#A8430C] mt-1 shrink-0" />
                    <div className="text-xs text-[#31251D] leading-relaxed">
                      <p className="font-semibold">{INSTITUTION_INFO.fullCollegeName}</p>
                      <p className="text-[#64748B] mt-0.5">{INSTITUTION_INFO.address}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[#31251D]">
                    <Phone className="w-4 h-4 text-[#A8430C] shrink-0" />
                    <span className="font-mono tabular-nums">{INSTITUTION_INFO.collegePhone}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[#31251D]">
                    <Mail className="w-4 h-4 text-[#A8430C] shrink-0" />
                    <span>{INSTITUTION_INFO.collegeEmail}</span>
                  </div>
                  <div className="pt-2 border-t border-[#E8DCCF]">
                    <a
                      href={INSTITUTION_INFO.officialWebsite}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A8430C] hover:underline"
                    >
                      Official BEC Hostel Webpage
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8">
                <div className="bg-white border border-[#E8DCCF] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#FFF9F3] border-b border-[#E8DCCF] text-xs font-semibold text-[#31251D]">
                          <th className="py-3.5 px-4">Authority Name</th>
                          <th className="py-3.5 px-4">Designation & Block</th>
                          <th className="py-3.5 px-4">Official Contact</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8DCCF] text-sm">
                        {contacts.map((c) => (
                          <tr key={c.contactId} className="hover:bg-[#FFF9F3]/60">
                            <td className="py-3.5 px-4 font-medium text-[#31251D] whitespace-nowrap">
                              {c.name}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#64748B]">
                              {c.designation}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs text-[#A8430C] tabular-nums whitespace-nowrap">
                              {c.contactNumber}
                              {c.email ? (
                                <span className="block font-sans text-[#64748B] mt-0.5">
                                  {c.email}
                                </span>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
