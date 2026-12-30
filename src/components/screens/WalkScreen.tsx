import { Beer, Castle, Coins, DoorOpen, Eye, Footprints, Hammer, HelpCircle, Landmark, Lock, LogOut, MessageCircle, Scale, Shield, Skull, Store, Sword, Swords, Trophy, Users, Wheat } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { voice } from '../../audio/voiceEngine';
import { addCrime, arenaSetup, brandish, cellmates, fineFor, freeCaptive, payFine, ransomAll, smuggle } from '../../core/actions';
import { ransomValue } from '../../core/battleOutcome';
import { rumor } from '../../core/dialogue';
import { findItem } from '../../core/economy';
import { alleyIncome, clamp, gainRenown, grantSkillXp, heroById, kingdomOf, townById } from '../../core/gameState';
import { ROUND_COST, alleySetup, buyRound, castOf, districtsOf, gangSize, hireMercs, holdsKeys, homeDistrict, letGo, mercOffer, noticePace, planOf, prisonSetup, turnPrisoner, visitPrisoner, type District, type Person, type Spot, type WalkRole } from '../../core/walk';
import { generatePersonName } from '../../data/nameGenerator';
import { TROOPS } from '../../data/troops';
import type { CampaignState, Msg, SettlementDef, TimeMood } from '../../data/types';
import { civilDress, heroLook, npcLook } from '../../game/characterEquipmentSync';
import type { SoldierOptions } from '../../game/CharacterRigManager';
import type { WalkFeed } from '../../game/SolmarEngine';
import { msg, num, t } from '../../i18n/translations';
import { faceFromSeed } from '../../three/faceDna';
import { RESCUE_CRIME, useGame } from '../game';
import { Btn, Coin, Gold, HelpButton, Modal, NpcPortrait, RelationBar } from '../kit';
import { TroopBadge } from '../ui/Marks';
import { BoardGame } from '../BoardGames';
import { ArrestModal } from './TownScreens';

const PLACE_ICON: Record<District | 'leave', React.ReactNode> = {
  gate: <Landmark size={15} />, market: <Store size={15} />, tavern: <Beer size={15} />, keep: <Castle size={15} />, dungeon: <Lock size={15} />, arena: <Trophy size={15} />,
  smithy: <Hammer size={15} />, alley: <Skull size={15} />, courtyard: <Shield size={15} />, green: <Wheat size={15} />, leave: <LogOut size={15} />,
};
const ROLE_ICON: Partial<Record<WalkRole, React.ReactNode>> = {
  guard: <Shield size={13} />, trader: <Scale size={13} />, notable: <Users size={13} />, keeper: <Beer size={13} />, broker: <Coins size={13} />, captain: <Swords size={13} />, gambler: <HelpCircle size={13} />, companion: <Users size={13} />,
  court: <Castle size={13} />, steward: <Landmark size={13} />, jailer: <Lock size={13} />, prisoner: <Lock size={13} />, master: <Trophy size={13} />, fighter: <Sword size={13} />, smith: <Hammer size={13} />, artisan: <Hammer size={13} />, boss: <Skull size={13} />, thug: <Skull size={13} />, ally: <Skull size={13} />, smuggler: <Eye size={13} />, groom: <Footprints size={13} />, shipwright: <Hammer size={13} />,
};
/** Where the hero stood last, so a talk or a purchase ends where it began. */
const last: { place: string; district: District; pose: (Spot & { at: District }) | null } = { place: '', district: 'gate', pose: null };

