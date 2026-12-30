import React from 'react';
import type { BannerConfig } from '../../data/types';

export const SunsplitEmblem: React.FC<{ size?: number; className?: string }> = ({ size = 76, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="sunGold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#F6DC92" />
        <stop offset="55%" stopColor="#D99B3E" />
        <stop offset="100%" stopColor="#8F5D1C" />
      </linearGradient>
    </defs>
    {/* Left & right rays split down the middle */}
    <g stroke="url(#sunGold)" strokeWidth="2.4" strokeLinecap="round">
      <line x1="56" y1="12" x2="56" y2="28" />
      <line x1="64" y1="12" x2="64" y2="28" />
      <line x1="22" y1="30" x2="36" y2="41" />
      <line x1="98" y1="30" x2="84" y2="41" />
      <line x1="12" y1="60" x2="29" y2="60" />
      <line x1="108" y1="60" x2="91" y2="60" />
      <line x1="22" y1="90" x2="36" y2="79" />
      <line x1="98" y1="90" x2="84" y2="79" />
      <line x1="56" y1="92" x2="56" y2="108" />
      <line x1="64" y1="92" x2="64" y2="108" />
    </g>
    {/* Left fractured half-sun */}
    <path d="M56 32 A28 28 0 0 0 56 88 L56 72 L50 64 L56 54 L52 44 Z" fill="url(#sunGold)" />
    {/* Right fractured half-sun */}
    <path d="M64 32 A28 28 0 0 1 64 88 L64 72 L70 62 L64 52 L68 42 Z" fill="url(#sunGold)" opacity="0.92" />
    {/* Outer engraved bronze ring */}
    <circle cx="60" cy="60" r="40" fill="none" stroke="#8C6B38" strokeWidth="1.5" strokeDasharray="118 14" />
  </svg>
);

/** Original charges, drawn around the centre of the field. */
const EMBLEM_ART: Record<string, string> = {
  eagle: 'M0 -13 L3 -9 L2 -5 Q10 -11 16 -7 Q13 -5 14 -1 Q10 -2 10 3 Q6 1 3 4 L4 12 L0 9 L-4 12 L-3 4 Q-6 1 -10 3 Q-10 -2 -14 -1 Q-13 -5 -16 -7 Q-10 -11 -2 -5 L-3 -9Z',
  stag: 'M-3 -2 L-9 -5 L-10 -13 L-8 -8 L-6 -13 L-5 -6 L-1 -4 H1 L5 -6 L6 -13 L8 -8 L10 -13 L9 -5 L3 -2 L7 0 L4 2 L3 10 Q0 14 -3 10 L-4 2 L-7 0Z',
  wolf: 'M-11 -12 L-5 -7 H5 L11 -12 L11 0 L6 6 L3 13 H-3 L-6 6 L-11 0Z M-6 -2 L-2 0 L-6 1Z M6 -2 L2 0 L6 1Z',
  raven: 'M-14 2 L-7 -8 Q0 -13 5 -8 L14 -5 L7 -3 Q8 4 2 8 L4 13 L-1 9 L-14 12 Q-8 7 -8 1Z',
  axe: 'M-2 -13 H2 V-10 Q12 -15 13 -2 Q8 -5 2 -1 V14 H-2Z M-2 -10 Q-12 -15 -13 -2 Q-8 -5 -2 -1Z',
  shield: 'M-11 -11 Q0 -7 11 -11 V1 Q9 10 0 14 Q-9 10 -11 1Z',
  tower: 'M-9 -13 H-5 V-9 H-2 V-13 H2 V-9 H5 V-13 H9 V-5 H7 V13 H3 V7 Q0 3 -3 7 V13 H-7 V-5 H-9Z',
};

/** Pattern and charge on a 64 × 82 cloth; each shape below cuts its own piece out of it. */
const BannerField: React.FC<{ banner: BannerConfig }> = ({ banner }) => (
  <>
    <rect x="0" y="0" width="64" height="82" fill={banner.primaryColor} />
    {banner.pattern === 'halved' && <rect x="32" y="0" width="32" height="82" fill={banner.secondaryColor} />}
    {banner.pattern === 'quartered' && (
      <>
        <rect x="32" y="0" width="32" height="40" fill={banner.secondaryColor} />
        <rect x="0" y="40" width="32" height="42" fill={banner.secondaryColor} />
      </>
    )}
    {banner.pattern === 'chevron' && <polygon points="0,82 32,38 64,82" fill={banner.secondaryColor} />}
    {banner.pattern === 'cross' && (
      <>
        <rect x="26" y="0" width="12" height="82" fill={banner.secondaryColor} />
        <rect x="0" y="30" width="64" height="12" fill={banner.secondaryColor} />
      </>
    )}
    {banner.pattern === 'sunburst' &&
      [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a1 = (i / 8) * Math.PI * 2;
        const a2 = a1 + Math.PI / 14;
        return (
          <polygon
            key={i}
            points={`32,34 ${32 + Math.cos(a1) * 58},${34 + Math.sin(a1) * 58} ${32 + Math.cos(a2) * 58},${34 + Math.sin(a2) * 58}`}
            fill={banner.secondaryColor}
          />
        );
      })}
    {/* Emblem */}
    <g fill={banner.emblemColor} stroke="rgba(24,17,12,.62)" strokeWidth="1.3" style={{ paintOrder: 'stroke' }} transform="translate(32 34)">
      {banner.emblem === 'sun' && <circle cx="0" cy="0" r="11" />}
      {banner.emblem === 'crown' && <polygon points="-14,10 -14,-6 -5,1 0,-11 5,1 14,-6 14,10" />}
      {banner.emblem === 'crescent' && (
        <>
          <circle cx="0" cy="0" r="12" />
          <circle cx="5" cy="-2" r="9" stroke="none" fill={banner.primaryColor} />
        </>
      )}
      {EMBLEM_ART[banner.emblem] && <path d={EMBLEM_ART[banner.emblem]} />}
    </g>
  </>
);
const SHAPES = {
  shield: { clip: 'M4 4 H60 V54 L32 78 L4 54 Z', box: '0 0 64 82' },
  flag: { clip: 'M2 2 H62 V78 H2 Z', box: '0 0 64 80' },
  round: { clip: 'M32 7 A27 27 0 1 0 32 61 A27 27 0 1 0 32 7 Z', box: '4 6 56 56' },
};
/** A house's arms: on a shield, on an upright flag, or on a round badge. */
export const BannerCrest: React.FC<{ banner: BannerConfig; width?: number; height?: number; className?: string; shape?: keyof typeof SHAPES }> = ({ banner, width = 44, height = 56, className = '', shape = 'shield' }) => {
  const id = `bc_${shape}`;
  const { clip, box } = SHAPES[shape];
  return (
    <svg width={width} height={height} viewBox={box} className={className} aria-hidden="true">
      <defs><clipPath id={id}><path d={clip} /></clipPath></defs>
      <g clipPath={`url(#${id})`}><BannerField banner={banner} /></g>
      {shape === 'shield' ? <path d={clip} fill="none" stroke="#C8963F" strokeWidth="2.5" /> : shape === 'flag' ? <><path d="M2 2 H62 V78 H2 Z" fill="none" stroke="#cfa04e" strokeWidth="1" vectorEffect="non-scaling-stroke" /><path d="M6 6 H58 V74 H6 Z" fill="none" stroke="rgba(216,164,73,.35)" strokeWidth="1" vectorEffect="non-scaling-stroke" /></> : null}
    </svg>
  );
};

