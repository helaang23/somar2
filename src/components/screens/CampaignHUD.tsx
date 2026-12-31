import { Anchor, Award, Backpack, BookOpen, ChevronDown, ChevronUp, Crown, FastForward, Menu, Pause, Play, Save, ScrollText, Shield, Star, Swords, TreePine, User, Users, Wheat } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { absHour } from '../../core/clock';
import { dailyFood, financeLines, getClanTierInfo, getPartyCapacity, getPartyCounts, heroById, influenceLines, moraleLines, speedLines, townById, wageLines } from '../../core/gameState';
import { hostileParty } from '../../core/mapAi';
import { TUTORIAL, goalDone, skipTutorial } from '../../core/tutorial';
import type { CampaignState, ProjectedMarker } from '../../data/types';
import { getCampaignBiome } from '../../data/world';
import { label, msg, num , t } from '../../i18n/translations';
import { useGame, type Panel } from '../game';
import { BannerCrest, Bar, Breakdown, Btn, Gold, HelpButton, HeroPortrait, Modal, NpcPortrait, Tip } from '../kit';

export const NAV: { id: Panel; key: string; icon: React.ReactNode }[] = [
  { id: 'character', key: 'C', icon: <User size={18} /> }, { id: 'party', key: 'P', icon: <Users size={18} /> }, { id: 'clan', key: 'L', icon: <Shield size={18} /> }, { id: 'kingdom', key: 'K', icon: <Crown size={18} /> },
  { id: 'inventory', key: 'I', icon: <Backpack size={18} /> }, { id: 'quests', key: 'Q', icon: <ScrollText size={18} /> }, { id: 'dynasty', key: 'F', icon: <TreePine size={18} /> }, { id: 'encyclopedia', key: 'N', icon: <BookOpen size={18} /> },
];

