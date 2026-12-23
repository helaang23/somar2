import React, { useState } from 'react';
import { ArrowLeft, Lock, Shield, Swords, Unlock } from 'lucide-react';
import { resolveItemDef } from '../../core/gameState';
import { ITEMS } from '../../data/items';
import type { CampaignState, EquipSlot, ItemCategory, LoadoutType } from '../../data/types';

interface Props {
  state: CampaignState;
  onClose: () => void;
  onBuyItem: (itemId: string, price: number) => void;
  onSellItem: (uid: string, price: number) => void;
  onToggleLock: (uid: string) => void;
  onEquipItem: (itemId: string, slot: EquipSlot, loadout: LoadoutType) => void;
  onChangeLoadout: (lo: LoadoutType) => void;
}

const SLOTS_LEFT: { slot: EquipSlot; label: string }[] = [
  { slot: 'head', label: 'Head' },
  { slot: 'cape', label: 'Cape' },
  { slot: 'body', label: 'Body' },
  { slot: 'hands', label: 'Hands' },
  { slot: 'legs', label: 'Legs' },
  { slot: 'mount', label: 'Mount' },
  { slot: 'harness', label: 'Harness' },
];
const SLOTS_RIGHT: { slot: EquipSlot; label: string }[] = [
  { slot: 'weapon0', label: 'Slot I' },
  { slot: 'weapon1', label: 'Slot II' },
  { slot: 'weapon2', label: 'Slot III' },
  { slot: 'weapon3', label: 'Slot IV' },
];
const CATEGORIES: ('all' | ItemCategory)[] = ['all', 'weapon', 'shield', 'body', 'head', 'mount', 'goods', 'material'];