function lookOf(s: CampaignState, f: SettlementDef, p: Person): SoldierOptions {
  const h = heroById(s, p.heroId);
  if (h) return npcLook(h, h.kingdom ? { cloth: kingdomOf(s, h.kingdom)?.banner.primaryColor ?? '#6b4a34', trim: kingdomOf(s, h.kingdom)?.banner.secondaryColor ?? '#c9a45c' } : undefined);
  const realm = kingdomOf(s, f.ownerKingdom)?.banner;
  const face = faceFromSeed(p.seed, p.culture, p.gender, p.age);
  const dyes = ['#7a5a3a', '#5f6b46', '#7d4a38', '#4c5f70', '#8a7448', '#6a4a5c', '#565248'];
  const dress = civilDress({ ...p, age: face.age });
  const base: SoldierOptions = { culture: p.culture, face, unarmed: true, helmetStyle: dress.helmetStyle, armorTier: 1, clothColor: dyes[p.seed % dyes.length], secondaryColor: '#b59a68', look: { body: dress.body, cape: 'none', hands: 'bare', legs: 'boots', slung: [] } };
  const arm = (o: Partial<SoldierOptions>): SoldierOptions => ({ ...base, ...o });
  if (p.role === 'guard' || p.role === 'jailer') return arm({ look: undefined, unarmed: false, weaponKind: p.role === 'jailer' ? 'sword_1h' : 'spear', hasShield: p.role === 'guard', armorTier: 3, helmetStyle: 'nasal', clothColor: realm?.primaryColor, secondaryColor: realm?.secondaryColor });
  if (p.role === 'captain' || p.role === 'master') return arm({ armorTier: 4, look: { body: 'mail', cape: 'wool', hands: 'leather', legs: 'boots', slung: ['sword_1h'] } });
  if (p.role === 'fighter') return arm({ look: undefined, unarmed: false, weaponKind: 'sword_1h', hasShield: true, armorTier: 2 });
  if (p.role === 'boss' || p.role === 'thug' || p.role === 'ally') return arm({ helmetStyle: p.seed % 2 ? 'cap' : 'none', clothColor: '#3b3430', look: { body: p.role === 'thug' ? 'gambeson' : 'leather', cape: p.role === 'thug' ? 'none' : 'wool', hands: 'leather', legs: 'boots', slung: ['sword_1h'] } });
  if (p.role === 'smith') return arm({ look: { body: 'leather', cape: 'none', hands: 'leather', legs: 'boots', slung: [] } });
  if (p.role === 'steward' || p.role === 'broker') return arm({ clothColor: realm?.primaryColor, look: { body: dress.body, cape: 'wool', hands: 'bare', legs: 'boots', slung: [] } });
  return base;
}
const moodOf = (h: number): TimeMood => (h < 5 || h >= 21 ? 'night' : h < 7.5 ? 'dawn' : h < 16 ? 'daylight' : h < 18.5 ? 'golden' : 'sunset');
const nameOf = (s: CampaignState, p: Person): string => heroById(s, p.heroId)?.name ?? generatePersonName(p.culture, p.gender, p.seed).split(' ')[0];

