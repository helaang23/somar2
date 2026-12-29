import { TreePine } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PARTY_FEE, RESERVE_DAY, assignRole, autoEquip, buildCost, clanPartyCap, clanPartyLimit, dismissClanParty, dismissCompanion, fundReserve, improve, moveGarrison, raiseClanParty, recallCaravan, sellWorkshop, setCaravan, setFief, worksDays } from '../../core/actions';
import { absDay } from '../../core/clock';
import { RETIRE_AGE, adult, heirOf, retire, stageOf, setEducation, setFamilyRole, setHeir, spendTime } from '../../core/dynasty';
import { CLAN_TIERS, caravanLimit, caravanProfit, clanParties, clanTier, companionLimit, fiefTrend, financeLines, foodStore, garrisonCost, getClanTierInfo, heroById, myFiefs, taxLines, workshopLimit, workshopProfit, type Line } from '../../core/gameState';
import { CLAN_ROLES } from '../../data/skills';
import { TROOPS } from '../../data/troops';
import type { EducationFocus, FamilyMember, SettlementDef } from '../../data/types';
import { num, signed, t } from '../../i18n/translations';
import { useGame } from '../game';
import { BannerCrest, Bar, Breakdown, Btn, Coin, Empty, Head, HeroPortrait, Modal, NpcPortrait, Range, Screen, Stat, Tab, Tip, Traits, kinPortrait } from '../kit';
import { PlaceBanner, TroopBadge } from '../ui/Marks';

