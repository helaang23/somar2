import { Anchor, Beer, Castle, DoorOpen, Eye, Factory, Footprints, Hammer, Handshake, Moon, Scale, ShieldAlert, Swords, Trophy, Users } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { arenaOdds, arenaSetup, brandish, bribe, bribeChance, buyWorkshop, canTournament, caravanCost, companionCost, embark, enter, fineFor, hireCompanion, hireCost, leave, openSlots, payFine, entryBlock, prizeOf, ransomAll, recruit, sellWorkshop, smuggle, sneakChance, sneakIn, startCaravan, submitArrest, tavernGuests, volunteerPool } from '../../core/actions';
import { powerLabel, ransomValue } from '../../core/battleOutcome';
import { absHour } from '../../core/clock';
import { homeDistrict } from '../../core/walk';
import { peopleOf } from '../../core/dialogue';
import { profilePower, stackPower } from '../../game/combatMath';
import { heroFighter } from '../../core/battleOutcome';
import { buyPrice } from '../../core/economy';
import { atWar, allegiance, caravanLimit, companionLimit, garrisonCost, getPartyCapacity, getPartyCounts, heroById, hostileTo, kingdomOf, townById, workshopLimit, workshopProfit } from '../../core/gameState';
import { ITEMS, WORKSHOP_TYPES } from '../../data/items';
import { buyShip, fitModule, paintRoof, repairCost, repairShip, shipPrice, shipStats, yardCap, yardStock } from '../../core/ship';
import { EMBARK_FEE, SHIPS, SHIP_MODULES, SHIP_ROOFS, canEmbark } from '../../data/naval';
import { TROOPS } from '../../data/troops';
import type { Msg, NpcHero, SettlementDef } from '../../data/types';
import { num, signed, t } from '../../i18n/translations';
import { useGame, type Panel } from '../game';
import { BoardGame } from '../BoardGames';
import { ItemIcon, ItemTile } from '../ItemIcon';
import { BannerCrest, Bar, Btn, Coin, Gold, Head, HelpButton, Modal, NpcPortrait, RelationBar, Screen, Stat, Tip, Traits } from '../kit';
import { PlaceBanner, TroopBadge } from '../ui/Marks';
import { openSiege, provoke, raidSetup } from '../../core/war';
import { WarWarning, sendTroops } from './WarScreens';
import { itemName } from './InventoryScreen';

const useHere = (): SettlementDef | undefined => { const { s } = useGame(); return townById(s, s.currentSettlementId); };
export const PlaceHead: React.FC<{ f: SettlementDef }> = ({ f }) => {
  const { s } = useGame();
  const k = kingdomOf(s, f.ownerKingdom);
  return (
    <div className="relative h-28 shrink-0 overflow-hidden rounded-t border-b border-[#7A6035] short:h-14">
      <PlaceBanner f={f} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#1B140E] via-transparent to-transparent" />
      <div className="absolute bottom-1.5 left-3 right-3 flex items-end gap-2">
        {k && <BannerCrest banner={k.banner} width={30} height={39} className="shrink-0 short:h-7 short:w-6" />}
        <div className="min-w-0 flex-1"><h1 className="font-serif-display trunc shade text-xl font-bold text-[#F6E2B2] short:text-sm">{f.name}</h1><div className="trunc shade text-[11px] text-[#E8D9B8]">{t(`place.${f.type}`)} · {t(`kingdom.${f.ownerKingdom}`)}</div></div>
      </div>
    </div>
  );
};

