import { Crown, Handshake, Swords } from 'lucide-react';
import React, { useState } from 'react';
import { MINOR_CLANS } from '../../data/cultures';
import { ALLIANCE_COST, armyCanActNow, armyFood, armyMissing, boostCohesion, VOTE_STAKES, FOUNDING_LAWS, buyTruce, ennoble, formAlliance, grantFief, overrideCost, overrideVote, truceCost, backVote, callToArmy, canFound, closeVote, cohesionLoss, declareWar, defectChance, disbandArmy, foundKingdom, hireMinor, inviteClan, inviteCost, leaveService, makePeace, myArmy, proposeVote, realmPower, tributeTerms, voteSubject, voteTally } from '../../core/kingdom';
import { POLICIES, realmAxes, type PolicyDef } from '../../core/policies';
import { absDay, absHour } from '../../core/clock';
import { allegiance, atWar, clanTier, getClanTierInfo, heroById, kingdomOf, myFiefs } from '../../core/gameState';
import type { CampaignState, KingdomId } from '../../data/types';
import { fullName } from '../../data/nameGenerator';
import { house, msg, num, signed, t } from '../../i18n/translations';
import { useGame } from '../game';
import { BannerCrest, Bar, Btn, Coin, Head, NpcPortrait, RelationBar, Screen, Stat, Tab, Tip } from '../kit';

type View = 'realm' | 'lands' | 'policies' | 'clans' | 'diplomacy' | 'army' | 'council';
/** One voice in the council: the head of the house by full title, the house itself on hover. */
const Voter: React.FC<{ s: CampaignState; clan: string }> = ({ s, clan }) => {
  const h = heroById(s, s.nobleClans.find((c) => c.name === clan)?.leaderId);
  return <span className="block" title={house(clan)}>{h ? msg(fullName(s, h)) : house(clan)}</span>;
};

