import { Hammer, Lock, LockOpen, Package, Scale, Shield, Shirt, Swords, User } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { bannerShare } from '../../core/banners';
import { WEAPON_SLOTS, buy, equip, marketOpen, sell, sellSurplus, setLoadout, slotFor, toggleLock, unequip } from '../../core/actions';
import { buyPrice, cargoWeight, findItem, isFood, profitHint, sellPrice, stacks } from '../../core/economy';
import { carryCapacity, speedLines } from '../../core/gameState';
import type { EquipSlot, ItemDef, LoadoutType } from '../../data/types';
import { heroLook } from '../../game/characterEquipmentSync';
import { heroZones } from '../../game/combatMath';
import type { StudioShot } from '../../game/SolmarEngine';
import { num, signed, t } from '../../i18n/translations';
import { useGame } from '../game';
import { ItemTile, QUALITY_COLOR } from '../ItemIcon';
import { Bar, Btn, Coin, Gold, Head, Screen, Stage, Tab, Tip } from '../kit';

export const itemName = (it: ItemDef): string => (it.customHeirloom ? it.name : t(`item.${it.id}`));
const gear = (it: ItemDef): boolean => !stacks(it);
/** The number a buyer compares first, and what it stands for. */
export function mainStat(it: ItemDef): { v: number; k: string } | null {
  if (it.category === 'weapon') return { v: it.damage ?? 0, k: 'st.dmg' };
  if (it.category === 'shield') return { v: it.shieldHp ?? 0, k: 'st.shield' };
  if (it.category === 'mount') return { v: it.mountSpeed ?? 0, k: 'st.speed' };
  if (gear(it)) return { v: it.armor ?? 0, k: 'st.arm' };
  return null;
}
export const ItemCard: React.FC<{ it: ItemDef; worn?: ItemDef }> = ({ it, worn }) => {
  const row = (k: string, v?: number, w?: number, unit = ''): React.ReactNode => (v === undefined ? null : <div className="flex justify-between gap-5"><span className="text-[#B8AA92]">{t(k)}</span><span className="tabular-nums">{num(v, 1)}{unit}{w !== undefined && w !== v && <i className={`ml-1.5 not-italic ${v > w ? 'num-up' : 'num-down'}`}>{signed(v - w)}</i>}</span></div>);
  return (
    <div className="min-w-48">
      <b className="font-serif-display text-[13px]" style={{ color: QUALITY_COLOR[it.quality] }}>{itemName(it)}</b>
      <div className="mb-1 text-[11px] text-[#B8AA92]">{t(`quality.${it.quality}`)} · {t('ui.tier', { n: it.tier })}{it.weaponKind ? ` · ${t(`wkind.${it.weaponKind}`)}` : ''}</div>
      {it.damageType && it.category === 'weapon' && <div className="flex justify-between"><span className="text-[#B8AA92]">{t('st.type')}</span>{t(`dmg.${it.damageType}`)}</div>}
      {row('st.damage', it.damage, worn?.damage)}{row('st.reach', it.reach, worn?.reach)}{row('st.swing', it.speed, worn?.speed)}{row('st.handling', it.handling, worn?.handling)}{row('st.ammo', it.ammo)}
      {row('st.shieldHp', it.shieldHp, worn?.shieldHp)}{it.armor ? row('st.armor', it.armor, worn?.armor) : null}{row('st.mountSpeed', it.mountSpeed, worn?.mountSpeed)}{row('st.mountHp', it.mountHp, worn?.mountHp)}
      {it.bannerEffect && <div className="max-w-56 text-[11px] num-up">{t(`ban.${it.bannerEffect}`, { n: bannerShare(it.bannerEffect, it.bannerPower ?? 0) })}</div>}
      {row('st.weight', it.weight, worn?.weight)}{row('st.value', it.value)}
      {worn && <div className="mt-1 border-t border-[#7A6035]/60 pt-1 text-[11px] text-[#B8AA92]">{t('inv.versus', { item: itemName(worn) })}</div>}
      {isFood(it.id) && <div className="mt-1 text-[11px] num-up">{t('inv.food')}</div>}
    </div>
  );
};
type Filter = 'all' | 'arms' | 'armor' | 'mount' | 'goods';
const inFilter = (it: ItemDef, f: Filter): boolean => f === 'all' || (f === 'arms' ? ['weapon', 'shield'].includes(it.category) : f === 'armor' ? ['head', 'cape', 'body', 'hands', 'legs'].includes(it.category) : f === 'mount' ? ['mount', 'harness'].includes(it.category) : stacks(it));
const FILTERS: { id: Filter; icon: React.ReactNode }[] = [{ id: 'all', icon: <Package size={14} /> }, { id: 'arms', icon: <Swords size={14} /> }, { id: 'armor', icon: <Shirt size={14} /> }, { id: 'mount', icon: <Horse /> }, { id: 'goods', icon: <Scale size={14} /> }];
function Horse(): React.ReactElement { return <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round"><path d="M5 21 L8 13 Q6 7 13 4 L18 2 L19 5 Q22 9 21 12 L15 11 Q17 16 19 21" /></svg>; }
const FilterRow: React.FC<{ f: Filter; set: (f: Filter) => void; side: string }> = ({ f, set, side }) => (
  <div className="mb-1.5 flex gap-1">{FILTERS.map((x) => <button key={x.id} data-filter={`${side}-${x.id}`} title={t(`inv.f.${x.id}`)} aria-label={t(`inv.f.${x.id}`)} aria-pressed={f === x.id} onClick={() => set(x.id)} className={`flex h-7 flex-1 items-center justify-center rounded ${f === x.id ? 'btn-solmar-primary' : 'plate text-[#CDBFA5]'}`}>{x.icon}</button>)}</div>
);
const LEFT: EquipSlot[] = ['head', 'cape', 'body', 'hands', 'legs', 'mount', 'harness'];
const SLOT_ART: Record<string, string> = {
  banner: 'M6 3 V21 M6 4 H19 L16 9 L19 14 H6',
  head: 'M6 15 Q5 5 12 4 Q19 5 18 15 M4 15 H20 M12 4 V15', cape: 'M8 4 H16 L20 20 Q12 16 4 20Z', body: 'M7 4 L10 6 H14 L17 4 L21 8 L18 11 V20 H6 V11 L3 8Z', hands: 'M7 20 V11 Q7 8 9 8 V5 M11 8 V4 M14 8 V4 M17 9 V6 M7 14 L4 11 M7 20 H17 V9', legs: 'M8 3 H15 V13 L20 17 V20 H8Z', mount: 'M5 21 L8 13 Q6 7 13 4 L18 2 L19 5 Q22 9 21 12 L15 11 Q17 16 19 21', harness: 'M4 9 Q12 4 20 9 L18 15 Q12 12 6 15Z M7 14 V20 M17 14 V20',
};
const SlotBadge: React.FC<{ slot: EquipSlot }> = ({ slot }) => {
  const { s, act } = useGame();
  const id = s.hero.loadouts[s.hero.activeLoadout][slot];
  const it = id ? findItem(s)(id) : undefined;
  const [first] = [slot.startsWith('weapon') ? 'M5 19 L18 6 M15 4 L20 9 M4 16 L8 20' : SLOT_ART[slot]];
  return (
    <Tip body={it ? <><ItemCard it={it} /><div className="mt-1 text-[11px] text-[#E8C88A]">{t('inv.tapOff')}</div></> : t(`slot.${slot}`)}>
      <button data-slot={slot} data-item={id ?? ''} aria-label={`${t(`slot.${slot}`)}${it ? `: ${itemName(it)}` : ''}`} onClick={() => it && act((d) => unequip(d, slot))} className="pointer-events-auto relative">
        {it ? <ItemTile item={it} size={46} tint={s.hero.banner.primaryColor} className="short:!h-9 short:!w-9" /> : <span className="bronze-inset flex h-[46px] w-[46px] items-center justify-center rounded opacity-80 short:h-9 short:w-9"><svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#7A6035" strokeWidth={1.6} strokeLinejoin="round"><path d={first} /></svg></span>}
      </button>
    </Tip>
  );
};

export const InventoryScreen: React.FC = () => {
  const g = useGame();
  const { s, act, engine } = g;
  const find = findItem(s);
  const f = marketOpen(s);
  const [lf, setLf] = useState<Filter>('all');
  const [rf, setRf] = useState<Filter>('all');
  const [view, setView] = useState<'hero' | 'mount'>('hero');
  const kit = s.hero.loadouts[s.hero.activeLoadout];
  const look = useMemo(() => heroLook(s.hero, find, { onFoot: view === 'hero', colors: { cloth: s.hero.banner.primaryColor, trim: s.hero.banner.secondaryColor } }), [JSON.stringify(kit), s.hero.activeLoadout, view, s.hero.appearance]);
  const [ready, setReady] = useState(false);
  useEffect(() => { if (!engine) return; if (!ready) { engine.buildStudioScene(look); setReady(true); } else engine.updateStudio(look); engine.studioCamera((view === 'mount' ? 'full' : 'full') as StudioShot); }, [engine, look]);
  const wornFor = (it: ItemDef): ItemDef | undefined => {
    if (it.category === 'weapon' || it.category === 'shield') { const same = WEAPON_SLOTS.map((x) => kit[x] && find(kit[x]!)).find((w) => w && w.category === it.category && (it.category === 'shield' || w.weaponKind === it.weaponKind)); return same || undefined; }
    const sl = slotFor(s, it);
    return sl && kit[sl] ? find(kit[sl]!) : undefined;
  };
  const delta = (it: ItemDef): React.ReactNode => {
    if (it.bannerEffect) return <span data-delta className="num-up shrink-0 rounded-sm bg-black/40 px-1 text-[11px] font-semibold tabular-nums">+{bannerShare(it.bannerEffect, it.bannerPower ?? 0)}%<span className="short:hidden"> {t(`bans.${it.bannerEffect}`)}</span></span>;
    const m = mainStat(it);
    if (!m) return null;
    const w = wornFor(it);
    const d = m.v - (w ? mainStat(w)?.v ?? 0 : 0);
    return <span data-delta className={`shrink-0 rounded-sm bg-black/40 px-1 text-[11px] font-semibold tabular-nums ${d > 0 ? 'num-up' : d < 0 ? 'num-down' : 'text-[#B8AA92]'}`}>{signed(d, 0)} {t(m.k)}</span>;
  };
  const stock = f ? Object.entries(s.market[f.id] ?? {}).map(([id, n]) => ({ it: find(id)!, n })).filter((x) => x.it && x.n > 0 && inFilter(x.it, lf)).sort((a, b) => (isFood(b.it.id) ? 1 : 0) - (isFood(a.it.id) ? 1 : 0) || a.it.category.localeCompare(b.it.category) || a.it.tier - b.it.tier) : [];
  const pack = s.inventory.map((x) => ({ x, it: find(x.itemId)! })).filter((v) => v.it && inFilter(v.it, rf)).sort((a, b) => a.it.category.localeCompare(b.it.category) || b.it.value - a.it.value);
  const zones = heroZones(s.hero, find);
  const load = cargoWeight(s);
  const cap = carryCapacity(s);
  const cargo = speedLines(s).find((l) => l.k === 'why.cargo')?.v ?? 0;
  const doBuy = (it: ItemDef, n: number): void => { if (act((d) => buy(d, it.id, n)) && isFood(it.id)) g.tut('buyFood'); };
  return (
    <Screen title={f ? t('inv.titleAt', { place: f.name }) : t('nav.inventory')} topic="inventory" clear right={<><Gold n={s.hero.gold} className="text-sm" />{f && <Btn small tut="sell" onClick={() => { let n = 0; act((d) => { n = sellSurplus(d); return n ? { k: 'inv.sold', p: { n } } : { k: 'err.noSurplus' }; }); if (n) g.tut('sell'); }}>{t('inv.sellAll')}</Btn>}</>}>
      <div className="flex h-full min-h-0">
        <aside className="hall pointer-events-auto flex w-[21%] min-w-[214px] max-w-[330px] flex-col border-r border-[#7A6035] p-2 short:min-w-[188px] short:p-1.5" data-column="market">
          <Head right={f ? undefined : <Hammer size={12} />}>{f ? t('inv.market') : t('inv.noMarket')}</Head>
          {f ? (
            <>
              <FilterRow f={lf} set={setLf} side="market" />
              <div className="solmar-scroll min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
                {stock.map(({ it, n }) => {
                  const p = buyPrice(s, f, it);
                  const hint = gear(it) ? 0 : profitHint(s, f, it);
                  return (
                    <div key={it.id} data-buy={it.id} className="plate flex items-center gap-1.5 rounded p-1">
                      <Tip body={<><ItemCard it={it} worn={wornFor(it)} />{!gear(it) && <div className={`mt-1 text-[11px] ${hint < 0 ? 'num-up' : 'num-down'}`}>{t(hint < -0.08 ? 'inv.cheap' : hint > 0.08 ? 'inv.dear' : 'inv.fair')}</div>}</>}><ItemTile item={it} size={40} count={n} /></Tip>
                      <div className="min-w-0 flex-1"><div className="clamp2 break-words hyphens-auto text-[11px] leading-tight text-[#F0E4CE] short:text-[10px]">{itemName(it)}</div><div className="mt-0.5 flex items-center gap-1">{delta(it)}{!gear(it) && <span className={`text-[11px] ${hint < -0.08 ? 'num-up' : hint > 0.08 ? 'num-down' : 'text-[#B8AA92]'}`}>{hint < -0.08 ? '▼' : hint > 0.08 ? '▲' : '●'}</span>}</div></div>
                      <div className="flex shrink-0 flex-col items-stretch gap-0.5"><Btn small tut={isFood(it.id) ? 'buy-food' : undefined} disabled={s.hero.gold < p} aria-label={t('inv.buyFor', { item: itemName(it), n: p })} onClick={(e) => doBuy(it, e.shiftKey ? 5 : 1)}><Coin size={11} />{num(p)}</Btn></div>
                    </div>
                  );
                })}
                {!stock.length && <p className="p-3 text-center text-xs text-[#B8AA92]">{t('inv.emptyStock')}</p>}
              </div>
            </>
          ) : <div className="parch rounded p-3 text-xs leading-relaxed">{t('inv.noMarket.d')}</div>}
        </aside>

        <div className="relative min-w-0 flex-1">
          <Stage className="absolute inset-0" />
          <div className="pointer-events-auto absolute left-1/2 top-1 flex -translate-x-1/2 rounded bg-black/45">{(['battle', 'civilian', 'stealth'] as LoadoutType[]).map((l) => <Tab key={l} id={`loadout-${l}`} on={s.hero.activeLoadout === l} onClick={() => act((d) => setLoadout(d, l))}>{t(`loadout.${l}`)}</Tab>)}</div>
          <div className="absolute left-1.5 top-11 flex flex-col gap-1 short:top-9 short:gap-0.5" data-slots="left">{LEFT.map((x) => <SlotBadge key={x} slot={x} />)}</div>
          <div className="absolute right-1.5 top-11 flex flex-col gap-1 short:top-9 short:gap-0.5" data-slots="right">{[...WEAPON_SLOTS, 'banner' as const].map((x) => <SlotBadge key={x} slot={x} />)}
            <button data-view onClick={() => setView((v) => (v === 'hero' ? 'mount' : 'hero'))} disabled={!kit.mount} title={t(view === 'hero' ? 'inv.showMount' : 'inv.showHero')} aria-label={t(view === 'hero' ? 'inv.showMount' : 'inv.showHero')} className="btn-solmar pointer-events-auto mt-1 flex h-9 w-[46px] items-center justify-center rounded short:w-9">{view === 'hero' ? <Horse /> : <User size={15} />}</button>
          </div>
          <div className="pointer-events-auto absolute inset-x-12 bottom-1.5 flex flex-wrap items-center justify-center gap-1.5 text-[11px] short:bottom-1 short:gap-1">
            <Tip body={<div className="min-w-36"><b className="text-[#F2D9A2]">{t('inv.totalArmor')}</b>{(['head', 'body', 'arms', 'legs'] as const).map((z) => <div key={z} className="flex justify-between"><span>{t(`zone.${z}`)}</span><b className="tabular-nums">{num(zones[z])}</b></div>)}</div>}><span data-chip="armor" className="bronze-inset flex items-center gap-1 rounded px-2 py-1 tabular-nums"><Shield size={12} />{num(zones.head + zones.body + zones.arms + zones.legs)}</span></Tip>
            <Tip body={t('inv.weight.d')}><span className="bronze-inset flex items-center gap-1.5 rounded px-2 py-1 tabular-nums"><Scale size={12} />{num(load)}/{num(cap)}<span className="w-12"><Bar v={load} max={cap} h={5} color={load > cap ? '#C8655B' : '#9CB36A'} label={t('st.weight')} /></span></span></Tip>
            <Tip body={t('inv.speed.d')}><span className={`bronze-inset rounded px-2 py-1 tabular-nums ${cargo < -0.09 ? 'num-down' : ''}`}>{t('st.speed')} {signed(cargo, 2)}</span></Tip>
          </div>
        </div>

        <aside className="hall pointer-events-auto flex w-[21%] min-w-[220px] max-w-[330px] flex-col border-l border-[#7A6035] p-2 short:min-w-[194px] short:p-1.5" data-column="pack">
          <Head right={t('inv.pieces', { n: s.inventory.reduce((v, x) => v + x.count, 0) })}>{t('inv.pack')}</Head>
          <FilterRow f={rf} set={setRf} side="pack" />
          <div className="solmar-scroll min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
            {pack.map(({ x, it }) => (
              <div key={x.uid} data-pack={it.id} data-uid={x.uid} className="plate flex items-center gap-1.5 rounded p-1">
                <Tip body={<ItemCard it={it} worn={wornFor(it)} />}><ItemTile item={it} size={40} count={x.count} locked={x.locked} tint={s.hero.banner.primaryColor} /></Tip>
                <div className="min-w-0 flex-1"><div className="clamp2 break-words hyphens-auto text-[11px] leading-tight text-[#F0E4CE] short:text-[10px]">{itemName(it)}</div><div className="mt-0.5 flex items-center gap-1">{delta(it)}<button onClick={() => act((d) => toggleLock(d, x.uid))} aria-pressed={!!x.locked} aria-label={t(x.locked ? 'inv.unlock' : 'inv.lock')} title={t(x.locked ? 'inv.unlock' : 'inv.lock')} className="text-[#C9A45C]">{x.locked ? <Lock size={13} /> : <LockOpen size={13} className="opacity-60" />}</button></div></div>
                <div className="flex shrink-0 flex-col gap-0.5">
                  {gear(it) && <Btn small tut="equip" data-equip={it.id} onClick={() => { if (act((d) => equip(d, x.uid))) g.tut('equip'); }}>{t('inv.equip')}</Btn>}
                  {f && <Btn small tut={gear(it) ? 'sell' : undefined} data-sell={it.id} disabled={x.locked} aria-label={t('inv.sellFor', { item: itemName(it), n: sellPrice(s, f, it) })} onClick={(e) => { if (act((d) => sell(d, x.uid, e.shiftKey ? 5 : 1))) g.tut('sell'); }}><Coin size={11} />{num(sellPrice(s, f, it))}</Btn>}
                </div>
              </div>
            ))}
            {!pack.length && <p className="p-3 text-center text-xs text-[#B8AA92]">{t('inv.emptyPack')}</p>}
          </div>
        </aside>
      </div>
    </Screen>
  );
};