/** At the gate, or inside. */
export const TownMenu: React.FC<{ id: string }> = ({ id }) => {
  const g = useGame();
  const { s, act } = g;
  const f = townById(s, id)!;
  const inside = s.currentSettlementId === id;
  const [ask, setAsk] = useState<null | 'arrest' | 'raid' | 'raidSea' | 'siege' | 'crime'>(null);
  const crime = s.crime[f.ownerKingdom] ?? 0;
  const blocked = entryBlock(s, f);
  const mine = f.ownerClanId === 'player' || (!!allegiance(s) && allegiance(s) === f.ownerKingdom);
  const peace = !atWar(s, allegiance(s), f.ownerKingdom);
  const resting = s.waitingUntil > absHour(s.clock);
  const harbour = f.type === 'port' || f.shipyardLevel > 0 || (f.type === 'village' && s.partyOnShip);
  /** The first blow against a realm at peace is a declaration of war, and is counted before the fight begins. */
  const siege = (): void => { setAsk(null); act((d) => { const q = townById(d, id)!; if (peace) provoke(d, q.ownerKingdom, q.type === 'castle' ? 'castle' : 'town', q); d.currentSettlementId = null; openSiege(d, id); }); g.open(null); };
  const raid = (how: 'lead' | 'send', sea: boolean): void => {
    setAsk(null);
    let setup: ReturnType<typeof raidSetup> | null = null;
    act((d) => { const q = townById(d, id)!; if (peace) provoke(d, q.ownerKingdom, 'village', q); setup = raidSetup(d, q, sea); d.currentSettlementId = null; if (how === 'send') sendTroops(d, setup); });
    g.open(null);
    if (how === 'lead' && setup) g.fight(setup, 'encounter');
  };
  useEffect(() => { if (!inside && !blocked) { act((d) => enter(d, id)); g.tut('enterPlace'); } }, [id]);
  const city = f.type === 'town' || f.type === 'port';
  const go = (p: Panel, icon: React.ReactNode, name: string, tut?: string, show = true): React.ReactNode => show && (
    <button key={p} data-go={p} data-tut={tut} onClick={() => g.open(p)} className="plate plate-hover flex min-h-12 items-center gap-2.5 rounded px-3 py-1.5 text-left short:min-h-9 short:px-2">
      <span className="shrink-0 text-[#E0B866]">{icon}</span><span className="min-w-0"><b className="font-serif-display trunc block text-[13px] text-[#F2D9A2] short:text-xs">{t(`town.${name}`)}</b><span className="trunc block text-[11px] text-[#B8AA92] short:hidden">{t(`town.${name}.d`)}</span></span>
    </button>
  );
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-2" data-screen="town">
      <div className="bronze-frame-solid flex max-h-full w-full max-w-[720px] flex-col rounded">
        <div className="relative"><PlaceHead f={f} /><div className="absolute right-2 top-2 flex gap-1.5"><HelpButton topic="town" /></div></div>
        {inside ? (
          <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto p-3 short:p-2">
            <div className="mb-2 grid grid-cols-4 gap-x-4 text-xs short:mb-1">
              <Stat k={t('fief.prosperity')} v={num(f.prosperity)} /><Stat k={t('fief.security')} v={num(f.security)} /><Stat k={t('fief.garrison')} v={num(f.garrison + f.militia)} /><Stat k={t('fief.food')} v={num(f.food)} />
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {go('market', <Scale size={19} />, 'market', 'open-market')}
              {go('notables', <Users size={19} />, 'recruit', 'open-recruit', f.notables.length > 0)}
              {go('tavern', <Beer size={19} />, 'tavern', 'open-tavern', city)}
              {go('arena', <Trophy size={19} />, 'arena', undefined, city)}
              {go('forge', <Hammer size={19} />, 'forge', undefined, f.type !== 'village')}
              {go('keep', <Castle size={19} />, 'keep', undefined, f.type !== 'village')}
              {go('quarter', <Factory size={19} />, 'quarter', undefined, city)}
              {go('port', <Anchor size={19} />, 'port', undefined, f.shipyardLevel > 0)}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#7A6035]/50 pt-2.5 short:mt-1.5 short:pt-1.5">
              <Btn primary data-walk-in onClick={() => g.open('walk', homeDistrict(f))}><Footprints size={13} />{t(`town.walk.${f.type === 'port' ? 'town' : f.type}`)}</Btn>
              <Btn onClick={() => act((d) => { if (resting) { d.waitingUntil = 0; d.clock.speed = 0; } else { d.waitingUntil = absHour(d.clock) + (24 - ((d.clock.hour + 16) % 24)); d.clock.speed = 2; } })} data-wait><Moon size={13} />{resting ? t('town.waiting', { h: String(Math.floor(s.clock.hour)).padStart(2, '0') }) : t('town.wait')}</Btn>
              {f.siege && f.siege.by !== 'player' && <Btn primary data-meeting onClick={() => act((d) => { d.meeting = { kind: 'siege', id }; })}><Swords size={13} />{t('town.besieged')}</Btn>}
              <Btn onClick={() => setAsk('crime')} data-shadow><Eye size={13} />{t('town.shadow')}</Btn>
              <span className="flex-1" />
              <Btn primary tut="leave-town" data-leave onClick={() => { act(leave); g.open(null); }}><DoorOpen size={14} />{t('town.leave')}</Btn>
            </div>
          </div>
        ) : (
          <div className="p-4 short:p-2.5">
            <p className="mb-3 text-[13px] leading-relaxed text-[#CDBFA5]">{t(`gate.${blocked ?? 'open'}`, { n: Math.ceil((f.bannedUntil ?? 0) - absHour(s.clock)), place: f.name, realm: `@kingdom.${f.ownerKingdom}` })}</p>
            {blocked && (
              <div className="flex flex-wrap gap-2">
                {blocked === 'crime' && <><Btn onClick={() => act((d) => payFine(d, f.ownerKingdom))}><Coin />{t('gate.fine', { n: fineFor(s, f.ownerKingdom) })}</Btn><Btn onClick={() => act((d) => bribe(d, f.ownerKingdom), { k: 'gate.bribed' })}>{t('gate.bribe', { n: Math.round(fineFor(s, f.ownerKingdom) * 0.45) + 20, c: Math.round(bribeChance(s) * 100) })}</Btn></>}
                {blocked !== 'banned' && <Btn onClick={() => act((d) => sneakIn(d, id))}>{t('gate.sneak', { c: Math.round(sneakChance(s) * 100) })}</Btn>}
                {blocked === 'enemy' && <Btn primary data-besiege onClick={() => (peace ? setAsk('siege') : siege())}><Swords size={14} />{t('gate.siege')}</Btn>}
                <Btn onClick={() => g.open(null)}>{t('town.leave')}</Btn>
              </div>
            )}
          </div>
        )}
      </div>
      {ask === 'crime' && (
        <Modal title={t('town.shadow')} onClose={() => setAsk(null)}>
          <div className="mb-3"><div className="mb-1 flex justify-between text-xs"><span>{t('crime.level', { realm: `@kingdom.${f.ownerKingdom}` })}</span><b className="tabular-nums">{crime}/100</b></div><Bar v={crime} color="#C8655B" h={8} label={t('crime.level', { realm: `@kingdom.${f.ownerKingdom}` })} /></div>
          <div className="grid gap-2">
            {crime > 0 && <Offer name={t('crime.pay')} d={t('crime.pay.d')} act={<Btn small onClick={() => act((x) => payFine(x, f.ownerKingdom))}><Coin size={11} />{num(fineFor(s, f.ownerKingdom))}</Btn>} />}
            {f.type !== 'village' && <Offer name={t('crime.draw')} d={t('crime.draw.d', { n: s.guardWarnings })} act={<Btn small data-brandish onClick={() => { let r = ''; act((d) => { r = brandish(d); }); if (r === 'arrest') setAsk('arrest'); else g.say({ k: `crime.${r}` }, 'bad'); }}>{t('crime.do')}</Btn>} />}
            {f.type !== 'village' && <Offer name={t('crime.smuggle')} d={t('crime.smuggle.d', { c: Math.round(Math.min(95, 45 + s.hero.skills.roguery.level * 0.5)) })} act={<Btn small onClick={() => act(smuggle)}>{t('crime.do')}</Btn>} />}
            {f.type === 'village' && <Offer name={t('crime.raid')} d={t('crime.raid.d')} act={<Btn small data-raid onClick={() => setAsk('raid')}>{t('crime.do')}</Btn>} />}
            {f.type === 'village' && harbour && s.ownsShip && g.settings.warSailsNaval && <Offer name={t('crime.coast')} d={t('crime.coast.d')} act={<Btn small data-raid-sea onClick={() => setAsk('raidSea')}>{t('crime.do')}</Btn>} />}
            {f.type !== 'village' && !mine && <Offer name={t('crime.siege')} d={t('crime.siege.d')} act={<Btn small data-siege-neutral onClick={() => (peace ? setAsk('siege') : siege())}>{t('gate.siege')}</Btn>} />}
          </div>
        </Modal>
      )}
      {ask === 'siege' && <WarWarning realm={f.ownerKingdom} what={f.type === 'castle' ? 'castle' : 'town'} at={f} yes="warn.siege" onNo={() => setAsk(null)} onYes={siege} />}
      {(ask === 'raid' || ask === 'raidSea') && <Modal title={t('crime.raid')} onClose={() => setAsk(null)} foot={<><Btn onClick={() => setAsk(null)}>{t('ui.cancel')}</Btn><Btn data-raid-send onClick={() => raid('send', ask === 'raidSea')}>{t('enc.auto')}</Btn><Btn primary data-raid-lead onClick={() => raid('lead', ask === 'raidSea')}>{t('crime.raidYes')}</Btn></>}><p className="text-[13px] leading-relaxed text-[#CDBFA5]">{t('crime.raidAsk', { place: f.name })}</p></Modal>}
      {ask === 'arrest' && <ArrestModal f={f} onEnd={() => setAsk(null)} />}
    </div>
  );
};
/** The watch has had enough: pay, or fight a way out. */
export const ArrestModal: React.FC<{ f: SettlementDef; onEnd: () => void }> = ({ f, onEnd }) => {
  const g = useGame();
  const { s, act } = g;
  return (
    <Modal title={t('crime.arrest')} foot={<><Btn data-submit onClick={() => { onEnd(); act(submitArrest); g.open(null); }}>{t('crime.submit')}</Btn><Btn primary data-resist onClick={() => { onEnd(); g.fight({ ground: 'street', ...arenaSetup(s, 0, f.id), title: { k: 'battle.brawl' }, enemyName: '@crime.watch', enemyTroops: [{ troopId: `${f.originalCulture}_t2_foot`, count: 3, wounded: 0 }] }, 'brawl'); }}><ShieldAlert size={14} />{t('crime.resist')}</Btn></>}>
      <p className="text-[13px] leading-relaxed text-[#CDBFA5]">{t('crime.arrest.d', { n: fineFor(s, f.ownerKingdom) })}</p>
    </Modal>
  );
};
const Offer: React.FC<{ name: string; d: string; act: React.ReactNode }> = ({ name, d, act }) => <div className="plate flex items-center gap-3 rounded p-2.5"><div className="min-w-0 flex-1"><b className="text-[13px] text-[#F2D9A2]">{name}</b><div className="text-[11px] leading-snug text-[#CDBFA5]">{d}</div></div>{act}</div>;

