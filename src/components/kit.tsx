import { ArrowLeft, CircleHelp, RotateCw, X } from 'lucide-react';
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
import { BronzeButton, FloatingTooltip, GoldDivider, OrnateHeaderTab, type BronzeButtonProps } from './ui/Ornate';
import { BannerCrest } from './ui/OrnatePrimitives';

export { BannerCrest };

const ROUND = 'btn-solmar flex h-9 w-9 shrink-0 items-center justify-center';
/** The world dims behind a smoky panel; the plaque hangs over its top edge. `clear` leaves the 3D stage open. */
export const Screen: React.FC<{ title: string; topic: HelpTopic; icon?: React.ReactNode; right?: React.ReactNode; tabs?: React.ReactNode; clear?: boolean; onBack?: () => void; children: React.ReactNode }> = ({ title, topic, icon, right, tabs, clear, onBack, children }) => {
  const g = useGame();
  return (
    <section className={`fixed inset-0 z-30 flex flex-col ${clear ? 'pointer-events-none' : 'veil px-3 pb-2 pt-3 short:px-1.5 short:pb-1 short:pt-1.5'}`} data-screen={topic}>
      <div className={`relative flex min-h-0 flex-1 flex-col ${clear ? '' : 'smoke'}`}>
        <header className={`pointer-events-auto relative z-10 flex h-13 shrink-0 items-center gap-1.5 px-2 short:h-10 ${clear ? 'bg-gradient-to-b from-black/60 to-transparent' : ''}`}>
          <button className={ROUND} onClick={onBack ?? g.back} aria-label={t('ui.back')} title={t('ui.back')}><ArrowLeft size={17} /></button>
          <HelpButton topic={topic} />
          <div className={`absolute left-1/2 max-w-[46vw] -translate-x-1/2 short:max-w-[38vw] ${clear ? 'top-0' : '-top-2 short:-top-1'}`}><OrnateHeaderTab title={title} icon={icon} /></div>
          <div className="ml-auto flex items-center gap-2 short:gap-1.5">{right}</div>
          <button className={ROUND} onClick={onBack ?? g.back} aria-label={t('ui.close')} title={`${t('ui.close')} (Esc)`}><X size={17} /></button>
        </header>
        {tabs && <><nav className="no-bar pointer-events-auto flex h-10 shrink-0 items-center overflow-x-auto px-2 short:h-9"><div className="mx-auto flex w-max items-center gap-1 rounded bg-[rgba(15,12,9,0.55)] short:gap-0">{tabs}</div></nav><GoldDivider className="shrink-0" /></>}
        <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
      </div>
    </section>
  );
};

export const HelpButton: React.FC<{ topic: HelpTopic; className?: string }> = ({ topic, className = '' }) => {
  const g = useGame();
  return <button data-help={topic} className={`${ROUND} ${className}`} onClick={() => g.help(topic)} aria-label={t('ui.help')} title={t('ui.help')}><CircleHelp size={18} className="text-gold" /></button>;
};