export const ClanScreen: React.FC = () => {
  const g = useGame();
  const { s, act, arg } = g;
  const [tab, setTab] = useState<'overview' | 'members' | 'parties' | 'business' | 'fiefs'>(arg?.startsWith('fief:') ? 'fiefs' : 'overview');
  useEffect(() => { g.tut('clanScreen'); }, []);
  const info = getClanTierInfo(s.hero.renown);
  const hired = s.companions.filter((c) => c.recruited);
  const fiefs = myFiefs(s);
  const fin = financeLines(s);
  return (
    <Screen title={t('hud.clanName', { clan: s.clanName })} topic="clan" icon={<BannerCrest banner={s.hero.banner} width={24} height={31} />} tabs={(['overview', 'members', 'parties', 'business', 'fiefs'] as const).map((x) => <Tab key={x} id={x} on={tab === x} onClick={() => setTab(x)}>{t(`clan.${x}`)}</Tab>)}>
      <div className="solmar-scroll h-full overflow-y-auto p-3 short:p-2"><div className="mx-auto max-w-5xl">
        {tab === 'overview' && (
          <div className="grid gap-4 md:grid-cols-2">
            <section>
              <Head right={t('ui.tier', { n: info.tier })}>{t('clan.standing')}</Head>
              <div className="plate rounded p-3">
                <div className="flex gap-3"><BannerCrest banner={s.hero.banner} width={62} height={80} className="shrink-0" /><div className="min-w-0 flex-1"><Stat k={t('clan.renown')} v={`${num(s.hero.renown)}${info.next ? ` / ${num(info.next)}` : ''}`} /><Bar v={info.progress} max={1} h={8} label={t('clan.renown')} /><Stat k={t('hud.influence')} v={num(s.hero.influence)} /><Stat k={t('clan.service')} v={t(`service.${s.service.kind}`)} /></div></div>
                <Head className="mt-3">{t('clan.tiers')}</Head>
                <div className="grid gap-1">{CLAN_TIERS.map((n, i) => <div key={n} className={`flex items-center gap-2 rounded px-2 py-1 text-[11px] ${i === info.tier ? 'plate-on' : i < info.tier ? '' : 'opacity-60'}`}><b className="w-5 text-center text-[#F2D9A2]">{i}</b><span className="w-12 tabular-nums text-[#B8AA92]">{num(n)}</span><span className="flex-1">{t(`clan.tier${i}`)}</span></div>)}</div>
              </div>
            </section>
            <section>
              <Head>{t('clan.money')}</Head>
              <div className="plate rounded p-3">{fin.length ? <Breakdown title={t('hud.daily')} lines={fin} digits={0} /> : <p className="text-xs">{t('clan.noMoney')}</p>}</div>
              <Head className="mt-3">{t('clan.limits')}</Head>
              <div className="plate rounded p-3"><Stat k={t('tavern.companions')} v={`${hired.length}/${companionLimit(s)}`} /><Stat k={t('quarter.shops')} v={`${s.workshops.length}/${workshopLimit(s)}`} /><Stat k={t('quarter.caravan')} v={`${s.caravans.length}/${caravanLimit(s)}`} /><Btn small className="mt-2 w-full" onClick={() => g.open('dynasty')}><TreePine size={13} />{t('nav.dynasty')}</Btn></div>
            </section>
          </div>
        )}
        {tab === 'members' && (
          <>
            <Head>{t('clan.roles')}</Head>
            <div className="mb-3 grid grid-cols-2 gap-1.5 lg:grid-cols-4">{CLAN_ROLES.map((r) => { const who = s.companions.find((c) => c.recruited && c.role === r.id); return <Tip key={r.id} block body={t(`role.${r.id}.d`)}><div className="bronze-inset rounded p-2"><div className="text-[11px] text-[#B8AA92]">{t(`role.${r.id}`)}</div><b className="trunc block text-xs text-[#F2D9A2]">{who?.name ?? s.hero.name}</b><span className="text-[11px] tabular-nums">{t(`skill.${r.skill}`)} {who ? who.skills[r.skill] ?? 0 : s.hero.skills[r.skill].level}</span></div></Tip>; })}</div>
            <Head right={`${hired.length}/${companionLimit(s)}`}>{t('tavern.companions')}</Head>
            {!hired.length && <p className="plate rounded p-3 text-xs">{t('clan.noCompanions')}</p>}
            <div className="grid gap-2 md:grid-cols-2 short:flex short:snap-x short:overflow-x-auto" data-clan-cards>{hired.map((c) => { const h = heroById(s, c.id); return (
              <div key={c.id} className="plate rounded p-2.5 short:w-[330px] short:shrink-0 short:snap-start"><div className="flex gap-2.5">{h && <NpcPortrait h={h} w={54} crest={false} />}<div className="min-w-0 flex-1"><b className="font-serif-display trunc block text-[13px] text-[#F2D9A2]">{c.name}</b><div className="flex flex-wrap gap-1">{Object.entries(c.skills).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => <span key={k} className="rounded bg-black/35 px-1 text-[11px] tabular-nums">{t(`skill.${k}`)} {v}</span>)}</div></div></div>
                <p className="mt-1 text-[11px] text-[#B8AA92]" data-where>{t(c.leadingSubParty ? (s.caravans.some((v) => v.companionId === c.id) ? 'clan.at.caravan' : 'clan.at.party') : 'clan.at.here')} · {(c.hurtUntil ?? 0) > absDay(s.clock) ? t('clan.hurt', { n: Math.ceil(c.hurtUntil! - absDay(s.clock)) }) : t('clan.fit')} · {t('ui.relationShort', { n: h?.relation ?? c.relation })}</p>
                {c.leadingSubParty ? <p className="mt-2 text-[11px] text-[#E8C88A]">{t('clan.leads')}</p> : <div className="mt-2 flex flex-wrap gap-1">{CLAN_ROLES.map((r) => <button key={r.id} data-role={r.id} aria-pressed={c.role === r.id} onClick={() => act((d) => assignRole(d, c.id, c.role === r.id ? null : r.id))} className={`plate plate-hover min-h-7 rounded px-2 text-[11px] ${c.role === r.id ? 'plate-on' : ''}`}>{t(`role.${r.id}`)}</button>)}<span className="flex-1" /><Btn small data-auto-equip={c.id} onClick={() => act((d) => autoEquip(d, c.id))}>{t('clan.autoEquip')}</Btn><Btn small onClick={() => act((d) => dismissCompanion(d, c.id), { k: 'clan.left', p: { name: c.name } })}>{t('clan.partWays')}</Btn></div>}
              </div>); })}</div>
          </>
        )}
        {tab === 'parties' && <Parties />}
        {tab === 'business' && (
          <div className="grid gap-4 md:grid-cols-2">
            <section><Head right={`${s.workshops.length}/${workshopLimit(s)}`}>{t('quarter.shops')}</Head>{s.workshops.length ? s.workshops.map((w) => { const p = workshopProfit(s, w); return <div key={w.id} className="plate mb-1.5 flex items-center gap-2 rounded p-2 text-xs"><div className="min-w-0 flex-1"><b className="trunc block">{t(`workshop.${w.type}`)}</b><span className="text-[11px] text-[#B8AA92]">{s.settlements.find((f) => f.id === w.settlementId)?.name}</span></div><b className={p >= 0 ? 'num-up' : 'num-down'}>{signed(p, 0)}</b><Btn small onClick={() => act((d) => sellWorkshop(d, w.id))}>{t('quarter.sell', { n: Math.round(w.cost * 0.5) })}</Btn></div>; }) : <p className="plate rounded p-3 text-xs leading-relaxed">{t('clan.noShops')}</p>}</section>
            <section><Head right={`${s.caravans.length}/${caravanLimit(s)}`}>{t('quarter.caravan')}</Head>{s.caravans.length ? s.caravans.map((c) => <div key={c.id} className="plate mb-1.5 flex items-center gap-2 rounded p-2 text-xs"><div className="min-w-0 flex-1"><b className="trunc block">{c.leaderName}</b><span className="block text-[11px] text-[#B8AA92]">{t('clan.escort', { n: c.escortSize })} · {s.settlements.find((f) => f.id === c.targetSettlementId)?.name}</span><div className="mt-1 flex flex-wrap items-center gap-1.5"><select data-route={c.id} aria-label={t('clan.home')} value={c.originSettlementId} onChange={(e) => act((d) => setCaravan(d, c.id, { originSettlementId: e.target.value }))} className="bronze-inset h-7 max-w-[130px] rounded px-1 text-[11px]">{s.settlements.filter((f) => (f.type === 'town' || f.type === 'port')).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select><label className="flex items-center gap-1 text-[11px]"><input type="checkbox" data-avoid={c.id} className="h-4 w-4 accent-[#C9A45C]" checked={c.avoidWar !== false} onChange={(e) => act((d) => setCaravan(d, c.id, { avoidWar: e.target.checked }))} />{t('clan.avoidWar')}</label></div></div><b className="num-up">{signed(caravanProfit(s, c), 0)}</b><Btn small onClick={() => act((d) => recallCaravan(d, c.id))}>{t('clan.recall')}</Btn></div>) : <p className="plate rounded p-3 text-xs leading-relaxed">{t('clan.noCaravans')}</p>}</section>
          </div>
        )}
        {tab === 'fiefs' && (fiefs.length ? fiefs.map((f) => <Fief key={f.id} f={f} />) : <Empty title={t('clan.noFiefs')} body={t('clan.noFiefs.d', { a: clanTier(s) })}><Btn onClick={() => g.open('encyclopedia', 'guide:politics')}>{t('ui.roadmap')}</Btn></Empty>)}
      </div></div>
    </Screen>
  );
};

