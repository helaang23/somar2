import { Award, Coins, Plus, Shield, Star, UserRound, Users, Wheat, X } from 'lucide-react';
import React, { useState } from 'react';
import { RESERVE_DAY, buildCost, fundReserve, improve, moveGarrison, setFief, workSpeed, worksDays } from '../../core/actions';
import { partyPerk } from '../../core/perks';
import { adult, setFamilyRole } from '../../core/dynasty';
import { feat, fiefTax, fiefTrend, foodStore, garrisonCost, getPartyCapacity, getPartyCounts, taxLines, type Line } from '../../core/gameState';
import { TROOPS } from '../../data/troops';
import type { SettlementDef } from '../../data/types';
import { num, signed, t } from '../../i18n/translations';
import { useGame } from '../game';
import { Breakdown, Btn, Coin, Gold, Head, Range, Tab, Tip, kinPortrait } from '../kit';
import { CircleMedallion, GoldDivider, OrnateHeaderTab, SmokyPanel } from '../ui/Ornate';
import { TroopBadge } from '../ui/Marks';
import { WorkIcon } from '../ui/Works';

/** What the party owns, along the very foot of the window. */
export const ResourceBar: React.FC = () => {
  const { s } = useGame();
  const c = getPartyCounts(s.troops);
  const item = (k: string, icon: React.ReactNode, v: React.ReactNode): React.ReactNode => <Tip key={k} body={t(k)}><span className="flex items-center gap-1.5 text-xs tabular-nums short:text-[11px]">{icon}{v}</span></Tip>;
  return (
    <div className="map-bar flex h-9 shrink-0 items-center justify-center gap-8 px-3 short:h-7 short:gap-6" data-resources>
      {item('ui.gold', <Coin />, num(s.hero.gold))}{item('hud.influence', <Star size={13} className="text-gold" />, num(s.hero.influence))}{item('hud.food', <Wheat size={13} className="text-gold" />, t('ui.days', { n: Math.floor(s.foodDays) }))}{item('hud.party', <Users size={13} className="text-gold" />, `${c.healthy + 1}/${getPartyCapacity(s)}`)}{item('hud.morale', <Award size={13} className="text-gold" />, s.morale)}
    </div>
  );
};

const DAILY = ['irrigation', 'festival', 'militia', 'housing'] as const;
const EFFECTS = new Set(['walls', 'granary', 'barracks', 'shipyard']);
type Pick = { kind: 'build' | 'daily'; id: string };