export const WalkScreen: React.FC = () => {
  const g = useGame();
  const { s, act, engine } = g;
  const f = townById(s, s.currentSettlementId);
  const [district, setDistrict] = useState<District>(() => {
    const list = f ? districtsOf(f) : [];
    const want = (g.arg ?? (last.place === f?.id ? last.district : null)) as District | null;
    return want && list.includes(want) ? want : f ? homeDistrict(f) : 'gate';
  });
  const [stealth, setStealth] = useState<{ heroId: string; led: boolean } | null>(null);
  const [near, setNear] = useState<string | null>(null);
  const [door, setDoor] = useState<string | null>(null);
  const [shown, setShown] = useState<string[]>([]);
  const [alarm, setAlarm] = useState(0);
  const [guarded, setGuarded] = useState(false);
  const [chat, setChat] = useState<{ p: Person; line: Msg } | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [arrest, setArrest] = useState(false);
  const [game, setGame] = useState(false);
  const spots = useRef(new Map<string, HTMLElement>());
  const people = useMemo(() => (f ? castOf(s, f, district).filter((p) => !stealth || p.role !== 'jailer') : []), [f?.id, district, stealth?.heroId, s.alleys.length, s.clock.day]);
  const face = useRef(people);
  face.current = people;
  const busy = !!chat || arrest || game;

  useEffect(() => { if (f) { last.place = f.id; last.district = district; } }, [f?.id, district]);
  // Raise the place; the engine keeps the hero's stance across windows that close again
  useEffect(() => {
    if (!engine || !f) return;
    const k = kingdomOf(s, f.ownerKingdom);
    const calm = !stealth && last.place === f.id && last.pose?.at === district ? last.pose : undefined;
    engine.buildWalkScene({
      plan: planOf(district, f),
      style: { culture: f.originalCulture, biome: f.biome, banner: k?.banner ?? s.hero.banner, seed: [...f.id].reduce((a, c) => a + c.charCodeAt(0), 3), port: f.type === 'port', rank: f.type === 'village' ? 'village' : f.type === 'castle' ? 'castle' : 'town' },
      hero: heroLook(s.hero, findItem(s), { loadout: stealth && Object.keys(s.hero.loadouts.stealth).length ? 'stealth' : 'civilian', drawn: null, onFoot: true, colors: { cloth: s.hero.banner.primaryColor, trim: s.hero.banner.secondaryColor } }),
      people: people.map((p) => ({ key: p.key, look: lookOf(s, f, p), spot: p.spot, route: p.route, guard: p.role === 'guard', still: p.role === 'fighter', mood: p.role === 'fighter' ? 'spar' as const : undefined })),
      mood: moodOf(s.clock.hour), at: calm, stealth: stealth ? noticePace(s, f) : undefined,
    });
    last.pose = null;
    setNear(null); setDoor(null); setAlarm(0); setDrawn(false);
    return () => { const pose = engine.walkPose(); if (pose && !stealth) last.pose = { ...pose, at: district }; };
  }, [engine, f?.id, district, people]);

  useEffect(() => {
    if (!engine) return;
    let names = '';
    engine.onStroll = (w: WalkFeed) => {
      setNear(w.near);
      setDoor(w.door);
      setGuarded(w.watched);
      setAlarm(Math.round(w.alarm * 20) / 20);
      const key = w.tags.map((x) => x.key).join();
      if (key !== names) { names = key; setShown(w.tags.map((x) => x.key)); }
      w.tags.forEach((x) => { const el = spots.current.get(x.key); if (el) { el.style.transform = `translate(${x.x}px, ${x.y}px) translate(-50%, -100%)`; el.style.opacity = String(clamp(1.35 - x.d / 12, x.key.startsWith('@') ? 0.85 : 0.5, 1)); } });
    };
    return () => { engine.onStroll = null; engine.walkHold = false; };
  }, [engine]);
  useEffect(() => { if (engine) engine.walkHold = busy; }, [engine, busy]);

  const go = useCallback((d: District) => { setChat(null); setStealth(null); setDistrict(d); }, []);
  const leave = (): void => { last.pose = null; last.place = ''; g.back(); };
  const person = people.find((p) => p.key === near) ?? null;

  // ---- The watch -------------------------------------------------------------------------
  const challenge = (): void => { let r = ''; act((d) => { r = brandish(d); }); if (r === 'arrest') setArrest(true); else g.say({ k: `crime.${r}` }, 'bad'); };
  const draw = (): void => {
    if (!engine || stealth || busy) return;
    const on = !drawn;
    setDrawn(on);
    engine.walkOutfit(heroLook(s.hero, findItem(s), { loadout: Object.keys(s.hero.loadouts.civilian).some((k) => k.startsWith('weapon')) ? 'civilian' : 'battle', drawn: on ? undefined : null, onFoot: true, colors: { cloth: s.hero.banner.primaryColor, trim: s.hero.banner.secondaryColor } }));
    if (on && guarded && f?.ownerClanId !== 'player') challenge();
  };
  // Steel left in the open keeps drawing the watch
  useEffect(() => {
    if (!drawn || !guarded || busy || f?.ownerClanId === 'player') return;
    const id = window.setTimeout(challenge, 6000);
    return () => window.clearTimeout(id);
  }, [drawn, guarded, busy, s.guardWarnings]);

  // ---- Prison break ----------------------------------------------------------------------
  useEffect(() => {
    if (!stealth || alarm < 1 || !f) return;
    const id = stealth.heroId;
    setStealth(null);
    g.fight(prisonSetup(s, f), 'prison', { heroId: id });
  }, [alarm, stealth]);
  const slipOut = (): void => {
    if (!stealth || !f) return;
    const id = stealth.heroId;
    act((d) => { freeCaptive(d, id, 30); addCrime(d, f.ownerKingdom, Math.round(RESCUE_CRIME / 3)); gainRenown(d, 3); grantSkillXp(d, 'roguery', 160); }, { k: 'ok.rescued', p: { name: heroById(s, id)?.name ?? '' } });
    go(f.type === 'castle' ? 'courtyard' : 'market');
  };

  // ---- Interaction -----------------------------------------------------------------------
  const reach = (): void => {
    if (busy || !f) return;
    if (stealth) {
      if (person?.role === 'prisoner' && person.heroId === stealth.heroId && !stealth.led) { setStealthLed(); return; }
      if (door) { if (stealth.led) slipOut(); else { setStealth(null); g.say({ k: 'walk.break.off' }); } }
      return;
    }
    if (person) {
      if (person.role === 'notable' || person.role === 'companion' || person.role === 'court') { g.talk(person.heroId!, { settlementId: f.id }); return; }
      const tone = person.role === 'folk' ? 6 : 2;
      const line: Msg = { k: `walk.say.${person.role}${(person.seed % tone) + 1}`, p: { place: f.name, n: person.role === 'boss' ? gangSize(f) : alleyIncome(s, f) } };
      setChat({ p: person, line });
      return;
    }
    if (door === 'leave') leave();
    else if (door) go(door as District);
  };
  const setStealthLed = (): void => { if (stealth) { stealth.led = true; engine?.walkHide(stealth.heroId); g.say({ k: 'walk.break.led' }, 'good'); setNear(null); } };
  const shut = (): boolean => { if (chat) { setChat(null); return true; } return arrest || game; };
  const act2 = useRef({ reach, draw, shut });
  act2.current = { reach, draw, shut };
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.repeat || e.ctrlKey || e.metaKey) return;
      if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') { if ((e.target as HTMLElement).tagName !== 'BUTTON' || e.code !== 'Enter') act2.current.reach(); }
      if (e.code === 'KeyH') act2.current.draw();
    };
    // Escape closes the open window before it leaves the street
    const esc = (e: KeyboardEvent): void => { if (e.code === 'Escape' && act2.current.shut()) e.stopImmediatePropagation(); };
    window.addEventListener('keydown', key);
    window.addEventListener('keydown', esc, true);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keydown', esc, true); };
  }, []);
  // Words out loud, in the speaker's own voice
  const text = chat ? msg(chat.line) : '';
  useEffect(() => {
    if (!chat) return;
    const h = heroById(s, chat.p.heroId);
    const v = h ? faceFromSeed(h.seed, h.culture, h.gender, h.age) : faceFromSeed(chat.p.seed, chat.p.culture, chat.p.gender, chat.p.age);
    voice.speak({ text, archetype: v.voiceArchetype, seed: chat.p.seed, slider: v.voicePitch, mood: 'neutral' });
    return () => voice.stop();
  }, [chat, text]);

  if (!f) return null;
  const areas = districtsOf(f);
  const place = (d: District | 'leave'): string => t(d === 'alley' && f.type === 'port' ? 'walk.d.waterfront' : `walk.d.${d}`);
  const label = (p: Person): string => `${nameOf(s, p)} (${t(p.heroId && p.role !== 'prisoner' ? `person.${p.role === 'notable' ? f.notables.find((n) => n.id === p.heroId)?.role ?? 'notable' : heroById(s, p.heroId)?.role}` : `walk.r.${p.role}`)})`;
  const prompt = stealth
    ? person?.heroId === stealth.heroId && person && !stealth.led ? t('walk.break.open', { name: nameOf(s, person) }) : door ? t(stealth.led ? 'walk.break.out' : 'walk.break.abort') : null
    : person ? t('walk.talk', { who: label(person) }) : door ? t(door === 'leave' ? 'walk.leave' : 'walk.enter', { place: place(door as District) }) : null;
  const touch = g.settings.forceMobileHud || window.matchMedia?.('(pointer: coarse)').matches;

  return (
    <section className="pointer-events-none fixed inset-0 z-30" data-screen="walk" data-district={district}>
      <div className="absolute inset-0 overflow-hidden">
        {shown.map((k) => {
          const p = people.find((x) => x.key === k);
          const gate = k.startsWith('@') ? (k.slice(1) as District | 'leave') : null;
          if (!p && !gate) return null;
          if (p?.role === 'folk' && near !== k) return null;
          return (
            <div key={k} ref={(el) => { if (el) spots.current.set(k, el); else spots.current.delete(k); }} data-tag={k} className="absolute left-0 top-0 flex items-center gap-1 whitespace-nowrap rounded-full border border-line bg-ink/85 px-1.5 py-1 text-[11px] text-main" style={{ opacity: 0 }}>
              <span className="text-gold">{gate ? PLACE_ICON[gate] : ROLE_ICON[p!.role] ?? <MessageCircle size={13} />}</span>
              {gate ? <span>{place(gate)}</span> : near === k && <span>{nameOf(s, p!)}</span>}
            </div>
          );
        })}
      </div>

      <header className="pointer-events-auto absolute inset-x-2 top-2 flex items-start gap-2 short:inset-x-1 short:top-1">
        <div className="bronze-frame flex min-w-0 shrink-0 items-center gap-2 rounded px-2.5 py-1.5 short:py-1"><b className="font-serif-display trunc max-w-40 text-sm text-main short:max-w-24 short:text-xs">{f.name}</b><span className="text-[11px] text-soft short:hidden">{place(district)}</span></div>
        <nav className="bronze-frame solmar-scroll flex min-w-0 flex-1 gap-1 overflow-x-auto rounded p-1" aria-label={t('walk.areas')} data-travel>
          {areas.map((d) => <button key={d} data-area={d} disabled={!!stealth} aria-pressed={d === district} title={place(d)} onClick={() => go(d)} className={`tab-btn flex h-8 shrink-0 items-center gap-1.5 rounded px-2 text-xs disabled:opacity-40 ${d === district ? 'plate-on' : ''}`}>{PLACE_ICON[d]}<span className={d === district ? '' : 'max-lg:hidden'}>{place(d)}</span></button>)}
        </nav>
        <div className="bronze-frame flex shrink-0 items-center gap-1.5 rounded p-1"><Gold n={s.hero.gold} className="px-1 text-xs short:hidden" /><button data-draw aria-label={t('walk.weapon')} aria-pressed={drawn} title={`${t('walk.weapon')} (H)`} onClick={draw} className={`btn-solmar flex h-8 w-8 items-center justify-center rounded ${drawn ? 'plate-on text-gold' : ''}`}><Sword size={15} /></button><HelpButton topic="walk" /><button data-walk-exit aria-label={t('walk.out')} title={`${t('walk.out')} (Esc)`} onClick={leave} className="btn-solmar flex h-8 w-8 items-center justify-center rounded"><DoorOpen size={16} /></button></div>
      </header>

      {stealth && (
        <div className="bronze-frame absolute left-1/2 top-16 w-72 -translate-x-1/2 rounded p-2 text-center short:top-12" data-alarm={alarm}>
          <div className="mb-1 text-xs text-main">{t(stealth.led ? 'walk.break.goalOut' : 'walk.break.goal', { name: heroById(s, stealth.heroId)?.name ?? '' })}</div>
          <div className="h-2 overflow-hidden rounded-sm border border-black bg-ink" role="meter" aria-label={t('walk.break.alarm')} aria-valuenow={Math.round(alarm * 100)}><div className="h-full" style={{ width: `${alarm * 100}%`, background: alarm > 0.55 ? '#B84A44' : '#E8C56E' }} /></div>
        </div>
      )}

      {prompt && !busy && (
        <button data-interact onClick={reach} className={`bronze-frame pointer-events-auto absolute left-1/2 flex min-h-11 max-w-[70vw] -translate-x-1/2 items-center gap-2 rounded px-4 text-[13px] text-main ${touch ? 'bottom-16 short:bottom-6' : 'bottom-10'}`}>
          <kbd className="rounded border border-gold px-1.5 text-xs">{touch ? t('walk.tap') : 'E'}</kbd><span className="trunc">{prompt}</span>
        </button>
      )}
      {touch && !busy && engine && <Stick engine={engine} left={!g.settings.leftHanded} />}
      {!touch && <p className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[11px] text-soft shade">{t('walk.keys')}</p>}

      {chat && <div className="pointer-events-auto"><Chat p={chat.p} line={text} name={label(chat.p)} f={f} close={() => setChat(null)} play={() => { setChat(null); setGame(true); }} rescue={(id) => { setChat(null); last.pose = null; setStealth({ heroId: id, led: false }); }} say={(line) => setChat({ p: chat.p, line })} /></div>}
      {arrest && <div className="pointer-events-auto"><ArrestModal f={f} onEnd={() => setArrest(false)} /></div>}
      {game && <div className="pointer-events-auto"><BoardGame culture={f.originalCulture} onEnd={(won) => { setGame(false); act((d) => { d.hero.gold += won ? 25 : won === null ? 0 : -25; }, { k: won ? 'tavern.won' : won === null ? 'tavern.drawn' : 'tavern.lost', p: { n: 25 } }); }} /></div>}
    </section>
  );
};

