import { AlertTriangle, Castle, Hammer, Shield, Swords, Users } from 'lucide-react';
import React, { useState } from 'react';
import { bossSetup, chiefAccepts } from '../../core/actions';
import { applyBattle, autoResolve, garrisonTroops, partyLabel, partyPower, partySetup } from '../../core/battleOutcome';
import { absHour } from '../../core/clock';
import { allegiance, atWar, getPartyCounts, heroById, kingdomOf, townById } from '../../core/gameState';
import {
  ENGINE_FIRE, ENGINE_HOURS, ENGINE_HP, KEEP_SQUAD, SLOTS, assaultSetup, attackHosts, battleSides, breakIn, breakInLoss, consequences, defenceSetup, deployPark, isOutlaw, keepReserves, keepSetup, keepSquad, liftSiege, outrageOf, parley, parleyChance,
  parleyCost, provoke, queueWork, reliefSetup, sideSetup, siegeHost, siegeLimit, toggleEngine, workRate, type Outrage,
} from '../../core/war';
import type { ActiveBattleSetup, CampaignState, KingdomId, MapParty, SiegeEngineKind } from '../../data/types';
import { TROOPS } from '../../data/troops';
import { stackPower } from '../../game/combatMath';
import { msg, num, signed, t } from '../../i18n/translations';
import { useGame } from '../game';
import { BannerCrest, Bar, Btn, HeroPortrait, Modal, NpcPortrait, Tip } from '../kit';
import { TroopBadge } from '../ui/Marks';

export const oddsKey = (r: number): string => (r > 2 ? 'odds.crush' : r > 1.25 ? 'odds.good' : r > 0.8 ? 'odds.even' : r > 0.45 ? 'odds.poor' : 'odds.hopeless');
/** Sends the troops in without the hero, under the same rules as a fight that was led. */
export const sendTroops = (d: CampaignState, setup: ActiveBattleSetup): void => { d.encounter = null; applyBattle(d, setup, autoResolve(d, setup)); };

export const PowerBar: React.FC<{ a: number; b: number; note?: string }> = ({ a, b, note }) => (
  <div>
    <div className="mb-1 flex justify-between gap-2 text-xs tabular-nums"><b className="text-[#8FB4DC]">{num(a)}</b><span className="trunc text-[#B8AA92]">{note ?? t('hud.power')}</span><b className="num-down">{num(b)}</b></div>
    <div className="flex h-2.5 overflow-hidden rounded-sm border border-black" role="img" aria-label={t('hud.power')}><div style={{ width: `${(a / Math.max(1, a + b)) * 100}%`, background: 'linear-gradient(#6E9CCB,#375C86)' }} /><div className="flex-1" style={{ background: 'linear-gradient(#CE6A60,#8A342E)' }} /></div>
  </div>
);

/** What striking a realm at peace will cost, spelled out before the first blow. */
export const WarWarning: React.FC<{ realm: KingdomId; what: Outrage; at: { x: number; z: number }; skip?: string[]; yes: string; onYes: () => void; onNo: () => void }> = ({ realm, what, at, skip, yes, onYes, onNo }) => {
  const { s } = useGame();
  const o = consequences(s, realm, what, at, skip);
  const k = kingdomOf(s, realm);
  const line = (name: string, v: number): React.ReactNode => v !== 0 && <li className="flex justify-between border-b border-[#5B4728]/50 py-1"><span>{t(name)}</span><b className={`tabular-nums ${name === 'hud.crime' ? (v > 0 ? 'num-down' : 'num-up') : v > 0 ? 'num-up' : 'num-down'}`}>{signed(v)}</b></li>;
  return (
    <Modal title={t('warn.title')} name="war-warning" onClose={onNo} foot={<><Btn onClick={onNo}>{t('ui.cancel')}</Btn><Btn primary data-provoke onClick={onYes}><Swords size={14} />{t(yes)}</Btn></>}>
      <div className="flex gap-4">
        {k && <BannerCrest banner={k.banner} width={58} height={76} className="shrink-0" />}
        <div className="min-w-0 flex-1 text-[13px]">
          <p className="mb-2 flex items-start gap-2 leading-snug text-[#F0A79E]"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{t(o.war ? 'warn.war' : 'warn.crime', { realm: `@kingdom.${realm}` })}</p>
          <ul>{line('clan.relation', -Math.abs(o.relation))}{line('hud.influence', -Math.abs(o.influence))}{line('hud.crime', o.crime)}</ul>
          {o.truce && <p className="mt-2 num-down">{t('warn.truce')}</p>}
          {o.sworn && <p className="mt-2 num-down">{t('warn.sworn')}</p>}
          {o.join.length > 0 && <p className="mt-2 text-[#E8C88A]">{t('warn.join', { n: o.join.reduce((v, p) => v + p.size, 0), who: o.join.slice(0, 3).map(partyLabel).join(', ') })}</p>}
        </div>
      </div>
    </Modal>
  );
};

