import React, { useEffect, useId, useState } from 'react';
import { CULTURES } from '../data/cultures';
import { cachedPortrait, itemPictureKey, requestItemPicture } from '../game/portraitGenerator';
import { ITEMS } from '../data/items';
import type { ItemDef, ItemQuality } from '../data/types';

/** Metal, wood, leather and cloth of each quality, light to dark. */
const METAL: Record<ItemQuality, [string, string, string]> = {
  rusty: ['#B59A84', '#7C5B47', '#43302A'], plain: ['#E8E4DA', '#A5A39C', '#55534F'], fine: ['#FFFFFF', '#B9C4CE', '#5A6672'], lordly: ['#FFF3CB', '#D8A94A', '#7A5117'], legendary: ['#FFFBE6', '#F2B24E', '#A24A12'],
};
export const QUALITY_COLOR: Record<ItemQuality, string> = { rusty: '#8C8379', plain: '#B08748', fine: '#C3CEDA', lordly: '#EFC04E', legendary: '#FF9A3C' };
const TINT: Record<string, string> = { aurelia: '#55305F', brevand: '#7F2B29', qazari: '#C9983A', gaeloc: '#4F6030', volgrad: '#54738F', khorgan: '#3B7470', skarheim: '#2F4F6F' };

interface Ink { m: string; w: string; l: string; c: string; g: string; tint: string }
type Draw = (k: Ink) => React.ReactNode;
const S = '#1A120C';
const line = { stroke: S, strokeWidth: 1.1, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** Long things are drawn upright and laid across the tile. */
const across = (n: React.ReactNode, deg = 45): React.ReactNode => <g transform={`rotate(${deg} 32 32)`}>{n}</g>;
const hilt = (k: Ink, y: number, w = 9, grip = 11): React.ReactNode => (
  <g {...line}>
    <rect x={30} y={y} width={4} height={grip} rx={1} fill={k.l} />
    {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={30} x2={34} y1={y + grip * f + 0.8} y2={y + grip * f - 0.8} stroke={k.g} strokeWidth={0.8} />)}
    <path d={`M${32 - w} ${y - 2.4} Q32 ${y - 0.2} ${32 + w} ${y - 2.4} L${32 + w - 1} ${y + 1.2} Q32 ${y + 2.6} ${32 - w + 1} ${y + 1.2}Z`} fill={k.g} />
    <circle cx={32} cy={y + grip + 2} r={2.9} fill={k.g} />
    <circle cx={31.2} cy={y + grip + 1.2} r={0.9} fill="#FFF6DA" stroke="none" />
  </g>
);
const straight = (k: Ink, top: number, bottom: number, w: number): React.ReactNode => (
  <g {...line}>
    <path d={`M${32 - w} ${bottom} L${32 - w * 0.82} ${top + 7} L32 ${top} L${32 + w * 0.82} ${top + 7} L${32 + w} ${bottom}Z`} fill={k.m} />
    <path d={`M32 ${top + 1} L32 ${bottom} L${32 + w} ${bottom} L${32 + w * 0.82} ${top + 7}Z`} fill="#000" opacity={0.2} stroke="none" />
    <path d={`M32 ${top + 9} V${bottom - 2}`} stroke="#fff" opacity={0.65} strokeWidth={0.9} />
  </g>
);
const shaft = (k: Ink, top: number, bottom: number, w = 1.5): React.ReactNode => (
  <g {...line}><rect x={32 - w} y={top} width={w * 2} height={bottom - top} rx={1} fill={k.w} /><line x1={31.6} x2={31.6} y1={top + 3} y2={bottom - 3} stroke="#F2CF97" strokeWidth={0.5} opacity={0.7} /></g>
);
const leafPoint = (k: Ink, y: number, w = 4, h = 12): React.ReactNode => (
  <g {...line}><path d={`M32 ${y} Q${32 + w * 1.4} ${y + h * 0.6} ${32 + w * 0.35} ${y + h} H${32 - w * 0.35} Q${32 - w * 1.4} ${y + h * 0.6} 32 ${y}Z`} fill={k.m} /><path d={`M32 ${y + 1} V${y + h}`} stroke="#fff" opacity={0.6} strokeWidth={0.8} /><rect x={30.3} y={y + h} width={3.4} height={4} fill={k.g} /></g>
);
const axeHead = (k: Ink, y: number, r: number, both = false): React.ReactNode => (
  <g {...line}>
    {both && <path d={`M31 ${y + 2} Q${31 - r * 0.6} ${y - r * 0.2} ${31 - r} ${y - r * 0.45} Q${31 - r * 1.25} ${y + r * 0.45} ${31 - r} ${y + r * 1.25} Q${31 - r * 0.6} ${y + r * 0.9} 31 ${y + r * 0.62}Z`} fill={k.m} />}
    <path d={`M33 ${y + 1} Q${33 + r * 0.6} ${y - r * 0.2} ${33 + r} ${y - r * 0.5} Q${33 + r * 1.35} ${y + r * 0.5} ${33 + r} ${y + r * 1.45} Q${33 + r * 0.55} ${y + r} 33 ${y + r * 0.66}Z`} fill={k.m} />
    <path d={`M${33 + r * 0.92} ${y - r * 0.36} Q${33 + r * 1.2} ${y + r * 0.5} ${33 + r * 0.92} ${y + r * 1.3}`} fill="none" stroke="#fff" opacity={0.75} />
    <rect x={29.4} y={y} width={5.2} height={r * 0.72} rx={1} fill={k.g} />
  </g>
);

