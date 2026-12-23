import React, { useState } from 'react';
import { ArrowLeft, Flame, Hammer, Lock, RotateCcw, Sword } from 'lucide-react';
import { SMITHING_PARTS } from '../../data/items';
import type { CampaignState, ItemDef } from '../../data/types';

type ForgeWeaponType = 'sword' | 'axe' | 'mace' | 'polearm' | 'javelin';
type PartSlot = 'blade' | 'guard' | 'grip' | 'pommel';

interface Props {
  state: CampaignState;
  onClose: () => void;
  onScaleChange: (scale: number) => void;
  onWeaponTypeChange?: (type: ForgeWeaponType) => void;
  onRefineCharcoal: () => void;
  onSmeltOre: () => void;
  onForgeWeapon: (item: ItemDef, orderId?: string) => void;
}

const WEAPON_TYPES: { id: ForgeWeaponType; label: string }[] = [
  { id: 'sword', label: 'Two Handed Sword' },
  { id: 'axe', label: 'Bearded Axe' },
  { id: 'mace', label: 'Flanged Mace' },
  { id: 'polearm', label: 'War Polearm' },
  { id: 'javelin', label: 'Harpoon Javelin' },
];

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

export const ForgeScreen: React.FC<Props> = ({
  state,
  onClose,
  onScaleChange,
  onWeaponTypeChange,
  onRefineCharcoal,
  onSmeltOre,
  onForgeWeapon,
}) => {
  const [tab, setTab] = useState<'smelt' | 'forge' | 'refine'>('forge');
  const [mode, setMode] = useState<'free' | 'orders'>('free');
  const [weaponType, setWeaponType] = useState<ForgeWeaponType>('sword');
  const [activeSlot, setActiveSlot] = useState<PartSlot>('blade');
  const [tierFilter, setTierFilter] = useState<number>(0); // 0 = All, 1..5
  const [selectedBlade, setSelectedBlade] = useState('bl_broad_t3');
  const [selectedGuard, setSelectedGuard] = useState('gd_winged_t3');
  const [selectedGrip, setSelectedGrip] = useState('gr_bastard_t3');
  const [selectedPommel, setSelectedPommel] = useState('pm_lion_t3');
  const [sizePct, setSizePct] = useState(100);
  const [twoHanded, setTwoHanded] = useState(true);
  const [customName, setCustomName] = useState('Solmar Dawnblade');
  const [lastMsg, setLastMsg] = useState<string | null>(null);

  const blades = SMITHING_PARTS.filter((p) => p.slot === 'blade');
  const guards = SMITHING_PARTS.filter((p) => p.slot === 'guard');
  const grips = SMITHING_PARTS.filter((p) => p.slot === 'grip');
  const pommels = SMITHING_PARTS.filter((p) => p.slot === 'pommel');

  const blade = blades.find((p) => p.id === selectedBlade) || blades[0];
  const guard = guards.find((p) => p.id === selectedGuard) || guards[0];
  const grip = grips.find((p) => p.id === selectedGrip) || grips[0];
  const pommel = pommels.find((p) => p.id === selectedPommel) || pommels[0];

  const scaleMult = sizePct / 100;
  const totalDamage = Math.round((blade.damage + guard.damage + grip.damage + pommel.damage) * scaleMult * (twoHanded ? 1.18 : 1.0));
  const totalReach = Math.round((blade.reach + guard.reach + grip.reach + pommel.reach) * scaleMult);
  const totalWeight = Math.round((blade.weight + guard.weight + grip.weight + pommel.weight) * scaleMult * 100) / 100;
  const totalSpeed = Math.max(52, Math.min(110, Math.round(blade.speed + (twoHanded ? -6 : 0) - (sizePct - 100) * 0.3)));
  const totalHandling = Math.max(48, Math.min(110, Math.round(blade.handling + guard.handling * 0.3 + pommel.handling * 0.25)));
  const difficulty = Math.min(200, Math.round((blade.tier * 28 + guard.tier * 9 + pommel.tier * 7) * scaleMult));
  const smithLevel = state.hero.skills.smithing.level;
  const mats = state.smithingMaterials;

  const costIron = blade.cost.iron + guard.cost.iron + grip.cost.iron + pommel.cost.iron;
  const costSteel = blade.cost.steel + guard.cost.steel + grip.cost.steel + pommel.cost.steel;
  const costFine = blade.cost.fine_steel + guard.cost.fine_steel + grip.cost.fine_steel + pommel.cost.fine_steel;
  const costOak = Math.max(0, blade.cost.oak + grip.cost.oak);
  const costCharcoal = Math.max(1, blade.cost.charcoal + guard.cost.charcoal);

  const canForge =
    state.hero.stamina >= 20 &&
    mats.iron >= costIron &&
    mats.steel >= costSteel &&
    mats.fine_steel >= costFine &&
    mats.charcoal >= costCharcoal;

  const slotParts = SMITHING_PARTS.filter(
    (p) => p.slot === activeSlot && (tierFilter === 0 || p.tier === tierFilter)
  ).slice(0, 12);

  const handleWeaponType = (wt: ForgeWeaponType) => {
    setWeaponType(wt);
    onWeaponTypeChange?.(wt);
    const matchingBlade = blades.find((b) => b.weaponType === wt);
    if (matchingBlade) setSelectedBlade(matchingBlade.id);
    if (wt === 'polearm') setTwoHanded(true);
    if (wt === 'javelin' || wt === 'mace') setTwoHanded(false);
  };

  const handleForge = (orderId?: string) => {
    const quality = smithLevel >= difficulty + 25 ? 'legendary' : smithLevel >= difficulty ? 'lordly' : smithLevel >= difficulty - 20 ? 'fine' : 'plain';
    const wKind: ItemDef['weaponKind'] =
      weaponType === 'axe' ? (twoHanded ? 'axe_2h' : 'axe_1h') :
      weaponType === 'mace' ? (twoHanded ? 'mace_2h' : 'mace_1h') :
      weaponType === 'polearm' ? 'polearm_2h' :
      weaponType === 'javelin' ? 'javelin' :
      twoHanded ? 'sword_2h' : 'sword_1h';

    const crafted: ItemDef = {
      id: `forged_${Date.now()}`,
      name: customName.trim() || `Forged ${blade.name}`,
      category: 'weapon',
      weaponKind: wKind,
      damageType: weaponType === 'mace' ? 'blunt' : weaponType === 'javelin' ? 'pierce' : 'cut',
      damage: totalDamage + (quality === 'legendary' ? 12 : quality === 'lordly' ? 6 : 0),
      reach: totalReach,
      speed: totalSpeed,
      handling: totalHandling,
      weight: totalWeight,
      value: Math.round(totalDamage * 20 + (quality === 'legendary' ? 1500 : 280)),
      tier: blade.tier,
      quality,
      twoHandedOnly: twoHanded,
      customHeirloom: quality === 'legendary' || quality === 'lordly',
    };
    onForgeWeapon(crafted, orderId);
    setLastMsg(`Forged ${crafted.name} (${crafted.quality.toUpperCase()})`);
  };

  const diffPct = Math.min(96, Math.max(4, (difficulty / 200) * 100));
  const smithPct = Math.min(96, Math.max(4, (smithLevel / 200) * 100));

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-2.5 md:p-4 pointer-events-none">
      {/* Top Octagonal Iron-Bronze Tabs (Smelt / Forge / Refine) */}
      <div className="flex items-start justify-between pointer-events-auto">
        <div className="flex items-start gap-3 mx-auto">
          {(['smelt', 'forge', 'refine'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-7 py-2 font-serif-display text-sm tracking-wider capitalize border-2 cursor-pointer transition-colors ${
                tab === t
                  ? 'bg-[#3A2B1D] border-[#EBC266] text-[#FFF4DC] rounded-b-xl'
                  : 'bg-[#1A140F]/92 border-[#6B5432] text-[#B8AA92] hover:text-[#F2E0BA] rounded-b-lg'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="btn-solmar px-3 py-1.5 rounded text-xs flex items-center gap-1 cursor-pointer">
          <ArrowLeft className="w-3.5 h-3.5" /> Leave
        </button>
      </div>

      {/* Middle Row: Left Difficulty Bar | Center 3D Forged Weapon | Right Parts Panel */}
      <div className="flex-1 flex justify-between items-center my-2 gap-3 min-h-0">
        {/* Left Vertical Green->Yellow->Red Difficulty Gauge with Gold Smithing Ring */}
        <div className="hidden sm:flex flex-col items-center gap-1.5 bronze-frame rounded p-2.5 pointer-events-auto bg-[#17120D]/90">
          <div className="relative w-4 h-56 rounded-full bg-gradient-to-t from-[#58A344] via-[#E0B83E] to-[#C23E38] border border-[#8C7042]">
            {/* Difficulty Marker */}
            <div
              className="absolute left-full ml-1.5 -translate-y-1/2 text-[10px] text-[#E6D6B8] whitespace-nowrap tabular-nums"
              style={{ bottom: `${diffPct}%` }}
            >
              Difficulty: {difficulty}
            </div>
            {/* Smithing Ring Marker */}
            <div
              className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-6 h-2.5 rounded-full border-2 border-[#FFF0C2] bg-[#9E6B20]"
              style={{ bottom: `${smithPct}%` }}
            />
            <div
              className="absolute left-full ml-1.5 translate-y-1/2 text-[10px] text-[#EBC266] whitespace-nowrap tabular-nums"
              style={{ bottom: `${smithPct}%` }}
            >
              Smithing: {smithLevel}
            </div>
          </div>
          <span className="text-[11px] font-serif-display text-[#C9A45C] mt-1">Difficulty</span>
        </div>

        {/* Center-Right Vertical 4-Slot Selector (Blade / Guard / Grip / Pommel) + 4x3 Grid Panel */}
        <div className="flex items-start gap-2 ml-auto pointer-events-auto">
          {tab === 'forge' && mode === 'free' && (
            <div className="bronze-frame rounded p-1.5 flex flex-col gap-1.5 bg-[#1B1510]/94">
              {([
                { id: 'blade', label: 'Blade', tier: blade.tier },
                { id: 'guard', label: 'Guard', tier: guard.tier },
                { id: 'grip', label: 'Grip', tier: grip.tier },
                { id: 'pommel', label: 'Pommel', tier: pommel.tier },
              ] as const).map((slot) => (
                <button
                  key={slot.id}
                  onClick={() => setActiveSlot(slot.id)}
                  className={`w-12 h-12 rounded border flex flex-col items-center justify-center text-[9px] cursor-pointer ${
                    activeSlot === slot.id
                      ? 'bg-[#4A3620] border-[#E09A42] text-[#FFF0C2]'
                      : 'bg-[#17120D] border-[#5B4728] text-[#B8AA92] hover:border-[#8A6B39]'
                  }`}
                >
                  <span className="text-[#E0B866] font-serif-display text-[9px]">{ROMAN[slot.tier]}</span>
                  <span className="capitalize">{slot.label}</span>
                </button>
              ))}
              <button
                onClick={() => { setSizePct(100); onScaleChange(1); }}
                className="w-12 h-8 rounded border border-[#5B4728] bg-[#17120D] flex items-center justify-center text-[#C9A45C] hover:border-[#E09A42] cursor-pointer"
                title="Reset Size"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="bronze-frame-solid rounded p-3 w-[310px] sm:w-[348px] max-h-[70vh] overflow-y-auto solmar-scroll space-y-2.5 text-xs">
            {tab === 'smelt' && (
              <div className="space-y-3 py-2">
                <h3 className="font-serif-display text-base text-[#E0B866]">Smelt Iron Ore</h3>
                <p className="text-[#B8AA92]">Convert raw Iron Ore and Charcoal into forged Iron &amp; Steel ingots.</p>
                <button
                  disabled={mats.ore < 1 || mats.charcoal < 1 || state.hero.stamina < 10}
                  onClick={onSmeltOre}
                  className="btn-solmar-primary w-full py-2.5 rounded text-xs cursor-pointer"
                >
                  Smelt Ore → +2 Iron, +1 Steel (-10 Stam)
                </button>
              </div>
            )}

            {tab === 'refine' && (
              <div className="space-y-3 py-2">
                <h3 className="font-serif-display text-base text-[#E0B866]">Refine Hardwood</h3>
                <p className="text-[#B8AA92]">Convert seasoned Oak timber into Charcoal required for smithing.</p>
                <button
                  disabled={mats.oak < 1 || state.hero.stamina < 8}
                  onClick={onRefineCharcoal}
                  className="btn-solmar-primary w-full py-2.5 rounded text-xs cursor-pointer"
                >
                  Refine 1 Oak → 2 Charcoal (-8 Stam)
                </button>
              </div>
            )}

            {tab === 'forge' && (
              <>
                {/* Orders / Free Build Tabs */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => setMode('orders')}
                    className={`py-1.5 rounded border text-xs cursor-pointer ${
                      mode === 'orders' ? 'bg-[#B86824] border-[#F2C36B] text-[#FFF8E8]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                    }`}
                  >
                    Orders ({state.smithingOrders.filter((o) => !o.completed).length})
                  </button>
                  <button
                    onClick={() => setMode('free')}
                    className={`py-1.5 rounded border text-xs cursor-pointer ${
                      mode === 'free' ? 'bg-[#B86824] border-[#F2C36B] text-[#FFF8E8]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                    }`}
                  >
                    Free Build
                  </button>
                </div>

                {mode === 'orders' ? (
                  <div className="space-y-2">
                    {state.smithingOrders.filter((o) => !o.completed).map((ord) => (
                      <div key={ord.id} className="bronze-inset p-2.5 rounded space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-[#F2E0BA] font-medium">{ord.clientName}</span>
                          <span className="text-[#E0B866] tabular-nums">{ord.rewardDenar}d</span>
                        </div>
                        <div className="text-[10px] text-[#B8AA92] tabular-nums">
                          {ord.weaponType.toUpperCase()} · Dmg {ord.targetDamage} · Reach {ord.targetReach} · Diff {ord.difficulty}
                        </div>
                        <button
                          disabled={!canForge}
                          onClick={() => handleForge(ord.id)}
                          className="btn-solmar w-full py-1.5 rounded text-[11px] cursor-pointer"
                        >
                          Deliver Commission
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    {/* Weapon Type Selector */}
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={weaponType}
                        onChange={(e) => handleWeaponType(e.target.value as ForgeWeaponType)}
                        className="bronze-inset flex-1 px-2.5 py-1.5 rounded text-xs font-serif-display text-[#F2E0BA] outline-none"
                      >
                        {WEAPON_TYPES.map((w) => (
                          <option key={w.id} value={w.id} className="bg-[#1A140F]">{w.label}</option>
                        ))}
                      </select>
                      <Sword className="w-4 h-4 text-[#C9A45C]" />
                    </div>

                    {/* Tier Filter Checkboxes: All | I II III IV V */}
                    <div className="grid grid-cols-6 gap-1 text-[10px]">
                      {[0, 1, 2, 3, 4, 5].map((t) => (
                        <button
                          key={t}
                          onClick={() => setTierFilter(t)}
                          className={`py-1 rounded border flex items-center justify-center gap-0.5 cursor-pointer ${
                            tierFilter === t ? 'bg-[#B86824]/40 border-[#E09A42] text-[#FFF0C2]' : 'bg-[#16110D] border-[#5B4728] text-[#A8967B]'
                          }`}
                        >
                          {t === 0 ? 'All' : ROMAN[t]}
                        </button>
                      ))}
                    </div>

                    {/* 4x3 Parts Icon Grid */}
                    <div className="grid grid-cols-4 gap-1.5 bronze-inset p-2 rounded">
                      {slotParts.map((part) => {
                        const unlocked = state.unlockedSmithParts.includes(part.id);
                        const isSel = [selectedBlade, selectedGuard, selectedGrip, selectedPommel].includes(part.id);
                        return (
                          <button
                            key={part.id}
                            disabled={!unlocked}
                            onClick={() => {
                              if (part.slot === 'blade') setSelectedBlade(part.id);
                              if (part.slot === 'guard') setSelectedGuard(part.id);
                              if (part.slot === 'grip') setSelectedGrip(part.id);
                              if (part.slot === 'pommel') setSelectedPommel(part.id);
                            }}
                            title={`${part.name} (Tier ${ROMAN[part.tier]})`}
                            className={`h-14 rounded border p-1 flex flex-col items-center justify-between text-center cursor-pointer disabled:opacity-40 ${
                              isSel ? 'bg-[#4E381F] border-[#F2C36B]' : 'bg-[#201912] border-[#5B4728] hover:border-[#8A6B39]'
                            }`}
                          >
                            <div className="flex items-center justify-between w-full text-[9px] text-[#E0B866]">
                              <span>{ROMAN[part.tier]}</span>
                              {!unlocked && <Lock className="w-2.5 h-2.5" />}
                            </div>
                            <div className="text-[9px] leading-tight text-[#F0E4CE] line-clamp-2">{part.name.split(' ')[0]}</div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Size Slider */}
                    <div className="flex items-center gap-2">
                      <span className="text-[#C9A45C] text-[11px] shrink-0">Size:</span>
                      <input
                        type="range" min="80" max="125" step="1"
                        value={sizePct}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setSizePct(v);
                          onScaleChange(v / 100);
                        }}
                        className="solmar-range flex-1"
                      />
                      <span className="text-[10px] text-[#E6D6B8] tabular-nums w-8 text-right">{sizePct}%</span>
                    </div>

                    {/* Orange One Handed / Two Handed Toggle */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => setTwoHanded(false)}
                        className={`py-1 rounded border text-[11px] cursor-pointer ${
                          !twoHanded ? 'bg-[#C46B22] border-[#F6DC92] text-[#FFF8E8]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                        }`}
                      >
                        One Handed
                      </button>
                      <button
                        onClick={() => setTwoHanded(true)}
                        className={`py-1 rounded border text-[11px] cursor-pointer ${
                          twoHanded ? 'bg-[#C46B22] border-[#F6DC92] text-[#FFF8E8]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                        }`}
                      >
                        Two Handed
                      </button>
                    </div>

                    {/* Horizontal Orange-Gold Stat Bars */}
                    <div className="space-y-1 text-[10px] tabular-nums">
                      {[
                        { label: 'Weight', v: totalWeight, max: 4.5 },
                        { label: 'Weapon Reach', v: totalReach, max: 180 },
                        { label: 'Swing Speed', v: totalSpeed, max: 115 },
                        { label: 'Swing Damage', v: totalDamage, max: 125 },
                        { label: 'Handling', v: totalHandling, max: 115 },
                      ].map((st) => (
                        <div key={st.label} className="flex items-center gap-2">
                          <span className="w-20 text-[#C8B99E] truncate">{st.label}</span>
                          <div className="flex-1 h-2 bg-[#16120E] border border-[#5B4728] rounded-xs overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#B86820] to-[#F2B84B]"
                              style={{ width: `${Math.min(100, (st.v / st.max) * 100)}%` }}
                            />
                          </div>
                          <span className="w-8 text-right text-[#F2E0BA]">{st.v}</span>
                        </div>
                      ))}
                    </div>

                    <input
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Weapon Name"
                      className="bronze-inset w-full px-2.5 py-1 rounded text-xs text-[#F2E0BA] outline-none"
                    />

                    <button
                      disabled={!canForge}
                      onClick={() => handleForge()}
                      className="w-full py-2 rounded font-serif-display text-sm font-semibold border border-[#8A6D3F] bg-[#2C2217] hover:bg-[#5E411C] text-[#F2E0BA] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                    >
                      <Hammer className="w-4 h-4 text-[#E0B866]" /> Forge
                    </button>
                  </>
                )}

                {lastMsg && <div className="text-[11px] text-[#89C268] text-center">{lastMsg}</div>}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom-Left Hero Portrait + Stamina + Horizontal Material Bar with Red -N Usage Deltas */}
      <div className="flex flex-wrap items-end gap-3 pointer-events-auto">
        <div className="bronze-frame rounded px-3 py-2 flex items-center gap-2.5 text-xs tabular-nums bg-[#17120D]/92">
          <div className="w-10 h-10 rounded border border-[#C9A45C] bg-[#3A2B1D] flex items-center justify-center font-serif-display text-base text-[#F2E0BA]">
            {state.hero.name.slice(0, 1)}
          </div>
          <div>
            <div className="flex items-center gap-1 text-[#F2E0BA]">
              <Flame className="w-3.5 h-3.5 text-[#E09A42]" /> {Math.round(state.hero.stamina)}
            </div>
            <div className="text-[10px] text-[#B8AA92] truncate max-w-[80px]">{state.hero.name}</div>
          </div>
        </div>

        <div className="bronze-frame rounded px-3 py-2 flex flex-wrap gap-4 text-[11px] tabular-nums bg-[#17120D]/92">
          {[
            { label: 'Ore', have: mats.ore, use: 0 },
            { label: 'Iron', have: mats.iron, use: costIron },
            { label: 'Steel', have: mats.steel, use: costSteel },
            { label: 'Fine Steel', have: mats.fine_steel, use: costFine },
            { label: 'Oak', have: mats.oak, use: costOak },
            { label: 'Charcoal', have: mats.charcoal, use: costCharcoal },
          ].map((m) => (
            <div key={m.label} className="flex flex-col items-center leading-tight">
              {m.use > 0 && <span className="text-[10px] font-bold text-[#E0685A]">-{m.use}</span>}
              <span className={`font-semibold ${m.have < m.use ? 'text-[#E0685A]' : 'text-[#F2E0BA]'}`}>{m.have}</span>
              <span className="text-[9px] text-[#9E8B6C]">{m.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