const Joiners: React.FC<{ list?: { name: string; count: number }[]; foe?: boolean }> = ({ list, foe }) => (list?.length ? <ul className="mt-1">{list.slice(0, 4).map((x, i) => <li key={i} className={`text-[11px] ${foe ? 'num-down' : 'text-[#9CC0E6]'}`}>{t('enc.join', { n: x.count, who: x.name })}</li>)}{list.length > 4 && <li className="text-[11px] text-[#B8AA92]">+{list.length - 4}</li>}</ul> : null);

/** Two hosts face to face on the road. */
export const EncounterDialog: React.FC = () => {
  const g = useGame();
  const { s } = g;
  const [warn, setWarn] = useState<null | 'lead' | 'send'>(null);
  const e = s.encounter;
  const p = e && s.mapParties.find((x) => x.id === e.partyId);
  if (!e || !p) return null;
  const h = heroById(s, p.heroId);
  const k = s.kingdoms.find((x) => x.id === p.kingdom);
  const healthy = getPartyCounts(s.troops).healthy;
  const strike = (how: 'lead' | 'send'): void => {
    if (how === 'send') { g.act((d) => sendTroops(d, partySetup(d, d.mapParties.find((x) => x.id === p.id)!))); return; }
    let setup = partySetup(s, p);
    g.act((d) => { d.encounter = null; setup = partySetup(d, d.mapParties.find((x) => x.id === p.id)!); });
    g.fight(setup, 'encounter');
  };
  const press = (how: 'lead' | 'send'): void => { if (e.hostile || !p.kingdom) strike(how); else setWarn(how); };
  if (warn && p.kingdom) return <WarWarning realm={p.kingdom} what={outrageOf(p)} at={p} skip={[p.id]} yes="warn.attack" onNo={() => setWarn(null)} onYes={() => { const how = warn; setWarn(null); g.act((d) => { provoke(d, p.kingdom!, outrageOf(p), p); }); strike(how); }} />;
  return (
    <Modal title={t(e.attackedByThem ? 'enc.ambush' : 'enc.meet', { who: partyLabel(p) })} name="encounter" onClose={e.attackedByThem && e.hostile ? undefined : () => g.act((d) => { d.encounter = null; d.graceUntil = absHour(d.clock) + 1; })}>
      <div className="flex items-center gap-4 short:gap-2">
        <div className="text-center"><HeroPortrait hero={s.hero} w={74} /><div className="mt-1 text-xs tabular-nums">{t('ui.men', { n: e.allyCount })}</div></div>
        <div className="min-w-0 flex-1">
          <PowerBar a={e.allyPower} b={e.enemyPower} />
          <p className="mt-2 text-[13px] leading-snug text-[#CDBFA5]">{t(e.hostile ? 'enc.hostile' : 'enc.neutral', { who: partyLabel(p), odds: `@${oddsKey(e.allyPower / Math.max(1, e.enemyPower))}` })}</p>
          {p.hideout && <p className="mt-1 text-[12px] leading-snug text-[#E8C88A]">{t('enc.lair')}</p>}
          <div className="grid grid-cols-2 gap-3"><Joiners list={e.allyJoin} /><Joiners list={e.enemyJoin} foe /></div>
          <div className="mt-2 flex flex-wrap gap-1.5">{p.troops.slice(0, 10).map((x) => <Tip key={x.troopId} body={t(`troop.${x.troopId}`)}><span className="plate flex items-center gap-1 rounded px-1 py-0.5 text-[11px] tabular-nums"><TroopBadge def={TROOPS[x.troopId]} size={18} />{x.count}</span></Tip>)}</div>
        </div>
        <div className="text-center">{h ? <NpcPortrait h={h} w={74} /> : k ? <BannerCrest banner={k.banner} width={60} height={78} /> : null}<div className="mt-1 text-xs tabular-nums">{t('ui.men', { n: e.enemyCount })}</div></div>
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-2 short:mt-2">
        {h && !p.hideout && <Btn data-parley onClick={() => { g.act((d) => { d.encounter = null; }); g.talk(h.id, { partyId: p.id, forced: e.attackedByThem }); }}>{t('enc.talk')}</Btn>}
        {p.hideout && <Tip body={t(chiefAccepts(s, p) ? 'enc.duel.d' : 'enc.duel.no', { n: Math.ceil(p.size / 3) })}><Btn data-boss disabled={!chiefAccepts(s, p)} onClick={() => { const setup = bossSetup(s, p); g.act((d) => { d.encounter = null; }); g.fight(setup, 'boss'); }}>{t('enc.duel')}</Btn></Tip>}
        <Btn data-auto-resolve onClick={() => press('send')} disabled={healthy === 0}>{t('enc.auto')}</Btn>
        <Btn primary data-fight onClick={() => press('lead')}><Swords size={14} />{t(e.hostile ? 'enc.fight' : 'enc.strike')}</Btn>
        {!(e.attackedByThem && e.hostile) && <Btn onClick={() => g.act((d) => { d.encounter = null; d.graceUntil = absHour(d.clock) + 2; })}>{t('enc.leave')}</Btn>}
      </div>
    </Modal>
  );
};

