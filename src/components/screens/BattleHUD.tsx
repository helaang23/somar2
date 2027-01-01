import { Anchor, ArrowUp, ArrowUpRight, Camera, ChevronsDown, ChevronsUp, Crosshair as Lock, Eye, FastForward, Flag, Footprints, Hand, ListOrdered, MapPin, MoreHorizontal, Pause, Redo2, Repeat, Shield, Sword, Swords, Target, Users, Wind } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { TROOPS } from '../../data/troops';
import type { AttackDir, BannerConfig, BattleSnapshot, FormationType, GameSettings, HitZone, OrderType, SquadGroup } from '../../data/types';
import type { SolmarEngine } from '../../game/SolmarEngine';
import { label, msg, num, t } from '../../i18n/translations';
import { Btn, HelpButton } from '../kit';
import { BadgeLayer } from '../ui/BadgeLayer';
import { TroopBadge } from '../ui/Marks';

export const ORDERS: OrderType[] = ['charge', 'focus', 'follow', 'guard', 'stop', 'move', 'advance', 'fallback', 'flank', 'retreat'];
export const FORMS: FormationType[] = ['line', 'shield_wall', 'loose', 'circle', 'square', 'skein', 'column', 'scatter'];
type Division = Exclude<SquadGroup, 'all'>;
const DIVISIONS: Division[] = ['infantry', 'archers', 'cavalry', 'horse_archers', 'skirmishers', 'guard', 'left', 'right'];
const FACING = ['foe', 'look'] as const;
const ORDER_ICONS: Partial<Record<OrderType, (n: number) => React.ReactNode>> = {
  charge: (n) => <Swords size={n} />, focus: (n) => <Target size={n} />, follow: (n) => <Users size={n} />, guard: (n) => <Shield size={n} />, stop: (n) => <Anchor size={n} />,
  move: (n) => <MapPin size={n} />, advance: (n) => <ChevronsUp size={n} />, fallback: (n) => <ChevronsDown size={n} />, flank: (n) => <Redo2 size={n} />, retreat: (n) => <Flag size={n} />,
};
/** The orders within a thumb's reach; the rest wait in the drawer. */
const QUICK: OrderType[] = ['charge', 'focus', 'follow', 'guard', 'stop', 'advance', 'fallback'];

/** One tap, one order, without stopping the fight. The first button walks through the divisions. */
const QuickOrders: React.FC<{ b: BattleSnapshot; engine: SolmarEngine; setMenu: (m: CommandMenu) => void }> = ({ b, engine, setMenu }) => {
  const there = DIVISIONS.filter((q) => (b.squadSize[q] ?? 0) > 0);
  const one = b.picked.length === 1 ? b.picked[0] : null;
  const cycle = (): void => { const i = one ? there.indexOf(one) + 1 : 0; engine.selectSquad(there.length > 1 && there[i] ? there[i] : 'all'); };
  const men = there.filter((q) => !b.picked.length || b.picked.includes(q));
  const count = men.reduce((v, q) => v + (b.squadSize[q] ?? 0), 0);
  // Lit only when everyone spoken to is doing it
  const doing = men.length && men.every((q) => b.orders?.[q] === b.orders?.[men[0]] && !b.delegated.includes(q)) ? b.orders?.[men[0]] : null;
  const key = 'btn-solmar pointer-events-auto flex h-[38px] w-[clamp(31px,8.3vw-24px,42px)] flex-col items-center justify-center gap-0.5 rounded px-0 text-[clamp(7.5px,1.18vw,9.5px)] leading-none';
  const face = { fontFamily: 'var(--font-sans)', textTransform: 'none', letterSpacing: 0 } as const;
  if (!there.length) return null;
  return (
    <div className="flex items-end gap-[3px]" data-quick>
      <button style={face} className={`${key} !w-[clamp(50px,9vw-10px,62px)]`} data-quick-squad onClick={cycle} aria-label={t('cmd.group')}><span className="text-xs font-bold tabular-nums text-gold">{count}</span><span className="max-w-full truncate px-0.5">{b.picked.length > 1 ? t('cmd.several', { n: b.picked.length }) : t(`squad.${one ?? 'all'}`)}</span></button>
      {QUICK.map((o) => <button style={face} key={o} className={`${key} ${doing === o ? 'bg-on' : ''}`} data-quick-order={o} aria-pressed={doing === o} aria-label={t(`order.${o}`)} onClick={() => engine.issueOrder(o)}>{ORDER_ICONS[o]?.(15)}<span className="max-w-full truncate">{t(`quick.${o}`)}</span></button>)}
      <button style={face} className={`${key} ${b.holdFire ? 'bg-on' : ''}`} data-quick-fire aria-pressed={!!b.holdFire} aria-label={t(b.holdFire ? 'order.fire_at_will' : 'order.hold_fire')} onClick={() => engine.setHoldFire()}><ArrowUpRight size={15} className={b.holdFire ? 'opacity-40' : ''} /><span>{t(b.holdFire ? 'quick.held' : 'quick.fire')}</span></button>
      <button style={face} className={key} data-orders aria-label={t('bhud.orders')} onClick={() => setMenu('order')}><MoreHorizontal size={15} /><span>{t('quick.more')}</span></button>
    </div>
  );
};
const RANGED = new Set(['bow', 'crossbow', 'sling', 'javelin', 'throwing_axe', 'throwing_knife', 'stones']);
const DIRS: AttackDir[] = ['up', 'left', 'right', 'down'];
/** Where the first few men of each formation stand, drawn as the button's face. */
const DOTS: Record<FormationType, [number, number][]> = {
  line: [[4, 9], [8, 9], [12, 9], [16, 9], [20, 9], [6, 14], [10, 14], [14, 14], [18, 14]], shield_wall: [[5, 9], [8, 9], [11, 9], [14, 9], [17, 9], [20, 9], [6, 12.5], [9, 12.5], [12, 12.5], [15, 12.5], [18, 12.5]],
  loose: [[3, 7], [10, 7], [17, 7], [6, 13], [14, 13], [21, 13], [10, 19]], circle: [[12, 4], [17, 6], [20, 12], [17, 18], [12, 20], [7, 18], [4, 12], [7, 6]], square: [[5, 5], [12, 5], [19, 5], [19, 12], [19, 19], [12, 19], [5, 19], [5, 12]],
  skein: [[12, 4], [9, 9], [15, 9], [6, 14], [12, 14], [18, 14], [3, 19], [9, 19], [15, 19], [21, 19]], column: [[10, 3], [14, 3], [10, 8], [14, 8], [10, 13], [14, 13], [10, 18], [14, 18]], scatter: [[4, 6], [11, 3], [19, 8], [8, 12], [15, 14], [3, 18], [20, 20], [11, 20]],
};
export const FormIcon: React.FC<{ f: FormationType; size?: number }> = ({ f, size = 24 }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{DOTS[f].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.7} fill="#F2D9A2" />)}</svg>;
const Gauge: React.FC<{ v: number; max: number; color: string; name: string; h?: string }> = ({ v, max, color, name, h = 'h-3' }) => <div className={`relative ${h} overflow-hidden rounded-sm border border-black/80 bg-black/70`} role="meter" aria-label={name} aria-valuenow={Math.round(v)} aria-valuemax={Math.round(max)}><div className="h-full transition-[width] duration-150" style={{ width: `${Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100))}%`, background: color }} /><span className="shade absolute inset-0 flex items-center justify-center text-[10px] font-bold leading-none tabular-nums short:text-[8px]">{Math.ceil(v)}</span></div>;