export const SkillGeometricIcon: React.FC<{ icon: string; size?: number; color?: string }> = ({
  icon,
  size = 22,
  color = '#C8963F',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {icon === 'sword' && (<><path d="M5 19L19 5" /><path d="M15 5h4v4" /><path d="M7 13l4 4" /></>)}
    {icon === 'greatsword' && (<><path d="M12 3v15" /><path d="M8 14h8" /><path d="M10 3l2-1 2 1v11h-4z" /><path d="M12 18v3" /></>)}
    {icon === 'spear' && (<><path d="M4 20L19 5" /><polygon points="19,5 15,6 18,9" fill={color} /></>)}
    {icon === 'bow' && (<><path d="M16 4c4 4 4 12 0 16" /><path d="M16 4L6 12l10 8" /><path d="M4 12h14" /></>)}
    {icon === 'crossbow' && (<><path d="M5 19L18 6" /><path d="M6 10c4-4 10-4 14 0" /><path d="M10 14l4 4" /></>)}
    {icon === 'javelin' && (<><path d="M3 21L21 3" /><path d="M17 3h4v4" /><path d="M7 17l-2 2" /></>)}
    {icon === 'horse' && (<><path d="M6 19l2-7 4-5 5-2 2 4-3 2v8" /><path d="M10 12h5" /><circle cx="15" cy="7" r="0.8" fill={color} /></>)}
    {icon === 'boots' && (<><path d="M7 5v10l-2 3v2h13v-3l-5-2V5z" /></>)}
    {icon === 'anvil' && (<><path d="M4 10h16l-3 5H7z" /><path d="M8 15l-1 5h10l-1-5" /><path d="M4 10l-2 2h3" /></>)}
    {icon === 'compass' && (<><circle cx="12" cy="12" r="9" /><polygon points="12,6 14,12 12,18 10,12" /></>)}
    {icon === 'banner' && (<><path d="M6 3v18" /><path d="M6 4h11l-3 4 3 4H6" /></>)}
    {icon === 'dagger' && (<><path d="M6 18L17 7l1-4-4 1L3 15z" /><path d="M9 11l4 4" /></>)}
    {icon === 'crown' && (<><path d="M3 18l2-10 4 4 3-6 3 6 4-4 2 10z" /></>)}
    {icon === 'star' && (<><polygon points="12,3 14.8,9 21,9.6 16.4,13.8 17.8,20 12,16.8 6.2,20 7.6,13.8 3,9.6 9.2,9" /></>)}
    {icon === 'coins' && (<><circle cx="9" cy="14" r="5" /><circle cx="15" cy="10" r="5" /></>)}
    {icon === 'scales' && (<><path d="M12 4v16M7 20h10M5 8h14" /><path d="M5 8l-2 5h4zM19 8l-2 5h4z" /></>)}
    {icon === 'chalice' && (<><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M12 14v5M8 19h8" /></>)}
    {icon === 'siege' && (<><rect x="5" y="6" width="14" height="14" /><path d="M5 10h14M9 6V3h2v3h2V3h2v3" /><path d="M10 20v-4a2 2 0 0 1 4 0v4" /></>)}
    {icon === 'anchor' && (<><circle cx="12" cy="5" r="2" /><path d="M12 7v13M8 10h8" /><path d="M4 13c0 4 4 7 8 7s8-3 8-7" /></>)}
    {icon === 'helm' && (<><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="1.6" /><path d="M12 2v8M12 14v8M2 12h8M14 12h8M5 5l5.8 5.8M13.2 13.2L19 19M19 5l-5.8 5.8M10.8 13.2L5 19" /></>)}
    {icon === 'hull' && (<><path d="M3 14h18l-3 6H6z" /><path d="M12 14V3" /><path d="M12 4c4 1 6 4 6 8h-6" /></>)}
    {!['anchor','helm','hull','sword','greatsword','spear','bow','crossbow','javelin','horse','boots','anvil','compass','banner','dagger','crown','star','coins','scales','chalice','siege'].includes(icon) && (
      <polygon points="12,3 20,12 12,21 4,12" />
    )}
  </svg>
);

export const BronzeDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`h-px w-full bg-gradient-to-r from-transparent via-line to-transparent ${className}`} />
);
