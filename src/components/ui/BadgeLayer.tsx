import React, { useEffect, useRef } from 'react';
import type { BannerConfig } from '../../data/types';
import type { SolmarEngine } from '../../game/SolmarEngine';
import { BannerCrest } from './OrnatePrimitives';

const POOL = 30;
/** Men without a lord carry an axe on brown wool. */
export const OUTLAW: BannerConfig = { pattern: 'halved', primaryColor: '#4B4136', secondaryColor: '#7D6F56', emblem: 'axe', emblemColor: '#E0D2AE', motto: '' };

/** The pool the engine moves about. Rendered once; React never touches the badges again. */
const Pool: React.FC<{ ally: BannerConfig; enemy: BannerConfig }> = React.memo(({ ally, enemy }) => (
  <>
    <svg width={0} height={0} className="absolute" aria-hidden="true"><defs>
      <symbol id="crest-ally" viewBox="0 0 40 40"><BannerCrest shape="round" banner={ally} width={40} height={40} /></symbol>
      <symbol id="crest-enemy" viewBox="0 0 40 40"><BannerCrest shape="round" banner={enemy} width={40} height={40} /></symbol>
      <symbol id="crest-gate" viewBox="0 0 40 40"><circle cx={20} cy={20} r={20} fill="#26201a" /><path d="M9 31 V12 H13 V15 H17.5 V12 H22.5 V15 H27 V12 H31 V31 H25 V24 Q20 17.5 15 24 V31Z" fill="#cbbd9f" /></symbol>
    </defs></svg>
    {Array.from({ length: POOL }, (_, i) => (
      <div key={i} className="field-badge" data-badge><span className="field-ring"><svg width="100%" height="100%"><use href="#crest-ally" /></svg></span><span className="field-count" data-badge-text /></div>
    ))}
  </>
));
Pool.displayName = 'Pool';

/** `children` is the plate that rides over the man looked at. */
export const BadgeLayer: React.FC<{ engine: SolmarEngine; ally: BannerConfig; enemy: BannerConfig; children?: React.ReactNode }> = ({ engine, ally, enemy, children }) => {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { engine.badges.attach(root.current); return () => engine.badges.attach(null); }, [engine]);
  return (
    <div ref={root} className="absolute inset-0 overflow-hidden" style={{ contain: 'strict' }} aria-hidden="true" data-badges>
      <Pool ally={ally} enemy={enemy} />
      <div className="field-badge" data-plate>{children}</div>
    </div>
  );
};