/** `primary` is the one that settles the matter in its panel. */
export const Btn: React.FC<Omit<BronzeButtonProps, 'variant'> & { primary?: boolean }> = ({ primary, ...p }) => <BronzeButton variant={primary ? 'confirm' : 'neutral'} {...p} />;
export const Tab: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode; title?: string; id?: string }> = ({ on, onClick, children, title, id }) => (
  <button data-tab={id} onClick={onClick} title={title} aria-pressed={on} className={`tab-btn flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-semibold short:px-2.5 short:text-[11px] ${on ? 'tab-on' : ''}`}>{children}</button>
);
export const Head: React.FC<{ children: React.ReactNode; right?: React.ReactNode; className?: string }> = ({ children, right, className = '' }) => (
  <div className={`mb-1.5 ${className}`}><div className="flex items-center justify-between gap-2 pb-1"><h2 className="font-serif-display trunc text-[13px] font-semibold text-gold short:text-xs">{children}</h2><span className="shrink-0 text-[11px] tabular-nums text-muted">{right}</span></div><GoldDivider /></div>
);
export const Bar: React.FC<{ v: number; max?: number; color?: string; h?: number; className?: string; label?: string }> = ({ v, max = 100, color = '#C8963F', h = 6, className = '', label }) => (
  <div className={`relative w-full overflow-hidden rounded-sm border border-black/60 bg-ink/80 ${className}`} style={{ height: h }} role="meter" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={max}>
    <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, (v / Math.max(1e-6, max)) * 100))}%`, background: `linear-gradient(180deg, rgba(255,255,255,.35), rgba(255,255,255,0) 45%), ${color}` }} />
  </div>
);
/** Relation from −100 to +100 around a centre mark. */
export const RelationBar: React.FC<{ v: number; className?: string }> = ({ v, className = '' }) => (
  <div className={`flex items-center gap-1.5 ${className}`} title={`${t('ui.relation')} ${signed(v, 0)}`}>
    <div className="relative h-1.5 min-w-10 flex-1 rounded-sm border border-black/60 bg-ink"><div className="absolute top-0 h-full" style={{ left: v >= 0 ? '50%' : `${50 + v / 2}%`, width: `${Math.abs(v) / 2}%`, background: v >= 0 ? '#8DA84E' : '#C95D47' }} /><div className="absolute left-1/2 top-[-2px] h-2.5 w-px bg-gold" /></div>
    <span className={`w-8 text-right text-[11px] tabular-nums ${v > 0 ? 'num-up' : v < 0 ? 'num-down' : 'text-muted'}`}>{signed(v, 0)}</span>
  </div>
);
export const Stat: React.FC<{ k: string; v: React.ReactNode; tone?: 'up' | 'down'; tip?: React.ReactNode }> = ({ k, v, tone, tip }) => {
  const row = <div className="flex items-baseline justify-between gap-2 py-0.5 text-xs short:text-[11px]"><span className="trunc text-muted">{k}</span><b className={`shrink-0 tabular-nums ${tone === 'up' ? 'num-up' : tone === 'down' ? 'num-down' : 'text-main'}`}>{v}</b></div>;
  return tip ? <Tip body={tip} block>{row}</Tip> : row;
};

/**
 * Hover or tap card, kept inside the window. `side` stands it beside its anchor.
 * `live` cards hold buttons: a tap or click pins them until the next press elsewhere.
 */
export const Tip: React.FC<{ body: React.ReactNode; children: React.ReactNode; block?: boolean; className?: string; side?: 'left' | 'right'; live?: boolean }> = ({ body, children, block, className = '', side, live }) => {
  const at = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const touch = useRef(false);
  const [open, setOpen] = useState<false | 'hover' | 'pin'>(false);
  const [pos, setPos] = useState({ x: -999, y: 0 });
  useLayoutEffect(() => {
    if (!open || !at.current || !card.current) return;
    const a = at.current.getBoundingClientRect();
    const c = card.current.getBoundingClientRect();
    const fit = (v: number, size: number, room: number): number => Math.max(4, Math.min(room - size - 4, v));
    if (side) { setPos({ x: fit(side === 'right' ? a.right + 8 : a.left - c.width - 8, c.width, window.innerWidth), y: fit(a.top - 6, c.height, window.innerHeight) }); return; }
    const y = a.bottom + 6 + c.height > window.innerHeight ? Math.max(4, a.top - c.height - 6) : a.bottom + 6;
    setPos({ x: fit(a.left + a.width / 2 - c.width / 2, c.width, window.innerWidth), y });
  }, [open, body, side]);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e: PointerEvent): void => { if (!at.current?.contains(e.target as Node) && !card.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', off);
    return () => window.removeEventListener('pointerdown', off);
  }, [open]);
  return (
    <span ref={at} data-tip={open || undefined} className={`${block ? 'block cursor-help' : 'inline-flex'} ${className}`} onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen((v) => v || 'hover')} onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen((v) => (v === 'pin' ? v : false))} onPointerDown={(e) => { touch.current = e.pointerType !== 'mouse'; }} onClick={() => { if (touch.current || live) setOpen((v) => (v === 'pin' ? false : 'pin')); }}>
      {children}
      {open && createPortal(<div onClick={(e) => e.stopPropagation()}><FloatingTooltip ref={card} className={`fixed max-w-72 ${live && open === 'pin' ? '' : 'pointer-events-none'}`} style={{ left: pos.x, top: pos.y }}>{body}</FloatingTooltip></div>, document.body)}
    </span>
  );
};
/** The strip along the foot of a full screen: way back, tools, way on. */
export const FootBar: React.FC<{ left?: React.ReactNode; children?: React.ReactNode; right?: React.ReactNode }> = ({ left, children, right }) => (
  <div className="map-bar pointer-events-auto grid h-13 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-3 short:h-11 short:px-2" data-foot><div className="flex">{left}</div><div className="flex items-center gap-2.5">{children}</div><div className="flex justify-end">{right}</div></div>
);
/** A total with everything that went into it. */
export const Breakdown: React.FC<{ title: string; lines: Line[]; digits?: number; unit?: string }> = ({ title, lines, digits = 1, unit = '' }) => (
  <div className="min-w-44">
    <div className="font-serif-display mb-1 flex justify-between gap-4 border-b border-line/60 pb-1 font-semibold text-main"><span>{title}</span><span className="tabular-nums">{num(lines.reduce((v, l) => v + l.v, 0), digits)}{unit}</span></div>
    {lines.map((l, i) => <div key={i} className="flex justify-between gap-4 tabular-nums"><span className="text-soft">{t(l.k, l.p)}</span><span className={l.v >= 0 ? 'num-up' : 'num-down'}>{signed(l.v, digits)}</span></div>)}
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
        <Tip key={k} body={<><b className="text-main">{t(`trait.${k}`)}</b><br />{v ? t(`trait.${k}.${v > 0 ? 'pos' : 'neg'}`) : t('ui.balanced')}</>}>
          <span className="flex h-5 w-5 items-center justify-center rounded-full border" style={{ borderColor: v > 0 ? '#8DA84E' : v < 0 ? '#C95D47' : '#5B4728', background: '#1A130D' }}><svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={v > 0 ? '#A7DC88' : v < 0 ? '#E98F84' : '#8A7B63'} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">{TRAIT_ART[k]}</svg></span>
        </Tip>
      );
    })}
  </span>
);

// ---- Faces ---------------------------------------------------------------------------------

export const realmBanner = (s: CampaignState, k: KingdomId | null | undefined): BannerConfig | undefined => s.kingdoms.find((x) => x.id === k)?.banner;
const TINCTURES = ['#7A2D2A', '#2F4A6B', '#3F5B34', '#5A2F5E', '#B98A35', '#2E5B5B', '#8C4A22', '#3A3A44', '#C9B98F', '#6B2440'];
const HOUSE_PATTERNS: BannerConfig['pattern'][] = ['halved', 'chevron', 'cross', 'quartered', 'plain', 'sunburst'];
const HOUSE_EMBLEMS: BannerConfig['emblem'][] = ['stag', 'tower', 'wolf', 'raven', 'eagle', 'axe', 'crescent', 'shield', 'sun', 'crown'];
/** Every house bears its own colour over a tint of its realm's; the same house always gets the same arms. */
export const houseBanner = (id: string, own: string, realm?: BannerConfig): BannerConfig => {
  const n = hashSeed(id);
  const color = n % 4 === 0 ? own : n % 4 === 1 && realm ? realm.primaryColor : TINCTURES[(n >>> 3) % TINCTURES.length];
  const c = parseInt(color.slice(1), 16);
  const light = ((c >> 16) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) > 150;
  const shade = `#${[16, 8, 0].map((x) => Math.round(((c >> x) & 255) * (light ? 0.72 : 0.6)).toString(16).padStart(2, '0')).join('')}`;
  return { pattern: HOUSE_PATTERNS[n % 6], primaryColor: color, secondaryColor: realm && realm.primaryColor !== color && n % 3 === 0 ? realm.primaryColor : shade, emblem: HOUSE_EMBLEMS[(n >>> 5) % 10], emblemColor: light ? '#2A1D12' : '#E9D9B0', motto: '' };
};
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
  <div className="veil fixed inset-0 z-50 flex items-center justify-center p-3 pt-6 short:p-1.5 short:pt-3" data-screen={name}>
    <div role="dialog" aria-modal="true" aria-label={title} className={`smoke-card relative flex max-h-full w-full flex-col ${wide ? 'max-w-4xl' : 'max-w-xl'}`}>
      <div className="relative flex h-11 shrink-0 items-center justify-end px-2 short:h-9">
        <div className="absolute -top-3 left-1/2 max-w-[78%] -translate-x-1/2 short:-top-2"><OrnateHeaderTab title={title} /></div>
        {onClose && <button className={ROUND} onClick={onClose} aria-label={t('ui.close')}><X size={16} /></button>}
      </div>
      <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto p-4 pt-2 short:p-2.5 short:pt-1.5">{children}</div>
      {foot && <><GoldDivider className="shrink-0" /><div className="flex shrink-0 flex-wrap justify-end gap-2 p-3 short:p-2">{foot}</div></>}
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

/** Holding it turns the figure on the stage; a tap is an eighth of a turn. */
export const TurnButton: React.FC = () => {
  const { engine } = useGame();
  const timer = useRef(0);
  const stop = (): void => { window.clearInterval(timer.current); };
  useEffect(() => stop, []);
  return <button data-turn aria-label={t('ui.rotate')} title={t('ui.rotate')} onPointerDown={() => { stop(); timer.current = window.setInterval(() => engine?.turnStudio(0.05), 16); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onClick={() => engine?.turnStudio(Math.PI / 5)} className="medal touch h-11 w-11 text-gold short:h-10 short:w-10"><RotateCw size={18} /></button>;
};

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