const PersonRow: React.FC<{ h: NpcHero; sub: string; children?: React.ReactNode; onTalk: () => void }> = ({ h, sub, children, onTalk }) => (
  <div className="plate rounded p-2.5" data-person={h.id}>
    <div className="flex gap-3">
      <button onClick={onTalk} aria-label={t('ui.talkTo', { name: h.name })}><NpcPortrait h={h} w={62} /></button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2"><b className="font-serif-display trunc text-[13px] text-[#F2D9A2]">{h.name}</b></div>
        <div className="trunc text-[11px] text-[#B8AA92]">{sub}</div>
        <RelationBar v={h.relation} className="mt-1" />
        <div className="mt-1 flex items-center justify-between gap-2"><Traits traits={h.traits} /><Btn small data-talk={h.id} onClick={onTalk}>{t('ui.talk')}</Btn></div>
      </div>
    </div>
    {children}
  </div>
);

export const Notables: React.FC = () => {
  const g = useGame();
  const { s, act } = g;
  const f = useHere();
  useEffect(() => { if (f && !f.volunteers) act((d) => { volunteerPool(d, townById(d, f.id)!); }); }, [f?.id]);
  if (!f) return null;
  const pool = f.volunteers ?? [];
  const c = getPartyCounts(s.troops);
  return (
    <Screen title={t('town.recruit')} topic="notables" icon={<Users size={20} className="text-[#E0B866]" />} right={<><span className="text-xs tabular-nums">{t('hud.party')} {c.total + 1}/{getPartyCapacity(s)}</span><Gold n={s.hero.gold} className="text-sm" /></>}>
      <div className="solmar-scroll h-full overflow-y-auto p-3 short:p-2">
        <p className="mx-auto mb-2 max-w-5xl text-xs text-[#CDBFA5]">{t('notable.lead')}</p>
        <div className="mx-auto grid max-w-5xl gap-2.5 md:grid-cols-2">
          {f.notables.map((n) => {
            const h = heroById(s, n.id);
            if (!h) return null;
            const slots = openSlots(s, n.id, f.ownerKingdom);
            return (
              <PersonRow key={n.id} h={h} sub={`${t(`person.${n.role}`)} · ${t('notable.power', { n: n.power })}`} onTalk={() => g.talk(n.id, { settlementId: f.id })}>
                <div className="mt-2 grid grid-cols-5 gap-1.5 border-t border-[#5B4728] pt-2">
                  {[0, 1, 2, 3, 4].map((slot) => {
                    const all = pool.map((v, i) => ({ v, i })).filter((x) => x.v.notableId === n.id);
                    const it = all[slot];
                    if (!it) return <span key={slot} className="bronze-inset flex h-[74px] items-center justify-center rounded text-[11px] text-[#8A7B63] short:h-14">—</span>;
                    const def = TROOPS[it.v.troopId];
                    const locked = slot >= slots;
                    return (
                      <Tip key={slot} block body={<><b className="text-[#F2D9A2]">{t(`troop.${def.id}`)}</b><br />{t(`arch.${def.archetype}`)} · {t('ui.tier', { n: def.tier })}<br />{t('notable.stats', { hp: def.hp, a: def.armor, s: def.skill })}<br />{t('party.wage')}: {def.wage}{locked && <><br /><span className="num-down">{t('notable.locked', { n: (slot - slots + 1) * 15 })}</span></>}</>}>
                        <button data-tut={locked ? undefined : 'hire'} data-hire={locked ? undefined : it.i} disabled={locked} onClick={() => { if (act((d) => recruit(d, it.i))) g.tut('recruit'); }} className={`flex w-full flex-col items-center gap-0.5 rounded py-1 ${locked ? 'bronze-inset opacity-45' : 'btn-solmar'}`}>
                          <TroopBadge def={def} size={30} /><span className="flex items-center gap-0.5 text-[11px] tabular-nums">{locked ? '🔒' : <><Coin size={10} />{hireCost(def.id)}</>}</span>
                        </button>
                      </Tip>
                    );
                  })}
                </div>
              </PersonRow>
            );
          })}
        </div>
      </div>
    </Screen>
  );
};

// ---- Tavern --------------------------------------------------------------------------------

export const Tavern: React.FC = () => {
  const g = useGame();
  const { s, act } = g;
  const f = useHere();
  const [game, setGame] = useState(false);
  useEffect(() => { g.tut('tavern'); }, []);
  if (!f) return null;
  const guests = tavernGuests(s, f);
  const hired = s.companions.filter((c) => c.recruited).length;
  const lords = s.heroes.filter((h) => h.captiveOf === 'player');
  const ransom = s.captives.reduce((v, x) => v + ransomValue(s, x.troopId) * x.count, 0) + lords.length * 1200;
  return (
    <Screen title={t('town.tavern')} topic="tavern" icon={<Beer size={20} className="text-[#E0B866]" />} right={<Gold n={s.hero.gold} className="text-sm" />}>
      <div className="solmar-scroll h-full overflow-y-auto p-3 short:p-2">
        <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[1.5fr_1fr]">
          <section>
            <Head right={`${hired}/${companionLimit(s)}`}>{t('tavern.companions')}</Head>
            {guests.length === 0 && <p className="plate rounded p-3 text-xs text-[#CDBFA5]">{t('tavern.none')}</p>}
            <div className="grid gap-2">
              {guests.map((c) => {
                const h = heroById(s, c.id);
                if (!h) return null;
                return (
                  <PersonRow key={c.id} h={h} sub={t(`companion.epithet.${c.id}`)} onTalk={() => g.talk(c.id, { settlementId: f.id })}>
                    <p className="mt-1.5 text-[11px] leading-snug text-[#CDBFA5]">{t(`companion.bio.${c.id}`)}</p>
                    <div className="mt-1.5 flex items-center justify-between gap-2"><div className="flex min-w-0 flex-wrap gap-1">{Object.entries(c.skills).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => <span key={k} className="rounded bg-black/35 px-1.5 py-0.5 text-[11px] tabular-nums">{t(`skill.${k}`)} {v}</span>)}</div><Btn small primary data-hire-companion={c.id} onClick={() => act((d) => hireCompanion(d, c.id))}><Coin size={11} />{t('tavern.hire', { n: companionCost(s, c.id) })}</Btn></div>
                  </PersonRow>
                );
              })}
            </div>
          </section>
          <section className="space-y-3">
            <div>
              <Head>{t('tavern.broker')}</Head>
              <div className="plate rounded p-3">
                <p className="mb-2 text-xs leading-snug text-[#CDBFA5]">{t(s.captives.length || lords.length ? 'tavern.broker.d' : 'tavern.broker.none')}</p>
                {s.captives.map((x) => <div key={x.troopId} className="flex items-center gap-2 py-0.5 text-xs"><TroopBadge def={TROOPS[x.troopId]} size={18} /><span className="trunc flex-1">{t(`troop.${x.troopId}`)}</span><span className="tabular-nums">{x.count} × {ransomValue(s, x.troopId)}</span></div>)}
                {lords.map((h) => <div key={h.id} className="flex items-center gap-2 py-0.5 text-xs"><NpcPortrait h={h} w={22} crest={false} /><span className="trunc flex-1">{h.name}</span><span className="tabular-nums">{num(1200)}</span></div>)}
                <Btn className="mt-2 w-full" disabled={!ransom} onClick={() => act((d) => ({ k: 'tavern.ransomed', p: { n: ransomAll(d) } }))}><Coin />{t('tavern.ransom', { n: ransom })}</Btn>
              </div>
            </div>
            <div>
              <Head>{t('tavern.board')}</Head>
              <div className="plate rounded p-3"><p className="mb-2 text-xs leading-snug text-[#CDBFA5]">{t('tavern.board.d')}</p><Btn className="w-full" data-board disabled={s.hero.gold < 25} data-game onClick={() => setGame(true)}>{t('tavern.play', { n: 25 })}</Btn></div>
            </div>
          </section>
        </div>
      </div>
      {game && <BoardGame culture={f.originalCulture} onEnd={(won) => { setGame(false); act((d) => { d.hero.gold += won ? 25 : won === null ? 0 : -25; }, { k: won ? 'tavern.won' : won === null ? 'tavern.drawn' : 'tavern.lost', p: { n: 25 } }); }} />}
    </Screen>
  );
};