export const realmName = (s: CampaignState, k: KingdomId): string => (k === 'player_kingdom' ? kingdomOf(s, k)?.name ?? t('kingdom.player_kingdom') : t(`kingdom.${k}`));
export const KingdomScreen: React.FC = () => {
  const g = useGame();
  const { s, act } = g;
  const realm = allegiance(s);
  const k = kingdomOf(s, realm);
  const [tab, setTab] = useState<View>('realm');
  if (!realm || !k) return <Roadmap />;
  const sworn = s.service.kind === 'vassal' || s.service.kind === 'ruler';
  const open = s.councilVotes.filter((v) => !v.resolved);
  const ruler = s.heroes.find((h) => h.kingdom === realm && h.role === 'ruler' && !h.fallen);
  const views: View[] = ['realm', 'lands', 'policies', 'clans', 'diplomacy', 'army', 'council'];
  return (
    <Screen title={realmName(s, realm)} topic="kingdom" icon={<BannerCrest banner={k.banner} width={24} height={31} />} tabs={views.map((x) => <Tab key={x} id={x} on={tab === x} onClick={() => setTab(x)}>{t(`king.${x}`)}{x === 'council' && open.length > 0 && <b className="text-[#FFE39A]">{open.length}</b>}</Tab>)} right={<span className="whitespace-nowrap text-xs tabular-nums">★ {num(s.hero.influence)}</span>}>
      <div className="solmar-scroll h-full overflow-y-auto p-3 short:p-2"><div className="mx-auto max-w-5xl">
        {!sworn && tab !== 'realm' && tab !== 'diplomacy' && tab !== 'lands' && <p className="parch mb-3 rounded p-3 text-xs">{t('king.mercNote')}</p>}
        {tab === 'realm' && (
          <div className="grid gap-4 md:grid-cols-2">
            <section><Head>{t('king.realm')}</Head><div className="plate flex gap-3 rounded p-3"><BannerCrest banner={k.banner} width={72} height={94} className="shrink-0" /><div className="min-w-0 flex-1"><p className="mb-2 text-xs leading-relaxed text-[#CDBFA5]">{t(k.id === 'player_kingdom' ? 'lore.player' : `lore.${k.id}`)}</p><Stat k={t('king.power')} v={num(realmPower(s, realm))} /><Stat k={t('king.fiefs')} v={s.settlements.filter((f) => f.ownerKingdom === realm && f.type !== 'village').length} /><Stat k={t('clan.service')} v={t(`service.${s.service.kind}`)} />{s.service.kind === 'mercenary' && <Stat k={t('king.pay')} v={num(s.service.payPerInfluence)} />}</div></div>
              {s.service.kind !== 'ruler' && <Btn className="mt-2" onClick={() => act(leaveService)}>{t('king.leave')}</Btn>}
              {s.service.kind === 'vassal' && canFound(s).tier && <FoundBox />}</section>
            <section><Head>{t('king.ruler')}</Head>{s.service.kind === 'ruler' ? <p className="plate rounded p-3 text-xs">{t('king.youRule')}</p> : ruler && <div className="plate flex items-center gap-3 rounded p-3"><NpcPortrait h={ruler} w={70} /><div className="min-w-0 flex-1"><b className="font-serif-display text-sm text-[#F2D9A2]">{ruler.name}</b><RelationBar v={ruler.relation} /><Btn small className="mt-2" onClick={() => g.talk(ruler.id)}>{t('ui.talk')}</Btn></div></div>}
              <Head className="mt-3">{t('king.axes')}</Head><div className="plate rounded p-3">{(Object.entries(realmAxes(k)) as [string, number][]).map(([a, v]) => <div key={a} className="mb-1.5"><div className="flex justify-between text-xs"><span>{t(`axis.${a}`)}</span><span className="tabular-nums">{signed(v * 100, 0)}</span></div><RelationBar v={Math.round(v * 100)} /></div>)}</div></section>
          </div>
        )}
        {tab === 'lands' && <Lands realm={realm} onVote={() => setTab('council')} />}
        {tab === 'policies' && <div className="grid gap-2 md:grid-cols-2">{POLICIES.map((p) => { const on = k.policies.includes(p.id); return (
          <div key={p.id} data-policy={p.id} className={`plate rounded p-2.5 ${on ? 'plate-on' : ''}`}><div className="flex items-center gap-2"><b className="font-serif-display trunc flex-1 text-[13px] text-[#F2D9A2]">{t(`policy.${p.id}`)}</b>{on && <span className="num-up shrink-0 text-[11px]">{t('king.inForce')}</span>}<Btn small disabled={!sworn} onClick={() => { if (act((d) => proposeVote(d, 'policy', p.id, on))) setTab('council'); }}>{t(on ? 'king.repeal' : 'king.propose')}</Btn></div><Effects p={p} /></div>); })}</div>}
        {tab === 'clans' && <>
          <Head>{t('king.houses')}</Head>
          <div className="grid gap-2 md:grid-cols-2">{s.nobleClans.filter((c) => (s.service.kind === 'ruler' ? true : c.kingdom === realm)).sort((a, b) => Number(b.kingdom === realm) - Number(a.kingdom === realm)).map((c) => { const h = heroById(s, c.leaderId); const chance = defectChance(s, c); return <div key={c.id} className="plate flex items-center gap-2.5 rounded p-2">{h && <NpcPortrait h={h} w={46} />}<div className="min-w-0 flex-1"><b className="font-serif-display trunc block text-[13px] text-[#F2D9A2]">{house(c.name)}</b><span className="trunc block text-[11px] text-[#B8AA92]">{realmName(s, c.kingdom)} · {t('ui.tier', { n: c.tier })} · {t('king.holds', { n: c.fiefIds.length })}</span><RelationBar v={h?.relation ?? c.relation} /></div>{s.service.kind === 'ruler' && c.kingdom !== realm && h?.role !== 'ruler' ? <Btn small disabled={s.hero.gold < 2000} onClick={() => act((d) => inviteClan(d, c.id, 2000), { k: 'king.joined', p: { clan: c.name } })}>{t('king.invite', { c: Math.round((chance + 0.05) * 100) })}</Btn> : h && <span className="flex shrink-0 gap-1"><Btn small onClick={() => g.talk(h.id)}>{t('ui.talk')}</Btn>{sworn && h.role !== 'ruler' && <Btn small data-expel={c.id} onClick={() => { if (act((d) => proposeVote(d, 'expel', c.id))) setTab('council'); }}>{t('king.expel')}</Btn>}</span>}</div>; })}</div>
          {s.service.kind === 'ruler' && <Ennoble />}
          <Head className="mt-3">{t('king.minor')}</Head>
          <div className="grid gap-2 md:grid-cols-2">{s.minorClans.map((m) => <div key={m.id} className="plate flex items-center gap-2 rounded p-2 text-xs"><i className="h-8 w-1.5 rounded" style={{ background: MINOR_CLANS.find((x) => x.id === m.id)?.culture === s.hero.culture ? '#89C268' : '#8A6B39' }} /><div className="min-w-0 flex-1"><b className="trunc block">{m.name}</b><span className="trunc block text-[11px] text-[#B8AA92]">{t(`minor.${m.id}`)}</span></div>{m.hiredBy ? <span className="trunc max-w-24 text-[11px]">{realmName(s, m.hiredBy)}</span> : <Btn small disabled={s.service.kind !== 'ruler'} title={s.service.kind !== 'ruler' ? t('err.youMustRule') : undefined} onClick={() => act((d) => hireMinor(d, m.id))}><Coin size={10} />{num(m.feePerDay * 10)}</Btn>}</div>)}</div></>}
        {tab === 'diplomacy' && s.kingdoms.filter((x) => x.id !== realm).map((x) => { const war = atWar(s, realm, x.id); const terms = tributeTerms(s, realm, x.id); const mine = realmPower(s, realm); const theirs = realmPower(s, x.id); return (
          <div key={x.id} data-realm={x.id} className="plate mb-1.5 flex items-center gap-3 rounded p-2"><BannerCrest banner={x.banner} width={32} height={42} className="shrink-0" /><div className="min-w-0 flex-1"><b className="font-serif-display trunc block text-[13px] text-[#F2D9A2]">{realmName(s, x.id)} <span className={`text-[11px] ${war ? 'num-down' : 'num-up'}`}>{t(war ? 'king.war' : 'king.peace')}</span></b><div className="flex h-2 overflow-hidden rounded-sm border border-black"><div style={{ width: `${(mine / Math.max(1, mine + theirs)) * 100}%`, background: '#7FA862' }} /><div className="flex-1 bg-[#B4524A]" /></div><span className="text-[11px] text-[#B8AA92]">{war ? t(terms > 0 ? 'king.wePay' : 'king.theyPay', { n: Math.abs(terms) }) : k.tribute[x.id] ? t('king.wePay', { n: k.tribute[x.id]! }) : x.tribute[realm] ? t('king.theyPay', { n: x.tribute[realm]! }) : t('king.noTribute')}{(k.allies ?? []).includes(x.id) && <b className="ml-2 text-[#A9CDF2]">{t('king.allied')}</b>}{(s.truces[x.id] ?? 0) > absDay(s.clock) && <b className="ml-2 text-[#E8C88A]">{t('king.truce', { n: Math.ceil(s.truces[x.id]! - absDay(s.clock)) })}</b>}</span></div>
            {s.service.kind === 'ruler' && !war && !(k.allies ?? []).includes(x.id) && <Btn small data-ally={x.id} title={t('king.ally.d')} onClick={() => act((d) => formAlliance(d, x.id))}>{t('king.ally')} ★ {ALLIANCE_COST}</Btn>}
            {s.service.kind === 'ruler' ? <Btn small onClick={() => act((d) => (war ? makePeace(d, realm, x.id, terms) : declareWar(d, realm, x.id)))}>{war ? <Handshake size={12} /> : <Swords size={12} />}{t(war ? 'king.makePeace' : 'king.declare')}</Btn> : <Btn small disabled={!sworn} onClick={() => { if (act((d) => proposeVote(d, war ? 'peace' : 'war', x.id))) setTab('council'); }}>{t(war ? 'king.askPeace' : 'king.askWar')}</Btn>}</div>); })}
        {tab === 'army' && <Army ok={sworn} />}
        {tab === 'council' && <>
          {sworn && <div className="mb-3"><Head>{t('king.landClaims')}</Head><div className="flex flex-wrap gap-1.5">{s.settlements.filter((f) => f.ownerKingdom === realm && f.type !== 'village' && f.ownerClanId !== 'player' && f.id !== k.homeSettlementId).map((f) => <Btn key={f.id} small onClick={() => act((d) => proposeVote(d, 'fief', f.id))}>{t('king.claim', { place: f.name })}</Btn>)}</div>{s.service.kind !== 'ruler' && <Btn small className="mt-2" data-crown onClick={() => act((d) => proposeVote(d, 'ruler', 'player'))}><Crown size={12} />{t('king.crownMe')}</Btn>}</div>}
          <Head>{t('king.votes')}</Head>{!s.councilVotes.length && <p className="plate rounded p-3 text-xs">{t('king.noVotes')}</p>}
          {s.councilVotes.map((v) => { const pct = voteTally(v); return (
            <div key={v.id} data-vote={v.id} className="plate mb-2 rounded p-3"><div className="mb-1 flex justify-between gap-2 text-xs"><b className="font-serif-display text-[13px] text-[#F2D9A2]">{t(`vote.${v.type}${v.repeal ? '.repeal' : ''}`, { what: v.type === 'fief' ? s.settlements.find((f) => f.id === v.subject)?.name ?? '' : v.type === 'expel' ? v.candidate ?? '' : voteSubject(v) })}</b><b className={pct >= 50 ? 'num-up' : 'num-down'}>{pct}%</b></div>
              <div className="relative"><Bar v={pct} h={12} color={pct >= 50 ? '#7FA862' : '#B4524A'} label={t('king.support')} />{[30, 50, 70].map((x) => <i key={x} className="absolute top-0 h-3 w-px bg-[#F6E2B2]/70" style={{ left: `${x}%` }} />)}<div className="relative h-3 text-[9px] tabular-nums text-[#B8AA92]">{[0, 30, 70].map((x) => <span key={x} className="absolute -translate-x-1/2" style={{ left: `${Math.max(1.5, x)}%` }}>{x}%</span>)}</div></div>
              <div className="my-1 grid grid-cols-2 gap-3 text-[11px]"><span className="num-up">✔ {v.supporters.map((n) => <Voter key={n} s={s} clan={n} />)}{!v.supporters.length && '—'}</span><span className="num-down text-right">✘ {v.opponents.map((n) => <Voter key={n} s={s} clan={n} />)}{!v.opponents.length && '—'}</span></div>
              {v.resolved ? <span className="text-xs font-semibold">{t((pct >= 50) !== !!v.overridden ? 'king.passed' : 'king.failed')}{v.overridden && ` · ${t('king.overridden')}`}</span> : <div className="flex flex-wrap items-center gap-1.5"><span className="text-[11px] text-[#CDBFA5]">{t('king.stake')}</span>
                <Btn small onClick={() => act((d) => backVote(d, v.id, 0, false))} aria-pressed={!v.stake}>0%</Btn>
                {([false, true] as const).map((no) => VOTE_STAKES.slice(1).map((x) => <Btn key={`${no}${x.weight}`} small primary={v.stake === x.weight && !!v.against === no} onClick={() => act((d) => backVote(d, v.id, x.weight, no))}>{no ? '✘' : '✔'} {x.weight}% · ★{x.cost}</Btn>))}
                <span className="flex-1" />{s.service.kind === 'ruler' && <Btn small data-override title={t('king.override.d')} onClick={() => act((d) => overrideVote(d, v.id))}><Crown size={11} />{t('king.override')} ★ {overrideCost(s, v)}</Btn>}<Btn small primary data-close-vote onClick={() => act((d) => { closeVote(d, v.id); })}>{t('king.count')}</Btn></div>}
            </div>); })}</>}
      </div></div>
    </Screen>
  );
};
const PCT = new Set(['tax', 'wages', 'garrisonWages', 'partySize', 'production', 'armyCost']);
export const Effects: React.FC<{ p: PolicyDef }> = ({ p }) => <div className="mt-1 flex flex-wrap gap-1">{Object.entries(p.effect).map(([k, v]) => { const good = (['wages', 'garrisonWages', 'armyCost'].includes(k) ? -v : v) > 0; return <span key={k} className={`rounded bg-black/35 px-1.5 text-[11px] tabular-nums ${good ? 'num-up' : 'num-down'}`}>{t(`poleff.${k}`)} {PCT.has(k) ? `${signed(v * 100, 0)}%` : signed(v)}</span>; })}</div>;

