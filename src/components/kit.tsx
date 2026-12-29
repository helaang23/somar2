import { ArrowLeft, CircleHelp, X } from 'lucide-react';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CULTURES } from '../data/cultures';
import type { BannerConfig, CampaignState, CompanionDef, CultureId, FamilyMember, HeroCharacter, KingdomId, NpcHero, TraitId } from '../data/types';
import type { SoldierOptions } from '../game/CharacterRigManager';
import { heroLook, npcLook } from '../game/characterEquipmentSync';
import { cachedPortrait, portraitKey, requestPortrait } from '../game/portraitGenerator';
import type { Line } from '../core/gameState';
import { findItem } from '../core/economy';
import { num, signed, t } from '../i18n/translations';
import { hashSeed } from '../three/faceDna';
import { useGame, type HelpTopic } from './game';
import { BannerCrest } from './ui/OrnatePrimitives';

export { BannerCrest };

/** Header, help, way out, and a body that never outgrows the window. */
export const Screen: React.FC<{ title: string; topic: HelpTopic; icon?: React.ReactNode; right?: React.ReactNode; tabs?: React.ReactNode; clear?: boolean; onBack?: () => void; children: React.ReactNode }> = ({ title, topic, icon, right, tabs, clear, onBack, children }) => {
  const g = useGame();
  return (
    <section className={`fixed inset-0 z-30 flex flex-col ${clear ? 'pointer-events-none' : 'hall'}`} data-screen={topic}>
      <header className="pointer-events-auto flex h-13 shrink-0 items-center gap-2 border-b border-[#7A6035] bg-gradient-to-b from-[#33261A] to-[#1D150E] px-3 short:h-10 short:gap-1.5 short:px-2">
        <button className="btn-solmar flex h-9 w-9 shrink-0 items-center justify-center rounded short:h-8 short:w-8" onClick={onBack ?? g.back} aria-label={t('ui.back')} title={t('ui.back')}><ArrowLeft size={17} /></button>
        {icon && <span className="shrink-0 short:hidden">{icon}</span>}
        <h1 className="font-serif-display trunc min-w-0 shrink text-lg font-bold tracking-wide text-[#F2D9A2] short:text-sm">{title}</h1>
        <div className="solmar-scroll flex min-w-0 flex-1 items-center overflow-x-auto"><div className="ml-auto flex w-max items-center gap-2 short:gap-1">{tabs}{right}</div></div>
        <HelpButton topic={topic} />
        <button className="btn-solmar flex h-9 w-9 shrink-0 items-center justify-center rounded short:h-8 short:w-8" onClick={onBack ?? g.back} aria-label={t('ui.close')} title={`${t('ui.close')} (Esc)`}><X size={17} /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </section>
  );
};

export const HelpButton: React.FC<{ topic: HelpTopic; className?: string }> = ({ topic, className = '' }) => {
  const g = useGame();
  return <button data-help={topic} className={`btn-solmar flex h-9 w-9 shrink-0 items-center justify-center rounded short:h-8 short:w-8 ${className}`} onClick={() => g.help(topic)} aria-label={t('ui.help')} title={t('ui.help')}><CircleHelp size={18} className="text-[#F2C96B]" /></button>;
};