/** Three spears: line up three on a wheel of nine, then slide. Small, quick and fully played out. */
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const NEAR: number[][] = [[1, 3, 4], [0, 2, 4], [1, 5, 4], [0, 6, 4], [0, 1, 2, 3, 5, 6, 7, 8], [2, 8, 4], [3, 7, 4], [6, 8, 4], [5, 7, 4]];
type Cell = 0 | 1 | 2;
const winner = (b: Cell[]): Cell => { const l = LINES.find(([x, y, z]) => b[x] && b[x] === b[y] && b[y] === b[z]); return l ? b[l[0]] : 0; };
function moves(b: Cell[], me: Cell): Cell[][] {
  const mine = b.flatMap((v, i) => (v === me ? [i] : []));
  const free = b.flatMap((v, i) => (v ? [] : [i]));
  const put = (from: number, to: number): Cell[] => { const n = [...b]; if (from >= 0) n[from] = 0; n[to] = me; return n; };
  return mine.length < 3 ? free.map((i) => put(-1, i)) : mine.flatMap((i) => NEAR[i].filter((j) => !b[j]).map((j) => put(i, j)));
}
function score(b: Cell[], turn: Cell, depth: number): number {
  const w = winner(b);
  if (w) return w === 2 ? 10 + depth : -10 - depth;
  if (!depth) return 0;
  const n = moves(b, turn);
  if (!n.length) return 0;
  const v = n.map((x) => score(x, turn === 1 ? 2 : 1, depth - 1));
  return turn === 2 ? Math.max(...v) : Math.min(...v);
}
export const ThreeSpears: React.FC<{ onEnd: (won: boolean | null) => void }> = ({ onEnd }) => {
  const [b, setB] = useState<Cell[]>(Array(9).fill(0));
  const [pick, setPick] = useState<number | null>(null);
  const [turn, setTurn] = useState(0);
  const w = winner(b);
  const over = w !== 0 || turn >= 40;
  const reply = (n: Cell[]): void => {
    setPick(null);
    if (winner(n)) { setB(n); return; }
    const opts = moves(n, 2).map((x) => ({ x, v: score(x, 1, 2) + Math.random() * 2.5 })).sort((x, y) => y.v - x.v);
    setB(opts[0]?.x ?? n);
    setTurn((v) => v + 1);
  };
  const tap = (i: number): void => {
    if (over) return;
    const mine = b.filter((v) => v === 1).length;
    if (mine < 3) { if (!b[i]) { const n = [...b]; n[i] = 1; reply(n); } return; }
    if (b[i] === 1) { setPick(i); return; }
    if (pick !== null && !b[i] && NEAR[pick].includes(i)) { const n = [...b]; n[pick] = 0; n[i] = 1; reply(n); }
  };
  const at = (i: number): [number, number] => [30 + (i % 3) * 70, 30 + Math.floor(i / 3) * 70];
  return (
    <Modal title={t('board.title')} name="board" onClose={() => onEnd(over ? (w === 1 ? true : w === 2 ? false : null) : false)} foot={over ? <Btn primary onClick={() => onEnd(w === 1 ? true : w === 2 ? false : null)}>{t(w === 1 ? 'board.win' : w === 2 ? 'board.lose' : 'board.draw')}</Btn> : undefined}>
      <div className="flex flex-wrap items-center justify-center gap-5">
        <svg viewBox="0 0 200 200" className="h-56 w-56 short:h-44 short:w-44" role="group" aria-label={t('board.title')}>
          <rect width={200} height={200} rx={6} fill="#6B4A28" stroke="#C9A45C" strokeWidth={3} /><g stroke="#2A1A0E" strokeWidth={3}>{NEAR.flatMap((v, i) => v.filter((j) => j > i).map((j) => <line key={`${i}${j}`} x1={at(i)[0]} y1={at(i)[1]} x2={at(j)[0]} y2={at(j)[1]} />))}</g>
          {b.map((v, i) => <g key={i} onClick={() => tap(i)} style={{ cursor: 'pointer' }}><circle cx={at(i)[0]} cy={at(i)[1]} r={20} fill={v === 1 ? '#EBC266' : v === 2 ? '#7A2D2A' : '#3A2616'} stroke={pick === i ? '#FFF' : '#1A0F08'} strokeWidth={pick === i ? 4 : 2} />{v !== 0 && <path d={`M${at(i)[0]} ${at(i)[1] - 11} L${at(i)[0] + 4} ${at(i)[1]} L${at(i)[0]} ${at(i)[1] + 11} L${at(i)[0] - 4} ${at(i)[1]}Z`} fill="#1A0F08" />}</g>)}
        </svg>
        <p className="max-w-52 text-xs leading-relaxed text-[#CDBFA5]">{t('board.rules')}</p>
      </div>
    </Modal>
  );
};