/** Thumb stick; the rest of the screen turns the view. */
const Stick: React.FC<{ engine: NonNullable<ReturnType<typeof useGame>['engine']>; left: boolean }> = ({ engine, left }) => {
  const { input } = engine;
  // Moved by hand: redrawing the interface for every touch report costs frames
  const knob = useRef<HTMLElement>(null);
  const setKnob = (k: { x: number; y: number }): void => { if (knob.current) knob.current.style.transform = `translate(${k.x}px, ${k.y}px)`; };
  const from = useRef<{ x: number; y: number } | null>(null);
  const drop = (): void => { from.current = null; setKnob({ x: 0, y: 0 }); input.touchMoveX = 0; input.touchMoveZ = 0; input.touchSprint = false; };
  useEffect(() => drop, []);
  const move = (e: React.PointerEvent): void => {
    if (!from.current) return;
    const dx = e.clientX - from.current.x;
    const dy = e.clientY - from.current.y;
    const d = Math.hypot(dx, dy);
    const k = Math.min(1, 42 / Math.max(1, d));
    setKnob({ x: dx * k, y: dy * k });
    input.touchMoveX = (dx * k) / 42;
    input.touchMoveZ = (-dy * k) / 42;
    input.touchSprint = d > 46;
  };
  return (
    <div data-joystick className="pointer-events-auto absolute bottom-6 flex h-28 w-28 items-center justify-center rounded-full border-2 border-gold/60 bg-ink/55" style={{ [left ? 'left' : 'right']: 24, touchAction: 'none' }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); from.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; move(e); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
      <i className="h-12 w-12 rounded-full border-2 border-gold bg-on/80" ref={knob} />
    </div>
  );
};