export const Btn: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; small?: boolean; tut?: string }> = ({ primary, small, tut, className = '', children, ...p }) => (
  <button data-tut={tut} {...p} className={`${primary ? 'btn-solmar-primary' : 'btn-solmar'} inline-flex items-center justify-center gap-1.5 rounded text-center leading-tight disabled:cursor-not-allowed disabled:opacity-45 ${small ? 'min-h-7 px-2 py-1 text-[11px]' : 'min-h-9 px-3 py-1.5 text-xs short:min-h-8'} ${className}`}>{children}</button>
);
export const Tab: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode; title?: string; id?: string }> = ({ on, onClick, children, title, id }) => (
  <button data-tab={id} onClick={onClick} title={title} aria-pressed={on} className={`tab-btn flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-xs short:h-8 short:px-2 short:text-[11px] ${on ? 'tab-on' : ''}`}>{children}</button>
);
export const Head: React.FC<{ children: React.ReactNode; right?: React.ReactNode; className?: string }> = ({ children, right, className = '' }) => (
  <div className={`mb-1.5 flex items-center justify-between gap-2 border-b border-[#7A6035]/50 pb-1 ${className}`}><h2 className="font-serif-display trunc text-[13px] font-semibold text-[#E8C88A] short:text-xs">{children}</h2><span className="shrink-0 text-[11px] text-[#B8AA92]">{right}</span></div>
);
export const Bar: React.FC<{ v: number; max?: number; color?: string; h?: number; className?: string; label?: string }> = ({ v, max = 100, color = '#C9A45C', h = 6, className = '', label }) => (
  <div className={`relative w-full overflow-hidden rounded-sm border border-black/60 bg-[#120D09] ${className}`} style={{ height: h }} role="meter" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={max}>
    <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, (v / Math.max(1e-6, max)) * 100))}%`, background: `linear-gradient(180deg, rgba(255,255,255,.35), rgba(255,255,255,0) 45%), ${color}` }} />
  </div>
);
/** Relation from −100 to +100 around a centre mark. */
export const RelationBar: React.FC<{ v: number; className?: string }> = ({ v, className = '' }) => (
  <div className={`flex items-center gap-1.5 ${className}`} title={`${t('ui.relation')} ${signed(v, 0)}`}>
    <div className="relative h-1.5 min-w-10 flex-1 rounded-sm border border-black/60 bg-[#120D09]"><div className="absolute top-0 h-full" style={{ left: v >= 0 ? '50%' : `${50 + v / 2}%`, width: `${Math.abs(v) / 2}%`, background: v >= 0 ? '#89C268' : '#C8655B' }} /><div className="absolute left-1/2 top-[-2px] h-2.5 w-px bg-[#C9A45C]" /></div>
    <span className={`w-8 text-right text-[11px] tabular-nums ${v > 0 ? 'num-up' : v < 0 ? 'num-down' : 'text-[#B8AA92]'}`}>{signed(v, 0)}</span>
  </div>
);
export const Stat: React.FC<{ k: string; v: React.ReactNode; tone?: 'up' | 'down'; tip?: React.ReactNode }> = ({ k, v, tone, tip }) => {
  const row = <div className="flex items-baseline justify-between gap-2 py-0.5 text-xs short:text-[11px]"><span className="trunc text-[#B8AA92]">{k}</span><b className={`shrink-0 tabular-nums ${tone === 'up' ? 'num-up' : tone === 'down' ? 'num-down' : 'text-[#F0E4CE]'}`}>{v}</b></div>;
  return tip ? <Tip body={tip} block>{row}</Tip> : row;
};

/** Hover or tap card, kept inside the window. */
export const Tip: React.FC<{ body: React.ReactNode; children: React.ReactNode; block?: boolean; className?: string }> = ({ body, children, block, className = '' }) => {
  const at = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: -999, y: 0 });
  useLayoutEffect(() => {
    if (!open || !at.current || !card.current) return;
    const a = at.current.getBoundingClientRect();
    const c = card.current.getBoundingClientRect();
    const y = a.bottom + 6 + c.height > window.innerHeight ? Math.max(4, a.top - c.height - 6) : a.bottom + 6;
    setPos({ x: Math.max(4, Math.min(window.innerWidth - c.width - 4, a.left + a.width / 2 - c.width / 2)), y });
  }, [open, body]);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e: PointerEvent): void => { if (!at.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', off);
    return () => window.removeEventListener('pointerdown', off);
  }, [open]);
  return (
    <span ref={at} className={`${block ? 'block cursor-help' : 'inline-flex'} ${className}`} onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)} onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)} onPointerDown={(e) => e.pointerType !== 'mouse' && setOpen((v) => !v)}>
      {children}
      {open && createPortal(<div ref={card} role="tooltip" className="bronze-frame-solid pointer-events-none fixed z-[90] max-w-72 rounded px-3 py-2 text-xs leading-snug text-[#F0E4CE]" style={{ left: pos.x, top: pos.y }}>{body}</div>, document.body)}
    </span>
  );
};
/** A total with everything that went into it. */
export const Breakdown: React.FC<{ title: string; lines: Line[]; digits?: number; unit?: string }> = ({ title, lines, digits = 1, unit = '' }) => (
  <div className="min-w-44">
    <div className="font-serif-display mb-1 flex justify-between gap-4 border-b border-[#7A6035]/60 pb-1 font-semibold text-[#F2D9A2]"><span>{title}</span><span className="tabular-nums">{num(lines.reduce((v, l) => v + l.v, 0), digits)}{unit}</span></div>
    {lines.map((l, i) => <div key={i} className="flex justify-between gap-4 tabular-nums"><span className="text-[#CDBFA5]">{t(l.k, l.p)}</span><span className={l.v >= 0 ? 'num-up' : 'num-down'}>{signed(l.v, digits)}</span></div>)}
  </div>
);

export const Coin: React.FC<{ size?: number }> = ({ size = 13 }) => <svg width={size} height={size} viewBox="0 0 16 16" className="inline-block shrink-0 align-[-2px]" aria-hidden="true"><circle cx={8} cy={8} r={7} fill="#D9A43C" stroke="#6B4710" /><circle cx={8} cy={8} r={4.6} fill="none" stroke="#8C5F18" /><path d="M8 5 V11 M6 6.6 H10 M6 9.4 H10" stroke="#7A4F12" /></svg>;
export const Gold: React.FC<{ n: number; className?: string; sign?: boolean }> = ({ n, className = '', sign }) => <span className={`inline-flex items-center gap-1 whitespace-nowrap font-semibold tabular-nums ${className}`}><Coin />{sign ? signed(n, 0) : num(n)}</span>;

const TRAIT_ART: Record<TraitId, React.ReactNode> = {
  honor: <path d="M12 3 V16 M7 7 L17 7 M4 13 L7 7 L10 13Z M14 13 L17 7 L20 13Z M8 20 H16 M12 16 V20" />,
  mercy: <path d="M12 20 Q3 13 4 8 Q6 3 12 8 Q18 3 20 8 Q21 13 12 20Z" />,
  valor: <path d="M12 2 L14 14 H10Z M7 14 H17 M12 14 V21" />,
  generosity: <path d="M4 13 Q8 10 12 13 L20 12 Q18 18 12 19 L4 18Z M12 3 a3 3 0 1 1 -0.1 0Z" />,
  calculating: <path d="M12 3 a9 9 0 1 0 0.1 0Z M12 7 V12 L16 15" />,
};
export const Traits: React.FC<{ traits: Record<TraitId, number>; all?: boolean }> = ({ traits, all }) => (
  <span className="flex flex-wrap items-center gap-1">
    {(Object.keys(TRAIT_ART) as TraitId[]).filter((k) => all || traits[k] !== 0).map((k) => {
      const v = traits[k];
      return (
        <Tip key={k} body={<><b className="text-[#F2D9A2]">{t(`trait.${k}`)}</b><br />{v ? t(`trait.${k}.${v > 0 ? 'pos' : 'neg'}`) : t('ui.balanced')}</>}>
          <span className="flex h-5 w-5 items-center justify-center rounded-full border" style={{ borderColor: v > 0 ? '#89C268' : v < 0 ? '#C8655B' : '#5B4728', background: '#1A130D' }}><svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={v > 0 ? '#A7DC88' : v < 0 ? '#E98F84' : '#8A7B63'} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">{TRAIT_ART[k]}</svg></span>
        </Tip>
      );
    })}
  </span>
);

// ---- Faces ---------------------------------------------------------------------------------

export const realmBanner = (s: CampaignState, k: KingdomId | null | undefined): BannerConfig | undefined => s.kingdoms.find((x) => x.id === k)?.banner;
const colorsOf = (b?: BannerConfig, c?: CultureId): { cloth: string; trim: string } | undefined => (b ? { cloth: b.primaryColor, trim: b.secondaryColor } : c ? { cloth: CULTURES[c].palette.clothTint, trim: CULTURES[c].palette.secondary } : undefined);

/** Head and shoulders from the same rig the world uses; a drawn bust stands in where 3D is unavailable. */
export const Portrait: React.FC<{ look: SoldierOptions; name?: string; w?: number; crest?: BannerConfig; ring?: string; className?: string }> = ({ look, name, w = 48, crest, ring = '#8A6B39', className = '' }) => {
  const key = useMemo(() => portraitKey(look), [look]);
  const [url, setUrl] = useState<string | null | undefined>(cachedPortrait(key));
  useEffect(() => {
    let live = true;
    const hit = cachedPortrait(key);
    if (hit) { setUrl(hit); return undefined; }
    setUrl(undefined);
    void requestPortrait(look).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [key, look]);
  const h = Math.round(w * 1.18);
  return (
    <span className={`relative inline-block shrink-0 overflow-hidden rounded-[3px] ${className}`} style={{ width: w, height: h, border: `1.5px solid ${ring}`, background: 'radial-gradient(circle at 50% 35%, #6E5736 0%, #2B2017 78%)' }} role="img" aria-label={name}>
      {url ? <img src={url} alt="" draggable={false} className="h-full w-full object-cover" /> : <Bust look={look} />}
      {crest && w >= 40 && <span className="absolute bottom-0 right-0"><BannerCrest banner={crest} width={w * 0.27} height={w * 0.35} /></span>}
    </span>
  );
};
const Bust: React.FC<{ look: SoldierOptions }> = ({ look }) => (
  <svg viewBox="0 0 48 56" className="h-full w-full" aria-hidden="true"><path d="M6 56 Q8 40 24 39 Q40 40 42 56Z" fill={look.clothColor ?? '#7A3A2C'} /><rect x={20} y={32} width={8} height={9} fill="#B58A66" /><ellipse cx={24} cy={23} rx={9.5} ry={12} fill="#C79C77" /><path d="M14 22 Q13 9 24 9 Q35 9 34 22 Q30 14 24 15 Q18 14 14 22Z" fill="#3A2618" /><path d="M19 23 h3 M26 23 h3 M21.5 30 h5" stroke="#3A2618" strokeWidth={1.2} /></svg>
);

export const npcPortraitLook = (s: CampaignState, h: Pick<NpcHero, 'seed' | 'culture' | 'gender' | 'age' | 'role'> & { kingdom?: KingdomId | null }): SoldierOptions => npcLook(h, colorsOf(realmBanner(s, h.kingdom), h.culture));
export const NpcPortrait: React.FC<{ h: NpcHero; w?: number; crest?: boolean; ring?: string }> = ({ h, w, crest = true, ring }) => {
  const { s } = useGame();
  const b = realmBanner(s, h.kingdom);
  const look = useMemo(() => npcPortraitLook(s, h), [h.id, h.age, h.kingdom, b?.primaryColor]);
  return <Portrait look={look} name={h.name} w={w} crest={crest ? b : undefined} ring={ring ?? (h.role === 'ruler' ? '#EFC04E' : undefined)} />;
};
export const companionNpc = (s: CampaignState, c: CompanionDef): NpcHero | undefined => s.heroes.find((h) => h.id === c.id);
export const PersonPortrait: React.FC<{ p: { seed?: number; id: string; culture: CultureId; gender: 'male' | 'female'; age?: number; name: string }; role?: NpcHero['role']; w?: number; ring?: string; crest?: BannerConfig }> = ({ p, role = 'lord', w, ring, crest }) => {
  const look = useMemo(() => npcLook({ seed: p.seed ?? hashSeed(p.id + p.name), culture: p.culture, gender: p.gender, age: p.age ?? 32, role }, colorsOf(crest, p.culture)), [p.id, p.age, role, crest?.primaryColor]);
  return <Portrait look={look} name={p.name} w={w} ring={ring} crest={crest} />;
};
export const kinPortrait = (m: FamilyMember, w: number, ring?: string, crest?: BannerConfig): React.ReactNode => <PersonPortrait p={m} w={w} ring={ring} crest={crest} role={m.gender === 'female' ? 'lady' : 'lord'} />;
export const HeroPortrait: React.FC<{ hero: HeroCharacter; w?: number; ring?: string; crest?: boolean }> = ({ hero, w, ring = '#E0B866', crest = true }) => {
  const { s } = useGame();
  const kit = JSON.stringify([hero.loadouts[hero.activeLoadout], hero.appearance, hero.banner.primaryColor]);
  const look = useMemo(() => heroLook(hero, findItem(s), { portrait: true, colors: { cloth: hero.banner.primaryColor, trim: hero.banner.secondaryColor } }), [kit]);
  return <Portrait look={look} name={hero.name} w={w} ring={ring} crest={crest ? hero.banner : undefined} />;
};

export const Modal: React.FC<{ title: string; onClose?: () => void; children: React.ReactNode; wide?: boolean; foot?: React.ReactNode; name?: string }> = ({ title, onClose, children, wide, foot, name }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 short:p-1.5" data-screen={name}>
    <div role="dialog" aria-modal="true" aria-label={title} className={`bronze-frame-solid flex max-h-full w-full flex-col rounded ${wide ? 'max-w-4xl' : 'max-w-xl'}`}>
      <div className="flex shrink-0 items-center gap-2 border-b border-[#7A6035] px-4 py-2 short:px-3 short:py-1"><h2 className="font-serif-display trunc flex-1 text-base font-bold text-[#F2D9A2] short:text-sm">{title}</h2>{onClose && <button className="btn-solmar flex h-8 w-8 items-center justify-center rounded" onClick={onClose} aria-label={t('ui.close')}><X size={15} /></button>}</div>
      <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto p-4 short:p-2.5">{children}</div>
      {foot && <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[#7A6035] p-3 short:p-2">{foot}</div>}
    </div>
  </div>
);
/** What to do when a screen has nothing to show yet. */
export const Empty: React.FC<{ title: string; body: string; children?: React.ReactNode }> = ({ title, body, children }) => (
  <div className="flex h-full items-center justify-center p-4"><div className="parch max-w-lg rounded p-5 text-center short:p-3"><h3 className="font-serif-display text-base font-bold">{title}</h3><p className="mt-1.5 text-[13px] leading-relaxed short:text-xs">{body}</p>{children && <div className="mt-3 flex flex-wrap justify-center gap-2">{children}</div>}</div></div>
);
export const Range: React.FC<{ v: number; min?: number; max?: number; step?: number; on: (v: number) => void; label: string; className?: string }> = ({ v, min = 0, max = 1, step = 0.01, on, label: l, className = '' }) => (
  <input type="range" className={`solmar-range w-full ${className}`} aria-label={l} min={min} max={max} step={step} value={v} onChange={(e) => on(Number(e.target.value))} />
);

/** Tells the engine which part of the window the 3D figure may use. */
export const Stage: React.FC<{ className?: string; children?: React.ReactNode }> = ({ className = '', children }) => {
  const { engine } = useGame();
  return <StageArea engine={engine} className={className}>{children}</StageArea>;
};
export const StageArea: React.FC<{ engine: { setStage: (a: { x0: number; x1: number; y0: number; y1: number } | null) => void } | null; className?: string; children?: React.ReactNode }> = ({ engine, className = '', children }) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !engine) return undefined;
    const put = (): void => {
      const r = el.getBoundingClientRect();
      engine.setStage({ x0: r.left / window.innerWidth, x1: r.right / window.innerWidth, y0: r.top / window.innerHeight, y1: r.bottom / window.innerHeight });
    };
    put();
    const o = new ResizeObserver(put);
    o.observe(el);
    window.addEventListener('resize', put);
    return () => { o.disconnect(); window.removeEventListener('resize', put); engine.setStage(null); };
  }, [engine]);
  return <div ref={ref} className={className}>{children}</div>;
};