/** Companions riding under the clan's own banner, and the standing orders they all keep. */
const Parties: React.FC = () => {
  const { s, act } = useGame();
  const mine = clanParties(s);
  const free = s.companions.filter((c) => c.recruited && !c.leadingSubParty);
  return (
    <div className="grid gap-4 md:grid-cols-2" data-clan-parties>
      <section><Head right={`${mine.length}/${clanPartyLimit(s)}`}>{t('clan.parties')}</Head>
        {!mine.length && <p className="plate mb-1.5 rounded p-3 text-xs leading-relaxed">{t(clanTier(s) < 1 ? 'clan.parties.t0' : 'clan.parties.none')}</p>}
        {mine.map((p) => { const lead = s.companions.find((c) => `clan_${c.id}` === p.id); const near = [...s.settlements].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; return <div key={p.id} className="plate mb-1.5 flex items-center gap-2 rounded p-2 text-xs"><div className="min-w-0 flex-1"><b className="trunc block text-[#F2D9A2]">{p.name}</b><span className="text-[11px] text-[#B8AA92]">{t('ui.men', { n: p.size })}/{clanPartyCap(s, lead?.level ?? 5)} · {t('clan.near', { place: near.name })}</span></div><Btn small onClick={() => act((d) => dismissClanParty(d, p.id))}>{t('clan.recall')}</Btn></div>; })}
        <Head className="mt-3">{t('clan.raise')}</Head>
        {free.length ? <div className="grid gap-1">{free.map((c) => <div key={c.id} className="plate flex items-center gap-2 rounded px-2 py-1 text-xs"><span className="trunc flex-1">{c.name}</span><span className="text-[11px] text-[#B8AA92]">{t('skill.leadership')} {c.skills.leadership ?? 0}</span><Btn small data-raise={c.id} disabled={mine.length >= clanPartyLimit(s)} onClick={() => act((d) => raiseClanParty(d, c.id))}><Coin size={10} />{num(PARTY_FEE)}</Btn></div>)}</div> : <p className="plate rounded p-3 text-xs">{t('clan.noCompanions')}</p>}
      </section>
      <section><Head>{t('clan.orders')}</Head><div className="plate grid gap-1 rounded p-3">{(['raid', 'donate', 'join', 'naval'] as const).map((k) => <label key={k} className="flex min-h-9 items-center gap-2.5 text-xs"><input type="checkbox" data-order={k} className="h-5 w-5 accent-[#C9A45C]" checked={s.clanOrders[k]} onChange={(e) => act((d) => { d.clanOrders = { ...d.clanOrders, [k]: e.target.checked }; })} /><span><b className="block text-[#F2D9A2]">{t(`order.clan.${k}`)}</b><span className="text-[11px] text-[#B8AA92]">{t(`order.clan.${k}.d`)}</span></span></label>)}</div></section>
    </div>
  );
};
const Retire: React.FC = () => {
  const { s, act } = useGame();
  const [sure, setSure] = useState(false);
  const age = s.hero.appearance.age;
  if (age < RETIRE_AGE - 5) return null;
  return <div className="parch mb-3 rounded p-2.5 text-xs"><b className="font-serif-display">{t('dyn.retire')}</b><p className="my-1 leading-relaxed">{t('dyn.retire.d', { n: RETIRE_AGE })}</p><Btn small data-retire disabled={age < RETIRE_AGE} onClick={() => (sure ? act(retire) : setSure(true))}>{t(sure ? 'ui.sure' : 'dyn.retireGo')}</Btn></div>;
};
const Fief: React.FC<{ f: SettlementDef }> = ({ f }) => {
  const { s, act } = useGame();
  const trend = fiefTrend(s, f);
  const row = (k: 'loyalty' | 'security' | 'prosperity' | 'militia' | 'food', max: number): React.ReactNode => {
    const lines: Line[] = trend[k];
    const d = lines.reduce((v, l) => v + l.v, 0);
    return <Tip key={k} block body={<Breakdown title={t(`fief.${k}`)} lines={lines} />}><div className="mb-1"><div className="flex justify-between text-[11px]"><span className="text-[#B8AA92]">{t(`fief.${k}`)}</span><span className="tabular-nums">{num(f[k])} <i className={`not-italic ${d >= 0 ? 'num-up' : 'num-down'}`}>{signed(d)}</i></span></div><Bar v={f[k]} max={max} color={max === 100 && f[k] < 35 ? '#C8655B' : '#C9A45C'} label={t(`fief.${k}`)} /></div></Tip>;
  };
  const budget = f.wageBudget ?? 40;
  const pay = garrisonCost(s, f);
  return (
    <div className="plate mb-3 overflow-hidden rounded" data-fief={f.id}>
      <div className="relative h-16"><PlaceBanner f={f} className="h-full w-full" /><b className="font-serif-display shade absolute bottom-1 left-2 text-base text-[#F6E2B2]">{f.name}</b><span className="shade absolute bottom-1 right-2 text-xs"><Coin /> {num(Math.max(0, taxLines(s, f).reduce((v, l) => v + l.v, 0)))}</span></div>
      <div className="grid gap-4 p-3 md:grid-cols-3">
        <div>{row('loyalty', 100)}{row('security', 100)}{row('food', foodStore(f))}{row('prosperity', 9000)}{row('militia', 400)}</div>
        <div>
          <div className="text-[11px] text-[#CDBFA5]">{t('fief.tax')}</div>
          <div className="mb-2 flex gap-1">{(['low', 'normal', 'high'] as const).map((x) => <button key={x} aria-pressed={f.taxLevel === x} onClick={() => act((d) => setFief(d, f.id, { taxLevel: x }))} className={`plate plate-hover min-h-7 flex-1 rounded text-[11px] ${f.taxLevel === x ? 'plate-on' : ''}`}>{t(`tax.${x}`)}</button>)}</div>
          <div className="flex justify-between text-[11px]"><span className="text-[#CDBFA5]">{t('fief.budget')}</span><b className="tabular-nums">{num(budget)}</b></div>
          <Range label={t('fief.budget')} v={budget} min={0} max={600} step={10} on={(wageBudget) => act((d) => setFief(d, f.id, { wageBudget }))} />
          <p className={`mb-2 text-[11px] ${pay > budget ? 'num-down' : 'text-[#B8AA92]'}`}>{t(pay > budget ? 'fief.over' : 'fief.under', { n: pay, m: f.garrison })}</p>
          <label className="mb-2 flex items-center gap-2 text-xs"><input type="checkbox" className="h-4 w-4 accent-[#C9A45C]" checked={!!f.autoRecruit} onChange={(e) => act((d) => setFief(d, f.id, { autoRecruit: e.target.checked }))} />{t('fief.auto')}</label>
          <div className="text-[11px] text-[#CDBFA5]">{t('fief.project')}</div>
          <div className="grid grid-cols-2 gap-1">{(['irrigation', 'festival', 'militia', 'housing'] as const).map((x) => <button key={x} aria-pressed={f.continuousProject === x} onClick={() => act((d) => setFief(d, f.id, { continuousProject: x }))} className={`plate plate-hover min-h-7 rounded text-[11px] ${f.continuousProject === x ? 'plate-on' : ''}`}>{t(`project.${x}`)}</button>)}</div>
        </div>
        <div>
          <div className="mb-1 text-[11px] text-[#CDBFA5]">{t('keep.buildings')}</div>
          {(f.queue?.length ?? 0) > 0 && <div className="bronze-inset mb-1.5 rounded p-1.5 text-[11px]" data-queue>{f.queue!.map((q, i) => <div key={q.id} className="mb-1"><div className="flex justify-between"><span className="trunc">{i + 1}. {t(`building.${q.id}`)}</span><b className="tabular-nums">{t('ui.days', { n: worksDays(s, f, f.queue!.slice(0, i + 1).reduce((v, x) => v + x.left, 0)) })}</b></div>{i === 0 && <Bar v={q.total - q.left} max={q.total} label={t('fief.works')} />}</div>)}</div>}
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px]" data-reserve><span className="min-w-0 flex-1 leading-tight">{t('fief.reserve')} <b className="tabular-nums text-[#E8C56E]">{num(f.reserve ?? 0)}</b><span className="block text-[10px] text-[#B8AA92]">{t('fief.reserve.d', { n: RESERVE_DAY })}</span></span>{[250, 1000].map((n) => <Btn key={n} small disabled={s.hero.gold < n} onClick={() => act((d) => fundReserve(d, f.id, n))}>+{num(n)}</Btn>)}</div>
          {f.buildings.map((b) => <div key={b.id} className="flex items-center gap-2 py-0.5 text-xs"><span className="trunc flex-1">{t(`building.${b.id}`)} <span className="text-[#E0B866]">{'◆'.repeat(b.level)}</span></span><Btn small data-improve={b.id} disabled={b.level >= b.maxLevel || !!f.queue?.some((q) => q.id === b.id)} onClick={() => act((d) => improve(d, f.id, b.id))}>{b.level >= b.maxLevel ? t('ui.max') : <><Coin size={10} />{num(buildCost(b.level))}</>}</Btn></div>)}
          {s.troops.length > 0 && <><div className="mb-1 mt-2 text-[11px] text-[#CDBFA5]">{t('fief.send')}</div><div className="flex flex-wrap gap-1">{s.troops.map((x) => <Btn key={x.troopId} small title={t(`troop.${x.troopId}`)} onClick={(e) => act((d) => moveGarrison(d, f.id, x.troopId, e.shiftKey ? 10 : 1))}><TroopBadge def={TROOPS[x.troopId]} size={14} />+1</Btn>)}</div></>}
        </div>
      </div>
    </div>
  );
};

