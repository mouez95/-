import React, { useEffect, useState } from 'react';

interface TeamBadgeProps {
  src: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'default' | 'medallion';
}

export const TeamBadge: React.FC<TeamBadgeProps> = React.memo(
  ({ src, name, size = 'md', variant = 'default' }) => {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
      setFailed(false);
    }, [src]);

    const dims =
      size === 'sm'
        ? 'h-6 w-6 text-[10px]'
        : size === 'xl'
          ? 'h-11 w-11 sm:h-14 sm:w-14 md:h-16 md:w-16 text-xs sm:text-sm'
          : size === 'lg'
            ? 'h-12 w-12 text-sm'
            : 'h-9 w-9 text-xs';

    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0] || '')
      .join('')
      .toUpperCase();

    if (!src || failed) {
      return (
        <div
          aria-hidden="true"
          className={`${dims} inline-flex shrink-0 items-center justify-center font-mono font-bold select-none ${
            variant === 'medallion'
              ? 'rounded-full border-2 border-slate-200/80 bg-gradient-to-b from-slate-700 to-slate-950 text-white crest-3d-shadow'
              : 'rounded-lg border border-white/15 bg-white/5 text-slate-300'
          }`}
        >
          {initials || 'FC'}
        </div>
      );
    }

    if (variant === 'medallion') {
      return (
        <img
          src={src}
          alt={name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${dims} shrink-0 object-contain crest-3d-shadow select-none`}
        />
      );
    }

    return (
      <img
        src={src}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims} shrink-0 rounded-lg object-contain bg-white/[0.04] p-0.5`}
      />
    );
  }
);