const Army: React.FC<{ ok: boolean }> = ({ ok }) => {
  const { s, act } = useGame();
  const a = myArmy(s);
  const realm = allegiance(s);
  const free = s.mapParties.filter((p) => p.kind === 'lord' && p.kingdom === realm && !p.armyId);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section><Head>{t('king.myArmy')}</Head>{a ? <div className="plate rounded p-3"><Stat k={t('king.cohesion')} v={num(a.cohesion)} /><Bar v={a.cohesion} h={9} color={a.cohesion < 35 ? '#C8655B' : '#89C268'} label={t('king.cohesion')} /><p className="my-1.5 text-[11px] text-[#CDBFA5]">{t('king.cohesion.d', { n: num(cohesionLoss(s, a.memberPartyIds.length), 1) })}</p><p className={`mb-1.5 text-[11px] ${armyCanActNow(s, a) ? 'num-up' : 'text-[#E8C88A]'}`} data-gather>{armyCanActNow(s, a) ? t('king.armyReady') : t('king.armyWait', { n: armyMissing(s, a), h: Math.max(0, Math.ceil((a.gatherUntil ?? 0) - absHour(s.clock))) })} · {t('king.armyFood', { n: num(armyFood(s), 1) })}</p>{a.memberPartyIds.map((id) => { const p = s.mapParties.find((x) => x.id === id); return p && <div key={id} className="flex justify-between text-xs"><span>{p.name}</span><span className="tabular-nums">{p.size}</span></div>; })}<div className="mt-2 flex gap-1.5"><Btn small onClick={() => act(boostCohesion)}>{t('king.boost')}</Btn><Btn small onClick={() => act((d) => disbandArmy(d, a.id))}>{t('king.disband')}</Btn></div></div> : <p className="plate rounded p-3 text-xs leading-relaxed">{t('king.noArmy')}</p>}</section>
      <section><Head>{t('king.call')}</Head>{free.length ? free.map((p) => { const h = heroById(s, p.heroId); return <div key={p.id} className="plate mb-1.5 flex items-center gap-2 rounded p-2">{h && <NpcPortrait h={h} w={36} crest={false} />}<div className="min-w-0 flex-1 text-xs"><b className="trunc block">{p.name}</b>{t('ui.men', { n: p.size })}</div><Btn small disabled={!ok} onClick={() => act((d) => callToArmy(d, p.id))}>★ {inviteCost(s, p.id)}</Btn></div>; }) : <p className="plate rounded p-3 text-xs">{t('king.nobodyFree')}</p>}</section>
    </div>
  );
};
/** Every town and castle of the realm: who holds it and how it fares. A ruler may hand out their own. */
const Lands: React.FC<{ realm: KingdomId; onVote: () => void }> = ({ realm, onVote }) => {
  const g = useGame();
  const { s, act } = g;
  const [give, setGive] = useState<string | null>(null);
  const sworn = s.service.kind === 'vassal' || s.service.kind === 'ruler';
  const holder = (id?: string): string => (id === 'player' ? s.clanName : house(s.nobleClans.find((c) => c.id === id)?.name ?? '—'));
  const list = s.settlements.filter((f) => f.ownerKingdom === realm && f.type !== 'village').sort((a, b) => Number(b.ownerClanId === 'player') - Number(a.ownerClanId === 'player') || b.prosperity - a.prosperity);
  return (
    <div className="grid gap-1.5" data-lands>{list.map((f) => { const own = f.ownerClanId === 'player'; return (
      <div key={f.id} className={`plate rounded px-2.5 py-1.5 text-xs ${own ? 'plate-on' : ''}`}><div className="flex items-center gap-3"><div className="w-40 min-w-0 short:w-32"><b className="font-serif-display trunc block text-[13px] text-[#F2D9A2]">{f.name}</b><span className="trunc block text-[11px] text-[#B8AA92]">{t(`place.${f.type}`)} · {holder(f.ownerClanId)}</span></div>
        <div className="grid flex-1 grid-cols-5 gap-2 tabular-nums short:grid-cols-3">{([['loyalty', f.loyalty], ['security', f.security], ['prosperity', f.prosperity], ['garrison', f.garrison], ['militia', f.militia]] as const).map(([k, v], i) => <span key={k} className={`min-w-0 ${i > 2 ? 'short:hidden' : ''}`}><span className="trunc block text-[10px] text-[#B8AA92]">{t(`fief.${k}`)}</span><b className={(k === 'loyalty' || k === 'security') && v < 35 ? 'num-down' : ''}>{num(Math.round(v))}</b></span>)}</div>
        {f.siege && <b className="num-down">{t('town.besieged')}</b>}
        {own ? <span className="flex gap-1"><Btn small onClick={() => g.open('clan', `fief:${f.id}`)}>{t('king.manage')}</Btn>{s.service.kind === 'ruler' && <Btn small data-grant={f.id} aria-expanded={give === f.id} onClick={() => setGive(give === f.id ? null : f.id)}>{t('king.grant')}</Btn>}</span> : sworn && <Btn small onClick={() => { if (act((d) => proposeVote(d, 'fief', f.id))) onVote(); }}>{t('king.claimShort')}</Btn>}</div>
        {give === f.id && <div className="mt-1.5 flex flex-wrap gap-1 border-t border-[#7A6035]/60 pt-1.5">{s.nobleClans.filter((c) => c.kingdom === realm).map((c) => <Btn key={c.id} small onClick={() => { act((d) => grantFief(d, f.id, c.id)); setGive(null); }}>{house(c.name)} · {c.fiefIds.length}</Btn>)}</div>}
      </div>); })}</div>
  );
};
/** Raising a companion to a house of their own, with one of the ruler's fiefs to live from. */
const Ennoble: React.FC = () => {
  const { s, act } = useGame();
  const [who, setWho] = useState<string | null>(null);
  const free = s.companions.filter((c) => c.recruited && !c.leadingSubParty);
  const lands = myFiefs(s).filter((f) => f.type !== 'village');
  return (
    <><Head className="mt-3">{t('king.ennoble')}</Head><div className="plate rounded p-2.5 text-xs" data-ennoble><p className="mb-1.5 text-[11px] text-[#CDBFA5]">{t('king.ennoble.d')}</p>
      {!free.length ? <p>{t('clan.noCompanions')}</p> : <div className="flex flex-wrap gap-1">{free.map((c) => <button key={c.id} aria-pressed={who === c.id} onClick={() => setWho(c.id)} className={`plate plate-hover min-h-8 rounded px-2 text-[11px] ${who === c.id ? 'plate-on' : ''}`}>{c.name}</button>)}</div>}
      {who && <div className="mt-1.5 flex flex-wrap gap-1">{lands.map((f) => <Btn key={f.id} small primary onClick={() => { if (act((d) => ennoble(d, who, f.id))) setWho(null); }}>{f.name}</Btn>)}</div>}</div></>
  );
};
const FoundBox: React.FC = () => {
  const { s, act } = useGame();
  const [name, setName] = useState(s.clanName);
  const [laws, setLaws] = useState<string[]>([]);
  const c = canFound(s);
  return (
    <div className="parch mt-3 rounded p-3 text-xs"><b className="font-serif-display text-sm">{t('king.found')}</b><div className="my-1">{(['tier', 'land', 'free'] as const).map((x) => <div key={x}>{c[x] ? '✔' : '✘'} {t(`king.need.${x}`)}</div>)}</div><b>{t('king.laws', { n: laws.length, m: FOUNDING_LAWS })}</b><div className="solmar-scroll my-1 flex max-h-28 flex-wrap gap-1 overflow-y-auto" data-laws>{POLICIES.map((p) => { const on = laws.includes(p.id); return <button key={p.id} data-law={p.id} aria-pressed={on} disabled={!on && laws.length >= FOUNDING_LAWS} title={t(`policy.${p.id}`)} onClick={() => setLaws(on ? laws.filter((x) => x !== p.id) : [...laws, p.id])} className={`rounded border px-1.5 py-1 text-[11px] ${on ? 'border-[#7A4A12] bg-[#8A5B1E] text-[#FFF1D0]' : 'border-[#8A6B39] bg-[#F1DFB8]/50 disabled:opacity-45'}`}>{t(`policy.${p.id}`)}</button>; })}</div><div className="flex gap-2"><input aria-label={t('king.name')} className="bronze-inset h-9 min-w-0 flex-1 rounded px-2 text-[#F0E4CE]" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} /><Btn primary data-found disabled={!c.tier || !c.land || !c.free || laws.length !== FOUNDING_LAWS} onClick={() => act((d) => foundKingdom(d, name, laws))}><Crown size={13} />{t('king.foundGo')}</Btn></div></div>
  );
};
/** No liege yet: where the hero stands on the way to a crown, and every realm that might take them. */
const Roadmap: React.FC = () => {
  const g = useGame();
  const { s } = g;
  const tier = clanTier(s);
  const info = getClanTierInfo(s.hero.renown);
  const steps = [{ n: 1, r: 50, ok: tier >= 1 }, { n: 2, r: 150, ok: tier >= 2 }, { n: 4, r: 900, ok: tier >= 4 && myFiefs(s).some((f) => f.type !== 'village') }];
  return (
    <Screen title={t('nav.kingdom')} topic="kingdom" icon={<Crown size={20} className="text-[#E0B866]" />}>
      <div className="solmar-scroll h-full overflow-y-auto p-3 short:p-2"><div className="mx-auto max-w-5xl">
        <div className="parch mb-3 rounded p-4 short:p-3" data-empty="kingdom"><b className="font-serif-display text-base">{t('king.none')}</b><p className="mt-1 text-[13px] leading-relaxed">{t(tier < 1 ? 'king.none.t0' : tier < 2 ? 'king.none.t1' : 'king.none.t2', { n: Math.round(s.hero.renown), m: info.next ?? 0 })}</p><Btn className="mt-2" onClick={() => g.open('encyclopedia', 'guide:politics')}>{t('ui.roadmap')}</Btn></div>
        <div className="mb-3 grid grid-cols-3 gap-2">{steps.map((x) => <div key={x.n} className={`plate rounded p-2.5 ${x.ok ? 'plate-on' : ''}`}><b className="font-serif-display text-[13px] text-[#F2D9A2]">{x.ok ? '✔ ' : ''}{t(`king.road${x.n}`)}</b><p className="my-1 text-[11px] leading-snug text-[#CDBFA5]">{t(`king.road${x.n}.d`)}</p><Bar v={s.hero.renown} max={x.r} label={t('clan.renown')} /><span className="text-[11px] tabular-nums">{num(Math.min(x.r, s.hero.renown))}/{x.r}</span></div>)}</div>
        {tier >= 4 && <FoundBox />}
        <Head className="mt-3">{t('king.realms')}</Head>
        <div className="grid gap-2 md:grid-cols-2">{s.kingdoms.map((k) => { const h = s.heroes.find((x) => x.kingdom === k.id && x.role === 'ruler' && !x.fallen); return <Tip key={k.id} block body={t(`lore.${k.id}`)}><div className="plate flex items-center gap-2.5 rounded p-2"><BannerCrest banner={k.banner} width={30} height={39} className="shrink-0" /><div className="min-w-0 flex-1"><b className="font-serif-display trunc block text-xs text-[#F2D9A2]">{realmName(s, k.id)}</b><RelationBar v={s.relations[k.id] ?? 0} /></div>{atWar(s, null, k.id) && <Btn small data-truce={k.id} onClick={() => g.act((d) => buyTruce(d, k.id))}><Handshake size={11} /><Coin size={10} />{num(truceCost(s, k.id))}</Btn>}{h && <NpcPortrait h={h} w={34} crest={false} />}</div></Tip>; })}</div>
      </div></div>
    </Screen>
  );
};