// ---- Dynasty -------------------------------------------------------------------------------

export const DynastyScreen: React.FC = () => {
  const g = useGame();
  const { s, act } = g;
  const [pick, setPick] = useState<string | null>(null);
  const fam = s.hero.family;
  const by = (r: FamilyMember['relation'][]): FamilyMember[] => fam.filter((m) => r.includes(m.relation));
  const heir = heirOf(s);
  const m = fam.find((x) => x.id === pick);
  const spouse = by(['spouse'])[0];
  const kids = by(['child']);
  const node = (x: FamilyMember, w = 52): React.ReactNode => (
    <button key={x.id} data-kin={x.id} onClick={() => setPick(x.id)} className={`relative flex w-[92px] flex-col items-center rounded p-1 text-center hover:bg-white/5 short:w-[78px] ${x.alive ? '' : 'opacity-60 grayscale'}`}>
      {heir?.id === x.id && <span className="absolute -top-2 text-base leading-none text-[#EFC04E]" title={t('dyn.heir')}>♛</span>}
      {kinPortrait(x, w, x.relation === 'spouse' ? '#EFC04E' : '#8A6B39')}
      <b className="trunc mt-0.5 w-full text-[11px] leading-tight text-[#F2D9A2]">{x.name.split(' ')[0]}</b>
      <span className="text-[11px] leading-tight text-[#B8AA92]">{t(`kin.${x.relation}`)} · {x.alive ? x.age : '†'}</span>
      {x.relation === 'child' && <span className="flex items-center gap-0.5"><i className="h-2 w-2 rounded-full" style={{ background: CUL[x.culture] }} />{x.culture2 && <i className="h-2 w-2 rounded-full" style={{ background: CUL[x.culture2] }} />}<span className="text-[10px] text-[#E8C88A]">{t(adult(x) ? `famrole.${x.role}` : `edu.${x.education}`)}</span></span>}
    </button>
  );
  const line = 'bg-gradient-to-b from-[#EFC04E] to-[#8A6B39]';
  return (
    <Screen title={t('nav.dynasty')} topic="dynasty" icon={<TreePine size={20} className="text-[#E0B866]" />} right={<Btn small data-find-spouse onClick={() => g.open('encyclopedia', 'nobles:unmarried')}>{t('dyn.find')}</Btn>}>
      <div className="flex h-full">
        <div className="solmar-scroll min-w-0 flex-1 overflow-auto p-3 short:p-2">
          <div className="mx-auto flex w-max min-w-full flex-col items-center" data-tree>
            <div className="flex gap-1">{by(['grandfather', 'grandmother']).map((x) => node(x, 40))}</div><div className={`h-4 w-0.5 ${line}`} />
            <div className="flex gap-1">{by(['father', 'mother']).map((x) => node(x, 46))}</div><div className={`h-4 w-0.5 ${line}`} />
            <div className="flex items-center">
              <div className="flex">{by(['sibling']).map((x) => node(x, 46))}</div>{by(['sibling']).length > 0 && <div className="h-0.5 w-8 bg-[#B8893A]" />}
              <button onClick={() => g.open('character')} className="plate plate-on flex w-[100px] flex-col items-center rounded p-1.5"><HeroPortrait hero={s.hero} w={62} /><b className="trunc mt-0.5 w-full text-center text-[11px] text-[#F2D9A2]">{s.hero.name.split(' ')[0]}</b><span className="text-[11px] text-[#B8AA92]">{t('kin.player')} · {s.hero.appearance.age}</span></button>
              <div className="flex w-16 flex-col items-center"><div className={`h-0.5 w-full ${spouse ? 'bg-[#EFC04E]' : 'bg-[#5B4728]'}`} /><svg width={34} height={24} viewBox="0 0 34 24" className="-mt-3" aria-hidden="true"><circle cx={13} cy={12} r={8} fill="none" stroke={spouse ? '#EFC04E' : '#5B4728'} strokeWidth={2.6} /><circle cx={21} cy={12} r={8} fill="none" stroke={spouse ? '#F6E2B2' : '#5B4728'} strokeWidth={2.6} /></svg>{spouse && <span className="text-[11px] text-[#E98F84]" title={t('dyn.bond')}>♥ {spouse.bond}</span>}</div>
              {spouse ? node(spouse, 62) : <button data-seek onClick={() => g.open('encyclopedia', 'nobles:unmarried')} className="bronze-inset flex h-24 w-[92px] flex-col items-center justify-center rounded border-dashed p-1 text-center text-[11px] leading-tight text-[#CDBFA5]"><span className="text-lg text-[#C9A45C]">♡</span>{t('dyn.seek')}</button>}
            </div>
            <div className={`h-4 w-0.5 ${line}`} /><div className="flex gap-1 border-t-2 border-[#B8893A] pt-3">{kids.length ? kids.map((x) => node(x, 46)) : <p className="px-6 py-2 text-xs text-[#B8AA92]">{t(spouse ? 'dyn.noKids' : 'dyn.noSpouse')}</p>}</div>
          </div>
        </div>
        <aside className="solmar-scroll w-[290px] shrink-0 overflow-y-auto border-l border-[#7A6035] p-3 short:w-[220px] short:p-2">
          {m ? <Kin m={m} /> : <><Head>{t('dyn.how')}</Head><Retire /><ol className="space-y-1.5 text-xs leading-relaxed text-[#CDBFA5]">{[1, 2, 3, 4, 5].map((i) => <li key={i} className="flex gap-2"><b className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#8A5B1E] text-[11px] text-[#FFE39A]">{i}</b><span>{t(`dyn.step${i}`)}</span></li>)}</ol></>}
        </aside>
      </div>
    </Screen>
  );
};
const CUL: Record<string, string> = { aurelia: '#A8553A', brevand: '#4A6B95', qazari: '#D3A24E', gaeloc: '#5E8A4A', volgrad: '#8A5BA0', khorgan: '#C8655B', skarheim: '#5C8A96' };
const Kin: React.FC<{ m: FamilyMember }> = ({ m }) => {
  const g = useGame();
  const { s, act } = g;
  const [gov, setGov] = useState(false);
  const fiefs = myFiefs(s).filter((f) => f.type !== 'village');
  return (
    <>
      <div className="flex gap-3">{kinPortrait(m, 70, '#E0B866')}<div className="min-w-0"><b className="font-serif-display block text-sm leading-tight text-[#F2D9A2]">{m.name}</b><span className="text-[11px] text-[#B8AA92]">{t(`kin.${m.relation}`)} · {m.alive ? t('ui.years', { n: m.age }) : t('dyn.late')}</span><div className="text-[11px]">{t(`culture.${m.culture}`)}{m.culture2 ? ` + ${t(`culture.${m.culture2}`)}` : ''}</div><div className="mt-1"><Traits traits={m.traits} /></div></div></div>
      {m.alive && (
        <>
          <div className="mt-2"><Stat k={t('dyn.bond')} v={m.bond} /><Bar v={m.bond} color="#C8655B" label={t('dyn.bond')} /></div>
          <Btn small className="mt-1.5 w-full" onClick={() => act((d) => spendTime(d, m.id))}>{t('dyn.time', { n: 40 })}</Btn>
          {['child', 'sibling', 'spouse'].includes(m.relation) && <Btn small className="mt-1.5 w-full" data-heir disabled={s.hero.heirId === m.id} onClick={() => act((d) => setHeir(d, m.id), { k: 'dyn.heirSet', p: { name: m.name } })}>♛ {t('dyn.designate')}</Btn>}
          {m.relation === 'spouse' && heroById(s, m.id) && <Btn small className="mt-1.5 w-full" onClick={() => g.talk(m.id)}>{t('ui.talk')}</Btn>}
          {!adult(m) && <><Head className="mt-3" right={t(`stage.${stageOf(m)}`)}>{t('dyn.education')}</Head><p className="mb-1.5 text-[11px] leading-snug text-[#CDBFA5]">{t(`stage.${stageOf(m)}.d`, { n: 18 - m.age })}</p>{m.schooling && <p className="mb-1.5 text-[11px] tabular-nums" data-schooling>{Object.entries(m.schooling).map(([e, n]) => `${t(`edu.${e}`)} ${n}`).join(' · ')}</p>}<div className="grid grid-cols-2 gap-1">{(['warrior', 'steward', 'envoy', 'scholar'] as EducationFocus[]).map((e) => <button key={e} aria-pressed={m.education === e} onClick={() => act((d) => setEducation(d, m.id, e))} className={`plate plate-hover min-h-8 rounded text-[11px] ${m.education === e ? 'plate-on' : ''}`}>{t(`edu.${e}`)}</button>)}</div></>}
          {adult(m) && !['grandfather', 'grandmother'].includes(m.relation) && <><Head className="mt-3">{t('dyn.role')}</Head><div className="grid grid-cols-2 gap-1">{(['none', 'companion', 'party_leader', 'governor'] as const).map((r) => <button key={r} aria-pressed={m.role === r} disabled={r === 'governor' && !fiefs.length} title={r === 'governor' && !fiefs.length ? t('err.needLand') : undefined} onClick={() => (r === 'governor' ? setGov(true) : act((d) => setFamilyRole(d, m.id, r)))} className={`plate plate-hover min-h-8 rounded text-[11px] disabled:opacity-45 ${m.role === r ? 'plate-on' : ''}`}>{t(`famrole.${r}`)}</button>)}</div></>}
        </>
      )}
      {gov && <Modal title={t('dyn.govern')} onClose={() => setGov(false)}><div className="grid gap-2">{fiefs.map((f) => <Btn key={f.id} onClick={() => { act((d) => setFamilyRole(d, m.id, 'governor', f.id)); setGov(false); }}>{f.name}</Btn>)}</div></Modal>}
    </>
  );
};