const WEAPON: Record<string, Draw> = {
  sword_1h: (k) => across(<>{straight(k, 6, 42, 3.1)}{hilt(k, 43, 8, 9)}</>),
  sword_2h: (k) => across(<>{straight(k, 0, 40, 3.6)}{hilt(k, 41, 11, 15)}</>),
  sword_bastard: (k) => across(<>{straight(k, 2, 41, 3.3)}{hilt(k, 42, 10, 13)}</>),
  axe_1h: (k) => across(<>{shaft(k, 8, 56)}{axeHead(k, 12, 12)}</>),
  axe_2h: (k) => across(<>{shaft(k, 3, 62, 1.7)}{axeHead(k, 9, 13, true)}</>),
  mace_1h: (k) => across(<>{shaft(k, 20, 57, 1.8)}<g {...line}>{[-6, -3, 0, 3, 6].map((x) => <path key={x} d={`M${32 + x * 0.35} 8 Q${32 + x * 1.7} 15 ${32 + x * 0.35} 23Z`} fill={k.m} />)}<circle cx={32} cy={7} r={2} fill={k.g} /><rect x={29.6} y={22} width={4.8} height={3} fill={k.g} /></g></>),
  mace_2h: (k) => across(<>{shaft(k, 12, 62, 1.9)}<g {...line}><rect x={21} y={6} width={22} height={13} rx={2.5} fill={k.m} /><path d="M21 9 H43 M21 16 H43" stroke="#fff" opacity={0.45} /><rect x={29} y={5} width={6} height={15} fill={k.g} /></g></>),
  spear: (k) => across(<>{shaft(k, 12, 63, 1.3)}{leafPoint(k, 1, 3.6, 12)}</>),
  lance: (k) => across(<>{shaft(k, 10, 63, 1.7)}{leafPoint(k, 0, 2.8, 10)}<g {...line}><path d="M33 15 L46 19 L41 22 L46 26 L33 25Z" fill={k.tint} /><path d="M27 48 L37 48 L34 54 H30Z" fill={k.g} /></g></>),
  polearm_2h: (k) => across(<>{shaft(k, 18, 63, 1.6)}<g {...line}><path d="M30 24 V5 Q38 2 41 -3 Q43 12 35 24Z" fill={k.m} /><path d="M32 21 V7 Q37 5 40 1" stroke="#fff" opacity={0.6} fill="none" /><rect x={29.4} y={22} width={6} height={5} fill={k.g} /><path d="M29 27 L25 32 M35 27 L39 32" stroke={k.tint} strokeWidth={2.2} /></g></>),
  dagger: (k) => across(<>{straight(k, 16, 42, 2.8)}{hilt(k, 43, 6, 8)}</>),
  bow: (k) => <g {...line} fill="none"><path d="M46 6 Q20 10 21 32 Q20 54 46 58" stroke={S} strokeWidth={5.6} /><path d="M46 6 Q20 10 21 32 Q20 54 46 58" stroke={k.w} strokeWidth={3.6} /><path d="M20 26 V38" stroke={k.l} strokeWidth={5} /><path d="M46 6 V58" stroke="#E9DFC6" strokeWidth={0.9} /><path d="M46 32 H9" stroke={k.w} strokeWidth={1.8} /><path d="M9 32 L15 28.5 V35.5Z" fill={k.m} /><path d="M46 32 L51 29 M46 32 L51 35 M43 32 L48 29 M43 32 L48 35" stroke={k.tint} strokeWidth={1.3} /></g>,
  crossbow: (k) => across(<g {...line}><rect x={29.6} y={12} width={4.8} height={46} rx={2} fill={k.w} /><path d="M6 22 Q32 2 58 22 L56 25 Q32 9 8 25Z" fill={k.m} /><path d="M8 24 L32 34 L56 24" stroke="#EADFC4" fill="none" strokeWidth={1} /><rect x={31} y={6} width={2} height={28} fill={k.g} /><path d="M32 2 L34.6 8 H29.4Z" fill={k.m} /><path d="M34 40 Q40 44 36 50" fill="none" stroke={k.g} strokeWidth={1.8} /></g>),
  sling: (k) => <g {...line} fill="none"><path d="M10 10 Q30 20 26 42 M54 8 Q42 26 40 42" stroke={k.l} strokeWidth={2.4} /><path d="M22 40 Q33 58 44 40 Q33 46 22 40Z" fill={k.l} /><circle cx={33} cy={41} r={6} fill="#9A948A" /><path d="M29 39 Q32 36 36 38" stroke="#fff" opacity={0.6} /></g>,
  javelin: (k) => <>{[-11, 0, 11].map((x) => <g key={x} transform={`translate(${x * 0.8} ${Math.abs(x) * 0.3})`}>{across(<>{shaft(k, 14, 58, 1)}{leafPoint(k, 5, 2.4, 9)}</>)}</g>)}</>,
  throwing_axe: (k) => <>{[[-7, 5], [7, -5]].map(([x, y]) => <g key={x} transform={`translate(${x} ${y})`}>{across(<>{shaft(k, 16, 50, 1.2)}{axeHead(k, 18, 8)}</>)}</g>)}</>,
  throwing_knife: (k) => <>{[-12, 0, 12].map((x) => <g key={x} transform={`translate(${x} 0) rotate(${x} 32 40)`}>{straight(k, 12, 38, 2.4)}<rect x={30.4} y={38} width={3.2} height={12} rx={1.4} fill={k.l} {...line} /></g>)}</>,
  stones: () => <g {...line}>{[[22, 40, 10, '#8E877C'], [42, 42, 11, '#736C62'], [32, 26, 10, '#A59D90']].map(([x, y, r, c]) => <g key={x as number}><ellipse cx={x as number} cy={y as number} rx={r as number} ry={(r as number) * 0.8} fill={c as string} /><path d={`M${(x as number) - 5} ${(y as number) - 3} q4 -4 8 -2`} stroke="#fff" opacity={0.5} fill="none" /></g>)}</g>,
  scimitar: (k) => across(<><g {...line}><path d="M29 42 Q27 24 37 6 Q41 3 43 1 Q42 20 35.6 42Z" fill={k.m} /><path d="M31.5 40 Q30 24 39 8" stroke="#fff" opacity={0.65} fill="none" /></g>{hilt(k, 43, 8, 9)}</>),
  falx: (k) => across(<><g {...line}><path d="M29 40 Q28 22 24 14 Q21 6 11 4 Q26 -1 32 10 Q36 20 35.4 40Z" fill={k.m} /><path d="M31 38 Q31 20 27 12 Q23 6 17 4" stroke="#fff" opacity={0.6} fill="none" /></g><g {...line}><rect x={29.8} y={41} width={4.4} height={19} rx={1.5} fill={k.w} /><rect x={29} y={39.6} width={6} height={3} fill={k.g} /></g></>),
  bardiche: (k) => across(<>{shaft(k, 6, 63, 1.7)}<g {...line}><path d="M34 6 Q48 10 46 28 Q42 36 34 34 L35 28 Q39 28 39 22 Q39 15 34 14Z" fill={k.m} /><path d="M37 9 Q46 13 44 28" stroke="#fff" opacity={0.7} fill="none" /></g></>),
  club: (k) => across(<g {...line}><path d="M30 60 L28.4 26 Q25 12 32 7 Q40 12 36 26 L34 60Z" fill={k.w} /><path d="M31 15 q3 3 1 7 M33 27 q-2 6 0 12" stroke="#4A2E17" fill="none" /><rect x={29} y={47} width={6} height={8} fill={k.l} /></g>),
};
const shieldFace = (k: Ink, d: string, extra?: React.ReactNode): React.ReactNode => (
  <g {...line}>
    <path d={d} fill={k.w} /><path d={d} fill={k.tint} opacity={0.88} />
    <clipPath id={`${k.m.slice(5, -1)}s`}><path d={d} /></clipPath>
    <g clipPath={`url(#${k.m.slice(5, -1)}s)`} stroke="none"><rect x={26} y={0} width={12} height={64} fill={k.g} opacity={0.8} />{extra}<path d="M0 0 H30 V64 H0Z" fill="#fff" opacity={0.1} /></g>
    <path d={d} fill="none" stroke={k.g} strokeWidth={3} /><path d={d} fill="none" strokeWidth={0.8} />
    <circle cx={32} cy={30} r={6.4} fill={k.m} /><circle cx={30} cy={28} r={2} fill="#fff" opacity={0.75} stroke="none" />
  </g>
);
const SHIELD: Record<string, Draw> = {
  round: (k) => shieldFace(k, 'M32 5 A27 27 0 1 1 31.9 5Z', <path d="M5 32 H59" stroke={k.g} strokeWidth={9} opacity={0.7} />),
  plank: (k) => <g {...line}><path d="M13 8 H51 V56 H13Z" fill={k.w} /><path d="M22.5 8 V56 M32 8 V56 M41.5 8 V56" stroke="#3B2514" /><path d="M11 18 H53 M11 46 H53" stroke={k.m} strokeWidth={4} />{[[17, 18], [47, 18], [17, 46], [47, 46]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={1.6} fill={k.g} />)}<circle cx={32} cy={32} r={5.6} fill={k.m} /></g>,
  heater: (k) => shieldFace(k, 'M9 8 Q32 14 55 8 V30 Q53 48 32 60 Q11 48 9 30Z', <path d="M0 26 H64" stroke={k.g} strokeWidth={8} opacity={0.7} />),
  kite: (k) => shieldFace(k, 'M32 3 Q53 5 52 22 Q49 46 32 63 Q15 46 12 22 Q11 5 32 3Z'),
  pavise: (k) => shieldFace(k, 'M12 6 Q32 0 52 6 V58 Q32 62 12 58Z', <path d="M12 6 L52 58 M52 6 L12 58" stroke={k.g} strokeWidth={5} opacity={0.6} />),
};
const bowl = (k: Ink, d: string): React.ReactNode => <><path d={d} fill={k.m} /><path d="M22 22 Q25 13 32 11" stroke="#fff" strokeWidth={2.2} opacity={0.6} fill="none" /></>;
const mailSkirt = (k: Ink): React.ReactNode => <><path d="M15 34 Q14 54 24 60 H40 Q50 54 49 34 L43 34 V46 H21 V34Z" fill={k.m} opacity={0.92} />{[38, 42, 46, 50, 54].map((y) => <path key={y} d={`M16 ${y} q2 2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 t4 0 t4 0`} stroke="#2A2522" strokeWidth={0.7} fill="none" opacity={0.7} />)}</>;
const HEAD: Record<string, Draw> = {
  cap: (k) => <g {...line}><path d="M12 40 Q12 14 32 12 Q52 14 52 40 Q32 34 12 40Z" fill={k.l} /><path d="M32 12 V36 M20 17 Q22 28 20 37 M44 17 Q42 28 44 37" stroke="#2A180D" fill="none" strokeDasharray="2 1.6" /><path d="M12 40 Q32 33 52 40 L51 45 Q32 38 13 45Z" fill="#3A2415" /><path d="M14 44 L18 57 M50 44 L46 57" stroke={k.l} strokeWidth={3} /></g>,
  padded: (k) => <g {...line}><path d="M12 34 Q12 10 32 9 Q52 10 52 34 V52 Q46 58 42 52 V36 Q32 30 22 36 V52 Q18 58 12 52Z" fill={k.c} /><path d="M20 14 V34 M26 10.5 V31 M32 9 V31 M38 10.5 V31 M44 14 V34 M12 26 H52" stroke="#6B5638" fill="none" strokeWidth={0.9} /></g>,
  nasal: (k) => <g {...line}>{mailSkirt(k)}{bowl(k, 'M14 36 Q14 10 32 7 Q50 10 50 36Z')}<rect x={12.5} y={32} width={39} height={5} rx={2} fill={k.g} /><path d="M29.6 34 H34.4 L35.4 51 H28.6Z" fill={k.m} /><path d="M32 7 V32" stroke={k.g} strokeWidth={2} /></g>,
  spangen: (k) => <g {...line}>{mailSkirt(k)}{bowl(k, 'M14 35 Q17 14 32 4 Q47 14 50 35Z')}<path d="M32 4 V33 M32 4 Q22 16 21 33 M32 4 Q42 16 43 33" stroke={k.g} strokeWidth={2.6} fill="none" /><rect x={12.5} y={32} width={39} height={5.4} rx={2} fill={k.g} />{[16, 22, 28, 36, 42, 48].map((x) => <circle key={x} cx={x} cy={34.7} r={1} fill="#FFF0C4" stroke="none" />)}<path d="M30 37 H34 V50 H30Z" fill={k.g} /></g>,
  turban: (k) => <g {...line}><path d="M32 2 L35.5 12 H28.5Z" fill={k.m} /><path d="M12 34 Q8 16 32 11 Q56 16 52 34 Q32 24 12 34Z" fill={k.tint} /><path d="M12 32 Q30 12 50 22 M14 26 Q34 32 52 32 M20 18 Q34 20 46 17" stroke="#F0DDB0" fill="none" strokeWidth={1.6} opacity={0.75} /><circle cx={32} cy={23} r={3.4} fill={k.g} /><circle cx={32} cy={23} r={1.5} fill="#B8352F" stroke="none" /><path d="M14 34 Q32 25 50 34 V54 Q42 60 42 50 V38 Q32 33 22 38 V50 Q22 60 14 54Z" fill={k.m} opacity={0.9} />{[41, 46, 51].map((y) => <path key={y} d={`M15 ${y} q2 2 4 0 t4 0 M42 ${y} q2 2 4 0 t4 0`} stroke="#2A2522" strokeWidth={0.7} fill="none" />)}</g>,
  plume: (k) => <g {...line}><path d="M14 22 Q14 2 34 1 Q56 3 57 26 Q50 14 34 12 Q22 13 18 24Z" fill={k.tint} />{[20, 26, 32, 38, 44, 50].map((x, i) => <path key={x} d={`M${x} ${14 - Math.min(i, 3) * 0.8} L${x + 1} ${5 + Math.abs(i - 2.5)}`} stroke="#000" opacity={0.35} />)}{bowl(k, 'M15 34 Q15 13 32 12 Q49 13 49 34Z')}<path d="M13 32 H51 V37 H13Z" fill={k.g} /><path d="M14 37 H23 V52 Q18 58 14 50Z M50 37 H41 V52 Q46 58 50 50Z" fill={k.m} /><path d="M15 40 L22 48 M49 40 L42 48" stroke={k.g} strokeWidth={1.6} /></g>,
  great: (k) => <g {...line}><path d="M14 14 Q32 5 50 14 L52 48 Q32 62 12 48Z" fill={k.m} /><path d="M32 9 V56" stroke={k.g} strokeWidth={4} /><path d="M13 26 H51" stroke={k.g} strokeWidth={5.5} /><path d="M16 26 H28.6 M35.4 26 H48" stroke="#0C0906" strokeWidth={2.4} />{[[20, 38], [24, 38], [20, 43], [24, 43], [40, 38], [44, 38], [40, 43], [44, 43]].map(([x, y]) => <circle key={`${x}.${y}`} cx={x} cy={y} r={1.15} fill="#0C0906" stroke="none" />)}<path d="M18 16 Q20 12 28 11" stroke="#fff" strokeWidth={2} opacity={0.6} fill="none" /></g>,
};
const TORSO = 'M20 9 L27 7 Q32 13 37 7 L44 9 L58 20 L52 31 L46 27 V57 Q32 61 18 57 V27 L12 31 L6 20Z';
const torso = (k: Ink, fill: string, over: React.ReactNode, belt = true): React.ReactNode => (
  <g {...line}><path d={TORSO} fill={fill} /><clipPath id={`${k.m.slice(5, -1)}t`}><path d={TORSO} /></clipPath><g clipPath={`url(#${k.m.slice(5, -1)}t)`}>{over}<path d="M36 6 H60 V60 H42Z" fill="#000" opacity={0.18} stroke="none" /></g>{belt && <><path d="M18 40 Q32 44 46 40 V45 Q32 49 18 45Z" fill={k.l} /><rect x={29} y={41.6} width={6} height={5.4} rx={1} fill={k.g} /></>}<path d={TORSO} fill="none" /></g>
);
const BODY: Record<string, Draw> = {
  tunic: (k) => torso(k, k.tint, <><path d="M27 7 Q32 22 37 7" fill="#E7D6B2" /><path d="M24 48 V60 M32 48 V60 M40 48 V60" stroke="#000" opacity={0.35} /><path d="M10 25 L16 31 M54 25 L48 31 M18 54 Q32 58 46 54" stroke={k.g} strokeWidth={2} fill="none" /></>),
  padded: (k) => torso(k, k.c, <>{[14, 20, 26, 32, 38, 44, 50].map((x) => <line key={x} x1={x} x2={x} y1={6} y2={60} stroke="#6B5638" />)}{[16, 25, 34, 52].map((y) => <line key={y} x1={4} x2={60} y1={y} y2={y} stroke="#6B5638" strokeDasharray="1.5 2" />)}</>),
  brigandine: (k) => torso(k, k.tint, <>{[14, 21, 28, 35, 50, 56].map((y, r) => [10, 17, 24, 31, 38, 45, 52].map((x) => <circle key={`${x}${y}`} cx={x + (r % 2) * 3.5} cy={y} r={1.3} fill={k.g} strokeWidth={0.4} />))}</>),
  hauberk: (k) => torso(k, k.m, <>{Array.from({ length: 14 }, (_, r) => <path key={r} d={`M${r % 2 ? 2 : 4} ${9 + r * 3.8} ${'q2 2.6 4 0 t4 0 '.repeat(8)}`} stroke="#2B2724" strokeWidth={0.8} fill="none" />)}</>),
  lamellar: (k) => torso(k, k.m, <>{[12, 19, 26, 33, 49, 56].map((y) => <g key={y}>{Array.from({ length: 11 }, (_, i) => <rect key={i} x={4 + i * 5.2} y={y} width={4.8} height={7} rx={1.6} fill={i % 2 ? k.m : k.g} strokeWidth={0.7} />)}<line x1={4} x2={60} y1={y + 1.8} y2={y + 1.8} stroke={k.tint} strokeWidth={1.2} /></g>)}</>),
  plate: (k) => torso(k, k.m, <><path d="M19 12 Q32 18 45 12 V34 Q32 40 19 34Z" fill={k.m} /><path d="M32 14 V38" stroke="#fff" opacity={0.6} /><path d="M6 20 Q14 10 22 18 Q18 26 12 31Z M58 20 Q50 10 42 18 Q46 26 52 31Z" fill={k.g} /><path d="M18 49 H46 M18 53.5 H46" stroke={k.g} strokeWidth={1.5} /></>),
};
const pair = (one: React.ReactNode): React.ReactNode => <><g transform="translate(-9 2)">{one}</g><g transform="translate(64 0) scale(-1 1) translate(-9 -1)">{one}</g></>;
const HANDS: Record<string, Draw> = {
  wraps: (k) => pair(<g {...line}><path d="M24 58 V34 L22 22 Q26 16 34 20 L38 34 L37 58Z" fill={k.c} />{[28, 34, 40, 46, 52].map((y) => <path key={y} d={`M23 ${y} L38 ${y - 4}`} stroke="#7A6442" />)}</g>),
  leather: (k) => pair(<g {...line}><path d="M22 58 L24 34 L21 20 Q22 12 26 20 L27 9 Q30 5 31 10 L32 8 Q35 5 35.5 11 Q39 9 39 15 L38 34 L41 58Z" fill={k.l} /><path d="M23 40 H39 M22 52 H40" stroke={k.g} strokeWidth={1.8} /><path d="M27 19 V27 M31.5 18 V27 M35.5 19 V27" stroke="#2A180D" /></g>),
  gauntlets: (k) => pair(<g {...line}><path d="M19 58 Q22 44 24 38 L21 20 Q22 13 26 20 L27 9 Q30 5 31 10 L32 8 Q35 5 35.5 11 Q39 9 39 15 L38 38 Q41 46 44 58Z" fill={k.m} /><path d="M22 44 Q31 40 40 44 M20 51 Q31 47 42 51" stroke={k.g} strokeWidth={2} fill="none" />{[14, 19, 24, 29].map((y) => <path key={y} d={`M25 ${y} H38`} stroke="#2A2522" strokeWidth={0.9} />)}</g>),
};
const LEGS: Record<string, Draw> = {
  shoes: (k) => pair(<g {...line}><path d="M22 34 H36 V44 Q46 47 47 54 H22Z" fill={k.l} /><path d="M20 54 H48 V57 H20Z" fill="#2A180D" /><path d="M27 38 L35 42 M27 42 L35 46" stroke="#E2C896" /></g>),
  boots: (k) => pair(<g {...line}><path d="M21 8 H37 L36 42 Q46 45 47 54 H21Z" fill={k.l} /><path d="M20 7 H38 V14 H20Z" fill="#8A5F36" /><path d="M20 54 H48 V57.5 H20Z" fill="#2A180D" /><path d="M22 28 H36 M22 38 H36" stroke={k.g} strokeWidth={1.8} /></g>),
  greaves: (k) => pair(<g {...line}><path d="M22 6 Q30 2 37 6 L35 42 Q46 45 47 54 H22Z" fill={k.m} /><path d="M29 6 V44" stroke="#fff" opacity={0.65} strokeWidth={1.6} /><circle cx={29.5} cy={10} r={4.6} fill={k.g} /><path d="M22 24 H36 M22 34 H36" stroke={k.g} strokeWidth={1.7} /><path d="M36 47 H45 M34 50.6 H47" stroke="#2A2522" /><path d="M20 54 H48 V57.5 H20Z" fill="#2A180D" /></g>),
};
const CAPE: Record<string, Draw> = {
  wool: (k) => <g {...line}><path d="M20 10 Q32 18 44 10 Q54 34 56 58 Q46 52 40 59 Q32 52 24 59 Q18 52 8 58 Q10 34 20 10Z" fill={k.tint} /><path d="M24 16 Q20 38 18 54 M32 18 V54 M40 16 Q44 38 46 54" stroke="#000" opacity={0.35} fill="none" strokeWidth={1.8} /><path d="M18 11 Q32 21 46 11 L45 6 Q32 14 19 6Z" fill="#8D8073" /><circle cx={32} cy={15} r={3.2} fill={k.g} /></g>,
  mail: (k) => <g {...line}><path d="M22 10 Q32 18 42 10 L58 26 Q56 42 48 44 Q32 52 16 44 Q8 42 6 26Z" fill={k.m} />{[20, 25, 30, 35, 40].map((y) => <path key={y} d={`M9 ${y} ${'q2 2.4 4 0 t4 0 '.repeat(5)}`} stroke="#2B2724" strokeWidth={0.8} fill="none" />)}<path d="M20 11 Q32 21 44 11" stroke={k.g} strokeWidth={3} fill="none" /></g>,
  pauldron: (k) => <g {...line}><path d="M12 22 Q32 10 52 22 L56 58 Q32 48 8 58Z" fill={k.tint} /><path d="M8 34 Q4 16 22 12 Q32 18 28 30 Q18 32 8 34Z M56 34 Q60 16 42 12 Q32 18 36 30 Q46 32 56 34Z" fill={k.g} /><path d="M11 28 Q16 20 26 20 M53 28 Q48 20 38 20" stroke="#FFF4CC" fill="none" /><circle cx={32} cy={20} r={4} fill={k.m} /><circle cx={32} cy={20} r={1.8} fill="#B8352F" /></g>,
};
/** A standing horse in profile; build and coat differ by breed. */
const horse = (coat: string, mane: string, heavy: number, long = 0): React.ReactNode => (
  <g {...line}>
    <path d={`M8 27 Q3 38 7 50`} stroke={mane} strokeWidth={4} fill="none" />
    {[[14, 0.4], [22, 0], [39, 0], [45, 0.4]].map(([x, o]) => <path key={x} d={`M${x} 38 L${x + 1} 50 L${x} 60 H${x + 4.4} L${x + 5} 50 L${x + 6 + heavy} 38Z`} fill={coat} style={{ filter: o ? 'brightness(.65)' : undefined }} />)}
    <path d={`M8 30 Q10 ${23 - heavy} 24 ${25 - heavy} Q34 26 39 ${22 - heavy} L${47 + long * 0} ${8} Q50 4 53 5 L54 2 L56 6 Q61 12 62 19 Q61 22 58 21 L52 17 Q51 26 49 34 Q46 ${43 + heavy} 36 ${42 + heavy} H18 Q8 ${43 + heavy} 8 30Z`} fill={coat} />
    <path d="M40 22 Q43 11 51 4" stroke={mane} strokeWidth={4.2} fill="none" />
    <path d="M12 29 Q22 25 34 29" stroke="#fff" opacity={0.3} strokeWidth={2.4} fill="none" />
    <circle cx={55} cy={11} r={1.1} fill="#000" stroke="none" />
  </g>
);
const MOUNT: Record<string, Draw> = {
  mule: () => <g {...line}>{horse('#7B6A5B', '#3A2F28', -1)}<path d="M51 5 L49 -5 L54 3Z M54 4 L55 -5 L57.5 4Z" fill="#7B6A5B" /><path d="M20 22 H34 V34 H20Z" fill="#8F6A3A" /><path d="M20 27 H34 M27 22 V34" /></g>,
  rouncy: () => horse('#8A5A34', '#2B1B12', 0),
  steppe: () => horse('#C9A36B', '#3A2818', -1),
  destrier: () => horse('#4A3A32', '#16110E', 3),
  camel: () => <g {...line}><path d="M10 34 Q14 22 22 28 Q26 12 33 26 Q38 28 41 32 Q48 34 47 20 Q46 10 54 10 Q61 12 60 17 L54 18 Q55 38 44 44 H16 Q9 42 10 34Z" fill="#C79A5E" />{[15, 22, 36, 42].map((x) => <path key={x} d={`M${x} 42 V60 H${x + 4} V42Z`} fill="#B08349" />)}<circle cx={55} cy={13} r={1} fill="#000" /></g>,
};
const HARNESS: Record<string, Draw> = {
  leather: (k) => <g {...line}><path d="M8 34 Q14 14 24 20 Q34 26 44 16 Q54 12 56 26 Q52 40 38 40 H20 Q10 42 8 34Z" fill={k.l} /><path d="M14 30 Q30 34 50 24" stroke={k.g} strokeWidth={2} fill="none" /><path d="M24 40 V54 M40 40 V54" stroke={k.l} strokeWidth={3} /><path d="M19 54 H29 V59 H19Z M35 54 H45 V59 H35Z" fill={k.m} /></g>,
  mail: (k) => <g {...line}><path d="M8 20 Q22 14 34 20 L46 6 Q56 4 60 18 L52 22 L50 52 Q28 60 10 52Z" fill={k.m} />{[26, 31, 36, 41, 46, 51].map((y) => <path key={y} d={`M11 ${y} ${'q2 2.4 4 0 t4 0 '.repeat(5)}`} stroke="#2B2724" strokeWidth={0.8} fill="none" />)}<path d="M10 52 Q28 60 50 52" stroke={k.tint} strokeWidth={4} fill="none" /><path d="M22 14 Q29 8 36 16 L34 24 H22Z" fill={k.l} /></g>,
};
const sack = (fill: string, top: React.ReactNode): React.ReactNode => <g {...line}><path d="M14 30 Q8 58 20 60 H44 Q56 58 50 30 Q32 36 14 30Z" fill="#B08D57" /><path d="M20 38 Q18 50 22 56 M44 38 Q46 48 43 56" stroke="#6F5329" fill="none" /><ellipse cx={32} cy={29} rx={18} ry={7} fill={fill} />{top}</g>;
const barrel = (band: string, mark: React.ReactNode): React.ReactNode => <g {...line}><path d="M16 8 H48 Q56 32 48 57 H16 Q8 32 16 8Z" fill="#8A5A30" /><path d="M24 8 Q20 32 24 57 M32 8 V57 M40 8 Q44 32 40 57" stroke="#4E2F16" fill="none" /><path d="M13.6 17 H50.4 M12 32 H52 M13.6 48 H50.4" stroke={band} strokeWidth={3.4} />{mark}</g>;
const amphora = (fill: string, seal: string): React.ReactNode => <g {...line}><path d="M27 6 H37 V14 Q50 20 48 36 Q45 52 34 60 H30 Q19 52 16 36 Q14 20 27 14Z" fill={fill} /><path d="M27 10 Q14 10 17 26 M37 10 Q50 10 47 26" stroke={fill} strokeWidth={3} fill="none" /><path d="M17 32 H47 M18.4 38 H45.6" stroke={seal} strokeWidth={2.6} /><path d="M24 20 Q20 30 23 42" stroke="#fff" opacity={0.45} strokeWidth={2} fill="none" /></g>;
const ingots = (a: string, b: string, c: string): React.ReactNode => <g {...line}>{[[8, 40], [32, 40], [20, 24]].map(([x, y]) => <g key={`${x}${y}`}><path d={`M${x} ${y + 14} L${x + 5} ${y} H${x + 21} L${x + 25} ${y + 14}Z`} fill={b} /><path d={`M${x + 5} ${y} H${x + 21} L${x + 23} ${y + 5} H${x + 3}Z`} fill={a} /><path d={`M${x + 21} ${y} L${x + 25} ${y + 14} H${x + 20}Z`} fill={c} /></g>)}</g>;
const lumps = (cs: string[]): React.ReactNode => <g {...line}>{[[18, 46, 11], [44, 47, 12], [31, 34, 12], [20, 26, 8], [43, 28, 9]].map(([x, y, r], i) => <g key={i}><path d={`M${x - r} ${y + r * 0.4} L${x - r * 0.6} ${y - r * 0.7} L${x + r * 0.3} ${y - r} L${x + r} ${y - r * 0.2} L${x + r * 0.7} ${y + r * 0.8} L${x - r * 0.3} ${y + r}Z`} fill={cs[i % cs.length]} /><path d={`M${x - r * 0.5} ${y - r * 0.5} L${x + r * 0.2} ${y - r * 0.2} L${x + r * 0.2} ${y - r * 0.9}`} fill="#fff" opacity={0.22} stroke="none" /></g>)}</g>;
const planks = (c: string): React.ReactNode => <g {...line}>{[14, 26, 38, 50].map((y, i) => <g key={y}><path d={`M${6 + i * 2} ${y} H${52 + i} L${58 - i} ${y + 9} H${10 + i}Z`} fill={c} /><path d={`M${14 + i} ${y + 3} H${48 - i * 3} M${20 + i * 2} ${y + 6} H50`} stroke="#4E3117" strokeWidth={0.7} /></g>)}</g>;
const GOODS: Record<string, Draw> = {
  good_grain: () => sack('#E3B94F', <>{[22, 28, 34, 41].map((x, i) => <g key={x}><path d={`M${x} 28 Q${x + (i - 1.5) * 2} 14 ${x + (i - 1.5) * 3} 6`} stroke="#B8872C" strokeWidth={1.6} fill="none" />{[8, 12, 16, 20].map((y) => <ellipse key={y} cx={x + (i - 1.5) * (3 - y * 0.08)} cy={y} rx={2.4} ry={3} fill="#F0CD67" strokeWidth={0.6} />)}</g>)}</>),
  good_fish: () => <g {...line}>{[[0, '#8FA6B4'], [15, '#6D8798'], [30, '#A9BDC7']].map(([y, c]) => <g key={y} transform={`translate(0 ${y})`}><path d="M6 17 Q24 4 44 15 L57 7 L54 17 L57 27 L44 19 Q24 30 6 17Z" fill={c as string} /><path d="M12 15 Q26 8 42 15" stroke="#fff" opacity={0.55} fill="none" /><circle cx={12} cy={16} r={1.3} fill="#111" /><path d="M20 11 Q23 17 20 23" fill="none" /></g>)}</g>,
  good_meat: () => <g {...line}><path d="M10 30 Q12 10 34 12 Q56 14 54 34 Q50 54 30 52 Q10 50 10 30Z" fill="#A8433A" /><path d="M10 30 Q12 10 34 12 Q56 14 54 34" stroke="#F1D9B8" strokeWidth={4} fill="none" /><circle cx={33} cy={31} r={6.5} fill="#F3E6CC" /><circle cx={33} cy={31} r={2.6} fill="#C98B72" /><path d="M20 38 Q26 44 34 45 M42 24 Q46 30 44 38" stroke="#E08E7F" fill="none" strokeWidth={1.6} /></g>,
  good_butter: () => <g {...line}><path d="M8 48 H56 V54 Q32 60 8 54Z" fill="#8A5A30" /><path d="M14 30 L24 22 H54 L48 30 V48 H14Z" fill="#F3D774" /><path d="M14 30 H48 L54 22 H24Z" fill="#FBEBA6" /><path d="M48 30 V48 L54 40 V22Z" fill="#D6B34C" /></g>,
  good_olives: () => <g {...line}><path d="M10 34 H54 Q52 58 32 58 Q12 58 10 34Z" fill="#8F5B36" /><ellipse cx={32} cy={34} rx={22} ry={8} fill="#5D3820" />{[[20, 32], [28, 29], [36, 30], [44, 32], [24, 36], [33, 36], [41, 36]].map(([x, y]) => <g key={`${x}${y}`}><ellipse cx={x} cy={y} rx={4.6} ry={3.6} fill="#6C7F35" /><circle cx={x - 1.4} cy={y - 1.2} r={0.9} fill="#E4EFB4" stroke="none" /></g>)}<path d="M30 26 Q38 10 54 8 M38 16 Q36 8 42 6 M46 11 Q50 18 56 16" stroke="#53702F" strokeWidth={2.2} fill="none" /></g>,
  good_dates: () => <g {...line}><path d="M8 8 Q32 6 40 20" stroke="#8A6A34" strokeWidth={3} fill="none" />{[[22, 24], [33, 24], [44, 26], [18, 38], [29, 38], [40, 39], [50, 40], [25, 51], [36, 52]].map(([x, y]) => <g key={`${x}${y}`}><ellipse cx={x} cy={y} rx={5} ry={7} fill="#7A3D1C" /><path d={`M${x - 2} ${y - 3} q-1 3 0 6`} stroke="#E0A06A" fill="none" /></g>)}</g>,
  good_cheese: () => <g {...line}><path d="M6 40 L46 16 Q58 22 58 34 V50 L6 54Z" fill="#E9B948" /><path d="M6 40 L58 34 V50 L6 54Z" fill="#F4D06B" />{[[20, 46, 3], [34, 42, 4], [46, 45, 2.6], [42, 27, 2.6]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#C08F2C" />)}</g>,
  good_wine: () => amphora('#A9543A', '#4E1430'),
  good_beer: () => barrel('#7F868B', <><circle cx={32} cy={40} r={3} fill="#C8963F" /><path d="M32 40 V52" stroke="#E9C05A" strokeWidth={2} /></>),
  good_wool: () => <g {...line}>{[[20, 40, 12], [42, 42, 13], [31, 26, 13]].map(([x, y, r]) => <g key={x}><circle cx={x} cy={y} r={r} fill="#EFE6D3" /><path d={`M${x - r * 0.6} ${y} q${r * 0.4} -${r * 0.7} ${r * 0.8} 0 t-${r * 0.3} ${r * 0.4} M${x} ${y - r * 0.6} q${r * 0.6} 0 ${r * 0.5} ${r * 0.6}`} stroke="#B7A98C" fill="none" /></g>)}</g>,
  good_timber: () => <g {...line}>{[[16, 46], [36, 46], [26, 28]].map(([x, y]) => <g key={x}><path d={`M${x} ${y - 9} H${x + 18} V${y + 9} H${x}Z`} fill="#7A4E28" /><circle cx={x} cy={y} r={9} fill="#D9AE72" /><circle cx={x} cy={y} r={5.5} fill="none" stroke="#9A6D38" /><circle cx={x} cy={y} r={2.2} fill="none" stroke="#9A6D38" /></g>)}</g>,
  good_hides: () => <g {...line}><path d="M18 6 L26 12 H38 L46 6 L52 16 L48 24 Q50 36 48 44 L56 54 L46 58 L38 52 H26 L18 58 L8 54 L16 44 Q14 36 16 24 L12 16Z" fill="#9C6B3C" /><path d="M22 18 Q32 24 42 18 M22 44 Q32 38 42 44 M32 22 V42" stroke="#6B4320" fill="none" /><ellipse cx={26} cy={32} rx={4} ry={5} fill="#C9945C" stroke="none" opacity={0.7} /></g>,
  good_amber: () => <g {...line}>{[[22, 40, 13], [43, 42, 11], [33, 22, 12]].map(([x, y, r]) => <g key={x}><path d={`M${x - r} ${y} L${x - r * 0.4} ${y - r * 0.9} L${x + r * 0.6} ${y - r * 0.8} L${x + r} ${y + r * 0.1} L${x + r * 0.3} ${y + r * 0.9} L${x - r * 0.6} ${y + r * 0.7}Z`} fill="#E8902A" /><path d={`M${x - r * 0.6} ${y - r * 0.1} L${x - r * 0.2} ${y - r * 0.6} L${x + r * 0.3} ${y - r * 0.4}Z`} fill="#FFE29A" stroke="none" /></g>)}</g>,
  good_salt: () => sack('#F4F1EA', <path d="M16 28 L24 16 L32 21 L40 14 L48 28Z" fill="#FDFCF8" />),
  good_iron_ore: () => lumps(['#7D5A48', '#96705A', '#64493C']),
  good_charcoal: () => lumps(['#2C2826', '#3E3936', '#1D1A19']),
  good_velvet: () => <g {...line}><path d="M8 20 Q32 10 56 20 V50 Q32 60 8 50Z" fill="#6E1F3C" /><path d="M8 28 Q32 18 56 28 M8 38 Q32 28 56 38" stroke="#C06A88" fill="none" strokeWidth={2} /></g>,
  crude: () => ingots('#8A6A55', '#5E4638', '#3B2B22'),
  solmar: () => ingots('#FFF3C8', '#E8B84C', '#9A6A1E'),
  ore: () => lumps(['#7D5A48', '#96705A', '#64493C']),
  iron: () => ingots('#A9A6A1', '#76736F', '#4A4845'),
  steel: () => ingots('#DDE5EC', '#98A5B0', '#5C6873'),
  fine_steel: () => ingots('#F7FBFF', '#8FB4D6', '#3F6690'),
  oak: () => planks('#A8733C'),
  charcoal: () => lumps(['#2C2826', '#3E3936', '#1D1A19']),
};

/** A battle standard: cloth and charge tell the effects apart at a glance. */
const STANDARD: Record<string, [string, string]> = {
  melee: ['#8E2F2A', 'M24 38 L42 18 M22 32 L30 40'], ranged: ['#2F6B4A', 'M24 40 Q46 30 28 16 M24 40 L28 16 M22 28 H44'], armor: ['#5C6470', 'M24 18 H42 V28 Q42 38 33 42 Q24 38 24 28Z'], speed: ['#C07A2C', 'M22 22 L32 29 L22 36 M32 22 L42 29 L32 36'],
  morale: ['#D9A63A', 'M33 22 A7 7 0 1 0 33.1 22 M33 15 V18 M33 40 V43 M20 29 H23 M43 29 H46'], anticav: ['#4A3F78', 'M24 42 V18 M33 42 V15 M42 42 V18'], charge: ['#2C6D86', 'M22 24 Q34 16 42 24 M22 32 Q34 24 44 32 M22 40 Q34 32 42 40'], shield: ['#7A5230', 'M33 17 A12 12 0 1 0 33.1 17 M33 26 A3 3 0 1 0 33.1 26'],
  arrowguard: ['#7F9DB5', 'M23 36 Q19 28 27 27 Q30 18 37 24 Q46 25 43 36Z'], accuracy: ['#1F7C84', 'M33 18 A11 11 0 1 0 33.1 18 M33 25 A4 4 0 1 0 33.1 25'], mounthp: ['#6B4A34', 'M24 41 L27 30 Q26 20 36 18 L41 25 L34 28 L38 41'], siege: ['#54483C', 'M22 42 V22 H26 V26 H31 V22 H35 V26 H40 V22 H44 V42Z'],
  rout: ['#A3482A', 'M33 16 Q44 28 38 38 Q33 44 28 38 Q22 30 33 16Z'], swing: ['#3E7A3A', 'M24 40 Q20 30 32 29 Q44 28 38 18'], naval: ['#23486E', 'M20 26 Q26 20 33 26 Q40 32 46 26 M20 36 Q26 30 33 36 Q40 42 46 36'],
};
const standard = (effect: string): Draw => (p) => {
  const [cloth, mark] = STANDARD[effect] ?? STANDARD.melee;
  return (
    <g {...line}>
      <rect x={10} y={2} width={4} height={60} rx={2} fill={p.w} /><circle cx={12} cy={2} r={4} fill={p.g} /><rect x={8} y={8} width={46} height={3.4} rx={1.6} fill={p.w} />
      <path d="M15 11 H53 V46 L43.5 54 L34 46 L24.5 54 L15 46Z" fill={cloth} /><path d="M15 11 H53 V15 H15Z" fill={p.g} />
      <path d={mark} transform="translate(1 2)" fill="none" stroke="#F4E3B8" strokeWidth={2.6} />
    </g>
  );
};

export const pickDraw = (it: ItemDef): Draw => {
  const id = it.id;
  const find = (t: Record<string, Draw>, rules: [string, string][], or: string): Draw => t[rules.find(([k]) => id.includes(k))?.[1] ?? or] ?? t[or];
  switch (it.category) {
    case 'weapon': return id === 'scimitar_qazari' ? WEAPON.scimitar : id === 'falx_gaeloc' ? WEAPON.falx : id === 'bardiche_volgrad' ? WEAPON.bardiche : id === 'club_oak' ? WEAPON.club : WEAPON[it.weaponKind ?? 'sword_1h'] ?? WEAPON.sword_1h;
    case 'shield': return find(SHIELD, [['plank', 'plank'], ['heater', 'heater'], ['kite', 'kite'], ['pavise', 'pavise']], 'round');
    case 'head': return find(HEAD, [['cap', 'cap'], ['padded', 'padded'], ['nasal', 'nasal'], ['turban', 'turban'], ['plume', 'plume'], ['great', 'great']], 'spangen');
    case 'body': return find(BODY, [['padded', 'padded'], ['brigandine', 'brigandine'], ['hauberk', 'hauberk'], ['lamellar', 'lamellar'], ['plate', 'plate']], 'tunic');
    case 'hands': return find(HANDS, [['wraps', 'wraps'], ['gauntlets', 'gauntlets']], 'leather');
    case 'legs': return find(LEGS, [['shoes', 'shoes'], ['greaves', 'greaves']], 'boots');
    case 'cape': return find(CAPE, [['mail', 'mail'], ['pauldron', 'pauldron']], 'wool');
    case 'mount': return find(MOUNT, [['mule', 'mule'], ['steppe', 'steppe'], ['destrier', 'destrier'], ['camel', 'camel']], 'rouncy');
    case 'harness': return find(HARNESS, [['mail', 'mail']], 'leather');
    case 'banner': return standard(it.bannerEffect ?? '');
    default: return GOODS[id] ?? GOODS[it.smithingMaterial ?? ''] ?? GOODS.good_grain;
  }
};

const Inked: React.FC<{ size: number | string; quality: ItemQuality; tint: string; draw: Draw; className?: string }> = ({ size, quality, tint, draw, className }) => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const m = METAL[quality];
  const g = quality === 'rusty' ? ['#A08B6A', '#5E4A30'] : quality === 'fine' ? ['#F1D58F', '#9A6E28'] : ['#F2CB74', '#8A5A1E'];
  return (
    <svg width={size} height={size} viewBox="-2 -4 68 72" className={className} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id={`m${id}`} x1="0" y1="0" x2="1" y2="0.35"><stop offset="0" stopColor={m[1]} /><stop offset="0.34" stopColor={m[0]} /><stop offset="0.62" stopColor={m[1]} /><stop offset="1" stopColor={m[2]} /></linearGradient>
        <linearGradient id={`w${id}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#B27B42" /><stop offset="0.5" stopColor="#8A5628" /><stop offset="1" stopColor="#573315" /></linearGradient>
        <linearGradient id={`l${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9C6A3F" /><stop offset="1" stopColor="#4A2C17" /></linearGradient>
        <linearGradient id={`c${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E0CDA2" /><stop offset="1" stopColor="#9D8558" /></linearGradient>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={g[0]} /><stop offset="1" stopColor={g[1]} /></linearGradient>
      </defs>
      {draw({ m: `url(#m${id})`, w: `url(#w${id})`, l: `url(#l${id})`, c: `url(#c${id})`, g: `url(#g${id})`, tint })}
    </svg>
  );
};

/** The object itself, without a frame. */
export const ItemIcon: React.FC<{ item: ItemDef | string; size?: number | string; tint?: string; className?: string }> = ({ item, size = 40, tint, className }) => {
  const it = typeof item === 'string' ? ITEMS[item] : item;
  const dye = tint ?? TINT[it?.culture ?? ''] ?? '#7A3A2C';
  const trim = it?.culture ? CULTURES[it.culture].palette.secondary : '#C8A860';
  const key = it ? itemPictureKey(it, { cloth: dye, trim }) : null;
  const [, repaint] = useState(0);
  const url = key ? cachedPortrait(key) : undefined;
  useEffect(() => {
    if (!it || !key || cachedPortrait(key)) return undefined;
    return requestItemPicture(it, { cloth: dye, trim }, (u) => { if (u) repaint((n) => n + 1); });
  }, [key, it, dye, trim]);
  if (!it) return null;
  // The thing itself, photographed; an inked stand-in until its turn comes, and for goods
  if (url) return <img src={url} alt="" draggable={false} width={size} height={size} className={className} style={{ display: 'block', objectFit: 'contain' }} />;
  return <Inked size={size} quality={it.quality} tint={it.id === 'body_tunic' ? '#CDB892' : dye} draw={pickDraw(it)} className={className} />;
};
export const MaterialIcon: React.FC<{ id: string; size?: number }> = ({ id, size = 28 }) => <Inked size={size} quality="plain" tint="#7A3A2C" draw={GOODS[id]} />;

// ---- Smithing parts: one silhouette per blade, guard, grip and pommel ----------------------

const blade = (d: string, ridge: string): Draw => (k) => <g {...line}><path d={d} fill={k.m} /><path d={ridge} stroke="#fff" opacity={0.7} fill="none" /><rect x={29.4} y={57} width={5.2} height={7} fill={k.w} /></g>;
const PART: Record<string, Draw> = {
  bl_spathion_t1: blade('M27 58 L27.6 10 L32 2 L36.4 10 L37 58Z', 'M32 8 V56'),
  bl_leaf_t2: blade('M28 58 Q29 46 26 32 Q24 16 32 1 Q40 16 38 32 Q35 46 36 58Z', 'M32 6 V56'),
  bl_curved_t2: blade('M26 58 Q22 28 38 6 Q42 2 46 0 Q46 28 35 58Z', 'M30 55 Q28 28 42 6'),
  bl_broad_t3: blade('M23 58 L25 12 L32 2 L39 12 L41 58Z', 'M29 14 V56 M35 14 V56'),
  bl_falx_t4: blade('M27 58 Q28 34 22 20 Q18 8 6 5 Q26 -2 34 14 Q39 30 37 58Z', 'M32 56 Q32 32 27 18 Q22 7 13 4.5'),
  bl_sunsplit_t5: (k) => <g {...line}><path d="M25 58 Q30 48 26 38 Q22 28 28 18 L32 -1 L36 18 Q42 28 38 38 Q34 48 39 58Z" fill={k.m} /><path d="M32 6 V56" stroke={k.g} strokeWidth={2.4} /><circle cx={32} cy={48} r={4} fill={k.g} /></g>,
  gd_bronze_t1: (k) => <g {...line}><rect x={6} y={27} width={52} height={9} rx={3} fill={k.g} /><rect x={25} y={23} width={14} height={17} rx={2} fill={k.g} /></g>,
  gd_disc_t2: (k) => <g {...line}><ellipse cx={32} cy={32} rx={26} ry={24} fill={k.g} /><ellipse cx={32} cy={32} rx={19} ry={17.5} fill={k.m} />{[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={32 + Math.cos(i * 1.047) * 12.5} cy={32 + Math.sin(i * 1.047) * 11.5} r={3} fill="#2A180D" />)}<rect x={29} y={26} width={6} height={12} fill="#120C08" /></g>,
  gd_winged_t3: (k) => <g {...line}><path d="M32 40 Q14 38 3 14 Q18 24 26 24 H38 Q46 24 61 14 Q50 38 32 40Z" fill={k.g} /><path d="M10 22 Q18 32 28 33 M54 22 Q46 32 36 33" stroke="#FFF0C4" fill="none" /><rect x={26} y={22} width={12} height={18} rx={2} fill={k.m} /></g>,
  gd_spiral_t4: (k) => <g fill="none"><path d="M32 32 H14 Q4 32 5 41 Q7 49 14 47 Q19 44 15 40 M32 32 H50 Q60 32 59 23 Q57 15 50 17 Q45 20 49 24" stroke={S} strokeWidth={8} strokeLinecap="round" /><path d="M32 32 H14 Q4 32 5 41 Q7 49 14 47 Q19 44 15 40 M32 32 H50 Q60 32 59 23 Q57 15 50 17 Q45 20 49 24" stroke="#D8A24A" strokeWidth={5.4} strokeLinecap="round" /><rect x={25} y={23} width={14} height={18} rx={2} fill={k.m} {...line} /></g>,
  gd_aurelia_t5: (k) => <g {...line}>{[0, 1, 2, 3].map((i) => <path key={i} d={`M32 ${40 - i} Q${18 - i} ${36 - i * 3} ${4 + i * 5} ${10 + i * 4} Q${20} ${26 - i} 32 27 Q44 ${26 - i} ${60 - i * 5} ${10 + i * 4} Q${46 + i} ${36 - i * 3} 32 ${40 - i}Z`} fill={i % 2 ? k.m : k.g} />)}<circle cx={32} cy={33} r={7} fill={k.g} /><circle cx={32} cy={33} r={3} fill="#B8352F" /></g>,
  gr_oak_t1: (k) => <g {...line}><path d="M26 6 H38 Q36 32 39 58 H25 Q28 32 26 6Z" fill={k.w} /><path d="M30 10 Q28 32 30 54 M34 10 Q36 32 34 54" stroke="#4E3117" fill="none" /></g>,
  gr_leather_t2: (k) => <g {...line}><path d="M26 6 H38 Q36 32 39 58 H25 Q28 32 26 6Z" fill={k.l} />{[12, 20, 28, 36, 44, 52].map((y) => <path key={y} d={`M26 ${y + 3} L38 ${y - 3}`} stroke="#23130A" strokeWidth={2} />)}</g>,
  gr_bastard_t3: (k) => <g {...line}><path d="M27 0 H37 Q35 16 38 30 Q35 46 38 64 H26 Q29 46 26 30 Q29 16 27 0Z" fill={k.l} /><path d="M25 27 H39 V33 H25Z" fill={k.g} />{[8, 16, 42, 51].map((y) => <path key={y} d={`M27 ${y} H37`} stroke={k.g} strokeWidth={1.8} />)}</g>,
  gr_horn_t4: (k) => <g {...line}><path d="M24 6 Q34 2 40 8 Q34 30 41 56 Q32 62 24 56 Q30 30 24 6Z" fill="#E2CFA6" /><path d="M29 10 Q33 32 29 54" stroke="#8E7040" fill="none" strokeWidth={2} /><path d="M24 6 Q34 2 40 8 L39 13 Q32 8 25 12Z M24 56 Q32 62 41 56 L39 50 Q32 55 26 50Z" fill={k.g} /></g>,
  gr_imperial_t5: (k) => <g {...line}><path d="M26 6 H38 Q36 32 39 58 H25 Q28 32 26 6Z" fill="#4A1428" />{Array.from({ length: 9 }, (_, i) => <path key={i} d={`M26 ${10 + i * 5.6} L38 ${7 + i * 5.6} M26 ${7 + i * 5.6} L38 ${10 + i * 5.6}`} stroke="#E8BE5C" strokeWidth={1.2} />)}<path d="M23 3 H41 V8 H23Z M22 56 H42 V61 H22Z" fill={k.g} /></g>,
  pm_disc_t1: (k) => <g {...line}><circle cx={32} cy={34} r={20} fill={k.m} /><circle cx={32} cy={34} r={11} fill={k.g} /><rect x={27} y={4} width={10} height={11} fill={k.l} /></g>,
  pm_ring_t2: (k) => <g {...line}><circle cx={32} cy={36} r={20} fill={k.m} /><circle cx={32} cy={36} r={10.5} fill="#14100C" /><rect x={27} y={4} width={10} height={13} fill={k.l} /></g>,
  pm_lion_t3: (k) => <g {...line}><path d="M32 10 Q56 12 54 36 Q50 58 32 60 Q14 58 10 36 Q8 12 32 10Z" fill="#B97B28" />{Array.from({ length: 11 }, (_, i) => <path key={i} d={`M32 35 L${32 + Math.cos(i * 0.571) * 24} ${35 + Math.sin(i * 0.571) * 25}`} stroke="#7A4B12" />)}<circle cx={32} cy={35} r={13} fill={k.g} /><circle cx={27} cy={32} r={1.6} fill="#120C08" /><circle cx={37} cy={32} r={1.6} fill="#120C08" /><path d="M29 38 H35 L32 42Z M32 42 V45 M27 47 Q32 44 37 47" fill="#5A3410" /><rect x={28} y={2} width={8} height={9} fill={k.l} /></g>,
  pm_star_t4: (k) => <g {...line}><path d="M32 10 L38 26 L55 22 L44 36 L54 50 L38 47 L32 63 L26 47 L10 50 L20 36 L9 22 L26 26Z" fill={k.m} /><circle cx={32} cy={36} r={8} fill={k.g} /><rect x={28} y={1} width={8} height={11} fill={k.l} /></g>,
  pm_crown_t5: (k) => <g {...line}><path d="M12 24 H52 L56 54 L46 44 L39 58 L32 44 L25 58 L18 44 L8 54Z" fill={k.g} /><path d="M12 24 H52 V31 H12Z" fill={k.m} />{[18, 32, 46].map((x, i) => <circle key={x} cx={x} cy={37} r={3} fill={['#2F6EA8', '#B8352F', '#3E8A4E'][i]} />)}<rect x={27} y={8} width={10} height={16} fill={k.l} /></g>,
};
export const PartIcon: React.FC<{ id: string; tier: number; size?: number; locked?: boolean }> = ({ id, tier, size = 44, locked }) => (
  <span className="relative inline-block" style={{ width: size, height: size }}>
    <span style={{ filter: locked ? 'grayscale(1) brightness(.45)' : undefined }}><Inked size={size} quality={tier >= 5 ? 'legendary' : tier >= 4 ? 'lordly' : tier >= 3 ? 'fine' : 'plain'} tint="#7A3A2C" draw={PART[id]} /></span>
    {locked && (
      <svg viewBox="0 0 24 24" width={size * 0.42} height={size * 0.42} className="absolute right-0 bottom-0"><path d="M7 11 V8 a5 5 0 0 1 10 0 V11" fill="none" stroke="#E0B866" strokeWidth={2.4} /><rect x={4} y={11} width={16} height={11} rx={2} fill="#C8963F" stroke="#1A120C" /><circle cx={12} cy={16} r={1.8} fill="#1A120C" /></svg>
    )}
  </span>
);

/** Framed tile: quality glow, count, lock pin. */
export const ItemTile: React.FC<{ item: ItemDef; size?: number; count?: number; locked?: boolean; tint?: string; className?: string }> = ({ item, size = 46, count, locked, tint, className = '' }) => {
  const c = QUALITY_COLOR[item.quality];
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center rounded-[3px] ${className}`} style={{ width: size, height: size, border: `1px solid ${c}`, background: `radial-gradient(circle at 50% 42%, ${c}${item.quality === 'legendary' ? '88' : item.quality === 'lordly' ? '66' : '3A'} 0%, #1D150F 72%)`, boxShadow: item.quality === 'legendary' ? `0 0 10px ${c}88` : 'inset 0 1px 0 rgba(255,235,190,.14)' }}>
      <ItemIcon item={item} size={size * 0.82} tint={tint} />
      {count !== undefined && count > 1 && <b className="absolute right-0.5 bottom-0 text-[11px] leading-tight tabular-nums text-main" style={{ textShadow: '0 1px 2px #000,0 0 3px #000' }}>{count}</b>}
      {locked && <svg viewBox="0 0 24 24" width={12} height={12} className="absolute left-0.5 top-0.5"><path d="M7 11 V8 a5 5 0 0 1 10 0 V11" fill="none" stroke="#E0B866" strokeWidth={3} /><rect x={4} y={11} width={16} height={11} rx={2} fill="#E0B866" /></svg>}
    </span>
  );
};
export { TINT as CULTURE_TINT };