const powerOf = (l: MapParty[]): number => l.reduce((v, p) => v + stackPower(p.troops), 0);
const menOf = (l: MapParty[]): number => l.reduce((v, p) => v + p.size, 0);
const HostList: React.FC<{ list: MapParty[]; s: CampaignState }> = ({ list, s }) => <ul className="space-y-1">{list.slice(0, 5).map((p) => { const h = heroById(s, p.heroId); return <li key={p.id} className="plate flex items-center gap-2 rounded p-1 text-xs">{h ? <NpcPortrait h={h} w={30} /> : <Users size={16} />}<span className="trunc flex-1">{partyLabel(p)}</span><b className="tabular-nums">{p.size}</b></li>; })}{list.length > 5 && <li className="text-[11px] text-[#B8AA92]">+{list.length - 5}</li>}</ul>;

/** A fight already under way, or a town with an enemy camped before it: whose side, if any? */
export const MeetingDialog: React.FC = () => {
  const { s } = useGame();
  const m = s.meeting;
  if (!m) return null;
  return m.kind === 'battle' ? <BattleMeeting id={m.id} /> : <SiegeMeeting id={m.id} assault={!!m.assault} />;
};
const BattleMeeting: React.FC<{ id: string }> = ({ id }) => {
  const g = useGame();
  const { s } = g;
  const [warn, setWarn] = useState<'a' | 'b' | null>(null);
  const fb = s.fieldBattles.find((x) => x.id === id);
  const leave = (): void => { g.act((d) => { d.meeting = null; }); };
  if (!fb) return <Modal title={t('meet.over')} onClose={leave} foot={<Btn primary onClick={leave}>{t('ui.continue')}</Btn>}><p className="text-sm">{t('meet.over.d')}</p></Modal>;
  const { a, b } = battleSides(s, fb);
  if (!a.length || !b.length) return <Modal title={t('meet.over')} onClose={leave} foot={<Btn primary onClick={leave}>{t('ui.continue')}</Btn>}><p className="text-sm">{t('meet.over.d')}</p></Modal>;
  const realm = allegiance(s);
  const barred = (l: MapParty[]): boolean => l.some((p) => isOutlaw(p) || atWar(s, realm, p.kingdom));
  const join = (w: 'a' | 'b'): void => {
    const foe = (w === 'a' ? b : a)[0];
    let setup: ActiveBattleSetup | null = null;
    g.act((d) => { const q = d.fieldBattles.find((x) => x.id === id)!; if (!isOutlaw(foe) && foe.kingdom && !atWar(d, realm, foe.kingdom)) provoke(d, foe.kingdom, 'lord', foe); setup = sideSetup(d, q, w); d.meeting = null; });
    if (setup) g.fight(setup, 'encounter');
  };
  const pick = (w: 'a' | 'b'): void => { const foe = (w === 'a' ? b : a)[0]; if (!isOutlaw(foe) && foe.kingdom && !atWar(s, realm, foe.kingdom)) setWarn(w); else join(w); };
  if (warn) { const foe = (warn === 'a' ? b : a)[0]; return <WarWarning realm={foe.kingdom!} what="lord" at={foe} skip={[...a, ...b].map((p) => p.id)} yes="warn.attack" onNo={() => setWarn(null)} onYes={() => join(warn)} />; }
  return (
    <Modal title={t('meet.battle')} wide name="meeting" onClose={leave}>
      <PowerBar a={powerOf(a)} b={powerOf(b)} note={t('meet.men', { a: menOf(a), b: menOf(b) })} />
      <div className="mt-3 grid grid-cols-2 gap-3">
        {([['a', a], ['b', b]] as const).map(([w, l]) => (
          <div key={w}><h3 className="font-serif-display trunc mb-1 text-[13px] text-[#F2D9A2]">{l[0].kingdom ? t(`kingdom.${l[0].kingdom}`) : partyLabel(l[0])}</h3><HostList list={l} s={s} /><Btn primary className="mt-2 w-full" data-side={w} disabled={barred(l)} onClick={() => pick(w)}>{t('meet.help', { who: partyLabel(l[0]) })}</Btn></div>
        ))}
      </div>
      <div className="mt-3 flex justify-end"><Btn onClick={leave}>{t('meet.stay')}</Btn></div>
    </Modal>
  );
};
const SiegeMeeting: React.FC<{ id: string; assault: boolean }> = ({ id, assault }) => {
  const g = useGame();
  const { s } = g;
  const [warn, setWarn] = useState(false);
  const f = townById(s, id);
  const foes = f ? siegeHost(s, f) : [];
  const leave = (): void => { g.act((d) => { d.meeting = null; }); };
  if (!f || !foes.length) return <Modal title={t('meet.over')} onClose={leave} foot={<Btn primary onClick={leave}>{t('ui.continue')}</Btn>}><p className="text-sm">{t('meet.siegeOver')}</p></Modal>;
  const inside = s.currentSettlementId === id;
  const foe = foes[0];
  const sworn = !foe.kingdom || atWar(s, allegiance(s), foe.kingdom);
  const lead = (make: (d: CampaignState) => ActiveBattleSetup, kind: 'encounter' | 'siege'): void => { let setup: ActiveBattleSetup | null = null; g.act((d) => { setup = make(d); d.meeting = null; }); if (setup) g.fight(setup, kind); };
  const relieve = (): void => lead((d) => { const q = townById(d, id)!; if (foe.kingdom && !atWar(d, allegiance(d), foe.kingdom)) provoke(d, foe.kingdom, 'lord', foe); return reliefSetup(d, q); }, 'encounter');
  if (warn) return <WarWarning realm={foe.kingdom!} what="lord" at={f} skip={foes.map((p) => p.id)} yes="warn.attack" onNo={() => setWarn(false)} onYes={relieve} />;
  const choice = (name: string, d: string, on: () => void, o: { primary?: boolean; off?: boolean; id?: string } = {}): React.ReactNode => <button key={name} data-choice={o.id ?? name} disabled={o.off} onClick={on} className={`${o.primary ? 'btn-solmar-primary' : 'btn-solmar'} w-full rounded px-3 py-2 text-left short:py-1`}><b className="font-serif-display block text-[13px]">{t(name)}</b><span className="block text-[11px] leading-snug opacity-85">{d}</span></button>;
  return (
    <Modal title={t(assault ? 'meet.assault' : 'meet.siege', { place: f.name })} wide name="meeting" onClose={assault ? undefined : leave}>
      <div className="grid gap-4 sm:grid-cols-2 short:grid-cols-2">
        <div><PowerBar a={stackPower(garrisonTroops(f)) + partyPower(s)} b={powerOf(foes)} note={t('meet.men', { a: f.garrison + Math.round(f.militia) + getPartyCounts(s.troops).healthy, b: menOf(foes) })} /><h3 className="font-serif-display my-2 text-xs text-[#E0B866]">{t('meet.camp')}</h3><HostList list={foes} s={s} /></div>
        <div className="grid content-start gap-1.5">
          {!inside && choice('meet.relief', t('meet.relief.d'), () => (sworn ? relieve() : setWarn(true)), { primary: true })}
          {!inside && choice('meet.breakIn', t('meet.breakIn.d', { n: Math.round(breakInLoss(s, f) * 100) }), () => { g.act((d) => { const q = townById(d, id)!; breakIn(d, q); d.currentSettlementId = id; d.partyX = q.x + 1; d.partyZ = q.z + 1; }); g.open('town', id); })}
          {inside && assault && choice('meet.defend', t('meet.defend.d'), () => lead((d) => defenceSetup(d, townById(d, id)!), 'siege'), { primary: true })}
          {inside && assault && choice('meet.sendDefend', t('meet.sendDefend.d'), () => { g.act((d) => sendTroops(d, defenceSetup(d, townById(d, id)!))); g.open(null); })}
          {inside && !assault && choice('meet.sally', t('meet.sally.d'), () => lead((d) => reliefSetup(d, townById(d, id)!, 'sally'), 'encounter'), { primary: true })}
          {inside && !assault && choice('meet.wait', t('meet.wait.d'), () => { g.act((d) => { d.meeting = null; d.waitingUntil = absHour(d.clock) + 12; d.clock.speed = 2; }); g.open('town', id); })}
          {inside && choice('meet.parley', t('meet.parley.d', { g: parleyCost(s, f), n: Math.round(parleyChance(s, f) * 100) }), () => { let ok = false; if (s.hero.gold < parleyCost(s, f)) { g.say({ k: 'err.gold' }); return; } g.act((d) => { ok = parley(d, townById(d, id)!); }); g.say({ k: ok ? 'meet.parleyWon' : 'meet.parleyLost' }, ok ? 'good' : 'bad'); }, { off: s.hero.gold < parleyCost(s, f) })}
          {!assault && choice('meet.stay', t('meet.stay.d'), leave)}
        </div>
      </div>
    </Modal>
  );
};