// ---- Arena ---------------------------------------------------------------------------------

export const Arena: React.FC = () => {
  const g = useGame();
  const { s } = g;
  const f = useHere();
  const [bet, setBet] = useState(0);
  if (!f) return null;
  const mine = profilePower(heroFighter(s));
  const open = canTournament(s, f.id);
  const max = Math.min(150, s.hero.gold);
  const odds = [1, 2, 3, 4].map((r) => arenaOdds(mine, r));
  const prize = prizeOf(s, f);
  const board = Object.entries(s.champions ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <Screen title={t('town.arena')} topic="arena" icon={<Trophy size={20} className="text-[#E0B866]" />} right={<Gold n={s.hero.gold} className="text-sm" />}>
      <div className="solmar-scroll h-full overflow-y-auto p-3 short:p-2">
        <div className="mx-auto grid max-w-5xl gap-4 md:grid-cols-[1fr_1.6fr]">
          <section>
            <Head>{t('arena.practice')}</Head>
            <div className="plate rounded p-3">
              <p className="mb-3 text-xs leading-relaxed text-[#CDBFA5]">{t('arena.practice.d')}</p>
              <Btn className="w-full" data-practice onClick={() => g.fight(arenaSetup(s, 0, f.id), 'practice')}><Swords size={14} />{t('arena.practiceGo')}</Btn>
            </div>
            <Head className="mt-3">{t('arena.board')}</Head>
            <ol className="plate rounded p-2.5 text-xs" data-board>{board.length ? board.map(([who, n], i) => <li key={who} className="flex justify-between border-b border-[#5B4728]/40 py-1 last:border-0"><span className="trunc">{i + 1}. {who}</span><b className={`tabular-nums ${who === s.hero.name ? 'num-up' : 'text-[#E0B866]'}`}>{t('arena.wins', { n })}</b></li>) : <li className="text-[#B8AA92]">{t('arena.boardEmpty')}</li>}</ol>
          </section>
          <section>
            <Head right={open ? undefined : t('arena.closed')}>{t('arena.tournament')}</Head>
            <div className="plate rounded p-3">
              <div className="mb-3 grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((r) => {
                  const su = arenaSetup(s, r, f.id);
                  return (
                    <Tip key={r} block body={t('arena.oddsTip', { n: odds[r - 1] })}>
                      <div className="bronze-inset rounded p-1.5 text-center"><div className="text-[11px] text-[#B8AA92]">{t(`arena.round${r}`)}</div><div className="my-1 flex justify-center gap-0.5">{su.enemyTroops.flatMap((x) => Array.from({ length: x.count }, (_, i) => <TroopBadge key={x.troopId + i} def={TROOPS[x.troopId]} size={18} />))}</div><b className="text-xs tabular-nums text-[#F2D9A2]">×{num(odds[r - 1], 2)}</b><div className="trunc text-[11px] text-[#CDBFA5]">{t(powerLabel((mine + stackPower(su.playerTroops)) / Math.max(1, stackPower(su.enemyTroops))))}</div></div>
                    </Tip>
                  );
                })}
              </div>
              <div className="mb-3 flex items-center gap-3"><ItemTile item={ITEMS[prize]} size={52} /><div className="min-w-0 text-xs"><div className="text-[#B8AA92]">{t('arena.prize')}</div><b className="text-[#F2D9A2]">{itemName(ITEMS[prize])}</b><div className="text-[#CDBFA5]">{t('arena.prize.d')}</div></div></div>
              <div className="mb-3"><div className="mb-1 text-xs text-[#CDBFA5]">{t('arena.bet')}</div><div className="flex flex-wrap gap-1.5">{[0, 25, 50, 100, 150].map((n) => <button key={n} data-bet={n} disabled={n > max} aria-pressed={bet === n} onClick={() => setBet(n)} className={`plate plate-hover min-h-8 rounded px-3 text-xs tabular-nums disabled:opacity-40 ${bet === n ? 'plate-on' : ''}`}>{n || t('arena.noBet')}</button>)}</div>{bet > 0 && <div className="mt-1 text-[11px] text-[#E8C88A]">{t('arena.pays', { a: Math.round(bet * odds[0]), b: Math.round(bet * odds[3]) })}</div>}</div>
              <Btn primary className="w-full" data-tournament disabled={!open} onClick={() => g.fight(arenaSetup(s, 1, f.id), 'tournament', { bet })}><Trophy size={14} />{t(open ? 'arena.enter' : 'arena.wait')}</Btn>
            </div>
          </section>
        </div>
      </div>
    </Screen>
  );
};