/** One table for a fief: who rules it, how it fares, what it builds. */
export const ManageFief: React.FC<{ id: string; onClose: () => void }> = ({ id, onClose }) => {
  const g = useGame();
  const { s, act } = g;
  const f = s.settlements.find((x) => x.id === id)!;
  const [tab, setTab] = useState<'works' | 'rule'>('works');
  const [pick, setPick] = useState<Pick>(() => (f.buildings.length ? { kind: 'build', id: f.queue?.[0]?.id ?? f.buildings[0].id } : { kind: 'daily', id: 'irrigation' }));
  const [ask, setAsk] = useState(false);
  const ruler = s.hero.family.find((m) => m.role === 'governor' && m.governorOf === f.id && m.alive);
  const kin = s.hero.family.filter((m) => m.alive && adult(m) && !['grandfather', 'grandmother'].includes(m.relation));
  const trend = fiefTrend(s, f);
  const sum = (l: Line[]): number => l.reduce((v, x) => v + x.v, 0);
  const row = (k: string, icon: React.ReactNode, v: number, lines: Line[] | null, d?: number, tip?: string): React.ReactNode => (
    <Tip key={k} block body={lines ? <Breakdown title={t(k)} lines={lines} /> : tip}>
      <div className="flex items-center gap-2 py-0.5 text-xs tabular-nums short:text-[11px]"><span className="flex w-4 shrink-0 justify-center text-gold">{icon}</span><span className="trunc flex-1 text-soft">{t(k)}</span><b>{num(v)}</b><span className={`w-9 shrink-0 text-right ${d === undefined ? '' : d >= 0 ? 'num-up' : 'num-down'}`}>{d === undefined ? '' : signed(d)}</span></div>
    </Tip>
  );
  const medal = (p: Pick, on: boolean, level?: number): React.ReactNode => {
    const chosen = pick.kind === p.kind && pick.id === p.id;
    const name = t(`${p.kind === 'build' ? 'building' : 'project'}.${p.id}`);
    return (
      <button key={p.id} data-work={p.id} aria-pressed={chosen} aria-label={name} title={name} onClick={() => setPick(p)} className="flex w-[62px] flex-col items-center short:w-[56px]">
        <CircleMedallion size={46} on={on || chosen} level={level}><WorkIcon id={p.id} size={24} />{on && <i className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border border-ink bg-pos" />}</CircleMedallion>
        <span className={`clamp2 mt-0.5 text-center text-[10px] leading-tight ${chosen ? 'text-gold' : 'text-muted'}`}>{name}</span>
      </button>
    );
  };
  const b = pick.kind === 'build' ? f.buildings.find((x) => x.id === pick.id) : undefined;
  const q = b && f.queue?.find((x) => x.id === b.id);
  const cost = b ? Math.round(buildCost(b.level) * (1 - partyPerk(s)('build_rate') - feat(s.hero, 'build_rate'))) : 0;
  const before = q ? f.queue!.slice(0, f.queue!.indexOf(q) + 1).reduce((v, x) => v + x.left, 0) : 0;
  const budget = f.wageBudget ?? 40;
  const pay = garrisonCost(s, f);
  return (
    <div className="veil pointer-events-auto fixed inset-0 z-40 flex flex-col" data-screen="manage" data-fief={f.id}>
      <div className="flex min-h-0 flex-1 items-center justify-center px-3 pb-2 pt-4 short:px-1.5 short:pb-1 short:pt-2">
        <SmokyPanel as="section" role="dialog" aria-modal="true" aria-label={`${t('manage.title')} ${f.name}`} className="relative flex max-h-full w-full max-w-5xl flex-col px-4 pb-3 short:px-2 short:pb-1">
          <div className="absolute -top-3 left-1/2 z-10 max-w-[60%] -translate-x-1/2 short:-top-1.5"><OrnateHeaderTab title={`${t('manage.title')} · ${f.name}`} /></div>
          <div className="flex h-10 shrink-0 items-center justify-end short:h-9"><button className="btn-solmar flex h-9 w-9 items-center justify-center" data-manage-close onClick={onClose} aria-label={t('ui.close')}><X size={16} /></button></div>
          <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto">
            <div className="grid grid-cols-[190px_1px_1fr_1px_190px] gap-4 short:grid-cols-[150px_1px_1fr_1px_150px] short:gap-2.5">
              <div className="flex items-center gap-2.5" data-governor>
                <span className="shrink-0 border border-line p-0.5">{ruler ? kinPortrait(ruler, 56, 'transparent') : <span className="flex h-[66px] w-14 items-center justify-center bg-ink/70 text-line short:h-14 short:w-11"><UserRound size={30} strokeWidth={1.2} /></span>}</span>
                <div className="min-w-0"><div className="text-[10px] text-muted">{t('manage.governor')}</div><b className="font-serif-display clamp2 text-xs leading-tight">{ruler?.name ?? t('manage.noGovernor')}</b><Btn small className="mt-1" data-appoint onClick={() => setAsk((v) => !v)}>{t('manage.appoint')}</Btn></div>
              </div>
              <i className="rule-v" />
              <div className="grid grid-cols-2 content-center gap-x-6 short:gap-x-3" data-changes>
                {row('manage.tax', <Coins size={13} />, fiefTax(s, f), taxLines(s, f))}
                {row('manage.food', <Wheat size={13} />, f.food, [...trend.food], sum(trend.food), String(foodStore(f)))}
                {row('manage.people', <Users size={13} />, f.prosperity, trend.prosperity, sum(trend.prosperity))}
                {row('manage.militia', <WorkIcon id="militia" size={13} />, f.militia, trend.militia, sum(trend.militia))}
                {row('manage.work', <WorkIcon id="civic" size={13} />, workSpeed(s, f), null, undefined, t('manage.work.d'))}
                {row('fief.security', <Shield size={13} />, f.security, trend.security, sum(trend.security))}
                {row('manage.morale', <Award size={13} />, f.loyalty, trend.loyalty, sum(trend.loyalty))}
                {row('fief.garrison', <WorkIcon id="barracks" size={13} />, f.garrison, null, undefined, t(pay > budget ? 'fief.over' : 'fief.under', { n: pay, m: f.garrison }))}
              </div>
              <i className="rule-v" />
              <div className="flex items-center justify-between gap-2" data-reserve>
                <div className="text-[11px]"><div className="text-muted">{t('manage.purse')}</div><Gold n={s.hero.gold} className="text-sm" /><div className="mt-1 text-muted">{t('manage.reserve')}</div><Gold n={f.reserve ?? 0} className="text-sm text-gold" /></div>
                <Tip body={t('fief.reserve.d', { n: RESERVE_DAY })}><div className="flex flex-col items-center gap-0.5"><button data-fund={250} disabled={s.hero.gold < 250} aria-label={t('manage.hurry', { n: 250 })} onClick={() => act((d) => fundReserve(d, f.id, 250))} className="medal h-11 w-11 text-gold disabled:opacity-40"><Plus size={20} /></button><span className="text-[10px] tabular-nums text-muted">+250</span></div></Tip>
              </div>
            </div>
            {ask && <div className="mt-2 flex flex-wrap gap-1.5" data-kin-list>{kin.length ? kin.map((m) => <button key={m.id} aria-pressed={ruler?.id === m.id} className={`plate plate-hover flex min-h-11 items-center gap-2 p-1 pr-3 text-left text-xs ${ruler?.id === m.id ? 'plate-on' : ''}`} onClick={() => { act((d) => setFamilyRole(d, m.id, 'governor', f.id)); setAsk(false); }}>{kinPortrait(m, 30)}<span>{m.name}<span className="block text-[10px] text-muted">{t(`kin.${m.relation}`)} · {m.age}</span></span></button>) : <p className="text-xs text-muted">{t('manage.appoint.none')}</p>}</div>}
            <div className="mt-1 flex justify-center"><Tab id="works" on={tab === 'works'} onClick={() => setTab('works')}>{t('manage.works')}</Tab><Tab id="rule" on={tab === 'rule'} onClick={() => setTab('rule')}>{t('manage.rule')}</Tab></div>
            <GoldDivider className="mb-2" />
            {tab === 'works' ? (
              <div className="grid grid-cols-[1.25fr_1fr] gap-4 short:gap-2.5">
                <div>
                  {f.buildings.length > 0 && <><Head>{t('manage.projects')}</Head><div className="mb-2 flex flex-wrap gap-x-1 gap-y-1.5" data-queue={f.queue?.length ?? 0}>{f.buildings.map((x) => medal({ kind: 'build', id: x.id }, !!f.queue?.some((y) => y.id === x.id), x.level))}</div></>}
                  <Head>{t('manage.daily')}</Head><div className="flex flex-wrap gap-x-1 gap-y-1.5">{DAILY.map((x) => medal({ kind: 'daily', id: x }, f.continuousProject === x))}</div>
                </div>
                <SmokyPanel tone="card" className="self-start p-3 short:p-2" data-work-card={pick.id}>
                  <div className="flex items-center gap-3"><CircleMedallion size={82} on className="short:[&>span:first-child]:!h-14 short:[&>span:first-child]:!w-14"><WorkIcon id={pick.id} size={46} /></CircleMedallion><div className="min-w-0"><h3 className="font-serif-display text-base font-bold leading-tight text-gold short:text-sm">{t(`${b ? 'building' : 'project'}.${pick.id}`)}</h3>{b && <span className="text-[11px] tabular-nums text-muted">{t('ui.tier', { n: `${b.level}/${b.maxLevel}` })}</span>}</div></div>
                  <p className="font-book my-2 text-[15px] leading-snug text-soft short:my-1 short:text-[13px]">{t(`${b ? 'building' : 'project'}.${pick.id}.d`)}</p>
                  <GoldDivider className="mb-1.5" />
                  <div className="flex justify-between gap-3 text-[11px]"><span className="text-muted">{t('manage.effect')}</span><span className={`text-right ${!b || EFFECTS.has(b.id) ? 'num-up' : 'text-muted'}`}>{t(!b ? `project.${pick.id}.e` : EFFECTS.has(b.id) ? `building.${b.id}.e` : 'building.none.e')}</span></div>
                  {b && !q && b.level < b.maxLevel && <><div className="flex justify-between text-[11px]"><span className="text-muted">{t('manage.cost')}</span><Gold n={cost} /></div><div className="flex justify-between text-[11px]"><span className="text-muted">{t('manage.time')}</span><b className="tabular-nums">{t('ui.days', { n: worksDays(s, f, 300 + b.level * 260) })}</b></div></>}
                  {b ? (q ? <p className="mt-2 text-center text-xs text-gold">{t('manage.inHand')} · {t('manage.left', { n: worksDays(s, f, before) })}</p> : b.level >= b.maxLevel ? <p className="mt-2 text-center text-xs text-gold">{t('manage.full')}</p> : <Btn primary className="mt-2 w-full" data-improve={b.id} disabled={s.hero.gold < cost} onClick={() => act((d) => improve(d, f.id, b.id))}>{t('manage.build', { n: b.level + 1 })}</Btn>)
                    : f.continuousProject === pick.id ? <p className="mt-2 text-center text-xs text-gold">{t('manage.chosen')}</p> : <Btn primary className="mt-2 w-full" data-daily={pick.id} onClick={() => act((d) => setFief(d, f.id, { continuousProject: pick.id as (typeof DAILY)[number] }))}>{t('manage.choose')}</Btn>}
                </SmokyPanel>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-5 short:gap-3">
                <div>
                  <Head>{t('fief.tax')}</Head>
                  <div className="mb-3 flex gap-1.5">{(['low', 'normal', 'high'] as const).map((x) => <button key={x} data-tax={x} aria-pressed={f.taxLevel === x} onClick={() => act((d) => setFief(d, f.id, { taxLevel: x }))} className={`plate plate-hover min-h-10 flex-1 text-xs ${f.taxLevel === x ? 'plate-on text-gold' : ''}`}>{t(`tax.${x}`)}</button>)}</div>
                  <Head right={num(budget)}>{t('fief.budget')}</Head>
                  <Range label={t('fief.budget')} v={budget} min={0} max={600} step={10} on={(wageBudget) => act((d) => setFief(d, f.id, { wageBudget }))} />
                  <p className={`mb-2 mt-1 text-[11px] ${pay > budget ? 'num-down' : 'text-muted'}`}>{t(pay > budget ? 'fief.over' : 'fief.under', { n: pay, m: f.garrison })}</p>
                  <label className="flex min-h-10 items-center gap-2 text-xs"><input type="checkbox" className="h-5 w-5 accent-gold" checked={!!f.autoRecruit} onChange={(e) => act((d) => setFief(d, f.id, { autoRecruit: e.target.checked }))} />{t('fief.auto')}</label>
                </div>
                <div>
                  <Head>{t('fief.send')}</Head>
                  {s.troops.length ? <div className="flex flex-wrap gap-1.5">{s.troops.map((x) => <Btn key={x.troopId} title={t(`troop.${x.troopId}`)} onClick={(e) => act((d) => moveGarrison(d, f.id, x.troopId, e.shiftKey ? 10 : 1))}><TroopBadge def={TROOPS[x.troopId]} size={18} /><span className="tabular-nums">{x.count}</span> +1</Btn>)}</div> : <p className="text-xs text-muted">{t('party.alone')}</p>}
                </div>
              </div>
            )}
          </div>
        </SmokyPanel>
      </div>
      <ResourceBar />
    </div>
  );
};
