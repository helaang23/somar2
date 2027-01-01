import React from 'react';
import type { CultureId, SettlementDef, TroopDef } from '../../data/types';

const mark = (d: React.ReactNode, color = '#E0B866', size = 18): React.ReactNode => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
/** Emblems of the campaign presets. */
export const MARKS = {
  freebooter: mark(<path d="M4 15 Q12 19 20 15 L18 20 H6Z M12 15 V3 M12 4 Q19 7 18 13 H12" />),
  warrior: mark(<path d="M12 3 L20 6 V12 Q19 18 12 21 Q5 18 4 12 V6Z M12 7 V16" />),
  bannerlord: mark(<path d="M6 21 V3 M6 4 H19 L15.5 8.5 L19 13 H6 M10 8.5 H13" />),
  custom: mark(<path d="M4 7 H14 M18 7 H20 M4 17 H8 M12 17 H20 M16 5 V9 M10 15 V19" />),
};

/** Unit badge: arm of service over tier pips. */
export const TroopBadge: React.FC<{ def: Pick<TroopDef, 'archetype' | 'tier' | 'branch'>; size?: number; pips?: boolean }> = ({ def, size = 34, pips = true }) => {
  const c = def.branch === 'noble' ? '#EFC04E' : def.branch === 'bandit' ? '#B08A78' : def.branch === 'mariner' ? '#7FB4C8' : '#D9C7A0';
  const a = def.archetype;
  return (
    <svg width={size} height={size * 1.18} viewBox="0 0 34 40" className="shrink-0" aria-hidden="true">
      <path d="M2 2 H32 V25 Q31 34 17 39 Q3 34 2 25Z" fill="#2A1E14" stroke={c} strokeWidth={1.6} />
      <g stroke={c} fill="none" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {(a === 'recruit' || a === 'footman') && <path d="M10 26 L22 8 M20 7 L24 6 L23.5 10 M10 14 L18 21" />}
        {(a === 'shield' || a === 'noble_foot') && <><path d="M9 9 Q17 6 25 9 V17 Q24 24 17 27 Q10 24 9 17Z" fill={`${c}33`} /><path d="M17 8 V26 M9 16 H25" /></>}
        {a === 'shock' && <path d="M12 28 L20 6 M20 7 Q28 9 26 17 Q22 15 17.5 14" fill={`${c}44`} />}
        {(a === 'archer' || a === 'marksman' || a === 'noble_archer') && <path d="M20 6 Q9 16 20 28 M20 6 V28 M7 17 H26 M26 17 L22.5 14.5 M26 17 L22.5 19.5" />}
        {a === 'crossbow' && <path d="M17 7 V28 M7 13 Q17 5 27 13 M7 13 L17 18 L27 13" />}
        {a === 'skirmisher' && <path d="M8 26 L22 8 M13 28 L27 10 M22 8 L23 12 M27 10 L28 14" />}
        {(a === 'cavalry' || a === 'horse_archer') && <><path d="M9 28 L11 19 Q9 12 17 8 L22 6 L23 9 Q27 12 26 16 L20 15 Q21 21 23 28" fill={`${c}33`} />{a === 'horse_archer' ? <path d="M24 18 Q30 23 24 28 M24 18 V28" /> : <path d="M6 6 L12 24" />}</>}
        {a === 'mariner' && <path d="M8 21 Q17 28 26 21 L24 26 H10Z M17 21 V7 Q25 11 23 18 H17" fill={`${c}33`} />}
      </g>
      {pips && Array.from({ length: def.tier }, (_, i) => <circle key={i} cx={17 + (i - (def.tier - 1) / 2) * 4.4} cy={32.4} r={1.6} fill={c} />)}
    </svg>
  );
};