export type CommandMenu = 'order' | 'facing' | 'formation' | 'transfer' | null;
/** Number keys while the command drawer is open. */
export function pickCommand(engine: SolmarEngine, menu: CommandMenu, i: number): void {
  if (menu === 'order' && ORDERS[i]) engine.issueOrder(ORDERS[i]);
  if (menu === 'formation' && FORMS[i]) engine.issueFormation(FORMS[i]);
  if (menu === 'facing' && FACING[i]) engine.face(FACING[i]);
  if (menu === 'transfer' && DIVISIONS[i]) engine.transfer(DIVISIONS[i]);
}
export const BattleHUD: React.FC<{ b: BattleSnapshot; engine: SolmarEngine; menu: CommandMenu; setMenu: (m: CommandMenu) => void; settings: GameSettings; onPause: () => void; touch: boolean; captains: { id: string; name: string }[]; arms: { ally: BannerConfig; enemy: BannerConfig } }> = ({ b, engine, menu, setMenu, settings, onPause, touch, captains, arms }) => {
  const [sure, setSure] = useState(false);
  const [score, setScore] = useState(false);
  const [low, setLow] = useState(window.innerHeight < 500);
  useEffect(() => { const f = (): void => setLow(window.innerHeight < 500); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  useEffect(() => { const f = (e: KeyboardEvent): void => { if (e.code === 'Tab') { e.preventDefault(); setScore((v) => !v); } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);
  useEffect(() => { engine.setCommanding(!!menu); return () => engine.setCommanding(false); }, [engine, menu]);
  useEffect(() => { if (!sure) return undefined; const id = window.setTimeout(() => setSure(false), 3000); return () => window.clearTimeout(id); }, [sure]);
  const total = b.allyPower + b.enemyPower;
  const ranged = RANGED.has(b.weapons[b.activeWeaponSlot]?.kind ?? '') && b.mode !== 'melee';
  const naval = b.type === 'naval';
  const duel = b.type === 'arena' && b.allyTotal <= 1;
  const btn = 'btn-solmar pointer-events-auto flex h-9 min-w-9 items-center justify-center gap-1 rounded px-2 text-[11px] short:h-8 short:min-w-8';
  if (b.deploying) return <Deployment b={b} engine={engine} captains={captains} low={low} onPause={onPause} />;
  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none" data-screen="battle">
      {/* Badges and the name plate; the engine moves them, React only fills the plate */}
      {!menu && <BadgeLayer engine={engine} ally={arms.ally} enemy={arms.enemy}>
        {b.targetName && <div className="field-plate" data-target={b.targetSide}><span className={b.targetSide === 'ally' ? 'text-ally' : 'text-main'}>{b.locked && b.targetSide === 'enemy' && '◎ '}{label(b.targetName)}</span><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, b.targetHp ?? 1))})` }} className={b.targetSide === 'ally' ? 'bg-ally' : 'bg-foe'} /></div>}
      </BadgeLayer>}
      {/* Balance of power: ours olive, theirs brick */}
      <div className="absolute left-1/2 top-2 w-[min(420px,40vw)] -translate-x-1/2 short:top-1" data-balance>
        <div className="relative flex h-2.5 overflow-hidden rounded-sm border border-black" role="img" aria-label={t('hud.power')}><div className="transition-[width] duration-500" style={{ width: `${total ? (b.allyPower / total) * 100 : 50}%`, background: 'linear-gradient(#A9BD74,#5C6B31)' }} /><div className="flex-1" style={{ background: 'linear-gradient(#C8705A,#7E3626)' }} /><i className="absolute left-1/2 top-0 h-full w-px bg-white/70" /></div>
        <div className="mt-0.5 flex justify-between text-[11px] font-semibold tabular-nums"><span className="shade whitespace-nowrap text-ally">{num(b.allyAlive)}{b.allyReserve > 0 && ` +${num(b.allyReserve)}`}</span><span className="shade trunc px-2 text-gold">{t(`phase.${b.phase}`)}{b.stagePhase > 1 || b.allyReserve + b.enemyReserve > 0 ? ` · ${t('bhud.wave', { n: b.stagePhase })}` : ''}</span><span className="shade whitespace-nowrap text-foe">{num(b.enemyAlive)}{b.enemyReserve > 0 && ` +${num(b.enemyReserve)}`}</span></div>
        {b.gateHp !== undefined && b.stage === 'walls' && <div className="mx-auto mt-0.5 w-44"><Gauge v={b.gateHp > 0 ? b.gateHp : b.innerHp ?? 0} max={b.gateHp > 0 ? b.gateMaxHp ?? 1 : 340} color={b.gateMine ? 'linear-gradient(#A9BD74,#5C6B31)' : '#8A6B39'} name={t('bhud.gate')} h="h-2.5" /><div className="shade text-center text-[10px]">{t(b.gateHp > 0 ? (b.gateMine ? 'bhud.holdGate' : 'bhud.gate') : (b.innerHp ?? 0) > 0 ? 'bhud.inner' : 'bhud.breach')}</div></div>}
        {b.wave && <div className="plate mx-auto mt-1 flex w-fit items-center gap-3 rounded px-3 py-1 text-xs" role="status" data-wave>{b.wave.ally > 0 && <b className="text-ally">{t('bhud.waveAlly', { n: b.wave.ally })}</b>}{b.wave.enemy > 0 && <b className="text-foe">{t('bhud.waveFoe', { n: b.wave.enemy })}</b>}</div>}
      </div>
      {/* System */}
      <div className="absolute left-2 top-2 flex gap-1.5 short:left-1 short:top-1">
        <button className={btn} data-pause onClick={onPause} aria-label={t('set.pause')}><Pause size={15} /></button><span className="pointer-events-auto"><HelpButton topic={b.type === 'siege' ? 'siege' : naval ? 'naval' : b.type === 'arena' ? 'arena' : 'battle'} /></span>
        <button className={btn} data-camera onClick={() => engine.cycleBattleCamera()} aria-label={t('bhud.camera')} title={t('bhud.camera')}><Camera size={15} /></button>
        <button className={btn} data-names aria-pressed={b.names} onClick={() => engine.toggleNames()} aria-label={t('bhud.names')} title={t('bhud.names')}><Eye size={15} className={b.names ? '' : 'opacity-45'} /></button>
        <button className={btn} data-score onClick={() => setScore((v) => !v)} aria-label={t('bhud.score')} title={t('bhud.score')}><ListOrdered size={15} /></button>
        <button className={btn} data-retreat onClick={() => (sure ? engine.retreatFromBattle() : setSure(true))} aria-label={t('order.retreat')}><Flag size={14} /><span className={sure ? '' : 'hidden min-[1200px]:inline short:hidden'}>{t(sure ? 'ui.sure' : b.type === 'arena' ? 'bhud.yield' : 'order.retreat')}</span></button>
      </div>
      {/* Feed */}
      <div className="absolute right-2 top-2 flex w-[min(400px,29vw)] flex-col items-end gap-0.5 short:right-1 short:top-1 short:w-[25vw]" data-feed>
        {b.killFeed.slice(0, low ? 3 : 6).map((k) => <div key={k.id} className={`shade max-w-full truncate rounded bg-black/45 px-1.5 text-[11px] leading-[18px] ${k.byPlayer ? 'text-lit' : k.side === 'ally' ? 'text-ally' : 'text-foe'}`}>{label(k.attacker)} {low ? '▸' : <><span className="opacity-70">⚔ {label(k.weapon)}</span> ▸</>} {label(k.victim)} <i className="not-italic opacity-70">{t(`down.${k.outcome}`)}</i></div>)}
      </div>
      {/* Damage read-outs float up from the man struck */}
      {b.damagePopups?.map((d) => <div key={d.id} className="dmg-pop shade absolute whitespace-nowrap text-center font-bold" style={{ left: `${d.sx * 100}%`, top: `${d.sy * 100}%` }}><span className={`text-lg tabular-nums ${d.glancing ? 'text-[#C3CEDA]' : d.zone === 'head' ? 'text-lit' : 'text-[#FFF1D0]'}`}>{d.glancing ? t('bhud.glance') : `${num(d.amount)} ${t(`dmg.${d.type}`)}`}</span><span className="block text-[10px] font-semibold text-soft">(−{num(d.absorbed)} {t('bhud.armor')} · {t(`zone.${d.zone as HitZone}`)})</span></div>)}
      <Crosshair b={b} ranged={ranged || b.serving !== undefined} />
      {b.serving !== undefined && <div className="shade absolute left-1/2 top-[63%] -translate-x-1/2 rounded bg-black/50 px-2 text-xs text-lit" data-serving>{b.serving > 0 ? t('bhud.reload', { n: Math.ceil(b.serving) }) : t('bhud.ready')}</div>}
      {b.use && !menu && <button data-use onClick={() => engine.input.triggerMount()} className={`btn-solmar pointer-events-auto absolute left-1/2 flex h-8 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs ${touch ? 'top-[68%]' : 'bottom-16 opacity-85'}`}>{touch ? <Hand size={14} /> : <b className="text-gold">F</b>}{msg(b.use)}</button>}
      {/* Events */}
      {settings.showTelemetry && <div className={`absolute left-2 flex w-[min(330px,34vw)] flex-col gap-0.5 short:hidden ${touch ? 'top-14' : 'bottom-[92px]'}`} aria-live="polite">{b.telemetry.slice(0, 5).map((e, i) => <div key={e.id} className={`shade w-fit max-w-full truncate rounded bg-black/40 px-1.5 text-[11px] leading-[17px] ${e.tone === 'gold' ? 'text-lit' : e.tone === 'positive' ? 'text-pos' : e.tone === 'negative' ? 'text-foe' : ''}`} style={{ opacity: 1 - i * 0.16 }}>{msg(e.msg)}</div>)}</div>}
      {low && b.telemetry[0] && !b.wave && b.type !== 'siege' && <div className="shade absolute left-1/2 top-[34px] max-w-[46vw] -translate-x-1/2 truncate rounded bg-black/40 px-1.5 text-[11px]">{msg(b.telemetry[0].msg)}</div>}
      {b.playerDown && !menu && <div className="absolute left-1/2 top-[22%] flex -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded bg-black/55 px-3 py-1 text-xs text-lit" data-takeover><span className="shade">{t('bhud.takeover', { name: label(b.spectatingName) })}</span><button className={btn} data-swap onClick={() => engine.swapSoldier()}><Users size={13} />{t('bhud.swap')}</button><button className={btn} data-ff aria-pressed={b.fast} onClick={() => engine.setFast(!b.fast)}><FastForward size={13} />{t('bhud.ff')}{b.fast && ' 3×'}</button></div>}
      {/* Vitals, bottom left */}
      <div className="absolute bottom-2 left-2 w-[210px] short:bottom-1 short:left-1 short:w-[150px]" data-vitals>
        {b.isCouchedLance && <div className="shade mb-0.5 text-[11px] font-bold text-lit">{t('bhud.couched')}</div>}
        <div className="grid gap-0.5"><Gauge v={b.playerHp} max={b.playerMaxHp} color={b.playerHp < b.playerMaxHp * 0.3 ? '#D4453A' : 'linear-gradient(#D8685C,#8E2F28)'} name={t('st.hp')} h="h-3.5 short:h-2.5" />{b.isMounted && <Gauge v={b.mountHp} max={b.mountMaxHp} color="linear-gradient(#B98B52,#6F4B22)" name={t('bhud.mount')} h="h-2.5 short:h-2" />}{b.shieldMaxHp > 0 && <Gauge v={b.shieldHp} max={b.shieldMaxHp} color="linear-gradient(#8FA9C4,#48617C)" name={t('bhud.shield')} h="h-2.5 short:h-2" />}</div>
      </div>
      {/* Commands */}
      {!duel && !naval && !menu && (
        <div className={`absolute left-1/2 flex -translate-x-1/2 gap-1 ${touch ? 'bottom-1' : 'bottom-2'}`} data-commands>
          {touch ? <QuickOrders b={b} engine={engine} setMenu={setMenu} /> : <button className={btn} data-orders onClick={() => setMenu('order')}><b className="text-gold">F1</b>{t('bhud.orders')}</button>}
          {!touch && <button className={btn} data-forms onClick={() => setMenu('formation')} aria-label={t('bhud.forms')}><b className="text-gold">F2</b><FormIcon f={b.currentFormation} size={18} /></button>}
          {!touch && <><button className={btn} aria-pressed={!!b.holdFire} onClick={() => engine.setHoldFire()}><b className="text-gold">F3</b><span className="short:hidden">{t(b.holdFire ? 'order.hold_fire' : 'order.fire_at_will')}</span></button><button className={btn} aria-label={t('bhud.horse')} onClick={() => engine.toggleDismount()}><b className="text-gold">F4</b><span className="short:hidden">{t('bhud.horse')}</span></button></>}
        </div>
      )}
      {naval && <Helm b={b} engine={engine} touch={touch} />}
      {menu && <CommandDrawer menu={menu} setMenu={setMenu} b={b} engine={engine} low={low} />}
      {/* Arms */}
      {!touch && <div className="absolute bottom-2 right-2 flex max-w-[34vw] flex-col items-end gap-1" data-arms>
        <div className="flex flex-wrap justify-end gap-1">{b.weapons.map((w, i) => <button key={i} onClick={() => engine.input.triggerSlot(i)} className={`plate pointer-events-auto whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] ${i === b.activeWeaponSlot ? 'plate-on' : 'opacity-70'}`}>{low && i !== b.activeWeaponSlot ? i + 1 : label(w.name)}{w.maxAmmo > 0 && <b className={`ml-1 tabular-nums ${w.ammo ? '' : 'num-down'}`}>{w.ammo}</b>}</button>)}</div>
        <div className="flex gap-1">{b.modes > 1 && <button className={`${btn} h-7`} data-mode onClick={() => engine.input.triggerGrip()} title={t('bhud.mode')}><b className="text-gold">X</b>{t(`mode.${b.mode}`)}</button>}<button className={`${btn} h-7`} data-lock aria-pressed={b.locked} aria-label={t('bhud.lock')} title={t('bhud.lock')} onClick={() => engine.input.triggerLock()}><Lock size={13} className={b.locked ? 'text-lit' : 'opacity-60'} /></button><button className={`${btn} h-7`} data-sheathe aria-pressed={b.sheathed} aria-label={t('bhud.sheathe')} title={`${t('bhud.sheathe')} (H)`} onClick={() => engine.input.triggerSheathe()}><Sword size={13} className={b.sheathed ? 'opacity-40' : ''} /></button></div>
      </div>}
      {touch && !menu && <Touch engine={engine} settings={settings} ranged={ranged || b.serving !== undefined} b={b} />}
      {score && <Scoreboard b={b} onClose={() => setScore(false)} />}
    </div>
  );
};

const Scoreboard: React.FC<{ b: BattleSnapshot; onClose: () => void }> = ({ b, onClose }) => {
  const down = (l: { count: number }[]): number => l.reduce((v, x) => v + x.count, 0);
  const col = (name: string, tone: string, alive: number, res: number, lost: BattleSnapshot['casualties']['ally']): React.ReactNode => <div className="min-w-0"><h3 className={`font-serif-display text-sm ${tone}`}>{name}</h3><div className="grid grid-cols-3 gap-1 py-1 text-center text-[11px]">{([['score.stand', alive], ['score.reserve', res], ['score.down', down(lost)]] as const).map(([k, n]) => <div key={k} className="bronze-inset rounded py-0.5"><b className="block text-sm tabular-nums">{num(n)}</b>{t(k)}</div>)}</div><ul className="solmar-scroll max-h-[34vh] overflow-y-auto text-[11px]">{[...lost].sort((x, y) => y.count - x.count).map((x) => <li key={x.troopId} className="flex items-center gap-1.5 py-0.5">{TROOPS[x.troopId] && <TroopBadge def={TROOPS[x.troopId]} size={18} />}<span className="trunc flex-1">{t(`troop.${x.troopId}`)}</span><b className="tabular-nums">{x.count}</b></li>)}</ul></div>;
  return <div className="bronze-frame-solid pointer-events-auto absolute left-1/2 top-[14%] z-40 w-[min(620px,92vw)] -translate-x-1/2 p-3 short:top-1 short:p-2" data-scoreboard><div className="mb-1 flex items-center justify-between"><h2 className="font-serif-display text-base text-main">{t('score.title')} · {msg(b.title)}</h2><Btn small onClick={onClose}>{t('ui.close')}</Btn></div><div className="grid grid-cols-2 gap-4">{col(t('bhud.ours'), 'text-ally', b.allyAlive, b.allyReserve, b.casualties.ally)}{col(t('bhud.foes'), 'text-foe', b.enemyAlive, b.enemyReserve, b.casualties.enemy)}</div><p className="mt-1 text-xs text-gold">{t('score.you', { n: b.playerKills })}</p></div>;
};

/** Before the horn: who stands in which division, under whom, and where. */
const Deployment: React.FC<{ b: BattleSnapshot; engine: SolmarEngine; captains: { id: string; name: string }[]; low: boolean; onPause: () => void }> = ({ b, engine, captains, low, onPause }) => {
  const [at, setAt] = useState<Division>(b.divisions?.find((d) => d.count > 0)?.squad ?? 'infantry');
  const [form, setForm] = useState(false);
  const d = b.divisions?.find((x) => x.squad === at);
  useEffect(() => { engine.selectSquad(at); return () => engine.selectSquad('all'); }, [at, engine]);
  const cap = captains.findIndex((c) => c.id === d?.captain);
  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none" data-screen="deploy">
      <div className="absolute left-1/2 top-2 -translate-x-1/2 text-center short:top-1"><h1 className="shade font-serif-display text-lg text-main short:text-sm">{t('oob.title')}</h1><p className="shade max-w-[52vw] text-[11px] text-main">{t('oob.hint')}</p></div>
      <div className="absolute left-2 top-2 flex gap-1.5 short:left-1 short:top-1"><button className="btn-solmar pointer-events-auto flex h-9 w-9 items-center justify-center rounded short:h-8" data-pause onClick={onPause} aria-label={t('set.pause')}><Pause size={15} /></button><span className="pointer-events-auto"><HelpButton topic="battle" /></span></div>
      <div className="absolute right-2 top-2 text-right text-xs tabular-nums short:right-1 short:top-1"><span className="shade text-ally">{num(b.allyAlive)}{b.allyReserve > 0 && ` +${num(b.allyReserve)}`}</span> <span className="shade">·</span> <span className="shade text-foe">{num(b.enemyAlive)}{b.enemyReserve > 0 && ` +${num(b.enemyReserve)}`}</span></div>
      <div className="bronze-frame-solid pointer-events-auto absolute bottom-2 left-2 right-2 mx-auto max-w-[1080px] p-2 short:bottom-1 short:left-1 short:right-1 short:p-1.5">
        <div className="grid grid-cols-8 gap-1">{b.divisions?.map((x, i) => <button key={x.squad} data-division={x.squad} aria-pressed={at === x.squad} onClick={() => setAt(x.squad)} className={`plate plate-hover flex min-w-0 items-center gap-1 rounded px-1.5 py-1 text-left ${at === x.squad ? 'plate-on' : ''} ${x.count ? '' : 'opacity-60'}`}><FormIcon f={x.formation} size={low ? 16 : 22} /><span className="min-w-0 flex-1"><span className="trunc block text-[11px] leading-tight"><b className="text-gold">{i + 1}</b> {t(`squad.${x.squad}`)}</span><b className="text-[11px] tabular-nums">{num(x.count)}</b>{x.captain && <span className="ml-1 text-[10px] text-ally">★</span>}</span></button>)}</div>
        <div className="mt-1.5 flex items-stretch gap-2">
          <div className="solmar-scroll flex h-[76px] min-w-0 flex-1 gap-1 overflow-x-auto short:h-[52px]" data-division-troops>
            {form ? FORMS.map((f) => <button key={f} data-form={f} onClick={() => { engine.issueFormation(f); setForm(false); }} className={`plate plate-hover flex w-[74px] shrink-0 flex-col items-center justify-center rounded text-[10px] ${d?.formation === f ? 'plate-on' : ''}`}><FormIcon f={f} size={low ? 18 : 26} />{t(`form.${f}`)}</button>)
              : !d?.troops.length ? <p className="self-center px-2 text-xs text-muted">{t('oob.empty')}</p>
                : d.troops.map((x) => <div key={x.troopId} className="plate flex w-[178px] shrink-0 items-center gap-1.5 rounded px-1.5">{TROOPS[x.troopId] && <TroopBadge def={TROOPS[x.troopId]} size={low ? 24 : 32} />}<div className="min-w-0 flex-1"><div className="trunc text-[11px]">{t(`troop.${x.troopId}`)}</div><div className="flex items-center gap-1 text-[11px]"><b className="tabular-nums">{x.count}</b><select data-assign={x.troopId} aria-label={t('oob.move')} value={at} onChange={(e) => engine.assignDivision(x.troopId, e.target.value as Division)} className="min-w-0 flex-1 rounded border border-line bg-ink px-0.5 text-[10px]">{DIVISIONS.map((q) => <option key={q} value={q}>{t(`squad.${q}`)}</option>)}</select></div></div></div>)}
          </div>
          <div className="flex w-[150px] shrink-0 flex-col justify-between gap-1 short:w-[128px]">
            <button className="plate plate-hover flex h-8 items-center justify-between rounded px-2 text-[11px] short:h-6" data-captain disabled={!captains.length} onClick={() => engine.assignCaptain(at, cap + 1 < captains.length ? captains[cap + 1].id : null)}><span className="text-muted">★</span><span className="trunc">{cap >= 0 ? captains[cap].name : t('oob.noCaptain')}</span></button>
            <button className="plate plate-hover flex h-8 items-center justify-center gap-1 rounded px-2 text-[11px] short:h-6" data-oob-form aria-pressed={form} onClick={() => setForm(!form)}>{t('bhud.forms')}</button>
          </div>
          <Btn primary className="w-[170px] shrink-0 short:w-[132px]" data-ready onClick={() => engine.beginBattle()}><Swords size={15} />{t('oob.ready')}</Btn>
        </div>
      </div>
    </div>
  );
};

const Crosshair: React.FC<{ b: BattleSnapshot; ranged: boolean }> = ({ b, ranged }) => {
  const mark = { hit: '#FFFFFF', head: '#FFB84A', glance: '#9FB0C0', block: '#7FA8D8', parry: '#FFE39A' };
  const r = ranged ? Math.min(46, 5 + (b.rangedSpread ?? 0.02) * 420) : 0;
  const wedge = (d: AttackDir, dist: number): string => ({ up: `translate(0 ${-dist})`, down: `translate(0 ${dist}) rotate(180)`, left: `translate(${-dist} 0) rotate(-90)`, right: `translate(${dist} 0) rotate(90)` })[d];
  return (
    <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" width={140} height={140} viewBox="-70 -70 140 140" aria-hidden="true" data-crosshair>
      {ranged ? <><circle r={r} fill="none" stroke={b.isDrawingRanged ? '#FFE39A' : '#ffffffaa'} strokeWidth={1.4} /><circle r={1.5} fill="#fff" /></> : <circle r={1.8} fill="#ffffffcc" stroke="#000" strokeWidth={0.6} />}
      {!ranged && DIRS.map((d) => { const on = b.isBlocking ? b.blockDir === d : b.attackDir === d; const inc = b.incomingDir === d; return <path key={d} transform={wedge(d, 24)} d="M-9 5 L0 -5 L9 5 L5 5 L0 0 L-5 5Z" fill={inc ? '#FF6A55' : on ? (b.isBlocking ? '#9CC4E8' : '#FFE39A') : '#ffffff44'} stroke="#000" strokeWidth={0.5} />; })}
      {b.crosshairHit && <g stroke={mark[b.crosshairHit]} strokeWidth={2.6} strokeLinecap="round">{[45, 135, 225, 315].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 -10 V-17" />)}</g>}
    </svg>
  );
};

const CommandDrawer: React.FC<{ menu: Exclude<CommandMenu, null>; setMenu: (m: CommandMenu) => void; b: BattleSnapshot; engine: SolmarEngine; low: boolean }> = ({ menu, setMenu, b, engine, low }) => {
  const items: { key: string; text: string; icon?: FormationType; on?: boolean; n?: number }[] = menu === 'order' ? ORDERS.map((x) => ({ key: x, text: t(`order.${x}`), on: b.currentOrder === x }))
    : menu === 'facing' ? FACING.map((x) => ({ key: x, text: t(x === 'foe' ? 'cmd.faceFoe' : 'cmd.faceLook') }))
      : menu === 'formation' ? FORMS.map((x) => ({ key: x, text: t(`form.${x}`), icon: x, on: b.currentFormation === x }))
        : DIVISIONS.map((x) => ({ key: x, text: t(`squad.${x}`), n: b.squadSize[x] ?? 0, on: b.picked.includes(x) }));
  const R = low ? 112 : 136;
  const all = b.picked.length === 0;
  useEffect(() => { const f = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setMenu(null); } }; window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true); }, []);
  const from = all ? t('squad.all') : b.picked.map((q) => t(`squad.${q}`)).join(', ');
  const tab = 'pointer-events-auto rounded px-2.5 py-1 text-[11px] plate plate-hover whitespace-nowrap short:px-2';
  return (
    <div className="absolute inset-0" data-wheel={menu}>
      <div className="absolute left-2 top-1/2 grid w-[132px] -translate-y-1/2 gap-1 rounded bg-black/45 p-1 short:left-1 short:w-[124px] short:gap-0.5" data-groups>
        <button data-squad="all" aria-pressed={all} onClick={() => engine.selectSquad('all')} className={`plate plate-hover pointer-events-auto flex h-8 items-center gap-1.5 rounded px-2 text-xs short:h-7 ${all ? 'plate-on' : ''}`}><b className="w-3 text-gold">0</b>{t('squad.all')}</button>
        {DIVISIONS.map((q, i) => ({ q, i, n: b.squadSize[q] ?? 0 })).filter((x) => x.n > 0).map(({ q, i, n }) => <button key={q} data-squad={q} aria-pressed={b.picked.includes(q)} onClick={() => engine.selectSquad(q, true)} className={`plate plate-hover pointer-events-auto flex h-8 items-center gap-1.5 rounded px-2 text-xs short:h-7 ${b.picked.includes(q) ? 'plate-on' : ''}`}><b className="w-3 text-gold">{i + 1}</b><span className="trunc flex-1 text-left">{t(`squad.${q}`)}</span>{b.delegated.includes(q) && <span className="text-ally" title={t('cmd.delegated')}>★</span>}<b className="tabular-nums">{n}</b></button>)}
      </div>
      <div className="absolute left-1/2 top-14 flex max-w-[96vw] -translate-x-1/2 flex-wrap justify-center gap-1 short:top-10" data-cmd-tabs>
        {([['order', 'cmd.move'], ['facing', 'cmd.facing'], ['formation', 'cmd.form'], ['transfer', 'cmd.transfer']] as const).map(([m, k]) => <button key={m} data-cmd-tab={m} aria-pressed={menu === m} className={`${tab} ${menu === m ? 'plate-on' : ''}`} onClick={() => setMenu(m)}>{t(k)}</button>)}
        <button className={tab} data-cmd-fire onClick={() => engine.setHoldFire()}>{t(b.holdFire ? 'order.fire_at_will' : 'order.hold_fire')}</button>
        <button className={tab} data-cmd-mount onClick={() => engine.toggleDismount()}>{t('cmd.mount')}</button>
        <button className={`${tab} ${b.delegated.length ? 'plate-on' : ''}`} data-cmd-delegate title={t('cmd.delegate.d')} onClick={() => { engine.delegate(); setMenu(null); }}>{t('cmd.delegate')}</button>
        <button className={`${tab} text-gold`} data-cmd-close onClick={() => setMenu(null)}>{t('ui.close')}</button>
      </div>
      {/* The wheel sits aside so the ground in front stays free for drawing the line */}
      <div className="absolute right-3 top-[54%] -translate-y-1/2 short:right-1 short:top-[59%]" style={{ width: R * 2 + 82, height: R * 2 + 44 }}>
        {items.map((x, i) => { const a = (i / items.length) * Math.PI * 2 - Math.PI / 2; return (
          <button key={x.key} data-cmd={x.key} onPointerEnter={() => x.icon && engine.previewFormation(x.icon)} onPointerLeave={() => engine.previewFormation(null)} onClick={() => { pickCommand(engine, menu, i); setMenu(null); }} className={`btn-solmar pointer-events-auto absolute flex h-[54px] w-[88px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded px-0.5 text-center text-[11px] leading-tight short:h-10 short:w-[76px] short:text-[10px] ${x.on ? 'plate-on' : ''}`} style={items.length > 8 ? { left: R + 41 + (i % 2 ? 1 : -1) * (low ? 41 : 48) + (low ? 60 : 40), top: R + 22 + (Math.floor(i / 2) - (Math.ceil(items.length / 2) - 1) / 2) * (low ? 45 : 60) } : { left: R + 41 + Math.cos(a) * R, top: R + 22 + Math.sin(a) * R * 0.95 }}>
            {i < 9 && <span className="absolute left-1 top-0.5 text-[10px] text-gold">{i + 1}</span>}{menu === 'order' && !low && ORDER_ICONS[x.key as OrderType]?.(16)}{x.icon && <FormIcon f={x.icon} size={low ? 18 : 24} />}{x.text}{x.n !== undefined && <b className="tabular-nums">{x.n}</b>}</button>); })}
      </div>
      <p className="shade absolute bottom-3 left-1/2 max-w-[52vw] -translate-x-1/2 rounded bg-black/50 px-3 py-1 text-center text-xs text-main short:bottom-1 short:max-w-[40vw] short:text-[10px]">{menu === 'transfer' ? t('cmd.transfer.d', { from }) : menu === 'facing' ? t('cmd.multi') : t('bhud.drag')}</p>
    </div>
  );
};

const Helm: React.FC<{ b: BattleSnapshot; engine: SolmarEngine; touch: boolean }> = ({ b, engine, touch }) => (
  <div className={`absolute left-1/2 -translate-x-1/2 ${touch ? 'bottom-1' : 'bottom-2'} w-[230px] rounded bg-black/45 p-1.5 short:w-[190px]`} data-helm>
    <div className="mb-1 grid grid-cols-2 gap-1.5 text-[10px]"><div>{t('bhud.ourHull')}<Gauge v={b.playerShipHp ?? 0} max={b.playerShipMax ?? 320} color="#7FA862" name={t('bhud.ourHull')} /></div><div>{t('bhud.theirHull')}<Gauge v={b.enemyShipHp ?? 0} max={300} color="#B4524A" name={t('bhud.theirHull')} /></div></div>
    <div className="flex items-center gap-1 text-[11px]"><Wind size={12} />{b.shipSpeedPct}%{(['oars', 'furl', 'half', 'full'] as const).map((x) => <button key={x} data-sail={x} aria-pressed={b.shipSailMode === x} onClick={() => engine.setSailMode(x)} className={`plate plate-hover pointer-events-auto h-7 flex-1 whitespace-nowrap rounded px-1 text-[10px] ${b.shipSailMode === x ? 'plate-on' : ''}`}>{t(`sail.${x}`)}</button>)}</div>
    <Btn small className="pointer-events-auto mt-1 w-full" data-volley disabled={(b.volleyIn ?? 0) > 0} onClick={() => engine.fireNavalVolley()}><Target size={12} />{(b.volleyIn ?? 0) > 0 ? t('bhud.reload', { n: Math.ceil(b.volleyIn!) }) : t('bhud.volley')}</Btn>
  </div>
);

/** Thumb controls. They feed the same input fields as mouse and keys. */
const Touch: React.FC<{ engine: SolmarEngine; settings: GameSettings; ranged: boolean; b: BattleSnapshot }> = ({ engine, settings, ranged, b }) => {
  const { input } = engine;
  const cfg = settings.hudElements;
  // Moved by hand: redrawing the interface for every touch report costs frames
  const knob = useRef<HTMLElement>(null);
  const setKnob = (k: { x: number; y: number }): void => { if (knob.current) knob.current.style.transform = `translate(${k.x}px, ${k.y}px)`; };
  const joy = useRef<{ x: number; y: number } | null>(null);
  const atk = useRef<{ x: number; y: number } | null>(null);
  const blk = useRef<{ x: number; y: number } | null>(null);
  const next = useRef(0);
  const near = settings.leftHanded ? 'left' : 'right';
  const far = settings.leftHanded ? 'right' : 'left';
  useEffect(() => () => { input.touchMoveX = 0; input.touchMoveZ = 0; input.touchBlocking = false; input.touchAiming = false; input.touchSprint = false; }, [input]);
  const spot = (k: string, side: string, base: number): React.CSSProperties => { const c = cfg[k]; return { [side]: `${c.x}%`, bottom: `${c.y}%`, width: base * c.scale, height: base * c.scale, opacity: c.opacity, transform: `translateX(${side === 'left' ? '-50%' : '50%'})`, touchAction: 'none' }; };
  const round = 'absolute pointer-events-auto flex items-center justify-center rounded-full border-2 border-gold/80 bg-ink/75 text-main active:bg-on';
  const side = 'pointer-events-auto flex h-10 min-w-10 items-center justify-center rounded-full border border-gold/70 bg-ink/70 px-1 text-main';
  const move = (e: React.PointerEvent): void => {
    if (!joy.current) return;
    const dx = e.clientX - joy.current.x;
    const dy = e.clientY - joy.current.y;
    const d = Math.hypot(dx, dy);
    const k = Math.min(1, 42 / Math.max(1, d));
    setKnob({ x: dx * k, y: dy * k });
    input.touchMoveX = (dx * k) / 42;
    input.touchMoveZ = (-dy * k) / 42;
    input.touchSprint = d > 38;
  };
  const drop = (): void => { joy.current = null; setKnob({ x: 0, y: 0 }); input.touchMoveX = 0; input.touchMoveZ = 0; input.touchSprint = false; };
  const dirOf = (dx: number, dy: number): AttackDir => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy < 0 ? 'up' : 'down');
  return (
    <div data-touch>
      <div className="pointer-events-auto absolute flex items-center justify-center rounded-full border-2 border-gold/60 bg-ink/55" style={spot('joystick', far, 116)} data-joystick onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); joy.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; move(e); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}><div className="h-12 w-12 rounded-full border border-gold/60 bg-gold/70" ref={knob as React.RefObject<HTMLDivElement>} /></div>
      <button className={round} style={spot('attack', near, 82)} data-attack aria-label={t('bhud.attack')}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); atk.current = { x: e.clientX, y: e.clientY }; if (ranged) input.touchAiming = true; }}
        onPointerMove={(e) => { if (atk.current && ranged) { engine.look(e.clientX - atk.current.x, e.clientY - atk.current.y); atk.current = { x: e.clientX, y: e.clientY }; } }}
        onPointerUp={(e) => { const s = atk.current; atk.current = null; if (!s) return; if (ranged) { input.touchAiming = false; input.triggerRangedRelease(); return; } const dx = e.clientX - s.x; const dy = e.clientY - s.y; if (Math.hypot(dx, dy) > 16) input.triggerAttack(dirOf(dx, dy)); else if (settings.simpleTapAttack) input.triggerAttack((['right', 'left', 'up'] as const)[next.current++ % 3]); }}
        onPointerCancel={() => { atk.current = null; input.touchAiming = false; }}>{ranged ? <Target size={30} /> : <Sword size={30} />}</button>
      <button className={round} style={spot('block', near, 62)} data-block aria-label={t('bhud.block')} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); blk.current = { x: e.clientX, y: e.clientY }; input.touchBlocking = true; if (b.incomingDir) input.setStance(b.incomingDir); }} onPointerMove={(e) => { const o = blk.current; if (!o || !input.touchBlocking) return; const dx = e.clientX - o.x; const dy = e.clientY - o.y; if (Math.hypot(dx, dy) > 12) { input.setStance(dirOf(dx, dy)); blk.current = { x: e.clientX, y: e.clientY }; } }} onPointerUp={() => { input.touchBlocking = false; }} onPointerCancel={() => { input.touchBlocking = false; }}><Shield size={24} /></button>
      <button className={round} style={spot('jump', near, 48)} aria-label={t('bhud.jump')} onClick={() => input.triggerJump()}><ArrowUp size={20} /></button>
      <button className={round} style={spot('kick', near, 48)} aria-label={t('bhud.kick')} onClick={() => input.triggerKick()}><Footprints size={18} /></button>
      <button className={`${round} flex-col text-[10px] leading-none`} style={spot('weaponArc', near, 52)} data-weapon aria-label={t('bhud.weapon')} onClick={() => input.triggerCycleWeapon()}><Repeat size={15} />{b.maxAmmo > 0 ? b.ammo : ''}</button>
      {/* Lesser controls show up only when they would do something */}
      <div className="absolute flex flex-col gap-1.5" style={{ [near]: 6, top: '24%' }} data-touch-extra>
        {b.modes > 1 && <button className={side} data-mode aria-label={t('bhud.mode')} onClick={() => input.triggerGrip()}><span className="text-[10px] leading-none">{t(`mode.${b.mode}`)}</span></button>}
        <button className={`${side} ${b.locked ? 'bg-on' : ''}`} data-lock aria-label={t('bhud.lock')} aria-pressed={b.locked} onClick={() => input.triggerLock()}><Lock size={17} /></button>
        {!b.isMounted && <button className={`${side} ${b.crouching ? 'bg-on' : ''}`} data-crouch aria-label={t('bhud.crouch')} aria-pressed={b.crouching} onClick={() => { input.touchCrouch = !input.touchCrouch; }}><ChevronsDown size={17} /></button>}
      </div>
      <div className="absolute flex gap-1.5" style={{ [far]: 6, top: 44 }}>
        <button className={`${side} ${b.walking ? 'bg-on' : ''}`} data-walk aria-label={t('bhud.walk')} aria-pressed={b.walking} onClick={() => { input.walking = !input.walking; }}><Footprints size={15} /></button>
        <button className={side} data-sheathe aria-label={t('bhud.sheathe')} aria-pressed={b.sheathed} onClick={() => input.triggerSheathe()}><Sword size={15} className={b.sheathed ? 'opacity-40' : ''} /></button>
        {b.weapons.length > 1 && <button className={side} data-drop aria-label={t('bhud.drop')} onClick={() => input.triggerDrop()}><ArrowUp size={15} className="rotate-180" /></button>}
      </div>
    </div>
  );
};
