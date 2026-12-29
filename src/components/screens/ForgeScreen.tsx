import { Flame, Hammer } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { REFINES, forge, forgePreview, refine, smelt, smeltYield, stockForge, type Design, type RefineId } from '../../core/actions';
import { audio } from '../../core/audio';
import { findItem } from '../../core/economy';
import { SMITHING_PARTS } from '../../data/items';
import type { ItemDef } from '../../data/types';
import { num, signed, t } from '../../i18n/translations';
import { useGame } from '../game';
import { ItemTile, MaterialIcon, PartIcon } from '../ItemIcon';
import { Bar, Btn, Coin, Head, HeroPortrait, Modal, Range, Screen, Stage, Tab, Tip } from '../kit';
import { ItemCard } from './InventoryScreen';

type Slot = 'blade' | 'guard' | 'grip' | 'pommel';
const SLOTS: Slot[] = ['blade', 'guard', 'grip', 'pommel'];
const MATS = ['ore', 'oak', 'charcoal', 'crude', 'iron', 'steel', 'fine_steel', 'solmar'] as const;

export const ForgeScreen: React.FC = () => {
  const g = useGame();
  const { s, act, engine } = g;
  const [tab, setTab] = useState<'forge' | 'smelt' | 'refine' | 'orders'>('forge');
  const [slot, setSlot] = useState<Slot>('blade');
  const [d, setD] = useState<Design>(() => Object.fromEntries([...SLOTS.map((k) => [k, SMITHING_PARTS.find((p) => p.slot === k && s.unlockedSmithParts.includes(p.id))?.id ?? SMITHING_PARTS.find((p) => p.slot === k)!.id]), ['size', 1]]) as unknown as Design);
  const [name, setName] = useState('');
  const [orderId, setOrder] = useState<string | null>(null);
  const [made, setMade] = useState<ItemDef | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { if (!engine) return; if (!ready) { engine.buildForgeScene(d); setReady(true); } else engine.setForgeDesign(d); }, [engine, d]);
  const p = useMemo(() => forgePreview(s, d), [s, d]);
  const order = s.smithingOrders.find((o) => o.id === orderId && !o.completed);
  const find = findItem(s);
  const skill = s.hero.skills.smithing.level;
  const locked = SLOTS.some((k) => !s.unlockedSmithParts.includes(d[k]));
  const poor = (Object.entries(p.cost) as [keyof typeof p.cost, number][]).some(([k, v]) => s.smithingMaterials[k] < v);
  const stat = (k: string, v: number, max: number, want?: number): React.ReactNode => <div key={k} className="mb-1.5"><div className="flex justify-between text-[11px]"><span className="text-[#CDBFA5]">{t(`st.${k}`)}</span><span className="tabular-nums"><b className="text-[#F2D9A2]">{num(v, 1)}</b>{want !== undefined && <i className={`ml-1 not-italic ${v >= want ? 'num-up' : 'num-down'}`}>/{want}</i>}</span></div><Bar v={v} max={max} label={t(`st.${k}`)} /></div>;
  const strike = (): void => {
    let out: ItemDef | undefined;
    if (act((x) => { const r = forge(x, d, name || t(`part.${d.blade}`), order); out = r.item; return r.result; })) { audio.playForgeHammer(); if (out) { setMade(out); setOrder(null); } }
  };
  return (
    <Screen title={t('town.forge')} topic="forge" clear icon={<Hammer size={20} className="text-[#E0B866]" />}
      tabs={(['forge', 'smelt', 'refine', 'orders'] as const).map((x) => <Tab key={x} id={x} on={tab === x} onClick={() => setTab(x)}>{t(`forge.${x}`)}</Tab>)}
      right={<div className="flex items-center gap-2"><HeroPortrait hero={s.hero} w={26} crest={false} /><Tip body={t('forge.stamina.d')}><div className="w-24"><div className="text-[11px] leading-tight">{t('forge.stamina')} {Math.round(s.hero.stamina)}</div><Bar v={s.hero.stamina} label={t('forge.stamina')} /></div></Tip></div>}>
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1">
          <aside className="hall solmar-scroll pointer-events-auto w-[320px] shrink-0 overflow-y-auto border-r border-[#7A6035] p-3 short:w-[262px] short:p-2">
            {tab === 'forge' && <>
              <div className="mb-2 grid grid-cols-4 gap-1">{SLOTS.map((k) => <button key={k} data-slot={k} aria-pressed={slot === k} onClick={() => setSlot(k)} className={`plate plate-hover flex flex-col items-center rounded p-1 text-[11px] ${slot === k ? 'plate-on' : ''}`}><PartIcon id={d[k]} tier={SMITHING_PARTS.find((x) => x.id === d[k])!.tier} size={30} />{t(`forge.${k}`)}</button>)}</div>
              <div className="grid grid-cols-3 gap-1.5">{SMITHING_PARTS.filter((x) => x.slot === slot).map((x) => { const open = s.unlockedSmithParts.includes(x.id); return (
                <Tip key={x.id} block body={<><b className="text-[#F2D9A2]">{t(`part.${x.id}`)}</b> · {t('ui.tier', { n: x.tier })}<br />{x.damage ? `${t('st.damage')} ${signed(x.damage, 0)} · ` : ''}{t('st.reach')} {signed(x.reach, 0)} · {t('st.speed')} {signed(x.speed, 0)}<br />{!open && <span className="num-down">{t('forge.locked')}</span>}</>}>
                  <button data-part={x.id} data-locked={!open || undefined} aria-pressed={d[slot] === x.id} onClick={() => setD({ ...d, [slot]: x.id })} className={`plate plate-hover flex w-full flex-col items-center rounded p-1 ${d[slot] === x.id ? 'plate-on' : ''}`}><PartIcon id={x.id} tier={x.tier} size={52} locked={!open} /><span className="clamp2 min-h-7 text-center text-[11px] leading-tight">{t(`part.${x.id}`)}</span></button></Tip>); })}</div>
              <div className="mt-2"><div className="flex justify-between text-xs"><span>{t('forge.size')}</span><b className="tabular-nums">{Math.round((d.size ?? 1) * 100)}%</b></div><Range label={t('forge.size')} v={d.size ?? 1} min={0.85} max={1.15} step={0.01} on={(size) => setD({ ...d, size })} /></div>
            </>}
            {tab === 'smelt' && <><p className="mb-2 text-[11px] text-[#CDBFA5]">{t('forge.smelt.d')}</p>{s.inventory.filter((x) => find(x.itemId)?.category === 'weapon').map((x) => { const it = find(x.itemId)!; const y = smeltYield(it); return <div key={x.uid} className="plate mb-1.5 flex items-center gap-2 rounded p-1.5"><ItemTile item={it} size={40} count={x.count} locked={x.locked} /><div className="min-w-0 flex-1"><b className="trunc block text-xs">{it.customHeirloom ? it.name : t(`item.${it.id}`)}</b><span className="flex gap-1.5 text-[11px] tabular-nums">{(Object.entries(y) as [string, number][]).filter(([, v]) => v).map(([k, v]) => <span key={k} className="flex items-center"><MaterialIcon id={k} size={16} />{v}</span>)}</span></div><Btn small disabled={x.locked} onClick={() => { if (act((q) => smelt(q, x.uid))) audio.playEmberHiss(); }}><Flame size={12} />{t('forge.melt')}</Btn></div>; })}{!s.inventory.some((x) => find(x.itemId)?.category === 'weapon') && <p className="plate rounded p-3 text-xs">{t('forge.noWeapons')}</p>}</>}
            {tab === 'refine' && <><Btn small className="mb-2 w-full" onClick={() => act(stockForge)}>{t('forge.stock')}</Btn>{(Object.keys(REFINES) as RefineId[]).map((id) => { const r = REFINES[id]; const side = (o: object): React.ReactNode => Object.entries(o).map(([k, v]) => <span key={k} className="flex items-center text-xs tabular-nums"><MaterialIcon id={k} size={24} />{v}</span>); return <div key={id} className="plate mb-1.5 flex items-center gap-2 rounded p-2">{side(r.from)}<span className="text-[#E0B866]">➜</span>{side(r.to)}<span className="flex-1" /><Btn small data-refine={id} onClick={() => { if (act((q) => refine(q, id))) audio.playEmberHiss(); }}>{t('forge.do')}</Btn></div>; })}</>}
            {tab === 'orders' && s.smithingOrders.map((o) => <div key={o.id} className={`plate mb-1.5 rounded p-2.5 text-xs ${o.id === orderId ? 'plate-on' : ''} ${o.completed ? 'opacity-50' : ''}`}><b className="font-serif-display text-[13px] text-[#F2D9A2]">{o.clientName}</b><p className="my-1 text-[11px] text-[#CDBFA5]">{t('forge.wants', { d: o.targetDamage, r: o.targetReach, h: o.targetHandling })}</p><div className="flex items-center justify-between"><span><Coin /> {num(o.rewardDenar * 0.5)}</span><Btn small disabled={o.completed} onClick={() => { setOrder(o.id === orderId ? null : o.id); setTab('forge'); }}>{t(o.completed ? 'forge.done' : o.id === orderId ? 'forge.drop' : 'forge.take')}</Btn></div></div>)}
            {tab === 'orders' && !s.smithingOrders.length && <p className="plate rounded p-3 text-xs">{t('forge.noOrders')}</p>}
          </aside>
          <Stage className="min-w-0 flex-1" />
          <aside className="hall solmar-scroll pointer-events-auto w-[232px] shrink-0 overflow-y-auto border-l border-[#7A6035] p-3 short:w-[190px] short:p-2">
            <Head right={t('ui.tier', { n: p.tier })}>{t('forge.preview')}</Head>
            {order && <p className="plate-on mb-2 rounded p-1.5 text-[11px]">{t('forge.for', { name: order.clientName })}</p>}
            {stat('damage', p.damage, 90, order?.targetDamage)}{stat('reach', p.reach, 150, order?.targetReach)}{stat('speed', p.speed, 130)}{stat('handling', p.handling, 130, order?.targetHandling)}{stat('weight', p.weight, 4)}
            <div className="my-2 flex justify-between text-[11px]"><span>{t('forge.difficulty')}</span><b className={skill >= p.difficulty ? 'num-up' : 'num-down'}>{skill}/{p.difficulty}</b></div>
            <div className="mb-2 flex flex-wrap gap-1.5">{(Object.entries(p.cost) as [keyof typeof p.cost, number][]).filter(([, v]) => v).map(([k, v]) => <span key={k} title={t(`mat.${k}`)} className={`flex items-center rounded bg-black/35 pr-1 text-[11px] tabular-nums ${s.smithingMaterials[k] < v ? 'num-down' : ''}`}><MaterialIcon id={k} size={20} />{v}</span>)}</div>
            <input aria-label={t('forge.name')} placeholder={t('forge.name')} maxLength={26} value={name} onChange={(e) => setName(e.target.value)} className="bronze-inset mb-2 h-9 w-full rounded px-2 text-xs text-[#F0E4CE]" />
            <Btn primary data-forge className="w-full" disabled={locked || poor || s.hero.stamina < 25} onClick={strike}><Hammer size={14} />{t('forge.strike')}</Btn>
            {(locked || poor || s.hero.stamina < 25) && <p className="num-down mt-1 text-[11px]">{t(locked ? 'err.partLocked' : poor ? 'err.needMaterials' : 'err.needStamina')}</p>}
          </aside>
        </div>
        <div className="hall pointer-events-auto flex shrink-0 justify-center gap-4 border-t border-[#7A6035] px-3 py-1" data-materials>{MATS.map((k) => <span key={k} title={t(`mat.${k}`)} className="flex items-center gap-1 text-xs tabular-nums"><MaterialIcon id={k} size={26} /><b>{s.smithingMaterials[k]}</b><span className="text-[11px] text-[#B8AA92] short:hidden">{t(`mat.${k}`)}</span></span>)}</div>
      </div>
      {made && <Modal title={t('forge.made')} onClose={() => setMade(null)}><div className="flex justify-center"><ItemCard it={made} /></div></Modal>}
    </Screen>
  );
};
