import { Hammer, Lock, LockOpen, Moon, Package, Scale, Shield, Shirt, Swords, User } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { bannerShare } from '../../core/banners';
import { WEAPON_SLOTS, buy, equip, marketOpen, sell, sellSurplus, setLoadout, slotFor, toggleLock, unequip } from '../../core/actions';
import { buyPrice, cargoWeight, findItem, isFood, profitHint, sellPrice, stacks } from '../../core/economy';
import { carryCapacity, speedLines } from '../../core/gameState';
import type { EquipSlot, ItemDef, LoadoutType } from '../../data/types';
import { heroLook } from '../../game/characterEquipmentSync';
import { heroZones } from '../../game/combatMath';
import { num, signed, t } from '../../i18n/translations';
import { useGame } from '../game';
import { ItemTile, QUALITY_COLOR } from '../ItemIcon';
import { Bar, Btn, Coin, FootBar, Gold, Head, Screen, Stage, Tip, TurnButton } from '../kit';
import { GoldDivider } from '../ui/Ornate';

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
export const ItemCard: React.FC<{ it: ItemDef; worn?: ItemDef; note?: React.ReactNode }> = ({ it, worn, note }) => {
  const row = (k: string, v?: number, w?: number, unit = ''): React.ReactNode => (v === undefined ? null : <div className="flex justify-between gap-5"><span className="text-muted">{t(k)}</span><span className="tabular-nums">{num(v, 1)}{unit}{w !== undefined && w !== v && <i className={`ml-1.5 not-italic ${v > w ? 'num-up' : 'num-down'}`}>{signed(v - w)}</i>}</span></div>);
  return (
    <div className="w-52 short:w-48">
      <div className="mb-1.5 flex items-center gap-2"><ItemTile item={it} size={40} /><div className="min-w-0"><b className="font-serif-display clamp2 text-[13px] leading-tight text-gold short:text-xs">{itemName(it)}</b><span className="text-[11px]" style={{ color: QUALITY_COLOR[it.quality] }}>{t(`quality.${it.quality}`)} · {t('ui.tier', { n: it.tier })}</span></div></div>
      <GoldDivider className="mb-1" />
      {it.damageType && it.category === 'weapon' && <div className="flex justify-between gap-5"><span className="text-muted">{t('st.type')}</span><span className="text-right">{it.weaponKind ? `${t(`wkind.${it.weaponKind}`)} · ` : ''}{t(`dmg.${it.damageType}`)}</span></div>}
      {row('st.damage', it.damage, worn?.damage)}{row('st.reach', it.reach, worn?.reach)}{row('st.swing', it.speed, worn?.speed)}{row('st.handling', it.handling, worn?.handling)}{row('st.ammo', it.ammo)}
      {row('st.shieldHp', it.shieldHp, worn?.shieldHp)}{it.armor ? row('st.armor', it.armor, worn?.armor) : null}{row('st.mountSpeed', it.mountSpeed, worn?.mountSpeed)}{row('st.mountHp', it.mountHp, worn?.mountHp)}
      {it.bannerEffect && <div className="text-[11px] num-up">{t(`ban.${it.bannerEffect}`, { n: bannerShare(it.bannerEffect, it.bannerPower ?? 0) })}</div>}
      {row('st.weight', it.weight, worn?.weight)}
      <div className="flex justify-between gap-5"><span className="text-muted">{t('inv.price')}</span><Gold n={it.value} /></div>
      {worn && <div className="mt-1 text-[11px] text-muted">{t('inv.versus', { item: itemName(worn) })}</div>}
      {isFood(it.id) && <div className="mt-1 text-[11px] num-up">{t('inv.food')}</div>}
      {note && <><GoldDivider className="my-1" />{note}</>}
    </div>
  );
};
type Filter = 'all' | 'arms' | 'armor' | 'mount' | 'goods';
const inFilter = (it: ItemDef, f: Filter): boolean => f === 'all' || (f === 'arms' ? ['weapon', 'shield'].includes(it.category) : f === 'armor' ? ['head', 'cape', 'body', 'hands', 'legs'].includes(it.category) : f === 'mount' ? ['mount', 'harness'].includes(it.category) : stacks(it));
const FILTERS: { id: Filter; icon: React.ReactNode }[] = [{ id: 'all', icon: <Package size={14} /> }, { id: 'arms', icon: <Swords size={14} /> }, { id: 'armor', icon: <Shirt size={14} /> }, { id: 'mount', icon: <Horse /> }, { id: 'goods', icon: <Scale size={14} /> }];
function Horse(): React.ReactElement { return <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round"><path d="M5 21 L8 13 Q6 7 13 4 L18 2 L19 5 Q22 9 21 12 L15 11 Q17 16 19 21" /></svg>; }
const FilterRow: React.FC<{ f: Filter; set: (f: Filter) => void; side: string }> = ({ f, set, side }) => (
  <div className="mb-1.5 flex gap-1">{FILTERS.map((x) => <button key={x.id} data-filter={`${side}-${x.id}`} title={t(`inv.f.${x.id}`)} aria-label={t(`inv.f.${x.id}`)} aria-pressed={f === x.id} onClick={() => set(x.id)} className={`plate plate-hover touch flex h-8 flex-1 items-center justify-center ${f === x.id ? 'plate-on text-gold' : 'text-soft'}`}>{x.icon}</button>)}</div>
);
const LEFT: EquipSlot[] = ['head', 'cape', 'body', 'hands', 'legs', 'mount', 'banner'];
const RIGHT: EquipSlot[] = [...WEAPON_SLOTS, 'harness'];
const MODES: { id: LoadoutType; icon: React.ReactNode }[] = [{ id: 'battle', icon: <Swords size={16} /> }, { id: 'civilian', icon: <Shirt size={16} /> }, { id: 'stealth', icon: <Moon size={16} /> }];
const SLOT_ART: Record<string, string> = {
  banner: 'M6 3 V21 M6 4 H19 L16 9 L19 14 H6',
  head: 'M6 15 Q5 5 12 4 Q19 5 18 15 M4 15 H20 M12 4 V15', cape: 'M8 4 H16 L20 20 Q12 16 4 20Z', body: 'M7 4 L10 6 H14 L17 4 L21 8 L18 11 V20 H6 V11 L3 8Z', hands: 'M7 20 V11 Q7 8 9 8 V5 M11 8 V4 M14 8 V4 M17 9 V6 M7 14 L4 11 M7 20 H17 V9', legs: 'M8 3 H15 V13 L20 17 V20 H8Z', mount: 'M5 21 L8 13 Q6 7 13 4 L18 2 L19 5 Q22 9 21 12 L15 11 Q17 16 19 21', harness: 'M4 9 Q12 4 20 9 L18 15 Q12 12 6 15Z M7 14 V20 M17 14 V20',
};
const SlotBadge: React.FC<{ slot: EquipSlot; side: 'left' | 'right' }> = ({ slot, side }) => {
  const { s, act } = useGame();
  const id = s.hero.loadouts[s.hero.activeLoadout][slot];
  const it = id ? findItem(s)(id) : undefined;
  const art = slot.startsWith('weapon') ? 'M5 19 L18 6 M15 4 L20 9 M4 16 L8 20' : SLOT_ART[slot];
  return (
    <Tip live side={side} body={it ? <ItemCard it={it} note={<Btn small className="w-full" data-unequip={slot} onClick={() => act((d) => unequip(d, slot))}>{t('inv.off')}</Btn>} /> : <><b className="font-serif-display text-gold">{t(`slot.${slot}`)}</b><br /><span className="text-muted">{t('inv.empty')}</span></>}>
      <button data-slot={slot} data-item={id ?? ''} aria-label={`${t(`slot.${slot}`)}${it ? `: ${itemName(it)}` : ''}`} className="slot touch pointer-events-auto flex">
        {it ? <ItemTile item={it} size={48} tint={s.hero.banner.primaryColor} className="short:!h-[37px] short:!w-[37px]" /> : <span className="bronze-inset flex h-12 w-12 items-center justify-center short:h-[37px] short:w-[37px]"><svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#8c7654" strokeWidth={1.4} strokeLinejoin="round" opacity={0.75}><path d={art} /></svg></span>}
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
  useEffect(() => { if (!engine) return; if (!ready) { engine.buildStudioScene(look); setReady(true); } else engine.updateStudio(look); engine.studioCamera('full'); }, [engine, look]);
  // What everything looked like on the way in, for whoever thinks better of it
  const [start] = useState(s);
  const trade = s.hero.gold - start.hero.gold;
  const cancel = (): void => { if (s !== start) act((d) => { const keep = d.tutorial; Object.assign(d, structuredClone(start)); d.tutorial = keep; }, { k: 'inv.undone' }); g.back(); };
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
    return <span data-delta className={`shrink-0 rounded-sm bg-black/40 px-1 text-[11px] font-semibold tabular-nums ${d > 0 ? 'num-up' : d < 0 ? 'num-down' : 'text-muted'}`}>{signed(d, 0)} {t(m.k)}</span>;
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
      <div className="flex h-full min-h-0 flex-col"><div className="flex min-h-0 flex-1">
        <aside className="hall pointer-events-auto m-2 mr-0 flex w-[21%] min-w-[220px] max-w-[330px] flex-col p-2.5 short:m-1 short:mr-0 short:min-w-[190px] short:p-1.5" data-column="market">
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
                      <Tip body={<ItemCard it={it} worn={wornFor(it)} note={!gear(it) && <div className={`text-[11px] ${hint < -0.08 ? 'num-up' : hint > 0.08 ? 'num-down' : 'text-muted'}`}>{t(hint < -0.08 ? 'inv.cheap' : hint > 0.08 ? 'inv.dear' : 'inv.fair')}</div>} />}><ItemTile item={it} size={40} count={n} /></Tip>
                      <div className="min-w-0 flex-1"><div className="clamp2 break-words hyphens-auto text-[11px] leading-tight text-main short:text-[10px]">{itemName(it)}</div><div className="mt-0.5 flex items-center gap-1">{delta(it)}{!gear(it) && <span className={`text-[11px] ${hint < -0.08 ? 'num-up' : hint > 0.08 ? 'num-down' : 'text-muted'}`}>{hint < -0.08 ? '▼' : hint > 0.08 ? '▲' : '●'}</span>}</div></div>
                      <div className="flex shrink-0 flex-col items-stretch gap-0.5"><Btn small tut={isFood(it.id) ? 'buy-food' : undefined} disabled={s.hero.gold < p} aria-label={t('inv.buyFor', { item: itemName(it), n: p })} onClick={(e) => doBuy(it, e.shiftKey ? 5 : 1)}><Coin size={11} />{num(p)}</Btn></div>
                    </div>
                  );
                })}
                {!stock.length && <p className="p-3 text-center text-xs text-muted">{t('inv.emptyStock')}</p>}
              </div>
            </>
          ) : <div className="parch rounded p-3 text-xs leading-relaxed">{t('inv.noMarket.d')}</div>}
        </aside>

        <div className="relative min-w-0 flex-1">
          <div className="stage-warmth pointer-events-none absolute inset-0" />
          <Stage className="absolute inset-x-14 bottom-11 top-14 short:inset-x-11 short:bottom-7 short:top-10" />
          <div className="pointer-events-auto absolute left-1/2 top-2 flex -translate-x-1/2 gap-3 short:top-1" role="group">{MODES.map(({ id, icon }) => <Tip key={id} body={t(`loadout.${id}`)}><button data-tab={`loadout-${id}`} aria-pressed={s.hero.activeLoadout === id} aria-label={t(`loadout.${id}`)} onClick={() => act((d) => setLoadout(d, id))} className={`medal touch h-11 w-11 short:h-9 short:w-9 ${s.hero.activeLoadout === id ? 'medal-on' : ''}`}>{icon}</button></Tip>)}</div>
          <div className="absolute left-2 top-2 flex flex-col gap-1.5 short:left-1.5 short:top-1 short:gap-1" data-slots="left">{LEFT.map((x) => <SlotBadge key={x} slot={x} side="right" />)}</div>
          <div className="absolute right-2 top-2 flex flex-col gap-1.5 short:right-1.5 short:top-1 short:gap-1" data-slots="right">{RIGHT.map((x) => <SlotBadge key={x} slot={x} side="left" />)}</div>
          <div className="smoke-glass pointer-events-auto absolute bottom-1.5 left-1/2 flex w-max max-w-[calc(100%-7rem)] -translate-x-1/2 items-center gap-3 px-3 py-1 text-[11px] tabular-nums short:bottom-0.5 short:gap-2 short:px-2 short:py-0.5" data-sum>
            {f && <Tip body={t('inv.trade.d')}><span data-trade className={`flex items-center gap-1 ${trade > 0 ? 'num-up' : trade < 0 ? 'num-down' : 'text-muted'}`}><Coin size={12} />{signed(trade, 0)}</span></Tip>}
            <Tip body={<div className="min-w-36"><b className="text-gold">{t('inv.totalArmor')}</b>{(['head', 'body', 'arms', 'legs'] as const).map((z) => <div key={z} className="flex justify-between"><span>{t(`zone.${z}`)}</span><b className="tabular-nums">{num(zones[z])}</b></div>)}</div>}><span data-chip="armor" className="flex items-center gap-1"><Shield size={12} className="text-gold" />{num(zones.head + zones.body + zones.arms + zones.legs)}</span></Tip>
            <Tip body={t('inv.weight.d')}><span className="flex items-center gap-1.5"><Scale size={12} className="text-gold" />{num(load)}/{num(cap)}<span className="w-10"><Bar v={load} max={cap} h={4} color={load > cap ? '#C95D47' : '#8DA84E'} label={t('st.weight')} /></span></span></Tip>
            <Tip body={t('inv.speed.d')}><span className={cargo < -0.09 ? 'num-down' : ''}>{t('st.speed')} {signed(cargo, 2)}</span></Tip>
          </div>
        </div>

        <aside className="hall pointer-events-auto m-2 ml-0 flex w-[21%] min-w-[220px] max-w-[330px] flex-col p-2.5 short:m-1 short:ml-0 short:min-w-[196px] short:p-1.5" data-column="pack">
          <Head right={t('inv.pieces', { n: s.inventory.reduce((v, x) => v + x.count, 0) })}>{t('inv.pack')}</Head>
          <FilterRow f={rf} set={setRf} side="pack" />
          <div className="solmar-scroll min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
            {pack.map(({ x, it }) => (
              <div key={x.uid} data-pack={it.id} data-uid={x.uid} className="plate flex items-center gap-1.5 rounded p-1">
                <Tip body={<ItemCard it={it} worn={wornFor(it)} />}><ItemTile item={it} size={40} count={x.count} locked={x.locked} tint={s.hero.banner.primaryColor} /></Tip>
                <div className="min-w-0 flex-1"><div className="clamp2 break-words hyphens-auto text-[11px] leading-tight text-main short:text-[10px]">{itemName(it)}</div><div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">{delta(it)}<button onClick={() => act((d) => toggleLock(d, x.uid))} aria-pressed={!!x.locked} aria-label={t(x.locked ? 'inv.unlock' : 'inv.lock')} title={t(x.locked ? 'inv.unlock' : 'inv.lock')} className="touch text-gold">{x.locked ? <Lock size={13} /> : <LockOpen size={13} className="opacity-60" />}</button></div></div>
                <div className="flex shrink-0 flex-col gap-0.5">
                  {gear(it) && <Btn small primary tut="equip" data-equip={it.id} onClick={() => { if (act((d) => equip(d, x.uid))) g.tut('equip'); }}>{t('inv.equip')}</Btn>}
                  {f && <Btn small tut={gear(it) ? 'sell' : undefined} data-sell={it.id} disabled={x.locked} aria-label={t('inv.sellFor', { item: itemName(it), n: sellPrice(s, f, it) })} onClick={(e) => { if (act((d) => sell(d, x.uid, e.shiftKey ? 5 : 1))) g.tut('sell'); }}><Coin size={11} />{num(sellPrice(s, f, it))}</Btn>}
                </div>
              </div>
            ))}
            {!pack.length && <p className="p-3 text-center text-xs text-muted">{t('inv.emptyPack')}</p>}
          </div>
        </aside>
      </div>
        <FootBar left={<Btn data-cancel onClick={cancel} className="min-w-28">{t('ui.cancel')}</Btn>} right={<Btn primary data-done onClick={g.back} className="min-w-28">{t('ui.done')}</Btn>}>
          <TurnButton />
          <button data-view onClick={() => setView((v) => (v === 'hero' ? 'mount' : 'hero'))} disabled={!kit.mount} title={t(view === 'hero' ? 'inv.showMount' : 'inv.showHero')} aria-label={t(view === 'hero' ? 'inv.showMount' : 'inv.showHero')} className="medal touch h-10 w-10 disabled:opacity-40 short:h-9 short:w-9">{view === 'hero' ? <Horse /> : <User size={15} />}</button>
        </FootBar>
      </div>
    </Screen>
  );
};