// ---- The hero's own siege ------------------------------------------------------------------

const KINDS: SiegeEngineKind[] = ['ram', 'tower', 'ballista', 'fire_ballista', 'onager', 'fire_onager', 'trebuchet'];
/** Hours of camp life; the caller moves the clock so days still turn over. */
export const SiegeCamp: React.FC<{ onHours: (n: number) => void }> = ({ onHours }) => {
  const g = useGame();
  const { s } = g;
  const [sure, setSure] = useState(false);
  const w = s.siegePrep;
  const f = townById(s, w?.settlementId);
  if (!w || !f) return null;
  const foe = stackPower(w.keep ?? garrisonTroops(f));
  const hosts = attackHosts(s, f);
  const mine = w.keep ? stackPower(keepSquad(s)) : partyPower(s) + powerOf(hosts);
  const rate = workRate(s);
  const lifted = (): void => { g.act((d) => liftSiege(d)); };
  if (w.keep) {
    const guard = w.keep.reduce((v, x) => v + x.count, 0);
    const squad = keepSquad(s).reduce((v, x) => v + x.count, 0);
    return (
      <Modal title={t('siege.keep', { place: f.name })} name="siege-keep">
        <p className="mb-3 text-[13px] leading-relaxed text-[#CDBFA5]">{t('siege.keep.d')}</p>
        <PowerBar a={mine} b={foe} note={t('meet.men', { a: squad + 1, b: guard })} />
        <div className="my-3 flex flex-wrap gap-1.5">{w.keep.map((x) => <span key={x.troopId} className="plate flex items-center gap-1 rounded px-1.5 py-0.5 text-xs"><TroopBadge def={TROOPS[x.troopId]} size={20} />{t(`troop.${x.troopId}`)} <b>{x.count}</b></span>)}</div>
        <p className="text-xs text-[#E8C88A]">{t('siege.keep.outer', { n: num(keepReserves(s, f)), k: KEEP_SQUAD })}</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Btn onClick={() => (sure ? lifted() : setSure(true))}>{t(sure ? 'ui.sure' : 'siege.withdraw')}</Btn>
          <Btn data-keep-send onClick={() => { let fell = false; g.act((d) => { sendTroops(d, keepSetup(d, townById(d, f.id)!)); fell = !d.siegePrep; }); if (fell) g.open('town', f.id); }}>{t('siege.keepSend')}</Btn>
          <Btn primary data-keep-lead onClick={() => g.fight(keepSetup(s, f), 'siege')}><Swords size={14} />{t('siege.keepLead')}</Btn>
        </div>
      </Modal>
    );
  }
  const out = w.engines.filter((e) => e.out).length;
  const breach = w.wallHp < 15 ? 2 : w.wallHp < 45 ? 1 : 0;
  return (
    <Modal title={t('siege.title', { place: f.name })} wide name="siege-camp" onClose={lifted}>
      <div className="grid gap-x-5 gap-y-3 sm:grid-cols-[1fr_1.15fr] short:grid-cols-[1fr_1.15fr]">
        <div>
          <PowerBar a={mine} b={foe} note={t(oddsKey(mine / Math.max(1, foe * 1.5)))} />
          <div className="mt-2 grid grid-cols-2 gap-x-4 text-xs">
            <span className="flex justify-between">{t('siege.garrison')}<b>{w.defenderCount}</b></span><span className="flex justify-between">{t('siege.militia')}<b>{Math.round(w.militiaCount)}</b></span>
            <span className="flex justify-between">{t('siege.walls')}<b>{w.wallsLevel}</b></span><span className="flex justify-between">{t('siege.food')}<b>{t('ui.days', { n: Math.max(0, w.foodDays) })}</b></span>
          </div>
          <div className="mt-2 text-xs"><div className="mb-0.5 flex justify-between"><span className="flex items-center gap-1"><Castle size={12} />{t('siege.wallHp')}</span><b className={breach ? 'num-up' : ''}>{breach ? t('siege.breaches', { n: breach }) : `${Math.round(w.wallHp)}%`}</b></div><Bar v={w.wallHp} max={100} h={7} color="#A08A66" label={t('siege.wallHp')} /></div>
          <div className="mt-2 flex items-center gap-1.5 text-xs"><Shield size={12} />{t('siege.guns')}{w.guns.map((h, i) => <span key={i} className="h-3 w-8 overflow-hidden rounded-sm border border-black bg-black/60" title={`${Math.round(h)}`}><i className="block h-full bg-[#B4524A]" style={{ width: `${Math.max(0, h)}%` }} /></span>)}</div>
          {hosts.length > 0 && <p className="mt-2 text-[11px] text-[#9CC0E6]">{t('siege.allies', { n: menOf(hosts), who: hosts.slice(0, 3).map(partyLabel).join(', ') })}</p>}
          <div className="bronze-inset mt-2 min-h-[58px] rounded p-1.5 text-[11px] leading-snug text-[#CDBFA5]" aria-live="polite">{w.news.length ? w.news.slice(0, 3).map((n, i) => <div key={i} style={{ opacity: 1 - i * 0.25 }}>{msg(n)}</div>) : t('siege.quiet')}</div>
        </div>
        <div>
          <div className="grid gap-1 short:grid-cols-2">
            {KINDS.map((k) => { const have = k === 'ram' ? Number(w.ramBuilt) : k === 'tower' ? w.towers : w.engines.filter((e) => e.kind === k).length; const q = w.works.filter((x) => x.kind === k).length; return (
              <div key={k} className="plate flex items-center gap-2 rounded px-2 py-1"><div className="min-w-0 flex-1"><b className="text-[12px] text-[#F2D9A2]">{t(`siege.${k}`)}</b><div className="text-[10.5px] leading-snug text-[#CDBFA5] short:hidden">{t(`siege.${k}.d`)}{ENGINE_FIRE[k] ? ` ${t('siege.fire', { w: num(ENGINE_FIRE[k]!.wall, 1), g: ENGINE_FIRE[k]!.guns })}` : ''}</div></div><b className="text-xs tabular-nums">{have}{q ? ` +${q}` : ''}</b><Btn small data-build={k} disabled={siegeLimit(s, k)} onClick={() => g.act((d) => queueWork(d, k))}><Hammer size={11} />{t('siege.hours', { n: Math.ceil(ENGINE_HOURS[k] / rate) })}</Btn></div>); })}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs"><span>{t('siege.park', { n: out, m: SLOTS })}</span><Btn small disabled={!w.engines.some((e) => !e.out) || out >= SLOTS} onClick={() => { let n = 0; g.act((d) => { n = deployPark(d); }); if (n) g.say({ k: 'siege.rolled', p: { n } }); }}>{t('siege.deployAll')}</Btn></div>
          <div className="mt-1 flex min-h-8 flex-wrap gap-1">{w.engines.map((e) => <button key={e.id} data-engine={e.id} aria-pressed={e.out} onClick={() => g.act((d) => toggleEngine(d, e.id))} className={`plate plate-hover rounded px-1.5 py-1 text-[11px] ${e.out ? 'plate-on' : 'opacity-75'}`}>{t(`siege.${e.kind}`)} <span className="tabular-nums">{Math.round((e.hp / ENGINE_HP[e.kind]) * 100)}%</span></button>)}{w.works.map((x, i) => <span key={`w${i}`} className="rounded border border-dashed border-[#7A6035] px-1.5 py-1 text-[11px] text-[#B8AA92]">{t(`siege.${x.kind}`)} {t('siege.left', { n: Math.ceil(x.left / rate) })}</span>)}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2 short:mt-1.5">
        <Btn onClick={() => (sure ? lifted() : setSure(true))}>{t(sure ? 'ui.sure' : 'siege.lift')}</Btn>
        <span className="flex-1" />
        <Btn data-hours="1" onClick={() => onHours(1)}>{t('siege.wait', { n: 1 })}</Btn><Btn data-hours="6" onClick={() => onHours(6)}>{t('siege.wait', { n: 6 })}</Btn><Btn data-hours="24" onClick={() => onHours(24)}>{t('siege.wait', { n: 24 })}</Btn>
        <Btn data-siege-send onClick={() => g.act((d) => sendTroops(d, assaultSetup(d, townById(d, w.settlementId)!)))}>{t('siege.auto')}</Btn>
        <Btn primary data-assault onClick={() => g.fight(assaultSetup(s, f), 'siege')}><Swords size={14} />{t('siege.lead')}</Btn>
      </div>
    </Modal>
  );
};
