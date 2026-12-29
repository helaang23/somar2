import { Crown, Skull, Trophy } from 'lucide-react';
import React, { useState } from 'react';
import { readyToUpgrade } from '../../core/actions';
import { captiveLimit, claimReport, ransomValue } from '../../core/battleOutcome';
import { findItem } from '../../core/economy';
import { heroById } from '../../core/gameState';
import { TROOPS } from '../../data/troops';
import type { BattleReport, PartyTroopStack } from '../../data/types';
import { label, num, signed, t } from '../../i18n/translations';
import { useGame } from '../game';
import { ItemTile } from '../ItemIcon';
import { Btn, Coin, Head, HelpButton, NpcPortrait, Tip } from '../kit';
import { TroopBadge } from '../ui/Marks';
import { ItemCard } from './InventoryScreen';

/** What the field gave and what it cost. Nothing is kept until the player says so. */
export const ReportScreen: React.FC<{ r: BattleReport }> = ({ r }) => {
  const g = useGame();
  const { s, act } = g;
  const find = findItem(s);
  const [loot, setLoot] = useState<Record<string, number>>(() => Object.fromEntries(r.loot.map((x) => [x.itemId, x.count])));
  const held = s.captives.reduce((v, x) => v + x.count, 0);
  const room = Math.max(0, captiveLimit(s) - held);
  const [men, setMen] = useState<Record<string, number>>(() => { let left = room; return Object.fromEntries([...r.prisoners].sort((a, b) => TROOPS[b.troopId].tier - TROOPS[a.troopId].tier).map((x) => { const n = Math.min(left, x.count); left -= n; return [x.troopId, n]; })); });
  const taken = Object.values(men).reduce((a, b) => a + b, 0);
  const lord = heroById(s, r.capturedHeroId);
  const upgrades = s.troops.filter((x) => readyToUpgrade(s, x.troopId) > 0);
  const row = (title: string, l: PartyTroopStack[], tone: string): React.ReactNode => l.length > 0 && <div className="mb-1.5"><div className={`text-[11px] ${tone}`}>{title}</div><div className="flex flex-wrap gap-1">{l.map((x) => <Tip key={x.troopId} body={t(`troop.${x.troopId}`)}><span className="plate flex items-center gap-1 rounded px-1 text-[11px] tabular-nums"><TroopBadge def={TROOPS[x.troopId]} size={18} />{x.count}</span></Tip>)}</div></div>;
  const gain = (k: string, v: number): React.ReactNode => v !== 0 && <div className="bronze-inset min-w-16 flex-1 rounded px-2 py-1 text-center"><div className="text-[11px] text-[#B8AA92]">{t(k)}</div><b className={`text-sm tabular-nums ${v > 0 ? 'num-up' : 'num-down'}`}>{signed(v, 0)}</b></div>;
  const done = (): void => { act((d) => claimReport(d, loot, men)); g.tut('claimLoot'); };
  return (
    <main className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 short:p-1" data-screen="report">
      <div className="bronze-frame-solid flex max-h-full w-full max-w-4xl flex-col rounded">
        <header className="flex shrink-0 items-center gap-3 border-b border-[#7A6035] px-4 py-2 short:py-1">{r.outcome === 'victory' ? <Trophy size={22} className="text-[#EFC04E]" /> : <Skull size={22} className="text-[#C8655B]" />}<div className="min-w-0 flex-1"><h2 className="font-serif-display text-lg font-bold leading-tight text-[#F2D9A2] short:text-sm">{t(`report.${r.outcome}`)}</h2><p className="trunc text-[11px] text-[#B8AA92]">{t('report.against', { who: label(r.enemyName) })}{r.autoResolved ? ` · ${t('report.auto')}` : ` · ${t('report.kills', { n: r.playerKills })}`}</p></div><HelpButton topic="battle" /></header>
        <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto p-3 short:p-2">
          <div className="mb-3 flex flex-wrap gap-1.5">{gain('ui.gold', r.gold)}{gain('clan.renown', r.renown)}{gain('hud.influence', r.influence)}{gain('hud.morale', r.morale)}{gain('report.xp', r.xp)}</div>
          <div className="grid gap-3 md:grid-cols-2">
            <section>
              <Head>{t('report.losses')}</Head>
              {row(t('report.wounded'), r.allyWounded, 'text-[#E8C88A]')}{row(t('report.fallen'), r.allyFallen, 'num-down')}
              {!r.allyWounded.length && !r.allyFallen.length && <p className="text-xs num-up">{t('report.noLoss')}</p>}
              {r.playerWounded && <p className="num-down text-xs">{t('report.youWounded')}</p>}
              <p className="mt-1 text-xs text-[#CDBFA5]">{t('report.enemy', { w: r.enemyWounded, f: r.enemyFallen })}</p>
              {upgrades.length > 0 && <div className="plate mt-2 flex items-center gap-2 rounded p-2 text-xs"><span className="flex-1">{t('report.upgrades', { n: upgrades.reduce((v, x) => v + readyToUpgrade(s, x.troopId), 0) })}</span><Btn small onClick={() => { done(); g.open('party'); }}>{t('nav.party')}</Btn></div>}
              {lord && <div className="plate plate-on mt-2 flex items-center gap-2 rounded p-2"><NpcPortrait h={lord} w={44} /><span className="text-xs"><b className="block text-[#F2D9A2]">{lord.name}</b><Crown size={11} className="inline" /> {t('report.lord')}</span></div>}
            </section>
            <section>
              {r.prisoners.length > 0 && <><Head right={`${held + taken}/${captiveLimit(s)}`}>{t('party.captives')}</Head>{r.prisoners.map((x) => <div key={x.troopId} className="mb-1 flex items-center gap-2 text-xs"><TroopBadge def={TROOPS[x.troopId]} size={20} /><span className="trunc flex-1">{t(`troop.${x.troopId}`)}</span><span className="text-[11px] text-[#B8AA92]"><Coin size={10} /> {ransomValue(s, x.troopId)}</span><Btn small aria-label={`− ${t(`troop.${x.troopId}`)}`} disabled={!men[x.troopId]} onClick={() => setMen({ ...men, [x.troopId]: men[x.troopId] - 1 })}>−</Btn><b className="w-10 text-center tabular-nums">{men[x.troopId]}/{x.count}</b><Btn small aria-label={`+ ${t(`troop.${x.troopId}`)}`} disabled={men[x.troopId] >= x.count || taken >= room} onClick={() => setMen({ ...men, [x.troopId]: men[x.troopId] + 1 })}>+</Btn></div>)}</>}
              {r.loot.length > 0 && <><Head className="mt-2" right={<button className="underline" onClick={() => setLoot(Object.fromEntries(r.loot.map((x) => [x.itemId, Object.values(loot).some(Boolean) ? 0 : x.count])))}>{t(Object.values(loot).some(Boolean) ? 'report.none' : 'report.all')}</button>}>{t('report.loot')}</Head><div className="flex flex-wrap gap-1.5">{r.loot.map((x) => { const it = find(x.itemId); return it && <Tip key={x.itemId} body={<ItemCard it={it} />}><button data-loot={x.itemId} aria-pressed={loot[x.itemId] > 0} onClick={() => setLoot({ ...loot, [x.itemId]: loot[x.itemId] ? 0 : x.count })} className={loot[x.itemId] ? 'rounded ring-2 ring-[#89C268]' : 'opacity-45'}><ItemTile item={it} size={46} count={x.count} /></button></Tip>; })}</div></>}
              {!r.loot.length && !r.prisoners.length && <p className="text-xs text-[#CDBFA5]">{t('report.nothing')}</p>}
            </section>
          </div>
        </div>
        <footer className="flex shrink-0 justify-end border-t border-[#7A6035] p-3 short:p-1.5"><Btn primary tut="claim-loot" data-claim onClick={done}>{t(r.loot.length || r.prisoners.length ? 'report.claim' : 'ui.continue')}</Btn></footer>
      </div>
    </main>
  );
};
