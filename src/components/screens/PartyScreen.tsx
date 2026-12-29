import { ArrowUpCircle, ScrollText, Users } from 'lucide-react';
import React, { useState } from 'react';
import { XP_TO_NEXT, dismiss, executeLord, exileLord, readyToUpgrade, recruitCaptive, recruitCaptiveChance, releaseLord, upgrade, upgradeCost } from '../../core/actions';
import { captiveLimit, ransomValue } from '../../core/battleOutcome';
import { calculateUnitPower, stackPower } from '../../game/combatMath';
import { capacityLines, dailyFood, getPartyCapacity, getPartyCounts, heroById, moraleLines, speedLines, wageLines } from '../../core/gameState';
import { TROOPS } from '../../data/troops';
import type { QuestDef } from '../../data/types';
import { msg, num, t } from '../../i18n/translations';
import { useGame } from '../game';
import { Bar, Breakdown, Btn, Coin, Empty, Head, Modal, NpcPortrait, Screen, Stat, Tab, Tip } from '../kit';
import { TroopBadge } from '../ui/Marks';

export const PartyScreen: React.FC = () => {
  const g = useGame();
  const { s, act } = g;
  const [tab, setTab] = useState<'troops' | 'captives'>('troops');
  const [doom, setDoom] = useState<string | null>(null);
  const c = getPartyCounts(s.troops);
  const held = s.captives.reduce((v, x) => v + x.count, 0);
  const lords = s.heroes.filter((h) => h.captiveOf === 'player');
  return (
    <Screen title={t('nav.party')} topic="party" icon={<Users size={20} className="text-[#E0B866]" />} tabs={<><Tab id="troops" on={tab === 'troops'} onClick={() => setTab('troops')}>{t('party.troops')} {c.total}</Tab><Tab id="captives" on={tab === 'captives'} onClick={() => setTab('captives')}>{t('party.captives')} {held + lords.length}</Tab></>}>
      <div className="mx-auto grid h-full max-w-6xl grid-cols-[1fr_250px] gap-3 p-3 short:grid-cols-[1fr_200px] short:gap-2 short:p-2">
        <div className="solmar-scroll min-h-0 overflow-y-auto pr-1">
          {tab === 'troops' && (s.troops.length ? s.troops.map((x) => {
            const def = TROOPS[x.troopId];
            const ready = readyToUpgrade(s, x.troopId);
            const need = XP_TO_NEXT[def.tier];
            return (
              <div key={x.troopId} data-troop={x.troopId} className="plate mb-1.5 flex items-center gap-2.5 rounded p-2 short:p-1.5">
                <Tip body={<><b className="text-[#F2D9A2]">{t(`troop.${def.id}`)}</b><br />{t(`arch.${def.archetype}`)} · {t(`culture.${def.culture}`)}<br />{t('notable.stats', { hp: def.hp, a: def.armor, s: def.skill })}<br />{t('party.power')}: {num(calculateUnitPower(def), 1)}</>}><TroopBadge def={def} /></Tip>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><b className="font-serif-display trunc text-[13px] text-[#F2D9A2]">{t(`troop.${def.id}`)}</b><span className="shrink-0 text-xs tabular-nums">×{x.count}</span>{x.wounded > 0 && <span className="num-down shrink-0 text-[11px]">{t('party.wounded', { n: x.wounded })}</span>}</div>
                  <div className="trunc text-[11px] text-[#B8AA92]">{t(`arch.${def.archetype}`)} · {t('party.pay', { n: def.wage })}</div>
                  {def.upgradeTo.length > 0 && need > 0 && <Bar v={((x.xp ?? 0) % need) + (ready ? need : 0)} max={need} h={4} className="mt-1" label={t('party.xp')} />}
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-1">
                  {def.upgradeTo.map((to) => <Tip key={to} body={<><b className="text-[#F2D9A2]">{t(`troop.${to}`)}</b><br />{t(`arch.${TROOPS[to].archetype}`)} · {t('ui.tier', { n: TROOPS[to].tier })}<br />{t('party.upCost', { n: upgradeCost(s, to), m: ready })}</>}><Btn small primary={ready > 0} disabled={ready <= 0} onClick={(e) => act((d) => upgrade(d, x.troopId, to, e.shiftKey ? 5 : 1))}><ArrowUpCircle size={12} /><TroopBadge def={TROOPS[to]} size={15} />{ready > 0 && ready}</Btn></Tip>)}
                  <Btn small aria-label={t('party.dismiss')} title={t('party.dismiss')} onClick={() => act((d) => dismiss(d, x.troopId, 1))}>−1</Btn>
                </div>
              </div>
            );
          }) : <Empty title={t('party.alone')} body={t('party.alone.d')} />)}
          {tab === 'captives' && (held + lords.length ? (
            <>
              {lords.map((h) => <div key={h.id} className="plate mb-1.5 flex items-center gap-2.5 rounded p-2"><NpcPortrait h={h} w={42} /><div className="min-w-0 flex-1"><b className="font-serif-display trunc block text-[13px] text-[#F2D9A2]">{h.name}</b><span className="text-[11px] text-[#B8AA92]">{t(`person.${h.role}`)}</span></div><Btn small onClick={() => act((d) => releaseLord(d, h.id), { k: 'party.released', p: { name: h.name } })}>{t('party.release')}</Btn><Btn small disabled={!h.kingdom || h.role === 'ruler'} title={t('party.exile.d')} onClick={() => act((d) => exileLord(d, h.id), { k: 'party.exiled', p: { name: h.name } })}>{t('party.exile')}</Btn>{s.rules.heroDeath !== 'disabled' && <Btn small data-execute={h.id} title={t('party.execute.d')} onClick={() => setDoom(h.id)}>{t('party.execute')}</Btn>}</div>)}
              {doom && <Modal title={t('party.execute')} onClose={() => setDoom(null)}><p className="max-w-md text-sm leading-relaxed">{t('party.executeWarn', { name: heroById(s, doom)?.name ?? '' })}</p><div className="mt-3 flex justify-end gap-2"><Btn onClick={() => setDoom(null)}>{t('ui.cancel')}</Btn><Btn primary data-execute-yes onClick={() => { act((d) => executeLord(d, doom)); setDoom(null); }}>{t('party.executeGo')}</Btn></div></Modal>}
              {s.captives.map((x) => {
                const def = TROOPS[x.troopId];
                return (
                  <div key={x.troopId} className="plate mb-1.5 flex items-center gap-2.5 rounded p-2"><TroopBadge def={def} /><div className="min-w-0 flex-1"><b className="font-serif-display trunc block text-[13px] text-[#F2D9A2]">{t(`troop.${def.id}`)} ×{x.count}</b><span className="text-[11px] text-[#B8AA92]"><Coin size={10} /> {t('party.ransom', { n: ransomValue(s, def.id) })}</span></div>
                    <Btn small onClick={() => act((d) => recruitCaptive(d, x.troopId), { k: 'party.joined' })}>{t('party.persuade', { c: Math.round(recruitCaptiveChance(s, x.troopId) * 100) })}</Btn>
                    <Btn small onClick={() => act((d) => { const k = d.captives.find((v) => v.troopId === x.troopId)!; k.count--; d.captives = d.captives.filter((v) => v.count > 0); })}>{t('party.release')}</Btn></div>
                );
              })}
              <p className="text-[11px] text-[#B8AA92]">{t('party.ransomHint')}</p>
            </>
          ) : <Empty title={t('party.noCaptives')} body={t('party.noCaptives.d')} />)}
        </div>
        <aside className="solmar-scroll min-h-0 overflow-y-auto">
          <Head>{t('party.summary')}</Head>
          <div className="plate rounded p-2.5">
            <Stat k={t('party.healthy')} v={c.healthy + 1} /><Stat k={t('party.woundedAll')} v={c.wounded} tone={c.wounded ? 'down' : undefined} />
            <Stat k={t('party.cap')} v={getPartyCapacity(s)} tip={<Breakdown title={t('party.cap')} lines={capacityLines(s)} digits={0} />} />
            <Stat k={t('party.captiveCap')} v={`${held}/${captiveLimit(s)}`} />
            <Stat k={t('party.power')} v={num(stackPower(s.troops))} />
            <Stat k={t('party.wage')} v={num(wageLines(s).reduce((v, l) => v + l.v, 0))} tip={<Breakdown title={t('party.wage')} lines={wageLines(s)} digits={0} />} />
            <Stat k={t('party.eats')} v={num(dailyFood(s), 1)} />
            <Stat k={t('hud.speed')} v={num(s.partySpeed, 2)} tip={<Breakdown title={t('hud.speed')} lines={speedLines(s)} digits={2} />} />
            <Stat k={t('hud.morale')} v={s.morale} tip={<Breakdown title={t('hud.morale')} lines={moraleLines(s)} digits={0} />} />
            <Bar v={s.morale} color={s.morale < 35 ? '#C8655B' : '#89C268'} label={t('hud.morale')} />
          </div>
          <p className="mt-2 text-[11px] leading-snug text-[#B8AA92]">{t('party.tip')}</p>
        </aside>
      </div>
    </Screen>
  );
};