// ---- Keep, port and craft quarter ----------------------------------------------------------

export const Keep: React.FC = () => {
  const g = useGame();
  const { s, act } = g;
  const f = useHere();
  if (!f) return null;
  const people = peopleOf(s, f);
  const mine = f.ownerClanId === 'player';
  const spouse = heroById(s, s.hero.spouseId);
  return (
    <Screen title={t('town.keep')} topic="keep" icon={<Castle size={20} className="text-[#E0B866]" />}>
      <div className="solmar-scroll h-full overflow-y-auto p-3 short:p-2">
        <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[1.6fr_1fr]">
          <section>
            <Head right={people.length}>{t('keep.court')}</Head>
            {!people.length && !(spouse && mine) && <p className="plate rounded p-3 text-xs leading-relaxed text-[#CDBFA5]">{t('keep.none')}</p>}
            <div className="grid gap-2 md:grid-cols-2">{[...(spouse && mine ? [spouse] : []), ...people].map((h) => <PersonRow key={h.id} h={h} sub={`${t(`person.${h.role}`)} · ${t('ui.years', { n: h.age })}${!h.married ? ` · ${t('ency.unmarried')}` : ''}`} onTalk={() => g.talk(h.id, { settlementId: f.id })} />)}</div>
          </section>
          <section>
            <Head>{t('keep.state')}</Head>
            <div className="plate rounded p-3">
              {(['loyalty', 'security'] as const).map((k) => <div key={k} className="mb-2"><Stat k={t(`fief.${k}`)} v={num(f[k])} /><Bar v={f[k]} color={f[k] < 35 ? '#C8655B' : '#89C268'} label={t(`fief.${k}`)} /></div>)}
              <Stat k={t('fief.garrison')} v={num(f.garrison)} /><Stat k={t('fief.militia')} v={num(f.militia)} /><Stat k={t('fief.prosperity')} v={num(f.prosperity)} />{mine && <Stat k={t('fief.garrisonPay')} v={num(garrisonCost(s, f))} />}
              {mine && <Btn className="mt-2 w-full" onClick={() => g.open('clan', `fief:${f.id}`)}>{t('keep.manage')}</Btn>}
              {!mine && f.governorName && <Stat k={t('fief.governor')} v={f.governorName} />}
            </div>
            <Head className="mt-3">{t('keep.buildings')}</Head>
            <div className="grid grid-cols-2 gap-1.5">{f.buildings.map((b) => <div key={b.id} className="bronze-inset rounded px-2 py-1 text-xs"><div className="trunc">{t(`building.${b.id}`)}</div><div className="text-[#E0B866]">{'◆'.repeat(b.level)}<span className="text-[#5B4728]">{'◆'.repeat(b.maxLevel - b.level)}</span></div></div>)}</div>
          </section>
        </div>
      </div>
    </Screen>
  );
};

