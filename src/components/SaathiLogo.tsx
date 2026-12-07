import React from 'react';

const SAATHI_CUBE_LIGHT = '/src/assets/images/saathi_cube_light_1796449153101.jpg';
const SAATHI_CUBE_DARK = '/src/assets/images/saathi_cube_dark_1796449153077.jpg';

interface SaathiCubeProps {
  size?: number;
  className?: string;
  animated?: boolean;
  showOrbit?: boolean;
}

/**
 * High-class Blender 3D sculptural 3x3 crystal dichroic glass cube mark.
 * Uses pure studio-isolated renders with zero external light flares:
 * - Light mode: pure white backdrop blended via mix-blend-multiply
 * - Dark mode: pure obsidian backdrop blended via mix-blend-screen
 */
export const SaathiCubeLogo: React.FC<SaathiCubeProps> = ({
  size = 44,
  className = '',
  animated = false,
}) => {
  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        animated ? 'animate-saathi-float' : ''
      } ${className}`}
    >
      <img
        src={SAATHI_CUBE_LIGHT}
        alt="Saathi 3D glass cube mark"
        width={size}
        height={size}
        draggable={false}
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain block dark:hidden mix-blend-multiply"
      />
      <img
        src={SAATHI_CUBE_DARK}
        alt="Saathi 3D glass cube mark"
        width={size}
        height={size}
        draggable={false}
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain hidden dark:block mix-blend-screen"
      />
    </span>
  );
};

export const SaathiWordmark: React.FC<{ size?: 'sm' | 'md' | 'lg'; showTagline?: boolean }> = ({
  size = 'md',
  showTagline = false,
}) => {
  const cubeSize = size === 'sm' ? 32 : size === 'lg' ? 52 : 38;
  const textClass =
    size === 'sm'
      ? 'text-[17.5px] font-semibold tracking-[-0.03em]'
      : size === 'lg'
        ? 'text-[27px] font-semibold tracking-[-0.035em]'
        : 'text-[20px] font-semibold tracking-[-0.03em]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <SaathiCubeLogo size={cubeSize} />
      <span className="flex flex-col leading-none">
        <span className={`font-display text-[#141722] dark:text-[#F8FAFC] ${textClass}`}>Saathi</span>
        {showTagline && (
          <span className="text-[11px] font-normal tracking-[-0.01em] text-[#697386] dark:text-[#94A3B8] mt-1">
            Different perspectives. One evolving idea.
          </span>
        )}
      </span>
    </span>
  );
};

/** Custom original SVG provider marks for "Your AI. Your choice." */
export const ProviderLogo: React.FC<{ provider: string; size?: number }> = ({ provider, size = 20 }) => {
  if (provider === 'builtin_gemini' || provider === 'gemini') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="gem-star" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F8DF7" />
            <stop offset="50%" stopColor="#665CE6" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
        </defs>
        <path
          d="M12 2C12.8 7.5 16.5 11.2 22 12C16.5 12.8 12.8 16.5 12 22C11.2 16.5 7.5 12.8 2 12C7.5 11.2 11.2 7.5 12 2Z"
          fill="url(#gem-star)"
        />
      </svg>
    );
  }
  if (provider === 'openai') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" stroke="#10A37F" strokeWidth="1.8" />
        <path
          d="M12 6.5L16.7 9.2V14.8L12 17.5L7.3 14.8V9.2L12 6.5Z"
          stroke="#10A37F"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="2.2" fill="#10A37F" />
      </svg>
    );
  }
  if (provider === 'anthropic') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#D97757" fillOpacity="0.15" stroke="#D97757" strokeWidth="1.6" />
        <path d="M8.2 16.8L11.7 7.2H13.4L16.8 16.8H14.8L14 14.5H10.9L10.1 16.8H8.2ZM11.4 12.9H13.5L12.5 9.8L11.4 12.9Z" fill="#D97757" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" stroke="#665CE6" strokeWidth="1.7" />
      <path d="M8 12H16M12 8V16" stroke="#665CE6" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
};

/** Custom SVG recognition badges for Curious & Helpful */
export const RecognitionBadgeGraphic: React.FC<{ type: 'curious' | 'helpful'; size?: number }> = ({
  type,
  size = 38,
}) => {
  if (type === 'curious') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="bdg-cur" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#93D5FF" />
            <stop offset="50%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#C084FC" />
          </linearGradient>
        </defs>
        <circle cx="24" cy="24" r="21" fill="url(#bdg-cur)" fillOpacity="0.16" stroke="url(#bdg-cur)" strokeWidth="2" />
        <path
          d="M24 11L27.2 19.8L36 23L27.2 26.2L24 35L20.8 26.2L12 23L20.8 19.8L24 11Z"
          fill="url(#bdg-cur)"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="bdg-hlp" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5EEAD4" />
          <stop offset="50%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#665CE6" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill="url(#bdg-hlp)" fillOpacity="0.16" stroke="url(#bdg-hlp)" strokeWidth="2" />
      <path
        d="M16 24.5L21.5 30L33 18.5"
        stroke="url(#bdg-hlp)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