export const InventoryScreen: React.FC<Props> = ({
  state,
  onClose,
  onBuyItem,
  onSellItem,
  onToggleLock,
  onEquipItem,
  onChangeLoadout,
}) => {
  const [cat, setCat] = useState<'all' | ItemCategory>('all');
  const lo = state.hero.activeLoadout;
  const equipped = state.hero.loadouts[lo];

  const marketList = Object.values(ITEMS).filter((it) => cat === 'all' || it.category === cat);
  const bagList = state.inventory.filter((inv) => {
    const d = resolveItemDef(inv.itemId, state.inventory);
    return d && (cat === 'all' || d.category === cat);
  });

  const bagWeight = state.inventory.reduce((sum, inv) => {
    const d = resolveItemDef(inv.itemId, state.inventory);
    return sum + (d?.weight || 0) * inv.count;
  }, 0);

  const defaultSlotFor = (category: ItemCategory): EquipSlot => {
    if (category === 'head') return 'head';
    if (category === 'cape') return 'cape';
    if (category === 'body') return 'body';
    if (category === 'hands') return 'hands';
    if (category === 'legs') return 'legs';
    if (category === 'mount') return 'mount';
    if (category === 'harness') return 'harness';
    if (category === 'shield') return 'weapon1';
    return 'weapon0';
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col p-3 md:p-5 pointer-events-none">
      {/* Top bar */}
      <div className="bronze-frame rounded px-4 py-2.5 flex items-center justify-between pointer-events-auto mb-3">
        <div className="flex items-center gap-4">
          <h2 className="font-serif-display text-lg font-semibold text-[#F0E4CE]">Inventory & Market</h2>
          <span className="text-xs text-[#E0B866] tabular-nums">Denar: {state.hero.gold.toLocaleString()}</span>
          <span className="text-xs text-[#B8AA92] tabular-nums">Weight: {bagWeight.toFixed(1)} / 160</span>
        </div>
        <button onClick={onClose} className="btn-solmar px-3 py-1.5 rounded text-xs flex items-center gap-1 cursor-pointer">
          <ArrowLeft className="w-3.5 h-3.5" /> Done
        </button>
      </div>

      {/* Category Filter Row */}
      <div className="flex flex-wrap gap-1 mb-3 pointer-events-auto">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`px-2.5 py-1 rounded text-[11px] capitalize border cursor-pointer ${
              cat === c ? 'bg-[#6E491B] border-[#E0B866] text-[#FFF6E6]' : 'bg-[#18130F]/92 border-[#5B4728] text-[#B8AA92]'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* 3 Columns — center stays open to reveal live 3D Hero Preview */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-[320px_1fr_320px] gap-3 min-h-0">
        {/* Left: Town Market */}
        <div className="bronze-frame rounded p-3 flex flex-col min-h-0 pointer-events-auto">
          <h3 className="font-serif-display text-sm text-[#E0B866] border-b border-[#5B4728] pb-1.5 mb-2">
            Market Stock
          </h3>
          <div className="flex-1 overflow-y-auto solmar-scroll space-y-1.5 pr-1">
            {marketList.map((it) => {
              const price = Math.round(it.value * 1.05);
              return (
                <div key={it.id} className="bronze-inset p-2 rounded flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-[#F0E4CE] truncate font-medium">{it.name}</div>
                    <div className="text-[10px] text-[#B8AA92] tabular-nums">
                      {it.damage ? `Dmg ${it.damage}` : it.armor ? `Arm ${it.armor}` : it.shieldHp ? `Shd ${it.shieldHp}` : it.mountSpeed ? `Spd ${it.mountSpeed}` : 'Trade'}
                      {' · '}{it.quality} · {it.weight}kg
                    </div>
                  </div>
                  <button
                    disabled={state.hero.gold < price}
                    onClick={() => onBuyItem(it.id, price)}
                    className="btn-solmar px-2.5 py-1 rounded text-[10px] shrink-0 cursor-pointer tabular-nums"
                  >
                    Buy {price}d
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Center: Loadout Tabs + Equip Slots around live 3D Character */}
        <div className="hidden md:flex flex-col justify-between items-center py-2">
          <div className="flex gap-1.5 pointer-events-auto">
            {(['battle', 'civilian', 'stealth'] as LoadoutType[]).map((lt) => (
              <button
                key={lt}
                onClick={() => onChangeLoadout(lt)}
                className={`px-3 py-1 rounded text-xs capitalize font-serif-display border cursor-pointer ${
                  lo === lt ? 'bg-[#6E491B] border-[#E0B866] text-[#FFF6E6]' : 'bg-[#18130F]/90 border-[#5B4728] text-[#B8AA92]'
                }`}
              >
                {lt}
              </button>
            ))}
          </div>

          <div className="w-full flex justify-between px-4 items-center pointer-events-none">
            <div className="space-y-1.5 pointer-events-auto w-36">
              {SLOTS_LEFT.map((s) => {
                const eqId = equipped[s.slot];
                const item = eqId ? resolveItemDef(eqId, state.inventory) : undefined;
                return (
                  <div key={s.slot} className="bronze-frame px-2 py-1.5 rounded text-[10px]">
                    <div className="text-[#C9A45C] flex items-center gap-1"><Shield className="w-2.5 h-2.5" /> {s.label}</div>
                    <div className="text-[#F0E4CE] truncate">{item?.name || 'Empty'}</div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5 pointer-events-auto w-36">
              {SLOTS_RIGHT.map((s) => {
                const eqId = equipped[s.slot];
                const item = eqId ? resolveItemDef(eqId, state.inventory) : undefined;
                return (
                  <div key={s.slot} className="bronze-frame px-2 py-1.5 rounded text-[10px]">
                    <div className="text-[#E09A42] flex items-center gap-1"><Swords className="w-2.5 h-2.5" /> {s.label}</div>
                    <div className="text-[#F0E4CE] truncate">{item?.name || 'Empty'}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="text-[11px] text-[#B8AA92]">Drag viewport to inspect gear</div>
        </div>

        {/* Right: Player Bag */}
        <div className="bronze-frame rounded p-3 flex flex-col min-h-0 pointer-events-auto">
          <h3 className="font-serif-display text-sm text-[#E0B866] border-b border-[#5B4728] pb-1.5 mb-2">
            Your Pack ({bagList.length})
          </h3>
          <div className="flex-1 overflow-y-auto solmar-scroll space-y-1.5 pr-1">
            {bagList.map((inv) => {
              const d = resolveItemDef(inv.itemId, state.inventory);
              if (!d) return null;
              const sellPrice = Math.round(d.value * 0.72);
              const eqSlot = defaultSlotFor(d.category);
              const currentEqId = equipped[eqSlot];
              const currentEq = currentEqId ? resolveItemDef(currentEqId, state.inventory) : undefined;
              const statDiff = (d.damage ?? d.armor ?? 0) - (currentEq?.damage ?? currentEq?.armor ?? 0);
              const canEquip = d.category !== 'goods' && d.category !== 'material';
              return (
                <div key={inv.uid} className="bronze-inset p-2 rounded text-xs space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[#F0E4CE] truncate font-medium">
                        {d.name} {inv.count > 1 && <span className="text-[#C9A45C]">×{inv.count}</span>}
                      </div>
                      <div className="text-[10px] text-[#B8AA92] tabular-nums flex items-center gap-1.5">
                        <span>{d.damage ? `Dmg ${d.damage}` : d.armor ? `Arm ${d.armor}` : d.shieldHp ? `Shd ${d.shieldHp}` : d.quality}</span>
                        {canEquip && statDiff !== 0 && (
                          <span className={statDiff > 0 ? 'text-[#6FA352]' : 'text-[#C8655B]'}>
                            {statDiff > 0 ? `+${statDiff}` : statDiff}
                          </span>
                        )}
                      </div>
                    </div>
                    <button onClick={() => onToggleLock(inv.uid)} className="text-[#B8AA92] hover:text-[#E0B866] cursor-pointer" title="Pin item">
                      {inv.locked ? <Lock className="w-3.5 h-3.5 text-[#E0B866]" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    {canEquip && (
                      <button
                        onClick={() => onEquipItem(d.id, eqSlot, lo)}
                        className="btn-solmar flex-1 py-1 rounded text-[10px] cursor-pointer"
                      >
                        Equip
                      </button>
                    )}
                    <button
                      disabled={inv.locked}
                      onClick={() => onSellItem(inv.uid, sellPrice)}
                      className="btn-solmar flex-1 py-1 rounded text-[10px] cursor-pointer tabular-nums"
                    >
                      Sell {sellPrice}d
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