export const Port: React.FC = () => {
  const g = useGame();
  const [slot, setSlot] = useState('rig');
  const { s, act } = g;
  const f = useHere();
  if (!f) return null;
  const can = canEmbark(s) && g.settings.warSailsNaval;
  const stock = yardStock(structuredClone(s), f);
  const st = shipStats(s);
  const slots = [...new Set(SHIP_MODULES.map((m) => m.slot))];
  return (
    <Screen title={t('town.port')} topic="port" icon={<Anchor size={20} className="text-[#E0B866]" />} right={<Gold n={s.hero.gold} className="text-sm" />}>
      <div className="solmar-scroll h-full overflow-y-auto p-3 short:p-2">
        <div className="mx-auto max-w-5xl">
          <p className="mb-3 text-xs leading-relaxed text-[#CDBFA5]">{t('port.lead')} {t('port.stock', { n: stock.length, m: yardCap(f), lvl: f.shipyardLevel })}</p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
            {[...new Set(stock)].sort((a, b) => SHIPS[a].price - SHIPS[b].price).map((id) => {
              const p = SHIPS[id];
              const cost = shipPrice(s, id);
              return (
                <div key={id} data-hull={id} className="plate rounded p-2.5">
                  <ShipArt id={p.model} /><b className="font-serif-display text-[13px] text-[#F2D9A2]">{t(`ship.${id}`)}</b><span className="ml-1.5 text-[11px] text-[#B8AA92]">{t(`shipcls.${p.cls}`)} ×{stock.filter((x) => x === id).length}</span>
                  <p className="mb-1 min-h-8 text-[11px] leading-snug text-[#CDBFA5]">{t(`ship.${id}.d`)}</p>
                  <div className="grid grid-cols-2 gap-x-3"><Stat k={t('port.hull')} v={num(p.hull)} /><Stat k={t('st.speed')} v={num(p.speed, 1)} /><Stat k={t('port.crew')} v={num(p.crew)} /><Stat k={t('port.cargo')} v={num(p.cargo)} /></div>
                  <Btn small className="mt-1.5 w-full" disabled={s.hero.gold < cost} onClick={() => act((d) => buyShip(d, d.settlements.find((x) => x.id === f.id)!, id))}><Coin size={11} />{num(cost)}</Btn>
                </div>
              );
            })}
            {!stock.length && <p className="plate col-span-full rounded p-3 text-xs">{t('port.empty')}</p>}
          </div>
          {s.ownsShip && s.ship && <div className="mt-3 grid gap-3 md:grid-cols-[260px_1fr]" data-refit>
            <div className="plate-on rounded p-2.5"><ShipArt id={SHIPS[s.currentShipType]?.model ?? 'roundship'} sail={SHIP_ROOFS.find((r) => r.id === s.ship!.roof)?.color} /><b className="font-serif-display text-[13px] text-[#F2D9A2]">{t(`ship.${s.currentShipType}`)}</b><Stat k={t('port.hull')} v={`${Math.round(s.ship.hp)}%`} /><Bar v={s.ship.hp} color={s.ship.hp < 40 ? '#B84A44' : '#6FA352'} label={t('port.hull')} /><Stat k={t('st.speed')} v={num(st.speed, 1)} /><Stat k={t('port.crew')} v={num(st.crew)} /><Stat k={t('port.cargo')} v={num(st.cargo)} />
              <Btn small className="mt-1.5 w-full" data-repair disabled={s.ship.hp >= 100} onClick={() => act((d) => repairShip(d))}>{t('port.repair')} <Coin size={11} />{num(repairCost(s))}</Btn>
              <div className="mt-2 text-[11px] text-[#CDBFA5]">{t('port.paint')}</div><div className="mt-1 flex flex-wrap gap-1">{SHIP_ROOFS.map((r) => <button key={r.id} data-roof={r.id} title={t(`roof.${r.id}`)} aria-label={t(`roof.${r.id}`)} aria-pressed={s.ship!.roof === r.id} onClick={() => act((d) => paintRoof(d, r.id))} className={`h-7 w-7 rounded border ${s.ship!.roof === r.id ? 'border-[#FFE39A] ring-2 ring-[#FFE39A]/60' : 'border-[#7A6035]'}`} style={{ background: r.color }} />)}</div></div>
            <div><div className="mb-1.5 flex flex-wrap gap-1">{slots.map((x) => <button key={x} aria-pressed={slot === x} onClick={() => setSlot(x)} className={`plate plate-hover min-h-8 rounded px-2.5 text-[11px] ${slot === x ? 'plate-on' : ''}`}>{t(`modslot.${x}`)}</button>)}</div>
              <div className="grid gap-1 sm:grid-cols-2">{SHIP_MODULES.filter((m) => m.slot === slot).map((m) => { const on = s.ship!.modules[m.slot] === m.id; const small = m.grade > f.shipyardLevel + 1; return <div key={m.id} data-module={m.id} className={`plate flex items-center gap-2 rounded px-2 py-1.5 text-xs ${on ? 'plate-on' : ''}`}><span className="min-w-0 flex-1"><b className="trunc block">{t(`shipmod.${m.id}`)}</b><span className="text-[11px] text-[#B8AA92]">{t(`modkey.${m.key}`)} <b className="num-up">+{m.value < 3 ? `${Math.round(m.value * 100)}%` : num(m.value)}</b></span></span>{on ? <span className="num-up text-[11px]">{t('port.fitted')}</span> : <Btn small disabled={small || s.hero.gold < m.price} title={small ? t('port.yard', { n: m.grade - 1 }) : undefined} onClick={() => act((d) => fitModule(d, d.settlements.find((x) => x.id === f.id)!, m.id))}><Coin size={10} />{num(m.price)}</Btn>}</div>; })}</div></div>
          </div>}
          <Btn primary className="mt-3" disabled={!can} data-embark onClick={() => { if (act(embark)) g.open(null); }}><Anchor size={14} />{t('port.embark', { n: EMBARK_FEE })}</Btn>
          {!g.settings.warSailsNaval && <p className="mt-2 text-xs num-down">{t('port.off')}</p>}
        </div>
      </div>
    </Screen>
  );
};
export const ShipArt: React.FC<{ id: string; sail?: string }> = ({ id, sail: dyed }) => {
  const sail = dyed ?? ({ dromon: '#A8553A', roundship: '#D9CDB0', ghurab: '#D3A24E', birlinn: '#4E7A4A', lodya: '#7A5B8E', drakkar: '#9C3A34' } as Record<string, string>)[id] ?? '#D9CDB0';
  const lateen = id === 'dromon' || id === 'ghurab';
  return <svg viewBox="0 0 120 60" className="mb-1 h-16 w-full short:h-12" aria-hidden="true"><path d="M0 47 Q15 43 30 47 T60 47 T90 47 T120 47 V60 H0Z" fill="#3E6C80" /><path d={id === 'drakkar' ? 'M16 38 Q12 26 20 22 Q19 34 30 36 H92 Q101 34 100 20 Q108 26 104 38 Q96 50 60 50 Q24 50 16 38Z' : id === 'roundship' ? 'M20 32 H36 V37 H88 V30 H102 Q100 50 60 51 Q26 51 20 32Z' : 'M12 36 Q30 41 92 39 L108 32 Q104 50 60 50 Q22 50 12 36Z'} fill="#7D5230" stroke="#2A1A0E" strokeWidth={1.4} /><path d="M60 38 V6" stroke="#4A301A" strokeWidth={2.4} /><path d={lateen ? 'M38 34 L70 4 Q80 22 72 34Z' : 'M42 9 H78 Q84 22 79 33 H41 Q46 22 42 9Z'} fill={sail} stroke="#2A1A0E" strokeWidth={1.2} />{!lateen && <path d="M52 9 Q56 22 52 33 M68 9 Q73 22 69 33" stroke="rgba(0,0,0,.25)" strokeWidth={4} fill="none" />}{id !== 'roundship' && [30, 42, 54, 66, 78, 88].map((x) => <path key={x} d={`M${x} 42 L${x - 6} 55`} stroke="#C9A06A" strokeWidth={1.6} />)}</svg>;
};

