import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BattleCurtain } from './components/BattleCurtain';
import { music, type MusicState } from './audio/musicEngine';
import { voice } from './audio/voiceEngine';
import { GameContext, RESCUE_CRIME, type FightKind, type Game, type HelpTopic, type Panel } from './components/game';
import { Btn, HeroPortrait, Modal } from './components/kit';
import { BattleHUD, pickCommand, type CommandMenu } from './components/screens/BattleHUD';
import { BattleFeed, useBattle } from './components/battleFeed';
import { OUTLAW } from './components/ui/BadgeLayer';
import { EncounterDialog, MeetingDialog, SiegeCamp } from './components/screens/WarScreens';
import { CampaignHUD, Markers, TutorialTracker } from './components/screens/CampaignHUD';
import { GuidePages, HelpDrawer } from './components/screens/HelpDrawer';
import { MainMenu, type QuickPick } from './components/screens/MainMenu';
import { SettingsModal } from './components/screens/SettingsModal';
import { addCrime, arenaOdds, arenaSetup, enter, freeCaptive, leave, loseDuel, submitArrest, takeAlley, winTournament } from './core/actions';
import { audio } from './core/audio';
import { applyBattle, grantDeeds, heroFighter, partySetup } from './core/battleOutcome';
import { CLOCK_PER_SECOND, MARCH_PER_SECOND, absDay, absHour, mapHour } from './core/clock';
import { advanceDay } from './core/daily';
import { choose, openDialogue } from './core/dialogue';
import { findItem } from './core/economy';
import { activeCompanions, changeRelation, feat, gainRenown, grantHeroXp, heroById, kingdomOf, refresh, townById } from './core/gameState';
import { encounterWith, mapStep } from './core/mapAi';
import { heroMarch } from './core/travel';
import { heroPerk, partyPerk } from './core/perks';
import { shipState, shipStats } from './core/ship';
import { siegeHour } from './core/war';
import { AUTO_SLOT, loadCampaignSlot, loadSettings, saveCampaignSlot, saveSettings } from './core/saveManager';
import { createInitialHero, createNewCampaign, quickBattleHero } from './core/setup';
import { restartTutorial, tutorialEvent } from './core/tutorial';
import { RULE_PRESETS } from './core/rules';
import { CULTURES } from './data/cultures';
import { TROOPS } from './data/troops';
import type { ActiveBattleSetup, BattleSnapshot, CampaignState, DialogueState, GameSettings, KingdomId, Msg, PartyTroopStack, ProjectedMarker, TimeMood } from './data/types';
import type { SolmarEngine } from './game/SolmarEngine';
import { profilePower } from './game/combatMath';
import { msg, num, t, useLanguage } from './i18n/translations';
import { appearanceOf, defaultFace } from './three/faceDna';

// Screens arrive when first opened, so the menu and the map start fast
const town = (): Promise<typeof import('./components/screens/TownScreens')> => import('./components/screens/TownScreens');
const CharacterCreator = lazy(() => import('./components/CharacterCreator').then((m) => ({ default: m.CharacterCreator })));
const DialogueScreen = lazy(() => import('./components/screens/DialogueScreen').then((m) => ({ default: m.DialogueScreen })));
const ReportScreen = lazy(() => import('./components/screens/ReportScreen').then((m) => ({ default: m.ReportScreen })));
const TownMenu = lazy(() => town().then((m) => ({ default: m.TownMenu })));
const plain = (load: () => Promise<object>, name: string): React.LazyExoticComponent<React.FC> => lazy(() => load().then((m) => ({ default: (m as Record<string, React.FC>)[name] })));
const PANELS: Partial<Record<Panel, React.LazyExoticComponent<React.FC>>> = {
  market: plain(() => import('./components/screens/InventoryScreen'), 'InventoryScreen'), inventory: plain(() => import('./components/screens/InventoryScreen'), 'InventoryScreen'),
  notables: plain(town, 'Notables'), tavern: plain(town, 'Tavern'), arena: plain(town, 'Arena'), keep: plain(town, 'Keep'), port: plain(town, 'Port'), quarter: plain(town, 'Quarter'),
  walk: plain(() => import('./components/screens/WalkScreen'), 'WalkScreen'), forge: plain(() => import('./components/screens/ForgeScreen'), 'ForgeScreen'), character: plain(() => import('./components/screens/CharacterScreen'), 'CharacterScreen'),
  party: plain(() => import('./components/screens/PartyScreen'), 'PartyScreen'), quests: plain(() => import('./components/screens/PartyScreen'), 'QuestScreen'),
  clan: plain(() => import('./components/screens/ClanScreen'), 'ClanScreen'), dynasty: plain(() => import('./components/screens/ClanScreen'), 'DynastyScreen'),
  kingdom: plain(() => import('./components/screens/KingdomScreen'), 'KingdomScreen'), encyclopedia: plain(() => import('./components/screens/EncyclopediaScreen'), 'EncyclopediaScreen'),
};
const IN_TOWN: Panel[] = ['market', 'notables', 'tavern', 'arena', 'forge', 'keep', 'port', 'quarter', 'walk'];
/** Panels that raise a 3D scene of their own. */
const OWN_SCENE: Panel[] = ['inventory', 'market', 'character', 'forge', 'walk'];
const KEYS: Record<string, Panel> = { KeyP: 'party', KeyI: 'inventory', KeyC: 'character', KeyL: 'clan', KeyF: 'dynasty', KeyK: 'kingdom', KeyQ: 'quests', KeyN: 'encyclopedia' };
/** Failures that still happened: a guard took offence, the goods were seized. */
const CONSEQUENCES = ['err.bribeFailed', 'err.sneakFailed', 'err.smuggleCaught', 'err.defectRefused'];
const FULL_SAVE_EVERY = 45000;

type View = 'menu' | 'create' | 'game';
interface Fight { setup: ActiveBattleSetup; kind: FightKind; heroId?: string; bet: number; odds: number; round: number; pot: number }
interface Verdict { title: string; body: string; win: boolean; next?: () => void; then: () => void }