export const QuestScreen: React.FC = () => {
  const g = useGame();
  const { s } = g;
  const [tab, setTab] = useState<'active' | 'done' | 'failed'>('active');
  const [pick, setPick] = useState<string | null>(null);
  const set: Record<typeof tab, QuestDef[]> = { active: s.quests.filter((q) => q.accepted && !q.completed && !q.failed), done: s.quests.filter((q) => q.completed), failed: s.quests.filter((q) => q.failed) };
  const list = set[tab];
  const q = list.find((x) => x.id === pick) ?? list[0];
  const giver = q && heroById(s, q.giverId);
  const place = q && s.settlements.find((x) => x.id === q.settlementId);
  const target = q && s.settlements.find((x) => x.id === q.targetSettlementId);
  const go = q?.type === 'diplomacy' && !q.ready ? target : place;
  return (
    <Screen title={t('nav.quests')} topic="quests" icon={<ScrollText size={20} className="text-[#E0B866]" />} tabs={(['active', 'done', 'failed'] as const).map((x) => <Tab key={x} id={x} on={tab === x} onClick={() => setTab(x)}>{t(`quests.${x}`)} {set[x].length}</Tab>)}>
      {!q ? <Empty title={t(`quests.none.${tab}`)} body={t('quests.none.d')} /> : (
        <div className="mx-auto grid h-full max-w-5xl grid-cols-[240px_1fr] gap-3 p-3 short:grid-cols-[190px_1fr] short:p-2">
          <div className="solmar-scroll min-h-0 overflow-y-auto">{list.map((x) => <button key={x.id} onClick={() => setPick(x.id)} className={`plate plate-hover mb-1.5 block w-full rounded p-2 text-left ${x.id === q.id ? 'plate-on' : ''}`}><b className="font-serif-display clamp2 text-xs text-[#F2D9A2]">{msg(x.title)}</b>{tab === 'active' && <span className="text-[11px] text-[#B8AA92]">{t('quests.left', { n: x.daysLeft })}</span>}</button>)}</div>
          <div className="parch solmar-scroll min-h-0 overflow-y-auto rounded p-5 short:p-3">
            <h2 className="font-serif-display text-lg font-bold short:text-sm">{msg(q.title)}</h2>
            <div className="my-3 flex items-center gap-3">{giver && <NpcPortrait h={giver} w={56} />}<div className="text-xs"><b>{q.giverName}</b><br />{place?.name}</div></div>
            <p className="text-[13px] leading-relaxed">{msg(q.description)}</p>
            <div className="my-3"><div className="mb-1 flex justify-between text-xs"><span>{t('quests.progress')}</span><b>{Math.min(q.goal, q.progress)}/{q.goal}</b></div><Bar v={q.progress} max={q.goal} color="#7A9A4A" label={t('quests.progress')} /></div>
            <p className="text-xs font-semibold">{t('quests.reward', { n: q.rewardDenar, r: q.rewardRenown })}</p>
            {tab === 'active' && go && <Btn className="mt-3" onClick={() => { g.act((d) => { d.partyTargetX = go.x; d.partyTargetZ = go.z; d.clock.speed = 1; }); g.open(null); }}>{t('quests.go', { place: go.name })}</Btn>}
          </div>
        </div>
      )}
    </Screen>
  );
};