export const Quarter: React.FC = () => {
  const g = useGame();
  const { s, act } = g;
  const f = useHere();
  const [send, setSend] = useState(false);
  const free = useMemo(() => s.companions.filter((c) => c.recruited && !c.leadingSubParty), [s.companions]);
  if (!f) return null;
  return (
    <Screen title={t('town.quarter')} topic="quarter" icon={<Factory size={20} className="text-[#E0B866]" />} right={<Gold n={s.hero.gold} className="text-sm" />}>
      <div className="solmar-scroll h-full overflow-y-auto p-3 short:p-2">
        <div className="mx-auto max-w-5xl">
          <Head right={`${s.workshops.length}/${workshopLimit(s)}`}>{t('quarter.shops')}</Head>
          <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-3">
            {WORKSHOP_TYPES.map((w) => {
              const own = s.workshops.find((x) => x.settlementId === f.id && x.type === w.type);
              const net = workshopProfit(s, own ?? { id: '', settlementId: f.id, type: w.type, name: w.name, rawMaterial: w.rawMaterial, dailyProfit: w.baseProfit, cost: w.cost });
              const raw = ITEMS[w.rawMaterial];
              return (
                <div key={w.type} className={`plate rounded p-2.5 ${own ? 'plate-on' : ''}`}>
                  <div className="flex items-center gap-2"><ItemIcon item={raw} size={36} /><div className="min-w-0"><b className="font-serif-display trunc block text-[13px] text-[#F2D9A2]">{t(`workshop.${w.type}`)}</b><span className="trunc block text-[11px] text-[#B8AA92]">{t('quarter.needs', { item: `@item.${raw.id}`, n: buyPrice(s, f, raw) })}</span></div></div>
                  <Stat k={t('quarter.perDay')} v={signed(net, 0)} tone={net >= 0 ? 'up' : 'down'} />
                  {own ? <Btn small className="w-full" onClick={() => act((d) => sellWorkshop(d, own.id))}>{t('quarter.sell', { n: Math.round(w.cost * 0.5) })}</Btn> : <Btn small className="w-full" onClick={() => act((d) => buyWorkshop(d, w.type))}><Coin size={11} />{num(w.cost)}</Btn>}
                </div>
              );
            })}
          </div>
          <Head right={`${s.caravans.length}/${caravanLimit(s)}`}>{t('quarter.caravan')}</Head>
          <div className="plate flex flex-wrap items-center gap-3 rounded p-3"><Handshake size={22} className="shrink-0 text-[#E0B866]" /><p className="min-w-40 flex-1 text-xs leading-snug text-[#CDBFA5]">{t('quarter.caravan.d')}</p><Btn onClick={() => setSend(true)} disabled={!free.length}><Coin />{num(caravanCost(s))}</Btn></div>
          {!free.length && <p className="mt-1 text-[11px] text-[#E8C88A]">{t('quarter.noLeader')}</p>}
        </div>
      </div>
      {send && <Modal title={t('quarter.leader')} onClose={() => setSend(false)}><div className="grid gap-2">{free.map((c) => { const h = heroById(s, c.id); return <button key={c.id} onClick={() => { if (act((d) => startCaravan(d, c.id))) setSend(false); }} className="plate plate-hover flex items-center gap-3 rounded p-2 text-left">{h && <NpcPortrait h={h} w={40} crest={false} />}<span className="flex-1"><b className="text-[13px]">{c.name}</b><span className="block text-[11px] text-[#B8AA92]">{t('skill.trade')} {c.skills.trade ?? 0}</span></span></button>; })}</div></Modal>}
    </Screen>
  );
};