const SKY: Record<string, [string, string, string, string]> = {
  steppe: ['#A9BDC4', '#F0D9A0', '#B79F5A', '#8A7640'], meadow: ['#9DB8C9', '#E9D3A2', '#6F8A4A', '#4E6B36'], forest: ['#8FA9A8', '#D9D2A8', '#3F6A41', '#274A30'], mountain: ['#8EA3B8', '#E3D2BE', '#7D7B78', '#55524F'], desert: ['#B9C7C6', '#F1CF93', '#C99B58', '#A2743B'], snow: ['#A9BCCC', '#EDE6DC', '#DDE4E8', '#AAB7C0'], coast: ['#8DB4C9', '#F0D7A4', '#5E93A6', '#3F7488'], sea: ['#8DB4C9', '#F0D7A4', '#5E93A6', '#3F7488'],
};
/** Wide painted banner of a settlement on its own land. */
export const PlaceBanner: React.FC<{ f: Pick<SettlementDef, 'type' | 'biome' | 'originalCulture' | 'shipyardLevel' | 'id'>; className?: string }> = ({ f, className = '' }) => {
  const [a, b, c, d] = SKY[f.biome];
  const id = `p${f.id}`;
  const roof = ({ aurelia: '#A8553A', brevand: '#4A5B75', qazari: '#D3A24E', gaeloc: '#7A6A3A', volgrad: '#5E3F6E', khorgan: '#A8453A', skarheim: '#5C4A36' } as Record<CultureId, string>)[f.originalCulture];
  const wall = ['qazari', 'aurelia'].includes(f.originalCulture) ? '#DCC398' : f.originalCulture === 'skarheim' || f.originalCulture === 'gaeloc' ? '#7D603F' : '#B5A994';
  const dome = f.originalCulture === 'qazari' || f.originalCulture === 'volgrad';
  const tower = (x: number, y: number, w: number, h: number): React.ReactNode => <g key={x}><rect x={x} y={y} width={w} height={h} fill={wall} stroke="#2A1D12" strokeWidth={0.8} />{dome ? <path d={`M${x - 1} ${y} Q${x + w / 2} ${y - w * 1.5} ${x + w + 1} ${y}Z`} fill={roof} stroke="#2A1D12" strokeWidth={0.8} /> : <path d={`M${x - 2} ${y} L${x + w / 2} ${y - w * 0.9} L${x + w + 2} ${y}Z`} fill={roof} stroke="#2A1D12" strokeWidth={0.8} />}<rect x={x + w / 2 - 1.2} y={y + 6} width={2.4} height={5} fill="#2A1D12" /></g>;
  return (
    <svg viewBox="0 0 200 72" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
      <rect width={200} height={72} fill={`url(#${id})`} />
      <circle cx={158} cy={18} r={9} fill="#FFF1C8" opacity={0.85} />
      <path d={f.biome === 'mountain' || f.biome === 'snow' ? 'M0 50 L28 20 L48 40 L74 12 L104 44 L132 24 L166 48 L200 30 V72 H0Z' : f.biome === 'desert' ? 'M0 48 Q40 30 84 46 T200 40 V72 H0Z' : 'M0 46 Q30 34 62 44 T130 42 T200 38 V72 H0Z'} fill={c} opacity={0.75} />
      <path d="M0 58 Q60 48 110 55 T200 52 V72 H0Z" fill={d} />
      {f.type === 'village' ? <>{[62, 88, 118].map((x, i) => <g key={x}><rect x={x} y={44 + i} width={16} height={11} fill={wall} stroke="#2A1D12" strokeWidth={0.8} /><path d={`M${x - 3} ${45 + i} L${x + 8} ${35 + i} L${x + 19} ${45 + i}Z`} fill={roof} stroke="#2A1D12" strokeWidth={0.8} /></g>)}</> : (
        <>{tower(58, 26, 12, 34)}{tower(94, f.type === 'castle' ? 14 : 20, 16, 44)}{tower(130, 28, 12, 32)}<path d="M50 60 V42 H54 V39 H58 V42 H64 V39 H68 V42 H132 V39 H136 V42 H142 V39 H146 V42 H150 V60Z" fill={wall} stroke="#2A1D12" strokeWidth={0.8} /><path d="M95 60 V50 Q102 43 109 50 V60Z" fill="#2A1D12" />{f.type !== 'castle' && [70, 82, 114, 124].map((x) => <path key={x} d={`M${x} 42 L${x + 5} 35 L${x + 10} 42Z`} fill={roof} stroke="#2A1D12" strokeWidth={0.6} />)}</>
      )}
      {(f.shipyardLevel > 0 || f.type === 'port') && <><path d="M150 62 Q175 58 200 61 V72 H146Z" fill="#4A7F94" /><path d="M160 62 Q170 68 182 62 L179 66 H163Z M170 62 V46 Q180 50 178 59 H170" fill="#E8D7B0" stroke="#2A1D12" strokeWidth={0.8} /></>}
    </svg>
  );
};