/** A quiet world behind the main menu, so shared parts always have a campaign to read. */
const idleCampaign = (): CampaignState => createNewCampaign(createInitialHero('Solmar', 'aurelia', [], appearanceOf(defaultFace('male')), { pattern: 'sunburst', primaryColor: '#7A2D3A', secondaryColor: '#D9CDB0', emblem: 'sun', emblemColor: '#EBC266', motto: '' }), { ...RULE_PRESETS.warrior });
const moodAt = (h: number): TimeMood => (h < 5 || h >= 21 ? 'night' : h < 7.5 ? 'dawn' : h < 16 ? 'daylight' : h < 18.5 ? 'golden' : 'sunset');

class SceneBoundary extends React.Component<{ children: React.ReactNode; onReset: () => void }, { broken: string | null }> {
  public state = { broken: null as string | null };
  public static getDerivedStateFromError(e: Error): { broken: string } { return { broken: e.message }; }
  public componentDidCatch(e: Error): void { console.error(e); }
  public render(): React.ReactNode {
    if (!this.state.broken) return this.props.children;
    return <Fault title={t('fault.screen')} body={this.state.broken} action={t('fault.back')} on={() => { this.setState({ broken: null }); this.props.onReset(); }} />;
  }
}
const Fault: React.FC<{ title: string; body: string; action: string; on: () => void }> = ({ title, body, action, on }) => (
  <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4" role="alert"><div className="bronze-frame-solid max-w-md rounded p-5 text-center"><h2 className="font-serif-display mb-2 text-lg font-bold text-main">{title}</h2><p className="mb-4 break-words text-sm text-soft">{body}</p><Btn primary onClick={on}>{action}</Btn></div></div>
);

/** The only part of the app that redraws as a battle goes on. */
const LiveBattle: React.FC<{ feed: BattleFeed } & Omit<React.ComponentProps<typeof BattleHUD>, 'b'>> = ({ feed, ...rest }) => {
  const b = useBattle(feed);
  return b && <BattleHUD b={b} {...rest} />;
};

