import React from 'react';

/** The parts every Arsantara screen is built from. Colours and states live in `index.css`. */

const Knot: React.FC<{ flip?: boolean; className?: string }> = ({ flip, className = '' }) => (
  <svg width={34} height={10} viewBox="0 0 34 10" fill="none" stroke="var(--ui-accent-gold)" strokeWidth={1} className={`shrink-0 opacity-75 ${flip ? '-scale-x-100' : ''} ${className}`} aria-hidden="true">
    <path d="M0 5 H18 M22 5 L26 1.4 L30 5 L26 8.6Z M18 5 Q22 0 26 5 Q22 10 18 5Z" /><circle cx={32.4} cy={5} r={0.9} fill="var(--ui-accent-gold)" stroke="none" />
  </svg>
);

/** The grey stone plate that hangs over the top edge of a screen and carries its name. */
export const OrnateHeaderTab: React.FC<{ title: string; icon?: React.ReactNode; className?: string }> = ({ title, icon, className = '' }) => (
  <div className={`relative inline-flex h-12 min-w-40 max-w-full items-center justify-center gap-2.5 px-7 pb-1.5 short:h-10 short:min-w-32 short:gap-1.5 short:px-5 ${className}`} data-plaque>
    <svg viewBox="0 0 200 48" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs><linearGradient id="plaque-stone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5a5449" /><stop offset="0.45" stopColor="#4b463e" /><stop offset="1" stopColor="#2a2621" /></linearGradient></defs>
      <path d="M1 1 H199 L193 33 Q150 42 100 47 Q50 42 7 33Z" fill="url(#plaque-stone)" stroke="var(--ui-stone-edge)" vectorEffect="non-scaling-stroke" />
      <path d="M5 4 H195 L189.6 30.5 Q148 39 100 43.6 Q52 39 10.4 30.5Z" fill="none" stroke="rgba(216,164,73,.42)" vectorEffect="non-scaling-stroke" />
    </svg>
    <Knot className="relative short:hidden" />
    {icon && <span className="relative shrink-0">{icon}</span>}
    <h1 className="font-serif-display trunc relative min-w-0 text-lg font-bold leading-tight tracking-[0.05em] text-gold short:text-sm">{title}</h1>
    <Knot flip className="relative short:hidden" />
  </div>
);

/** Dark warm smoke in a double hairline. `glass` lets more of the world through. */
export const SmokyPanel: React.FC<React.HTMLAttributes<HTMLDivElement> & { tone?: 'panel' | 'glass' | 'card'; as?: 'div' | 'section' | 'aside' }> = ({ tone = 'panel', as: As = 'div', className = '', ...p }) => <As {...p} className={`${tone === 'panel' ? 'smoke' : `smoke-${tone}`} ${className}`} />;

/** The body of a tooltip: a tall, thin card. Placement belongs to whoever opens it. */
export const FloatingTooltip = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className = '', ...p }, ref) => <div ref={ref} role="tooltip" {...p} className={`smoke-card z-[90] px-3 py-2 text-xs leading-snug ${className}`} />);
FloatingTooltip.displayName = 'FloatingTooltip';

export type BronzeButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'confirm' | 'neutral'; small?: boolean; tut?: string };
/** Moss green settles a matter; stone does everything else. */
export const BronzeButton: React.FC<BronzeButtonProps> = ({ variant = 'neutral', small, tut, className = '', children, ...p }) => (
  <button data-tut={tut} {...p} className={`${variant === 'confirm' ? 'btn-solmar-primary' : 'btn-solmar'} inline-flex items-center justify-center gap-1.5 text-center leading-tight ${small ? 'min-h-8 px-2 py-1 text-[11px]' : 'min-h-11 px-3.5 py-1.5 text-xs short:min-h-9'} ${className}`}>{children}</button>
);

export const GoldDivider: React.FC<{ className?: string }> = ({ className = '' }) => <div className={`rule w-full ${className}`} role="presentation" />;

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export const roman = (n: number): string => ROMAN[n] ?? String(n);
/** Round, ringed picture with an optional rank beneath it. */
export const CircleMedallion: React.FC<{ size?: number; on?: boolean; level?: number; className?: string; children: React.ReactNode }> = ({ size = 44, on, level, className = '', children }) => (
  <span className={`inline-flex flex-col items-center ${className}`}>
    <span className={`medal ${on ? 'medal-on' : ''}`} style={{ width: size, height: size }}>{children}</span>
    {level !== undefined && <span className="font-serif-display mt-0.5 h-3 text-[10px] leading-3 text-gold">{roman(level)}</span>}
  </span>
);