/** A few words with somebody, and whatever they can do for the hero. */
const Chat: React.FC<{ p: Person; line: string; name: string; f: SettlementDef; close: () => void; play: () => void; rescue: (heroId: string) => void; say: (line: Msg) => void }> = ({ p, line, name, f, close, play, rescue, say }) => {
  const g = useGame();
  const { s, act } = g;
  const h = heroById(s, p.heroId);
  const offer = mercOffer(s, f);
  const crime = s.crime[f.ownerKingdom] ?? 0;
  const ransom = s.captives.reduce((v, x) => v + ransomValue(s, x.troopId) * x.count, 0) + s.heroes.filter((x) => x.captiveOf === 'player').length * 1200;
  const panel = (id: 'market' | 'tavern' | 'keep' | 'arena' | 'forge' | 'quarter' | 'port' | 'notables', key: string): React.ReactNode => <Btn key={id} primary data-act={id} onClick={() => { close(); g.open(id); }}>{t(key)}</Btn>;
  const news = <Btn key="news" data-act="news" onClick={() => { const d = structuredClone(s); say(rumor(d)); }}><MessageCircle size={13} />{t('dlg.c.rumor')}</Btn>;
  const own = holdsKeys(s, f);
  const acts: React.ReactNode[] = [];
  switch (p.role) {
    case 'guard': acts.push(news); if (crime > 0) acts.push(<Btn key="fine" data-act="fine" onClick={() => { if (act((d) => payFine(d, f.ownerKingdom))) close(); }}><Coin size={12} />{t('gate.fine', { n: fineFor(s, f.ownerKingdom) })}</Btn>); break;
    case 'trader': case 'groom': acts.push(panel('market', 'walk.a.trade'), news); break;
    case 'keeper': acts.push(<Btn key="round" primary data-act="round" onClick={() => act(buyRound)}><Beer size={13} />{t('walk.a.round', { n: ROUND_COST })}</Btn>, panel('tavern', 'walk.a.guests'), news); break;
    case 'captain': if (offer) [1, offer.count].forEach((n) => acts.push(<Btn key={n} primary={n > 1} data-act={`merc${n > 1 ? 'All' : 'One'}`} disabled={s.hero.gold < n * offer.each} onClick={() => { if (act((d) => hireMercs(d, f.id, n)) && n > 1) close(); }}>{t('walk.a.hire', { n })}<Coin size={12} />{num(n * offer.each)}</Btn>)); break;
    case 'broker': acts.push(<Btn key="ransom" primary data-act="ransom" disabled={!ransom} onClick={() => act((d) => ({ k: 'tavern.ransomed', p: { n: ransomAll(d) } }))}><Coin size={12} />{t('tavern.ransom', { n: ransom })}</Btn>); break;
    case 'gambler': acts.push(<Btn key="play" primary data-act="play" disabled={s.hero.gold < 25} onClick={play}>{t('tavern.play', { n: 25 })}</Btn>); break;
    case 'steward': acts.push(panel('keep', 'walk.a.state'), news); break;
    case 'jailer': acts.push(news); break;
    case 'prisoner': if (h) {
      acts.push(<Btn key="comfort" data-act="comfort" onClick={() => act((d) => visitPrisoner(d, h.id, 'comfort'))}>{t('walk.a.comfort')}</Btn>, <Btn key="taunt" data-act="taunt" onClick={() => act((d) => visitPrisoner(d, h.id, 'taunt'))}>{t('walk.a.taunt')}</Btn>);
      if (own) { acts.push(<Btn key="free" primary data-act="free" onClick={() => { act((d) => letGo(d, h.id)); close(); }}>{t('walk.a.free')}</Btn>); if (s.service.kind === 'ruler' && h.kingdom !== 'player_kingdom') acts.push(<Btn key="turn" data-act="turn" onClick={() => { if (act((d) => turnPrisoner(d, h.id))) close(); }}>{t('walk.a.turn')}</Btn>); }
      else acts.push(<Btn key="break" primary data-act="break" onClick={() => rescue(h.id)}><Eye size={13} />{t('walk.a.break')}</Btn>);
    } break;
    case 'master': acts.push(panel('arena', 'walk.a.lists')); break;
    case 'fighter': acts.push(<Btn key="spar" primary data-act="spar" onClick={() => { close(); g.fight(arenaSetup(s, 0, f.id), 'practice'); }}><Swords size={13} />{t('arena.practiceGo')}</Btn>); break;
    case 'smith': acts.push(panel('forge', 'walk.a.forge')); break;
    case 'artisan': acts.push(panel('quarter', 'walk.a.shops')); break;
    case 'shipwright': acts.push(panel('port', 'walk.a.yard')); break;
    case 'boss': case 'thug': acts.push(<Btn key="fight" primary data-act="alley" onClick={() => { close(); g.fight(alleySetup(s, f), 'alley'); }}><Swords size={13} />{t('walk.a.alley', { n: gangSize(f) })}</Btn>); break;
    case 'smuggler': acts.push(<Btn key="smuggle" primary data-act="smuggle" onClick={() => act(smuggle)}>{t('crime.smuggle')}</Btn>, news); break;
    default: acts.push(news);
  }
  return (
    <Modal title={name} name="walk-chat" onClose={close} foot={<><Btn data-bye onClick={close}>{t('dlg.c.bye')}</Btn>{acts}</>}>
      <div className="flex gap-3">
        {h && <NpcPortrait h={h} w={72} />}
        <div className="min-w-0 flex-1">
          <p className="text-[14px] leading-relaxed text-main">“{line}”</p>
          {h && <RelationBar v={h.relation} className="mt-2" />}
          {p.role === 'captain' && (offer ? <p className="mt-2 flex items-center gap-2 text-xs text-soft"><TroopBadge def={TROOPS[offer.troopId]} size={26} />{t('walk.merc', { n: offer.count, who: t(`troop.${offer.troopId}`), c: offer.each, w: TROOPS[offer.troopId].wage })}</p> : <p className="mt-2 text-xs text-soft">{t('walk.mercNone')}</p>)}
          {p.role === 'jailer' && <p className="mt-2 text-xs text-soft">{t(cellmates(s, f).length ? 'walk.cells' : 'walk.cellsNone', { n: cellmates(s, f).length })}</p>}
          {p.role === 'prisoner' && !own && <p className="mt-2 text-xs leading-snug text-soft">{t('walk.break.how', { n: RESCUE_CRIME })}</p>}
        </div>
      </div>
    </Modal>
  );
};
