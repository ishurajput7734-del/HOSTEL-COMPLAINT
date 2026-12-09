import { useState } from 'react';

interface CollegeLogoProps {
  className?: string;
  alt?: string;
  priority?: boolean;
}

export function CollegeLogo({
  className = 'h-14 w-auto',
  alt = "B.V.V. Sangha's Basaveshwar Engineering College, Bagalkote Official Logo",
  priority = false,
}: CollegeLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} aspect-[295/367] rounded border border-[#E8DCCF] bg-[#FFF9F3] flex items-center justify-center text-[10px] font-bold text-[#A8430C] px-1 text-center`}
        aria-label={alt}
      >
        BVVS BEC
      </div>
    );
  }

  return (
    <img
      src="/assets/bec-logo.webp"
      alt={alt}
      width={295}
      height={367}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      className={`object-contain shrink-0 select-none ${className}`}
    />
  );
}