/** Settles the plates: hosts stack above whatever they would cover, and nothing hides under the panels. */
function settle(list: ProjectedMarker[], panels: DOMRect[], small: boolean): ProjectedMarker[] {
  const placed: { l: number; r: number; t: number; b: number }[] = [];
  const size = (m: ProjectedMarker): number => m.kind === 'quest' ? 24 : m.kind === 'battle' ? 58 : label(m.label ?? '').length * (m.kind === 'party' || m.kind === 'village' ? 6.3 : 8.6) + (m.kind === 'party' ? 42 : 22);
  const out: ProjectedMarker[] = [];
  [...list].sort((a, b) => Number(a.kind === 'party') - Number(b.kind === 'party')).forEach((m) => {
    const w = size(m) / 2;
    for (let i = 0, y = m.y; i < 5; i++, y -= 23) {
      const box = { l: m.x - w, r: m.x + w, t: y - 21, b: y };
      if (panels.some((p) => box.l < p.right && box.r > p.left && box.t < p.bottom && box.b > p.top)) return;
      if (placed.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t)) continue;
      placed.push(box);
      out.push({ ...m, y });
      return;
    }
    if (!small && m.kind !== 'party') out.push(m);
  });
  return out;
}
const place = (m: ProjectedMarker): string => `translate(${m.x}px, ${m.y}px) translate(-50%,-100%)`;
/** Plates over towns and hosts, moved straight on the DOM so the map stays smooth. */
export const Markers: React.FC<{ feed: React.RefObject<((m: ProjectedMarker[]) => void) | null>; onPlace: (id: string) => void; onParty: (id: string) => void; onBattle: (id: string) => void }> = ({ feed, onPlace, onParty, onBattle }) => {
  const g = useGame();
  const { s } = g;
  const [list, setList] = useState<ProjectedMarker[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef('');
  const panels = useRef<{ at: number; rects: DOMRect[] }>({ at: 0, rects: [] });
  useEffect(() => {
    feed.current = (m) => {
      const now = performance.now();
      if (now - panels.current.at > 400) panels.current = { at: now, rects: [...document.querySelectorAll('[data-screen=map] .bronze-frame, [data-tutorial], [data-tut=enter-near]:not([data-marker]), [data-corner]')].map((e) => e.getBoundingClientRect()) };
      const next = settle(m, panels.current.rects, window.innerHeight < 500);
      // The same plates as before only move: no need to draw them again
      const key = next.map((x) => `${x.kind}${x.id}|${x.label ?? ''}|${x.count ?? ''}|${x.kingdom ?? ''}|${x.siege ? 1 : 0}${x.raided ? 1 : 0}${x.isEnemy ? 1 : 0}`).join('\n');
      const plates = root.current?.children;
      if (key === shown.current && plates?.length === next.length) next.forEach((x, i) => { (plates[i] as HTMLElement).style.transform = place(x); });
      else { shown.current = key; setList(next); }
    };
    return () => { feed.current = null; };
  }, [feed]);
  const color = (k?: string): string => (k === 'player' ? s.hero.banner.primaryColor : s.kingdoms.find((x) => x.id === k)?.banner.primaryColor ?? '#5A4030');
  return (
    <div ref={root} className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {list.map((m) => {
        if (m.kind === 'battle' || m.kind === 'quest') return (
          <button key={`${m.kind}${m.id}`} data-marker={m.id} data-kind={m.kind} title={m.kind === 'battle' ? t('hud.battle', { n: m.count ?? 0 }) : t(s.quests.find((q) => q.id === m.id)?.title.k ?? 'nav.quests', s.quests.find((q) => q.id === m.id)?.title.p)} onClick={() => (m.kind === 'battle' ? onBattle(m.id) : g.open('quests'))} className="pointer-events-auto absolute left-0 top-0" style={{ transform: place(m) }}>
            {m.kind === 'battle' ? <span className="flex animate-pulse items-center gap-1 rounded-sm border border-foe bg-[#46160F]/90 px-2 py-1 text-xs font-bold text-gold"><Swords size={14} />{m.count}</span> : <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-sm font-bold ${m.isEnemy ? 'border-gold bg-ink text-gold' : 'border-ally bg-[#1C2A15] text-pos'}`}>{m.isEnemy ? '!' : '✓'}</span>}
          </button>
        );
        const party = m.kind === 'party';
        const p = party ? s.mapParties.find((x) => x.id === m.id) : undefined;
        const foe = !!p && hostileParty(s, p);
        const near = p && Math.hypot(p.x - s.partyX, p.z - s.partyZ) < 26;
        const tut = party ? (foe && near && p!.kind === 'bandit' && p!.size <= 4 ? 'attack-party' : undefined) : (() => { const f = townById(s, m.id); return f && Math.hypot(f.x - s.partyX, f.z - s.partyZ) < 14 ? 'enter-near' : undefined; })();
        const old = party ? undefined : townById(s, m.id)?.formerNames;
        return (
          <button key={m.id} title={old?.length ? t('hud.former', { name: m.label ?? '', old: old.join(', ') }) : undefined} data-tut={tut} data-marker={m.id} onClick={() => (party ? onParty(m.id) : onPlace(m.id))} className="pointer-events-auto absolute left-0 top-0 whitespace-nowrap" style={{ transform: place(m) }}>
            {party ? (
              <span className="flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] leading-tight shade" style={{ borderColor: foe ? '#C95D47' : '#6B522D', background: foe ? 'rgba(70,22,18,.82)' : 'rgba(28,21,15,.78)' }}><i className="h-2 w-2 rounded-full" style={{ background: color(m.kingdom) }} />{label(m.label ?? '')} <b className="tabular-nums">{m.count}</b></span>
            ) : (
              <span className={`flex items-center gap-1.5 rounded-sm border border-line bg-ink/88 pr-2 shade ${m.kind === 'village' ? 'text-[11px]' : 'font-serif-display text-xs font-semibold'}`}><i className="h-5 w-1.5" style={{ background: color(m.kingdom) }} />{m.label}{m.siege && <Swords size={12} className="text-foe" />}{m.raided && <span className="text-foe">✶</span>}</span>
            )}
          </button>
        );
      })}
    </div>
  );
};

const RESOURCES = 'flex items-center gap-1 rounded px-1.5 py-1 text-xs tabular-nums hover:bg-white/5 short:px-1 short:text-[11px]';
export const CampaignHUD: React.FC = () => {
  const g = useGame();
  const { s } = g;
  const [news, setNews] = useState(false);
  const c = getPartyCounts(s.troops);
  const tier = getClanTierInfo(s.hero.renown);
  const food = dailyFood(s);
  const speed = speedLines(s);
  const biome = getCampaignBiome(s.partyX, s.partyZ);
  const setSpeed = (v: 0 | 1 | 2): void => { g.act((d) => { d.clock.speed = v; }); };
  const near = useMemo(() => s.settlements.map((f) => ({ f, d: Math.hypot(f.x - s.partyX, f.z - s.partyZ) })).sort((a, b) => a.d - b.d)[0], [s.partyX, s.partyZ]);
  const waiting = s.waitingUntil > absHour(s.clock);
  const last = s.logs.slice(-6).reverse();
  const captives = s.captives.reduce((v, x) => v + x.count, 0) + s.heroes.filter((h) => h.captiveOf === 'player').length;
  const fight = useMemo(() => s.fieldBattles.map((b) => ({ b, d: Math.hypot(b.x - s.partyX, b.z - s.partyZ) })).sort((x, y) => x.d - y.d)[0], [s.fieldBattles, s.partyX, s.partyZ]);
  const besieged = near && near.f.siege && near.f.siege.by !== 'player' && near.d < 8 ? near.f : null;
  const meet = (kind: 'battle' | 'siege', id: string): void => { g.act((d) => { d.meeting = { kind, id }; d.clock.speed = 0; }); };
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between" data-screen="map">
      <div className="flex items-start justify-between gap-2 p-2 short:p-1">
        <button className="bronze-frame pointer-events-auto flex min-w-0 max-w-[300px] items-center gap-2 rounded p-1.5 pr-3 text-left short:max-w-[206px] short:p-1" onClick={() => g.open('character')}>
          <span className="short:hidden"><HeroPortrait hero={s.hero} w={46} /></span><span className="hidden short:block"><HeroPortrait hero={s.hero} w={30} crest={false} /></span>
          <span className="min-w-0"><b className="font-serif-display trunc block text-[13px] text-main short:text-[11px]">{s.hero.name}</b><span className="trunc block text-[11px] text-muted">{t('hud.clanLine', { clan: s.clanName, n: tier.tier })}</span><Bar v={tier.progress} max={1} h={4} className="mt-1" label={t('clan.renown')} /></span>
        </button>
        <div className="bronze-frame w-[min(330px,34vw)] rounded px-2 py-1">
          <button className="pointer-events-auto flex w-full items-center justify-between text-[11px] text-soft" onClick={() => setNews((v) => !v)} aria-expanded={news} data-news><span className="trunc">{last[0] ? msg(last[0].msg) : t('hud.news')}</span>{news ? <ChevronUp size={13} /> : <ChevronDown size={13} />}</button>
          {news && last.slice(1).map((l, i) => <div key={i} className="border-t border-line/50 py-0.5 text-[11px] leading-snug text-muted">{msg(l.msg)}</div>)}
        </div>
        <div className="pointer-events-auto flex items-center gap-1.5">
          <HelpButton topic="map" />
          <button data-quicksave className="btn-solmar flex h-9 w-9 items-center justify-center rounded short:h-8 short:w-8" onClick={g.quickSave} title={t('hud.quickSave')} aria-label={t('hud.quickSave')}><Save size={17} /></button>
          <button data-menu-button className="btn-solmar flex h-9 w-9 items-center justify-center rounded short:h-8 short:w-8" onClick={g.system} aria-label={t('set.pause')}><Menu size={18} /></button>
        </div>
      </div>

      <div className="flex flex-col items-center">
        <div className="mb-2 flex flex-wrap justify-center gap-2 short:mb-1">
          {fight && fight.d < 15 && <Btn primary data-join-battle className="pointer-events-auto" onClick={() => meet('battle', fight.b.id)}><Swords size={14} />{t('hud.joinBattle')}</Btn>}
          {besieged && <Btn primary data-join-siege className="pointer-events-auto" onClick={() => meet('siege', besieged.id)}><Swords size={14} />{t('hud.joinSiege', { place: besieged.name })}</Btn>}
          {near && !besieged && near.d < 4.5 && !s.partyOnShip && <Btn primary tut="enter-near" className="pointer-events-auto max-w-[300px]" onClick={() => g.open('town', near.f.id)}>{t('hud.enter', { place: near.f.name })}</Btn>}
          {near && near.d < 9 && s.partyOnShip && near.f.shipyardLevel > 0 && <Btn primary className="pointer-events-auto" onClick={() => g.open('town', near.f.id)}>{t('hud.dock', { place: near.f.name })}</Btn>}
        </div>
        <div className="map-bar pointer-events-auto flex w-full items-center justify-between gap-2 px-3 pb-1 pt-2.5 short:px-1 short:pb-0.5 short:pt-1.5" data-corner>
          <div className="grid flex-1 grid-cols-3 gap-x-1 justify-self-start xl:flex short:grid">
            <Tip body={<Breakdown title={t('hud.daily')} lines={financeLines(s)} digits={0} />}><span className={RESOURCES}><Gold n={s.hero.gold} /></span></Tip>
            <Tip body={<Breakdown title={t('hud.influence')} lines={influenceLines(s)} />}><span className={RESOURCES}><Star size={13} className="text-ally" />{num(s.hero.influence)}</span></Tip>
            <Tip body={<><b className="text-main">{t('hud.party')}</b><br />{t('hud.party.d', { h: c.healthy, w: c.wounded, c: getPartyCapacity(s) })}<br />{t('hud.captives', { n: captives })}<br /><Breakdown title={t('party.wage')} lines={wageLines(s)} digits={0} /></>}><span className={RESOURCES} data-troops><Users size={13} className="text-soft" />{c.healthy + 1}{c.wounded > 0 && <i className="not-italic num-down">+{c.wounded}</i>}/{getPartyCapacity(s)}{captives > 0 && <i className="not-italic text-muted">⛓{captives}</i>}</span></Tip>
            <Tip body={<><b className="text-main">{t('hud.food')}</b><br />{t('hud.food.d', { n: s.foodDays, e: num(food, 1) })}</>}><span className={`${RESOURCES} ${s.foodDays < 2 ? 'num-down' : ''}`}><Wheat size={13} className="text-gold" />{t('ui.days', { n: Math.floor(s.foodDays) })}</span></Tip>
            <Tip body={<Breakdown title={t('hud.morale')} lines={moraleLines(s)} digits={0} />}><span className={`${RESOURCES} ${s.morale < 35 ? 'num-down' : ''}`}><Award size={13} className="text-gold" />{s.morale}</span></Tip>
            <Tip body={<Breakdown title={t('hud.speed')} lines={speed} digits={2} />}><span className={RESOURCES}>{s.partyOnShip ? <Anchor size={13} /> : <FastForward size={13} />}{num(s.partySpeed, 2)}</span></Tip>
          </div>
          <div className="w-[250px] shrink-0 short:w-[188px]">
            <div className="flex items-center justify-between text-[11px] text-soft"><span className="trunc">{t('ui.date', { d: s.clock.day, s: `@season.${s.clock.season}`, y: String(s.clock.year) })} · {t(`terrain.${biome}`)}<span className="short:hidden"> · {t(`weather.${s.weather}`)}</span></span><b className="ml-1 tabular-nums text-main">{String(Math.floor(s.clock.hour)).padStart(2, '0')}:{String(Math.floor((s.clock.hour % 1) * 60)).padStart(2, '0')}</b></div>
            <div className="mt-0.5 flex items-center gap-1">
              {([0, 1, 2] as const).map((v) => <button key={v} data-speed={v} onClick={() => setSpeed(v)} aria-pressed={s.clock.speed === v} title={t(`speed.${v}`)} aria-label={t(`speed.${v}`)} className={`flex h-8 flex-1 items-center justify-center rounded short:h-7 ${s.clock.speed === v ? 'btn-solmar text-gold' : 'btn-solmar'}`}>{v === 0 ? <Pause size={14} /> : v === 1 ? <Play size={14} /> : <FastForward size={15} />}</button>)}
              <Btn small className="flex-1" onClick={() => g.act((d) => { d.waitingUntil = absHour(d.clock) + 8; d.partyTargetX = d.partyTargetZ = null; d.clock.speed = 2; })}>{waiting ? '…' : t('hud.camp')}</Btn>
            </div>
          </div>
          <nav className="flex flex-1 justify-end gap-1.5 short:gap-0.5" aria-label={t('hud.screens')}>
            {NAV.map((n) => <button key={n.id} data-nav={n.id} data-tut={`open-${n.id}`} onClick={() => g.open(n.id)} title={`${t(`nav.${n.id}`)} (${n.key})`} aria-label={t(`nav.${n.id}`)} className="medal touch flex h-11 w-11 items-center justify-center text-gold short:h-9 short:w-9">{n.icon}<i className="absolute -bottom-0.5 right-0 text-[10px] not-italic leading-none text-muted short:hidden">{n.key}</i></button>)}
          </nav>
        </div>
      </div>
    </div>
  );
};

// ---- Guided opening ------------------------------------------------------------------------

export const TutorialTracker: React.FC<{ low?: boolean }> = ({ low }) => {
  const g = useGame();
  const { s } = g;
  const st = TUTORIAL[s.tutorial.step];
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!st || !s.tutorial.active) return undefined;
    // Rings the first visible control the step needs, wherever that screen put it
    const id = window.setInterval(() => {
      const el = ring.current;
      if (!el) return;
      const hit = st.highlight.flatMap((n) => [...document.querySelectorAll<HTMLElement>(`[data-tut="${n}"]`)]).find((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.top >= 0 && r.bottom <= window.innerHeight + 2 && r.left >= 0 && r.right <= window.innerWidth + 2; });
      if (!hit) { el.style.display = 'none'; return; }
      const r = hit.getBoundingClientRect();
      Object.assign(el.style, { display: 'block', left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
    }, 180);
    return () => window.clearInterval(id);
  }, [st, s.tutorial.active]);
  if (!s.tutorial.active || !st) return null;
  const small = s.tutorial.collapsed;
  return (
    <>
      <div ref={ring} className="tut-ring pointer-events-none fixed z-[70]" style={{ display: 'none' }} />
      <div data-tutorial className={`bronze-frame-solid fixed left-2 z-[45] w-[264px] rounded px-2.5 py-1.5 short:left-1 short:w-[206px] short:px-2 short:py-1 top-[80px] short:top-[52px]`}>
        <button className="flex w-full items-center gap-2 text-left" aria-expanded={!small} onClick={() => g.act((d) => { d.tutorial.collapsed = !d.tutorial.collapsed; })}>
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-on text-[11px] font-bold text-lit">{s.tutorial.step + 1}</span>
          <b className="font-serif-display trunc flex-1 text-xs text-main">{t(`tut.${st.id}.t`)}</b>{small ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
        {!small && (
          <>
            <p className="mt-1 text-[11px] leading-snug text-soft">{t(`tut.${st.id}.d`)}</p>
            <ul className="mt-1">{st.goals.map((x) => <li key={x.on} className={`flex items-center gap-1.5 text-[11px] ${goalDone(s, x) ? 'num-up' : 'text-main'}`}><span>{goalDone(s, x) ? '✔' : '○'}</span><span className="flex-1">{t(`tutgoal.${x.on}`)}</span><span className="tabular-nums">{Math.min(x.n, s.tutorial.flags[x.on] ?? 0)}/{x.n}</span></li>)}</ul>
            <div className="mt-1 flex items-center justify-between gap-1 text-[11px] text-gold"><span className="trunc">{t('tut.reward', { g: st.reward.gold, r: st.reward.renown, x: st.reward.xp })}</span><button data-skip-tutorial className="shrink-0 px-1 text-muted underline" onClick={() => g.act(skipTutorial, { k: 'tut.skipped' })}>{t('tut.skip')}</button></div>
            {st.id === 'yard' && !g.busy && <Btn small primary tut="tut-yard" className="mt-1 w-full" onClick={() => g.yard()}>{t('tut.yardGo')}</Btn>}
          </>
        )}
      </div>
    </>
  );
};