export default function App(): React.ReactElement {
  const mount = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<SolmarEngine | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const [lang] = useLanguage();
  const [settings, setSettingsState] = useState<GameSettings>(loadSettings);
  const settingsRef = useRef(settings);
  const stateRef = useRef<CampaignState>(null as unknown as CampaignState);
  if (!stateRef.current) stateRef.current = idleCampaign();
  const [, bump] = useState(0);
  const [view, setView] = useState<View>('menu');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [borrowed, setBorrowed] = useState(false);
  const [arg, setArg] = useState<string | null>(null);
  const trail = useRef<[Panel, string | null][]>([]);
  const [talkState, setTalk] = useState<DialogueState | null>(null);
  const [fight, setFight] = useState<Fight | null>(null);
  /** The few turns of a battle the rest of the app cares about; everything else goes straight to the battle screen. */
  const [snap, setSnap] = useState<{ outcome: BattleSnapshot['outcome']; phase: BattleSnapshot['phase']; losing: boolean } | null>(null);
  const feed = useRef(new BattleFeed()).current;
  const [menu, setMenu] = useState<CommandMenu>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [system, setSystem] = useState(false);
  const [topic, setTopic] = useState<HelpTopic | null>(null);
  const [guide, setGuide] = useState<string | null>(null);
  const [notes, setNotes] = useState<{ id: number; m: Msg; tone: 'good' | 'bad' | 'info' }[]>([]);
  const [touched, setTouched] = useState(() => window.matchMedia?.('(pointer: coarse)').matches ?? false);
  const [badge, setBadge] = useState<MusicState | null>(null);
  const noteId = useRef(0);
  const fightRef = useRef<Fight | null>(null);
  const markerFeed = useRef<((m: ProjectedMarker[]) => void) | null>(null);
  const s = stateRef.current;
  const live = view === 'game';
  const draw = useCallback(() => bump((v) => v + 1), []);

  // ---- State changes ---------------------------------------------------------------------
  const say = useCallback((m: Msg, tone?: 'good' | 'bad' | 'info') => {
    const id = ++noteId.current;
    setNotes((l) => [...l.slice(-2), { id, m, tone: tone ?? (m.k.startsWith('err.') ? 'bad' : m.k.startsWith('ok.') ? 'good' : 'info') }]);
    window.setTimeout(() => setNotes((l) => l.filter((x) => x.id !== id)), 4200);
  }, []);
  const save = useCallback(() => { if (!fightRef.current || fightRef.current.kind !== 'quick') saveCampaignSlot(AUTO_SLOT, stateRef.current); }, []);
  const act = useCallback((fn: (d: CampaignState) => Msg | null | undefined | void, done?: Msg): boolean => {
    const d = structuredClone(stateRef.current);
    const r = fn(d) as Msg | null | undefined;
    const failed = !!r && r.k.startsWith('err.');
    if (failed && !CONSEQUENCES.includes(r!.k)) { say(r!, 'bad'); return false; }
    refresh(d);
    stateRef.current = d;
    draw();
    if (r) say(r);
    else if (done) say(done, 'good');
    return !failed;
  }, [draw, say]);
  const tut = useCallback((e: Parameters<Game['tut']>[0], n = 1) => {
    if (!stateRef.current.tutorial.active) return;
    const d = structuredClone(stateRef.current);
    const step = d.tutorial.step;
    const moved = tutorialEvent(d, e, n);
    refresh(d);
    stateRef.current = d;
    draw();
    if (moved) { say({ k: 'tut.done', p: { n: step + 1 } }, 'good'); audio.playVictoryFanfare(); }
  }, [draw, say]);
  const passDay = useCallback((d: CampaignState) => { d.clock.day++; if (d.clock.day > 21) { d.clock.day = 1; d.clock.season = ((d.clock.season + 1) % 4) as 0 | 1 | 2 | 3; if (d.clock.season === 0) d.clock.year++; } advanceDay(d); }, []);
  const setSettings = useCallback((p: Partial<GameSettings>) => {
    const next = { ...settingsRef.current, ...p };
    settingsRef.current = next;
    setSettingsState(next);
    saveSettings(next);
  }, []);

  // ---- Engine ----------------------------------------------------------------------------
  useEffect(() => {
    let gone = false;
    let made: SolmarEngine | null = null;
    import('./game/SolmarEngine').then((m) => {
      if (gone || !mount.current) return;
      try {
        made = new m.SolmarEngine(mount.current, settingsRef.current);
        setEngine(made);
        if (import.meta.env.DEV) Object.assign(window, { __solmar: { engine: made, get state() { return stateRef.current; }, act } });
      } catch (e) {
        console.error(e);
        setFault((e as Error).message);
      }
    }).catch((e: Error) => setFault(e.message));
    return () => { gone = true; made?.dispose(); };
  }, [act]);
  useEffect(() => { engine?.updateSettings(settings); }, [engine, settings]);
  useEffect(() => { audio.setVolumes({ master: settings.masterVolume, sfx: settings.sfxVolume, music: settings.musicVolume, ambience: settings.ambienceVolume, voice: settings.voiceVolume, muted: settings.muted }); voice.enabled = settings.npcVoice; }, [settings]);
  useEffect(() => {
    const wake = (e: PointerEvent): void => { audio.unlock(); setTouched(e.pointerType === 'touch'); };
    const click = (e: MouseEvent): void => { if ((e.target as HTMLElement).closest('button')) audio.playClick(); };
    window.addEventListener('pointerdown', wake);
    window.addEventListener('click', click);
    return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('click', click); };
  }, []);

  // ---- Navigation ------------------------------------------------------------------------
  const open = useCallback((p: Panel | null, a?: string) => {
    voice.stop();
    setTalk(null);
    if (p === null) { trail.current = []; setPanel(null); setArg(null); if (stateRef.current.currentSettlementId) act(leave); return; }
    if (p === 'town' && a) { trail.current = []; setPanel('town'); setArg(a); return; }
    const here = stateRef.current.currentSettlementId;
    if (IN_TOWN.includes(p) && !here) return;
    if (stateRef.current.clock.speed) act((d) => { d.clock.speed = 0; });
    setPanel((cur) => { if (cur && cur !== p) trail.current = [...trail.current.slice(-6), [cur, null]]; return p; });
    setArg(a ?? null);
    if (p === 'clan') tut('clanScreen');
    if (p === 'tavern') tut('tavern');
    if (p === 'market') tut('openMarket');
  }, [act, tut]);
  const back = useCallback(() => {
    const last = trail.current.pop();
    const here = stateRef.current.currentSettlementId;
    if (last) { setPanel(last[0]); setArg(last[0] === 'town' ? here : last[1]); return; }
    if (here) { setPanel('town'); setArg(here); return; }
    setPanel(null);
    setArg(null);
  }, []);
  const talk = useCallback<Game['talk']>((heroId, ctx) => {
    const d = structuredClone(stateRef.current);
    const dlg = openDialogue(d, heroId, ctx);
    if (!dlg) return;
    d.clock.speed = 0;
    stateRef.current = d;
    setTalk(dlg);
  }, []);
  const enterPlace = useCallback((id: string) => {
    trail.current = [];
    const c = stateRef.current;
    const f = townById(c, id);
    // Somebody else's siege lies between the hero and the gate
    if (f?.siege && f.siege.by !== 'player' && c.currentSettlementId !== id) { act((d) => { d.meeting = { kind: 'siege', id }; d.clock.speed = 0; }); return; }
    setPanel('town');
    setArg(id);
  }, [act]);

  // ---- Fights ----------------------------------------------------------------------------
  const [curtain, setCurtain] = useState<'up' | 'leaving' | null>(null);
  const curtainTimer = useRef(0);
  const launch = useCallback((f: Fight, hero = stateRef.current.hero) => {
    const c = stateRef.current;
    if (!engine) return;
    voice.stop();
    setTalk(null);
    setSnap(null);
    feed.push(null);
    setMenu(null);
    fightRef.current = f;
    setFight(f);
    const k = kingdomOf(c, f.setup.enemyKingdom as never);
    const naval = f.setup.type === 'naval';
    const own = f.kind === 'encounter' || f.kind === 'siege';
    // Paint the curtain first: building the field holds the main thread
    const curtain = f.kind !== 'practice' && f.kind !== 'yard' && f.kind !== 'tournament';
    setCurtain(curtain ? 'up' : null);
    window.clearTimeout(curtainTimer.current);
    const build = (): void => { if (fightRef.current !== f) return; engine.startBattleScene({
      setup: f.setup, hero: f.kind === 'practice' || f.kind === 'yard' || f.kind === 'tournament' ? { ...hero, hp: hero.maxHp } : hero, rules: c.rules, find: findItem(c), perk: own ? partyPerk(c, naval) : heroPerk(hero),
      ship: naval && own ? { ...shipStats(c), hp: shipState(c).hp } : undefined, sea: naval ? 1 + feat(hero, 'sea_combat') : 1, deploy: settingsRef.current.orderOfBattle && f.kind !== 'practice' && f.kind !== 'yard',
      captains: own && f.setup.stage !== 'keep' ? activeCompanions(c).map((x) => ({ id: x.id, name: x.name, culture: x.culture, skill: x.skills })) : undefined,
      morale: f.kind === 'quick' ? 65 : c.morale, prep: f.kind === 'siege' && f.setup.isSiegeAttacker !== false ? c.siegePrep : null,
      enemyColor: k?.banner.primaryColor, mood: settingsRef.current.autoTimeCycle ? (f.kind === 'quick' ? 'golden' : moodAt(c.clock.hour)) : settingsRef.current.timeMood, fog: c.weather === 'clear' ? 1 : c.weather === 'storm' ? 2.2 : 1.6,
    });
      if (curtain) { curtainTimer.current = window.setTimeout(() => { setCurtain('leaving'); curtainTimer.current = window.setTimeout(() => setCurtain(null), 550); }, 1400); }
    };
    if (curtain) curtainTimer.current = window.setTimeout(build, 60); else build();
  }, [engine]);
  const startFight = useCallback<Game['fight']>((setup, kind, extra) => {
    if (fightRef.current || !engine) return;
    const c = stateRef.current;
    if (setup.type === 'naval' && !settingsRef.current.warSailsNaval) { say({ k: 'err.noSails' }, 'bad'); return; }
    if (c.hero.hp < 20 && kind !== 'yard' && kind !== 'practice' && kind !== 'encounter') { say({ k: 'err.tooHurt' }, 'bad'); return; }
    const bet = Math.min(extra?.bet ?? 0, c.hero.gold);
    if (kind === 'tournament') act((d) => { d.hero.gold -= bet; d.tournaments[d.currentSettlementId!] = absDay(d.clock); });
    launch({ setup, kind, heroId: extra?.heroId, bet, odds: kind === 'tournament' ? arenaOdds(profilePower(heroFighter(c)), setup.arenaRound ?? 1) : 1, round: kind === 'tournament' ? setup.arenaRound ?? 1 : 0, pot: bet });
  }, [act, engine, launch, say]);
  const closeFight = useCallback(() => { fightRef.current = null; setFight(null); setSnap(null); feed.push(null); setVerdict(null); setMenu(null); }, [feed]);
  const settle = useCallback((outcome: BattleSnapshot['outcome']) => {
    const f = fightRef.current;
    if (!f || !engine) return;
    const r = engine.fightResult();
    const win = outcome === 'victory';
    setMenu(null);
    if (f.kind === 'encounter' || f.kind === 'siege') {
      act((d) => { applyBattle(d, f.setup, r); });
      if (win && stateRef.current.battleReport?.enemyName.startsWith('@bandit.')) tut('winBandits');
      else if (win && f.setup.enemyKingdom === 'bandit') tut('winBandits');
      // Walls won still leave the keep; only a fallen fief opens its gate. A defender stays where he stood.
      const fell = win && f.setup.type === 'siege' && f.setup.isSiegeAttacker !== false && !stateRef.current.siegePrep;
      if (fell) act((d) => { enter(d, f.setup.settlementId!); });
      closeFight();
      const at = stateRef.current.currentSettlementId;
      setPanel(at ? 'town' : null);
      setArg(at);
      save();
      return;
    }
    if (f.kind === 'quick') { setVerdict({ win, title: t(win ? 'report.victory' : 'report.defeat'), body: t('verdict.quick', { n: r.playerKills }), next: () => launch(f, quickHero.current ?? undefined), then: () => { closeFight(); setView('menu'); } }); return; }
    if (f.kind === 'yard') {
      act((d) => { grantDeeds(d, r); });
      if (win) tut('sparWon');
      setVerdict({ win, title: t(win ? 'verdict.yardWin' : 'verdict.yardLose'), body: t(win ? 'verdict.yardWin.d' : 'verdict.yardLose.d'), next: win ? undefined : () => launch(f), then: closeFight });
      return;
    }
    if (f.kind === 'practice') {
      act((d) => { grantDeeds(d, r); if (win) { d.hero.gold += 5; grantHeroXp(d, 20); } });
      setVerdict({ win, title: t(win ? 'verdict.boutWin' : 'verdict.boutLose'), body: t(win ? 'verdict.practice' : 'verdict.practiceLose'), next: () => launch(f), then: closeFight });
      return;
    }
    if (f.kind === 'tournament') {
      act((d) => { grantDeeds(d, r); });
      const pot = Math.round(f.pot * f.odds);
      if (!win) { setVerdict({ win, title: t('verdict.out'), body: t('verdict.out.d', { n: f.bet }), then: closeFight }); save(); return; }
      if (f.round < 4) {
        const setup = arenaSetup(stateRef.current, f.round + 1, stateRef.current.currentSettlementId!);
        const odds = arenaOdds(profilePower(heroFighter(stateRef.current)), f.round + 1);
        setVerdict({ win, title: t('verdict.round', { n: f.round }), body: t('verdict.round.d', { n: pot }), next: () => launch({ ...f, setup, round: f.round + 1, odds, pot }), then: () => { act((d) => { d.hero.gold += pot; gainRenown(d, f.round); }); closeFight(); save(); } });
        return;
      }
      let prize = '';
      act((d) => { prize = winTournament(d, pot); });
      setVerdict({ win, title: t('verdict.champion'), body: t('verdict.champion.d', { item: `@item.${prize}`, n: pot }), then: closeFight });
      save();
      return;
    }
    if (f.kind === 'duel') {
      const h = heroById(stateRef.current, f.heroId);
      act((d) => { grantDeeds(d, r); d.hero.hp = Math.max(10, Math.min(d.hero.maxHp, r.playerDown ? 15 : r.playerHp)); if (win) { gainRenown(d, 5); if (h) changeRelation(d, h.id, h.traits.valor > 0 ? 4 : -4); } else if (h) changeRelation(d, h.id, 1); });
      setVerdict({ win, title: t(win ? 'verdict.duelWin' : 'verdict.duelLose'), body: t(win ? 'verdict.duelWin.d' : 'verdict.duelLose.d', { name: h?.name ?? '' }), then: closeFight });
      save();
      return;
    }
    if (f.kind === 'boss') {
      const p = stateRef.current.mapParties.find((x) => x.id === f.setup.partyId);
      if (win && p) {
        // Their chief beaten before their eyes, the rest throw down their arms
        act((d) => { applyBattle(d, partySetup(d, d.mapParties.find((x) => x.id === p.id)!), { ...r, allyDown: [], allyHostDown: 0, losses: [], enemyDown: p.troops.map((x) => ({ ...x })), stunnedShare: 0.8 }); });
        tut('winBandits');
        closeFight();
        setPanel(null);
        save();
        return;
      }
      act((d) => { grantDeeds(d, r); loseDuel(d); });
      setVerdict({ win: false, title: t('verdict.bossLose'), body: t('verdict.bossLose.d'), then: () => { closeFight(); setPanel(null); } });
      save();
      return;
    }
    if (f.kind === 'alley' || f.kind === 'prison') {
      const id = stateRef.current.currentSettlementId;
      const place = townById(stateRef.current, id);
      const who = heroById(stateRef.current, f.heroId)?.name ?? '';
      act((d) => {
        grantDeeds(d, r);
        d.hero.hp = Math.max(10, Math.min(d.hero.maxHp, r.playerDown ? 15 : r.playerHp));
        if (f.kind === 'alley') { if (win) takeAlley(d, id!); else d.hero.gold -= Math.min(d.hero.gold, 80); return; }
        if (!win) { submitArrest(d); return; }
        freeCaptive(d, f.heroId!, 35);
        addCrime(d, place!.ownerKingdom, RESCUE_CRIME);
        gainRenown(d, 5);
        leave(d);
      });
      setVerdict({ win, title: t(`verdict.${f.kind}${win ? 'Win' : 'Lose'}`), body: t(`verdict.${f.kind}${win ? 'Win' : 'Lose'}.d`, { place: place?.name ?? '', name: who }), then: () => { closeFight(); if (f.kind === 'prison') { trail.current = []; setPanel(null); } } });
      save();
      return;
    }
    // Brawl with the watch
    act((d) => { grantDeeds(d, r); d.hero.hp = Math.max(10, Math.min(d.hero.maxHp, r.playerDown ? 15 : r.playerHp)); if (win) { addCrime(d, f.setup.enemyKingdom as KingdomId, 25); leave(d); } else submitArrest(d); });
    setVerdict({ win, title: t(win ? 'verdict.brawlWin' : 'verdict.brawlLose'), body: t(win ? 'verdict.brawlWin.d' : 'verdict.brawlLose.d'), then: () => { closeFight(); trail.current = []; setPanel(null); } });
    save();
  }, [act, closeFight, engine, launch, save, tut]);
  const settleRef = useRef(settle);
  settleRef.current = settle;

  const quickHero = useRef<CampaignState['hero'] | null>(null);
  const quick = (q: QuickPick): void => {
    const hue = CULTURES[q.mine].palette;
    const hero = quickBattleHero(q.mine, appearanceOf(defaultFace('male')), { pattern: 'halved', primaryColor: hue.clothTint, secondaryColor: hue.secondary, emblem: 'sun', emblemColor: '#EBC266', motto: '' }, t('quick.hero'));
    quickHero.current = hero;
    const host = (c: string, n: number): PartyTroopStack[] => {
      const all = Object.values(TROOPS).filter((x) => x.culture === c && x.tier === q.tier);
      const each = Math.max(1, Math.floor(n / Math.max(1, all.length)));
      return all.map((x, i) => ({ troopId: x.id, count: i === 0 ? Math.max(1, n - each * (all.length - 1)) : each, wounded: 0 })).filter((x) => x.count > 0);
    };
    const idle = idleCampaign();
    stateRef.current = { ...idle, hero };
    const setup: ActiveBattleSetup = q.mode === 'arena' ? arenaSetup(null, q.round) : { type: q.mode, title: { k: 'battle.quick' }, enemyName: `@culture.${q.foe}`, enemyKingdom: 'bandit', playerTroops: host(q.mine, q.size), enemyTroops: host(q.foe, q.size), allyTroops: [], biome: q.mode === 'naval' ? 'sea' : (idle.settlements.find((x) => x.originalCulture === q.mine && x.type === 'town')?.biome ?? 'meadow'), shipType: 'dromon' };
    setView('game');
    launch({ setup, kind: 'quick', bet: 0, odds: 1, round: q.round, pot: 0 }, hero);
  };

  // ---- Engine callbacks ------------------------------------------------------------------
  useEffect(() => {
    if (!engine) return;
    let ended = false;
    engine.setCallbacks({
      onCampaignSettlementClick: (id) => { const f = townById(stateRef.current, id); if (f) act((d) => { d.partyTargetX = f.x + 1.4; d.partyTargetZ = f.z + 1.8; d.waitingUntil = 0; if (!d.clock.speed) d.clock.speed = 1; }); destination.current = { place: id }; },
      onCampaignMoveTarget: (x, z, wet) => {
        destination.current = null;
        if (wet !== stateRef.current.partyOnShip) { say({ k: wet ? 'err.needShip' : 'err.needHarbour' }, 'bad'); return; }
        act((d) => { d.partyTargetX = x; d.partyTargetZ = z; d.waitingUntil = 0; if (!d.clock.speed) d.clock.speed = 1; });
      },
      onCampaignPartyEngage: (id) => { destination.current = { party: id }; act((d) => { d.waitingUntil = 0; if (!d.clock.speed) d.clock.speed = 1; }); },
      onBattleSnapshot: (b) => {
        feed.push(b);
        // The music turns only on a clear lead, or an even fight would restart it every few seconds
        setSnap((was) => {
          const losing = b.allyPower < b.enemyPower * 0.72 ? true : b.allyPower > b.enemyPower * 0.95 ? false : !!was?.losing;
          return was && was.outcome === b.outcome && was.phase === b.phase && was.losing === losing ? was : { outcome: b.outcome, phase: b.phase, losing };
        });
        if (b.outcome === 'ongoing') { ended = false; return; }
        if (ended) return;
        ended = true;
        window.setTimeout(() => settleRef.current(b.outcome), 1700);
      },
      onBattleAction: (e) => { if (fightRef.current?.kind === 'yard') tut(e); },
      onBattleMenu: (m, i) => {
        if (m) { setMenu((cur) => (cur === m ? null : m)); return; }
        setMenu((cur) => {
          if (i !== null) pickCommand(engine, cur, i);
          return null;
        });
      },
      onMarkers: (m) => markerFeed.current?.(m),
    });
  }, [act, engine, feed, say, tut]);

  // ---- The living map --------------------------------------------------------------------
  const destination = useRef<{ place?: string; party?: string; battle?: string } | null>(null);
  const report = live && !fight ? s.battleReport : null;
  // Resting in a town lets the days pass without leaving its screen
  const resting = panel === 'town' && !!s.currentSettlementId && s.waitingUntil > absHour(s.clock);
  const onMap = live && !fight && (!panel || resting) && !talkState && !report && !system && !topic && !s.encounter && !s.meeting && !s.siegePrep && !s.gameOver;
  useEffect(() => {
    if (!onMap || !engine) return undefined;
    engine.input.setMode('map');
    let last = performance.now();
    let saved = last;
    let drawn = 0;
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const c = stateRef.current;
      if (!c.clock.speed || document.hidden) return;
      // The world moves on its own copy at a few steps a second; the engine smooths between them
      const d: CampaignState = { ...c, clock: { ...c.clock }, mapParties: c.mapParties.map((p) => ({ ...p })) };
      const goal = destination.current;
      const prey = goal?.party ? d.mapParties.find((p) => p.id === goal.party) : undefined;
      if (prey) { d.partyTargetX = prey.x; d.partyTargetZ = prey.z; }
      const waiting = d.waitingUntil > absHour(d.clock);
      // Riding covers ground while the calendar barely turns; camp and rest let it run
      const pace = dt * (d.clock.speed === 2 ? 2 : 1);
      const road = pace * MARCH_PER_SECOND;
      const hours = waiting ? road : pace * CLOCK_PER_SECOND;
      d.clock.hour += hours;
      d.mapLead = (d.mapLead ?? 0) + road - hours;
      let next: CampaignState = d;
      const march = heroMarch(next, road);
      const met = mapStep(next, hours, road);
      if (next.clock.hour >= 24) {
        next = structuredClone(next);
        next.clock.hour -= 24;
        passDay(next);
        refresh(next);
        saveCampaignSlot(AUTO_SLOT, next);
        saved = now;
      }
      if (waiting && next.waitingUntil <= absHour(next.clock)) { next.waitingUntil = 0; next.clock.speed = 0; }
      const caught = goal?.party ? next.mapParties.find((p) => p.id === goal.party) : undefined;
      if (next.meeting) { next.clock.speed = 0; next.waitingUntil = 0; destination.current = null; audio.playHorn(); }
      if (met) { next.encounter = met; next.clock.speed = 0; destination.current = null; audio.playHorn(); }
      else if (caught && Math.hypot(caught.x - next.partyX, caught.z - next.partyZ) < 1.6) { next.encounter = encounterWith(next, caught); next.clock.speed = 0; destination.current = null; }
      const fray = goal?.battle ? next.fieldBattles.find((x) => x.id === goal.battle) : undefined;
      if (goal?.battle && !next.encounter && (!fray || Math.hypot(fray.x - next.partyX, fray.z - next.partyZ) < 10)) { if (fray) next.meeting = { kind: 'battle', id: fray.id }; next.clock.speed = 0; destination.current = null; }
      if (!next.encounter && goal?.place && next.partyTargetX === null) {
        const f = townById(next, goal.place);
        destination.current = null;
        if (f && Math.hypot(f.x - next.partyX, f.z - next.partyZ) < 5) { next.clock.speed = 0; enterPlace(f.id); }
        else if (march === 'blocked') { next.clock.speed = 0; say({ k: 'err.noWay' }, 'bad'); }
      } else if (!goal && !waiting && next.partyTargetX === null && c.partyTargetX !== null) next.clock.speed = 0;
      stateRef.current = next;
      engine.syncCampaignState(next);
      if (now - saved > FULL_SAVE_EVERY) { saved = now; saveCampaignSlot(AUTO_SLOT, next); }
      // The engine glides between steps by itself; the panels only need to keep up with a reader
      const news = next.encounter !== c.encounter || next.meeting !== c.meeting || next.clock.speed !== c.clock.speed || next.partyOnShip !== c.partyOnShip || (next.partyTargetX === null) !== (c.partyTargetX === null) || next.waitingUntil !== c.waitingUntil;
      if (news || now - drawn >= 380) { drawn = now; draw(); }
    }, 100);
    return () => { window.clearInterval(id); if (!fightRef.current) engine.input.setMode('none'); };
  }, [onMap, engine, passDay, draw, enterPlace]);

  // Which stage stands behind the interface
  const own = !!talkState || (!!panel && (borrowed || OWN_SCENE.includes(panel)));
  const stage = view === 'menu' ? 'menu' : view === 'create' || fight || own ? 'self' : 'campaign';
  useEffect(() => {
    if (!engine) return;
    if (stage === 'menu') engine.buildMenuScene();
    if (stage === 'campaign') engine.buildCampaignScene(stateRef.current);
  }, [engine, stage]);
  useEffect(() => { if (stage === 'campaign') engine?.syncCampaignState(stateRef.current); });
  useEffect(() => { if (engine) engine.walkPause = system || !!topic || !!guide; }, [engine, system, topic, guide]);
  useEffect(() => { if (engine && fight) engine.setPaused(system || !!topic || !!verdict); }, [engine, fight, system, topic, verdict]);
  useEffect(() => { if (live && panel === 'town' && s.currentSettlementId) tut('enterPlace'); }, [live, panel, s.currentSettlementId, tut]);
  // Leaving the tab never costs a day's march
  useEffect(() => { const f = (): void => { if (live && document.hidden && !fightRef.current) save(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [live, save]);

  // ---- Music -----------------------------------------------------------------------------
  const place = townById(s, s.currentSettlementId);
  const tune: MusicState = view === 'menu' ? 'MAIN_MENU' : view === 'create' ? 'CHARACTER_CREATION'
    : fight ? (snap && snap.outcome !== 'ongoing' ? (snap.outcome === 'victory' ? 'VICTORY_OUTRO' : 'DEFEAT_OUTRO') : fight.setup.type === 'arena' ? 'TOURNAMENT_ARENA' : fight.setup.type === 'siege' && snap?.phase !== 'setup' ? 'SIEGE_ASSAULT' : snap?.phase === 'clash' ? 'BATTLE_PHASE_1_CLASH' : snap?.phase === 'standoff' ? 'BATTLE_PHASE_2_STANDOFF' : snap?.phase === 'dominance' ? 'BATTLE_PHASE_3_DOMINANCE' : 'BATTLE_PHASE_0_SETUP')
      : talkState ? (talkState.mood === 'court' ? 'DIALOGUE_COURT' : talkState.mood === 'hostile' ? 'DIALOGUE_HOSTILE' : 'DIALOGUE_PEACE') : s.encounter?.hostile ? 'BANDIT_AMBUSH' : panel === 'tavern' ? 'TAVERN_SOCIAL' : place ? 'SETTLEMENT_TOWN' : 'OVERWORLD_EXPLORATION';
  const losing = !!snap?.losing;
  const people = place?.originalCulture ?? s.hero.culture;
  useEffect(() => { music.play(tune, people, losing); setBadge(tune); }, [tune, people, losing]);

  // The Android app reads this: Back leaves the game only from the bare title screen
  useEffect(() => { document.documentElement.dataset.back = view === 'menu' && !topic && !guide && !menu && !system ? 'leave' : 'escape'; }, [view, topic, guide, menu, system]);

  // ---- Keys ------------------------------------------------------------------------------
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape') {
        if (topic) setTopic(null);
        else if (guide) setGuide(null);
        else if (menu) setMenu(null);
        else if (system) setSystem(false);
        else if (live && !talkState && !verdict && !report) { if (fight || !panel) setSystem(true); else if (panel === 'town') open(null); else back(); }
        return;
      }
      if (!live || fight || talkState || system || topic || report || s.encounter || s.meeting || s.siegePrep || s.gameOver) return;
      if (e.code === 'F5' && !panel) { e.preventDefault(); save(); say({ k: 'ok.saved' }); return; }
      if (KEYS[e.code] && !(panel === 'walk' && e.code === 'KeyF')) { e.preventDefault(); if (panel === KEYS[e.code]) back(); else open(KEYS[e.code]); return; }
      if (panel) return;
      if (e.code === 'Space') { e.preventDefault(); act((d) => { d.clock.speed = d.clock.speed ? 0 : 1; }); }
      if (e.code === 'Digit1' || e.code === 'Digit2') act((d) => { d.clock.speed = e.code === 'Digit1' ? 1 : 2; });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const onChoose = (id: string): void => {
    if (!talkState) return;
    const d = structuredClone(stateRef.current);
    const step = choose(d, talkState, id);
    const partyId = talkState.partyId;
    const heroId = talkState.heroId;
    refresh(d);
    stateRef.current = d;
    draw();
    if (step.toast) say(step.toast);
    if (step.dialogue) { setTalk({ ...step.dialogue }); return; }
    voice.stop();
    setTalk(null);
    if (step.effect === 'recruit' || step.effect === 'market') { open(step.effect === 'recruit' ? 'notables' : 'market'); return; }
    if (step.effect === 'duel') { startFight({ ...arenaSetup(d, 3, d.currentSettlementId ?? undefined), title: { k: 'battle.duel' }, enemyName: heroById(d, heroId)?.name ?? '' }, 'duel', { heroId }); return; }
    if (step.effect === 'battle') {
      const p = d.mapParties.find((x) => x.id === partyId);
      if (p) startFight(partySetup(d, p), 'encounter');
      return;
    }
    if (step.effect === 'leaveParty') act((x) => { x.encounter = null; x.graceUntil = Math.max(x.graceUntil, mapHour(x) + 2); });
  };
  const load = (slot: number): void => {
    const c = loadCampaignSlot(slot);
    if (!c) { say({ k: 'err.badSave' }, 'bad'); return; }
    refresh(c);
    c.clock.speed = 0;
    stateRef.current = c;
    trail.current = [];
    closeFight();
    setTalk(null);
    setSystem(false);
    setPanel(c.currentSettlementId ? 'town' : null);
    setArg(c.currentSettlementId);
    setView('game');
    draw();
  };
  const toMenu = (): void => {
    if (!fight) save();
    closeFight();
    setTalk(null);
    setPanel(null);
    setSystem(false);
    stateRef.current = idleCampaign();
    setView('menu');
  };
  /** Camp life hour by hour: the world keeps marching, and a relief force may arrive. */
  const siegeHours = (n: number): void => {
    act((d) => {
      for (let i = 0; i < n && d.siegePrep && !d.encounter && !d.meeting; i++) {
        d.clock.hour++;
        siegeHour(d);
        const met = mapStep(d, 1);
        if (d.clock.hour >= 24) { d.clock.hour -= 24; passDay(d); }
        if (met) { d.encounter = met; audio.playHorn(); }
      }
    });
    save();
  };
  const yard = useCallback(() => startFight({ ...arenaSetup(stateRef.current, 0), title: { k: 'battle.yard' } }, 'yard'), [startFight]);

  const quickSave = (): void => { save(); say({ k: 'ok.saved' }); };
  const game: Game = { s, engine, settings, setSettings, act, tut, panel, arg, open, back, say, help: setTopic, talk, fight: startFight, studio: setBorrowed, system: () => setSystem(true), quickSave, passDay, yard, busy: !!fight };
  const Current = panel && panel !== 'town' ? PANELS[panel] : undefined;
  const touch = settings.forceMobileHud || touched;
  const wait = <div className="fixed inset-0 z-20 flex items-center justify-center bg-ink/60"><span className="font-serif-display animate-pulse text-sm text-gold">{t('ui.loading')}</span></div>;
  const lore = useMemo(() => (engine ? null : wait), [engine, lang]);

  return (
    <GameContext.Provider value={game}>
      <div ref={mount} className="fixed inset-0" data-canvas />
      {lore}
      <SceneBoundary onReset={() => { setPanel(null); setTalk(null); setSystem(false); }}>
        <Suspense fallback={wait}>
          {view === 'menu' && <MainMenu onNew={() => setView('create')} onLoad={load} onQuick={quick} onSettings={() => setSystem(true)} onGuide={() => setGuide('start')} />}
          {view === 'create' && <CharacterCreator engine={engine} onBack={() => setView('menu')} onDone={(c) => { stateRef.current = createNewCampaign(c.hero, c.rules, { tutorial: c.tutorial, clanName: c.clanName, volunteers: c.volunteers }); refresh(stateRef.current); setPanel(null); setView('game'); save(); }} />}
          {live && !fight && !own && !report && (!panel || panel === 'town') && <><Markers feed={markerFeed} onBattle={(id) => { const b = s.fieldBattles.find((x) => x.id === id); if (!b) return; if (Math.hypot(b.x - s.partyX, b.z - s.partyZ) < 15) { act((d) => { d.meeting = { kind: 'battle', id }; d.clock.speed = 0; }); return; } destination.current = { battle: id }; act((d) => { d.partyTargetX = b.x; d.partyTargetZ = b.z; d.waitingUntil = 0; if (!d.clock.speed) d.clock.speed = 1; }); }} onPlace={(id) => { const f = townById(stateRef.current, id)!; if (Math.hypot(f.x - s.partyX, f.z - s.partyZ) < 4.5) { enterPlace(id); return; } destination.current = { place: id }; act((d) => { d.partyTargetX = f.x + 1.4; d.partyTargetZ = f.z + 1.8; d.waitingUntil = 0; if (!d.clock.speed) d.clock.speed = 1; }); }} onParty={(id) => { destination.current = { party: id }; act((d) => { d.waitingUntil = 0; if (!d.clock.speed) d.clock.speed = 1; }); }} />{!panel && <CampaignHUD />}</>}
          {live && !fight && !talkState && !report && panel === 'town' && arg && <TownMenu id={arg} />}
          {live && !fight && !talkState && !report && Current && <Current key={`${panel}:${arg ?? ''}`} />}
          {live && !fight && talkState && <DialogueScreen d={talkState} onChoose={onChoose} />}
          {live && !fight && !talkState && !panel && s.encounter && <EncounterDialog />}
          {live && !fight && !talkState && !report && s.meeting && !s.encounter && <MeetingDialog />}
          {live && !fight && !panel && !talkState && !report && !s.encounter && !s.meeting && s.siegePrep && <SiegeCamp onHours={siegeHours} />}
          {report && <ReportScreen r={report} />}
          {fight && snap && engine && <LiveBattle feed={feed} engine={engine} menu={menu} setMenu={setMenu} captains={fight.kind === 'yard' ? [] : activeCompanions(s).map((c) => ({ id: c.id, name: c.name }))} arms={{ ally: s.hero.banner, enemy: s.kingdoms.find((k) => k.id === fight.setup.enemyKingdom || (fight.kind === 'quick' && fight.setup.enemyName === `@culture.${k.culture}`))?.banner ?? OUTLAW }} settings={settings} onPause={() => setSystem(true)} touch={touch} />}
          {fight && curtain && <BattleCurtain s={s} setup={fight.setup} leaving={curtain === 'leaving'} />}
          {live && fight?.kind !== 'quick' && !talkState && !report && !system && <TutorialTracker low={!!panel || !!fight} />}
          {verdict && <Modal title={verdict.title} name="verdict" foot={<><Btn data-verdict-end primary={!verdict.next} onClick={verdict.then}>{t(fight?.kind === 'tournament' && verdict.next ? 'verdict.cashOut' : 'ui.continue')}</Btn>{verdict.next && <Btn primary data-verdict-next onClick={() => { const n = verdict.next!; setVerdict(null); n(); }}>{t(fight?.kind === 'tournament' ? 'verdict.nextRound' : 'verdict.again')}</Btn>}</>}><p className="text-sm leading-relaxed text-main">{verdict.body}</p></Modal>}
          {live && s.gameOver && !report && <Modal title={t('over.title')} name="game-over" foot={<Btn primary onClick={toMenu}>{t('set.toMenu')}</Btn>}><div className="flex items-center gap-4"><HeroPortrait hero={s.hero} w={90} /><p className="text-sm leading-relaxed text-main">{t('over.body', { name: s.hero.name, clan: s.clanName, n: num(s.hero.renown) })}</p></div></Modal>}
          {guide && <Modal title={t('menu.guide')} wide onClose={() => setGuide(null)} name="guide"><div className="h-[64vh]"><GuidePages start={guide} /></div></Modal>}
          {system && <SettingsModal live={live && fight?.kind !== 'quick'} inBattle={!!fight} onClose={() => setSystem(false)} onLoad={load} onSave={(slot) => { if (saveCampaignSlot(slot, stateRef.current)) say({ k: 'ok.saved' }); else say({ k: 'err.noStorage' }, 'bad'); }} onMenu={toMenu} onTutorial={() => { act(restartTutorial, { k: 'tut.restarted' }); setSystem(false); }} onEncyclopedia={() => { setSystem(false); if (live) open('encyclopedia', 'guide'); else setGuide('start'); }} />}
          {topic && <HelpDrawer topic={topic} onClose={() => setTopic(null)} onGuide={(id) => { setTopic(null); if (live && !fight && !talkState) open('encyclopedia', `guide:${id}`); else setGuide(id); }} />}
        </Suspense>
      </SceneBoundary>
      <div className="pointer-events-none fixed left-1/2 top-[70px] z-[80] flex w-[min(460px,90vw)] -translate-x-1/2 flex-col items-center gap-1.5 short:top-12" aria-live="polite" data-toasts>{notes.map((n) => <div key={n.id} className={`bronze-frame-solid rounded px-4 py-1.5 text-center text-[13px] ${n.tone === 'bad' ? 'text-foe' : n.tone === 'good' ? 'text-pos' : 'text-main'}`}>{msg(n.m)}</div>)}</div>
      {settings.showMusicBadge && badge && !fight && <div className="pointer-events-none fixed bottom-1 left-1/2 z-[15] -translate-x-1/2 text-[10px] text-muted" data-music>♪ {t(`music.${badge}`)}</div>}
      {fault && <Fault title={t('fault.webgl')} body={`${t('fault.webgl.d')} (${fault})`} action={t('fault.reload')} on={() => window.location.reload()} />}
    </GameContext.Provider>
  );
}
