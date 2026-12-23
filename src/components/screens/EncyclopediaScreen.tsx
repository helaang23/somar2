import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Landmark,
  Search,
  Shield,
  Star,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { CULTURES, TROOPS, getCultureTroopRoots } from '../../data/cultures';
import type { CampaignState, CultureId, TroopDef } from '../../data/types';
import { BannerCrest } from '../ui/OrnatePrimitives';

interface Props {
  state: CampaignState;
  onToggleFavorite: (id: string) => void;
  onClose: () => void;
}

type EncTab = 'troops' | 'settlements' | 'heroes' | 'clans' | 'kingdoms';

interface HistoryEntry {
  tab: EncTab;
  selectedId: string;
  culture?: CultureId;
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

const ROLE_ICON_LABEL: Record<TroopDef['role'], string> = {
  infantry: 'INF',
  archer: 'RNG',
  cavalry: 'CAV',
  horse_archer: 'HA',
};

function buildTreeLevels(rootId: string): { levels: TroopDef[][]; edges: { from: string; to: string; fromCol: number; fromRow: number; toCol: number; toRow: number }[] } {
  const levels: TroopDef[][] = [];
  const visited = new Set<string>();
  const pos = new Map<string, { col: number; row: number }>();

  let currentIds = [rootId];
  let col = 0;
  while (currentIds.length > 0 && col < 7) {
    const rowDefs: TroopDef[] = [];
    const nextIds: string[] = [];
    currentIds.forEach((id) => {
      if (visited.has(id)) return;
      const def = TROOPS[id];
      if (!def) return;
      visited.add(id);
      pos.set(id, { col, row: rowDefs.length });
      rowDefs.push(def);
      def.upgradeTo.forEach((nid) => {
        if (!visited.has(nid) && !nextIds.includes(nid)) nextIds.push(nid);
      });
    });
    if (rowDefs.length > 0) levels.push(rowDefs);
    currentIds = nextIds;
    col++;
  }

  const edges: { from: string; to: string; fromCol: number; fromRow: number; toCol: number; toRow: number }[] = [];
  levels.forEach((rowDefs) => {
    rowDefs.forEach((t) => {
      const fp = pos.get(t.id);
      if (!fp) return;
      t.upgradeTo.forEach((nid) => {
        const tp = pos.get(nid);
        if (!tp) return;
        edges.push({ from: t.id, to: nid, fromCol: fp.col, fromRow: fp.row, toCol: tp.col, toRow: tp.row });
      });
    });
  });

  return { levels, edges };
}

export const EncyclopediaScreen: React.FC<Props> = ({ state, onToggleFavorite, onClose }) => {
  const [history, setHistory] = useState<HistoryEntry[]>([
    { tab: 'troops', selectedId: 'aurelia_t3_legion', culture: 'aurelia' },
  ]);
  const [histIdx, setHistIdx] = useState(0);
  const [search, setSearch] = useState('');
  const [settlementFilter, setSettlementFilter] = useState<'all' | 'town' | 'castle' | 'port' | 'village'>('all');
  const [hoveredTroop, setHoveredTroop] = useState<TroopDef | null>(null);

  const current = history[histIdx];
  const tab = current.tab;
  const activeCulture: CultureId = current.culture || 'aurelia';
  const favorites = state.favoriteEncyclopediaIds || [];

  const navigate = (entry: HistoryEntry) => {
    const trimmed = history.slice(0, histIdx + 1);
    trimmed.push(entry);
    setHistory(trimmed);
    setHistIdx(trimmed.length - 1);
  };

  const canBack = histIdx > 0;
  const canForward = histIdx < history.length - 1;

  const q = search.trim().toLowerCase();

  const cultureRoots = useMemo(() => getCultureTroopRoots(activeCulture), [activeCulture]);
  const selectedTroop = TROOPS[current.selectedId] || cultureRoots[0] || Object.values(TROOPS)[0];

  const filteredSettlements = useMemo(() => {
    return state.settlements
      .filter((s) => {
        if (settlementFilter === 'port') return s.shipyardLevel > 0;
        if (settlementFilter !== 'all') return s.type === settlementFilter;
        return true;
      })
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.originalCulture.toLowerCase().includes(q))
      .slice(0, 120);
  }, [state.settlements, settlementFilter, q]);

  const allHeroes = useMemo(() => {
    const list: { id: string; name: string; title: string; culture: CultureId; faction: string; tier: number; bio: string }[] = [
      {
        id: state.hero.id,
        name: state.hero.name,
        title: state.hero.title,
        culture: state.hero.culture,
        faction: state.kingdoms.find((k) => k.id === state.hero.kingdom)?.name || 'Independent Clan',
        tier: state.hero.level,
        bio: `Player clan leader. Level ${state.hero.level}, Renown ${state.hero.renown}.`,
      },
    ];
    state.kingdoms.forEach((k) => {
      list.push({
        id: `ruler_${k.id}`,
        name: k.rulerName,
        title: CULTURES[k.culture].rulingTitle[k.rulerGender],
        culture: k.culture,
        faction: k.name,
        tier: 6,
        bio: k.lore,
      });
    });
    state.companions.forEach((c) => {
      list.push({
        id: c.id,
        name: `${c.name} ${c.epithet}`,
        title: c.role ? c.role.toUpperCase() : 'Wanderer',
        culture: c.culture,
        faction: c.recruited ? state.hero.name : 'Unrecruited',
        tier: c.level,
        bio: c.bio,
      });
    });
    return list.filter((h) => !q || h.name.toLowerCase().includes(q) || h.faction.toLowerCase().includes(q));
  }, [state.hero, state.kingdoms, state.companions, q]);

  const nobleClans = state.nobleClans || [];
  const filteredClans = useMemo(() => {
    const nobles = nobleClans.map((c) => ({
      id: c.id,
      name: c.name,
      leader: c.leaderName,
      kind: 'Noble Clan',
      culture: c.culture,
      tier: c.tier,
      strength: c.strength,
      fiefs: c.fiefIds.length,
      kingdom: state.kingdoms.find((k) => k.id === c.kingdom)?.name || c.kingdom,
      relation: c.relation,
      color: c.color,
    }));
    const minors = state.minorClans.map((m) => ({
      id: m.id,
      name: m.name,
      leader: m.leader,
      kind: `Mercenary (${m.specialty})`,
      culture: m.culture,
      tier: 2,
      strength: m.strength,
      fiefs: 0,
      kingdom: m.hiredBy ? state.kingdoms.find((k) => k.id === m.hiredBy)?.name || m.hiredBy : 'Neutral',
      relation: 0,
      color: CULTURES[m.culture].palette.primary,
    }));
    return [...nobles, ...minors].filter((c) => !q || c.name.toLowerCase().includes(q) || c.leader.toLowerCase().includes(q));
  }, [nobleClans, state.minorClans, state.kingdoms, q]);

  const townsCount = state.settlements.filter((s) => s.type === 'town' || s.type === 'port').length;
  const castlesCount = state.settlements.filter((s) => s.type === 'castle').length;
  const villagesCount = state.settlements.filter((s) => s.type === 'village').length;

  const isFav = (id: string) => favorites.includes(id);

  const selectedSettlement = state.settlements.find((s) => s.id === current.selectedId) || filteredSettlements[0] || state.settlements[0];
  const selectedKingdom = state.kingdoms.find((k) => k.id === current.selectedId) || state.kingdoms[0];

  return (
    <div className="fixed inset-0 z-40 bg-[#120E0A]/90 flex flex-col p-3 md:p-5 pointer-events-auto">
      <div className="bronze-frame-solid rounded flex-1 flex flex-col overflow-hidden max-w-6xl w-full mx-auto">
        {/* Ornate Arched Bronze Header */}
        <div className="relative px-4 py-2.5 border-b border-[#7A6035]/70 bg-gradient-to-b from-[#33271B] to-[#1D1610] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              disabled={!canBack}
              onClick={() => canBack && setHistIdx((i) => i - 1)}
              className="w-8 h-8 rounded border border-[#7A6035] bg-[#18130E] flex items-center justify-center text-[#E0B866] disabled:opacity-35 cursor-pointer hover:border-[#F6DC92]"
              title="Back"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              disabled={!canForward}
              onClick={() => canForward && setHistIdx((i) => i + 1)}
              className="w-8 h-8 rounded border border-[#7A6035] bg-[#18130E] flex items-center justify-center text-[#E0B866] disabled:opacity-35 cursor-pointer hover:border-[#F6DC92]"
              title="Forward"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col items-center">
            <div className="px-8 py-1 rounded-b border-x border-b border-[#9C7B42] bg-[#241B13] font-serif-display text-lg font-bold tracking-[0.14em] text-[#F2E0BA]">
              Encyclopedia
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#9E8B6C] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search realm..."
                className="bronze-inset pl-8 pr-2.5 py-1.5 rounded text-xs text-[#F0E4CE] w-40 sm:w-48 outline-none focus:border-[#E09A42]"
              />
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded border border-[#7A6035] bg-[#2A1A16] hover:bg-[#422520] text-[#F0E4CE] flex items-center justify-center cursor-pointer"
              title="Close Encyclopedia (N)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs + Breadcrumb */}
        <div className="px-4 py-1.5 border-b border-[#5B4728] bg-[#19130E] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: 'troops', label: 'Troops', icon: Swords },
              { id: 'settlements', label: `Settlements (${state.settlements.length})`, icon: Landmark },
              { id: 'heroes', label: 'Heroes', icon: Users },
              { id: 'clans', label: `Clans (${nobleClans.length + state.minorClans.length})`, icon: Shield },
              { id: 'kingdoms', label: `Kingdoms (${state.kingdoms.length})`, icon: Crown },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => navigate({ tab: t.id as EncTab, selectedId: '', culture: activeCulture })}
                  className={`px-3 py-1.5 rounded-t font-serif-display flex items-center gap-1.5 border-b-2 cursor-pointer transition-colors ${
                    tab === t.id
                      ? 'border-[#E09A42] text-[#F6DC92] bg-[#2B2016]'
                      : 'border-transparent text-[#A8967B] hover:text-[#F0E4CE]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              );
            })}
          </div>
          <div className="text-[11px] text-[#9E8B6C] hidden sm:block">
            Solmar / <span className="capitalize text-[#C9A45C]">{tab}</span>
            {tab === 'troops' && ` / ${CULTURES[activeCulture].name} / ${selectedTroop?.name || ''}`}
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col lg:flex-row">
          {tab === 'troops' && (
            <>
              {/* Left Troop Portrait, Favorite & Gear Card */}
              <div className="w-full lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-[#5B4728] bg-[#19130E] p-4 overflow-y-auto solmar-scroll space-y-3 text-xs">
                <div>
                  <div className="text-[10px] text-[#A8967B] uppercase tracking-wider mb-1.5">Culture Troop Tree</div>
                  <div className="grid grid-cols-2 gap-1">
                    {(Object.keys(CULTURES) as CultureId[]).map((cid) => (
                      <button
                        key={cid}
                        onClick={() => {
                          const roots = getCultureTroopRoots(cid);
                          navigate({ tab: 'troops', culture: cid, selectedId: roots[0]?.id || '' });
                        }}
                        className={`px-2 py-1 rounded border text-[11px] text-left flex items-center gap-1.5 cursor-pointer ${
                          activeCulture === cid
                            ? 'bg-[#3C2C1C] border-[#E09A42] text-[#F6DC92]'
                            : 'bg-[#14100C] border-[#4A3820] text-[#B8AA92] hover:border-[#7A6035]'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: CULTURES[cid].palette.primary }} />
                        <span className="truncate">{CULTURES[cid].name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {selectedTroop && (
                  <div className="bronze-inset rounded p-3 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-serif-display text-base text-[#F2E0BA] leading-tight">{selectedTroop.name}</div>
                        <div className="text-[11px] text-[#C9A45C] capitalize mt-0.5">
                          Tier {ROMAN[selectedTroop.tier] || selectedTroop.tier} · {selectedTroop.branch} · {selectedTroop.role.replace('_', ' ')}
                        </div>
                      </div>
                      <button
                        onClick={() => onToggleFavorite(selectedTroop.id)}
                        className="p-1.5 rounded border border-[#5B4728] bg-[#1A140F] cursor-pointer hover:border-[#E0B866]"
                        title="Toggle Favorite"
                      >
                        <Star className={`w-4 h-4 ${isFav(selectedTroop.id) ? 'fill-[#EBC266] text-[#EBC266]' : 'text-[#8C7A60]'}`} />
                      </button>
                    </div>

                    {/* Stylized Bronze Soldier Portrait */}
                    <div className="h-32 rounded border border-[#6E542E] flex items-center justify-center relative overflow-hidden" style={{ backgroundColor: '#1F1812' }}>
                      <div className="w-20 h-20 rounded-full border-2 flex flex-col items-center justify-center" style={{ borderColor: '#C9A45C', backgroundColor: CULTURES[selectedTroop.culture].palette.primary }}>
                        <Shield className="w-8 h-8 text-[#F2E0BA]" />
                        <span className="text-[9px] font-bold tracking-wider text-[#F6DC92] mt-0.5">{ROLE_ICON_LABEL[selectedTroop.role]}</span>
                      </div>
                      <div className="absolute bottom-1.5 right-2 text-[10px] text-[#E0B866] font-serif-display">
                        T{selectedTroop.tier}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
                      <div className="bg-[#16110D] border border-[#4A3820] rounded px-2 py-1">
                        <span className="text-[#9E8B6C]">HP </span>
                        <span className="text-[#F0E4CE] font-semibold">{selectedTroop.hp}</span>
                      </div>
                      <div className="bg-[#16110D] border border-[#4A3820] rounded px-2 py-1">
                        <span className="text-[#9E8B6C]">Armor </span>
                        <span className="text-[#F0E4CE] font-semibold">{selectedTroop.armor}</span>
                      </div>
                      <div className="bg-[#16110D] border border-[#4A3820] rounded px-2 py-1">
                        <span className="text-[#9E8B6C]">Wage </span>
                        <span className="text-[#E0B866] font-semibold">{selectedTroop.wage}d</span>
                      </div>
                      <div className="bg-[#16110D] border border-[#4A3820] rounded px-2 py-1">
                        <span className="text-[#9E8B6C]">Dmg </span>
                        <span className="text-[#F0E4CE] font-semibold">{selectedTroop.damage}</span>
                      </div>
                    </div>

                    <div className="text-[11px] text-[#C8B89A] space-y-1 border-t border-[#4A3820] pt-2">
                      <div><span className="text-[#9E8B6C]">Weapon:</span> {selectedTroop.weaponName}</div>
                      <div><span className="text-[#9E8B6C]">Shield:</span> {selectedTroop.hasShield ? `Yes (${selectedTroop.shieldHp} HP)` : 'None'}</div>
                      <div><span className="text-[#9E8B6C]">Mount:</span> {selectedTroop.mounted ? 'Warhorse' : 'Foot'}</div>
                      {selectedTroop.isMariner && <div className="text-[#6FA3C8]">Mariner Trait (Naval Bonus)</div>}
                    </div>

                    {selectedTroop.skills && (
                      <div className="border-t border-[#4A3820] pt-2">
                        <div className="text-[10px] text-[#C9A45C] uppercase tracking-wider mb-1">Bannerlord Skills</div>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
                          <span>Riding: <strong className="text-[#E0B866]">{selectedTroop.skills.riding}</strong></span>
                          <span>Athletics: <strong className="text-[#E0B866]">{selectedTroop.skills.athletics}</strong></span>
                          <span>Bow: <strong className="text-[#E0B866]">{selectedTroop.skills.bow}</strong></span>
                          <span>One Handed: <strong className="text-[#E0B866]">{selectedTroop.skills.oneHanded}</strong></span>
                          <span>Throwing: <strong className="text-[#E0B866]">{selectedTroop.skills.throwing}</strong></span>
                          <span>Polearm: <strong className="text-[#E0B866]">{selectedTroop.skills.polearm}</strong></span>
                          <span>Two Handed: <strong className="text-[#E0B866]">{selectedTroop.skills.twoHanded}</strong></span>
                          <span>Crossbow: <strong className="text-[#E0B866]">{selectedTroop.skills.crossbow}</strong></span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Branching Troop Tree Graph */}
              <div className="flex-1 p-5 overflow-auto solmar-scroll relative bg-[#15110D]">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-serif-display text-lg text-[#F2E0BA]">{CULTURES[activeCulture].name} Upgrade Tree</h3>
                    <p className="text-[11px] text-[#9E8B6C]">Hover any troop card for full 8-skill breakdown; click to inspect.</p>
                  </div>
                  <span className="text-[11px] text-[#C9A45C] tabular-nums">
                    {Object.values(TROOPS).filter((t) => t.culture === activeCulture && t.branch !== 'bandit').length} units
                  </span>
                </div>

                <div className="space-y-6">
                  {cultureRoots.map((root) => {
                    const { levels, edges } = buildTreeLevels(root.id);
                    const colWidth = 158;
                    const rowHeight = 114;
                    const maxRows = Math.max(...levels.map((l) => l.length), 1);
                    const totalW = Math.max(levels.length * colWidth + 24, 520);
                    const totalH = Math.max(maxRows * rowHeight + 24, 150);

                    return (
                      <div key={root.id} className="bronze-inset rounded p-3 overflow-x-auto solmar-scroll">
                        <div className="text-[10px] text-[#C9A45C] uppercase tracking-wider mb-2">
                          {root.branch === 'noble' ? 'Noble Line' : root.branch === 'mariner' ? 'Maritime Line' : 'Commoner Line'} — {root.name}
                        </div>
                        <div className="relative" style={{ width: `${totalW}px`, height: `${totalH}px` }}>
                          {/* Hairline bronze SVG connectors */}
                          <svg className="absolute inset-0 pointer-events-none" width={totalW} height={totalH}>
                            {edges.map((e) => {
                              const x1 = e.fromCol * colWidth + 128;
                              const y1 = e.fromRow * rowHeight + 48;
                              const x2 = e.toCol * colWidth + 12;
                              const y2 = e.toRow * rowHeight + 48;
                              const midX = (x1 + x2) / 2;
                              return (
                                <path
                                  key={`${e.from}_${e.to}`}
                                  d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                                  fill="none"
                                  stroke="#9C7B42"
                                  strokeWidth="1.6"
                                />
                              );
                            })}
                          </svg>

                          {/* Troop Nodes */}
                          {levels.map((colDefs, cIdx) =>
                            colDefs.map((t, rIdx) => {
                              const selected = selectedTroop?.id === t.id;
                              return (
                                <button
                                  key={t.id}
                                  onMouseEnter={() => setHoveredTroop(t)}
                                  onMouseLeave={() => setHoveredTroop(null)}
                                  onClick={() => navigate({ tab: 'troops', culture: activeCulture, selectedId: t.id })}
                                  className={`absolute rounded border p-2 text-left transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-[#3C2B1B] border-[#F2C36B]'
                                      : 'bg-[#211A13] border-[#7A6035] hover:border-[#E09A42]'
                                  }`}
                                  style={{
                                    left: `${cIdx * colWidth + 10}px`,
                                    top: `${rIdx * rowHeight + 10}px`,
                                    width: '122px',
                                    height: '80px',
                                  }}
                                >
                                  <div className="flex items-center justify-between mb-1">
                                    <span
                                      className="text-[9px] font-bold px-1 rounded text-[#F6E8C8]"
                                      style={{ backgroundColor: CULTURES[t.culture].palette.primary }}
                                    >
                                      {ROLE_ICON_LABEL[t.role]}
                                    </span>
                                    <span className="text-[10px] font-serif-display text-[#E0B866]">
                                      {ROMAN[t.tier] || t.tier}
                                    </span>
                                  </div>
                                  <div className="text-[11px] font-serif-display text-[#F2E0BA] leading-tight line-clamp-2">
                                    {t.name}
                                  </div>
                                  <div className="text-[9px] text-[#9E8B6C] mt-1 tabular-nums">
                                    Wage {t.wage}d · HP {t.hp}
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Hover Tooltip (8 Bannerlord skills) */}
                {hoveredTroop && hoveredTroop.skills && (
                  <div className="mt-4 bronze-frame rounded p-3 max-w-md text-[11px] tabular-nums space-y-1.5">
                    <div className="flex justify-between items-center border-b border-[#5B4728] pb-1">
                      <span className="font-serif-display text-sm text-[#F6DC92]">{hoveredTroop.name}</span>
                      <span className="text-[#C9A45C]">Tier {ROMAN[hoveredTroop.tier]} · {hoveredTroop.wage}d/day</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-[10px]">
                      <div>Riding: <strong className="text-[#F0E4CE]">{hoveredTroop.skills.riding}</strong></div>
                      <div>Athletics: <strong className="text-[#F0E4CE]">{hoveredTroop.skills.athletics}</strong></div>
                      <div>Bow: <strong className="text-[#F0E4CE]">{hoveredTroop.skills.bow}</strong></div>
                      <div>One Handed: <strong className="text-[#F0E4CE]">{hoveredTroop.skills.oneHanded}</strong></div>
                      <div>Throwing: <strong className="text-[#F0E4CE]">{hoveredTroop.skills.throwing}</strong></div>
                      <div>Polearm: <strong className="text-[#F0E4CE]">{hoveredTroop.skills.polearm}</strong></div>
                      <div>Two Handed: <strong className="text-[#F0E4CE]">{hoveredTroop.skills.twoHanded}</strong></div>
                      <div>Crossbow: <strong className="text-[#F0E4CE]">{hoveredTroop.skills.crossbow}</strong></div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'settlements' && (
            <div className="flex-1 flex flex-col lg:flex-row min-h-0">
              <div className="w-full lg:w-80 border-b lg:border-b-0 lg:border-r border-[#5B4728] bg-[#19130E] flex flex-col min-h-0">
                <div className="p-2.5 border-b border-[#4A3820] flex flex-wrap gap-1 text-[10px]">
                  {([
                    { id: 'all', label: `All (${state.settlements.length})` },
                    { id: 'town', label: `Towns (${townsCount})` },
                    { id: 'castle', label: `Castles (${castlesCount})` },
                    { id: 'port', label: 'Ports' },
                    { id: 'village', label: `Villages (${villagesCount})` },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setSettlementFilter(f.id)}
                      className={`px-2 py-1 rounded border cursor-pointer ${
                        settlementFilter === f.id ? 'bg-[#5A3E1D] border-[#E0B866] text-[#FFF6E6]' : 'bg-[#14100C] border-[#4A3820] text-[#B8AA92]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="flex-1 overflow-y-auto solmar-scroll p-2 space-y-1 text-xs">
                  {filteredSettlements.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => navigate({ tab: 'settlements', selectedId: s.id })}
                      className={`w-full text-left px-2.5 py-1.5 rounded border cursor-pointer flex items-center justify-between ${
                        selectedSettlement?.id === s.id
                          ? 'bg-[#3C2B1B] border-[#E09A42] text-[#F6DC92]'
                          : 'bg-[#15110D] border-[#3F301C] text-[#D8C9B0] hover:border-[#7A6035]'
                      }`}
                    >
                      <span className="truncate">{s.name}</span>
                      <span className="text-[10px] uppercase text-[#9E8B6C] shrink-0 ml-2">{s.type}</span>
                    </button>
                  ))}
                </div>
              </div>
              {selectedSettlement && (
                <div className="flex-1 p-5 overflow-y-auto solmar-scroll space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <BannerCrest
                        banner={state.kingdoms.find((k) => k.id === selectedSettlement.ownerKingdom)?.banner || state.hero.banner}
                        width={46}
                        height={58}
                      />
                      <div>
                        <h3 className="font-serif-display text-2xl text-[#F2E0BA]">{selectedSettlement.name}</h3>
                        <div className="text-[#C9A45C] capitalize">
                          {selectedSettlement.type} · {CULTURES[selectedSettlement.originalCulture].name} · {selectedSettlement.biome}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => onToggleFavorite(selectedSettlement.id)}
                      className="p-2 rounded border border-[#5B4728] bg-[#1A140F] cursor-pointer"
                    >
                      <Star className={`w-4 h-4 ${isFav(selectedSettlement.id) ? 'fill-[#EBC266] text-[#EBC266]' : 'text-[#8C7A60]'}`} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 tabular-nums">
                    {[
                      ['Prosperity', selectedSettlement.prosperity],
                      ['Garrison', selectedSettlement.garrison],
                      ['Militia', selectedSettlement.militia],
                      ['Food Stock', selectedSettlement.food],
                      ['Security', selectedSettlement.security],
                      ['Loyalty', selectedSettlement.loyalty],
                    ].map(([k, v]) => (
                      <div key={String(k)} className="bronze-inset p-2.5 rounded">
                        <div className="text-[10px] text-[#9E8B6C]">{k}</div>
                        <div className="text-base font-serif-display text-[#F2E0BA]">{v}</div>
                      </div>
                    ))}
                  </div>
                  <div className="bronze-inset p-3 rounded space-y-1">
                    <div className="text-[11px] text-[#C9A45C] font-serif-display">Local Exports</div>
                    <div className="text-[#D8C9B0]">{selectedSettlement.localGoods.join(' · ') || 'Grain & Timber'}</div>
                  </div>
                  {selectedSettlement.boundVillageIds.length > 0 && (
                    <div className="bronze-inset p-3 rounded space-y-1.5">
                      <div className="text-[11px] text-[#C9A45C] font-serif-display">Bound Villages ({selectedSettlement.boundVillageIds.length})</div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedSettlement.boundVillageIds.map((vid) => {
                          const v = state.settlements.find((x) => x.id === vid);
                          if (!v) return null;
                          return (
                            <button
                              key={vid}
                              onClick={() => navigate({ tab: 'settlements', selectedId: vid })}
                              className="px-2 py-1 rounded bg-[#231B13] border border-[#5B4728] hover:border-[#E09A42] cursor-pointer"
                            >
                              {v.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'heroes' && (
            <div className="flex-1 p-5 overflow-y-auto solmar-scroll grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs content-start">
              {allHeroes.map((h) => (
                <div key={h.id} className="bronze-inset rounded p-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-serif-display text-sm text-[#F2E0BA]">{h.name}</div>
                      <div className="text-[10px] text-[#C9A45C]">{h.title} · {CULTURES[h.culture].name}</div>
                    </div>
                    <button onClick={() => onToggleFavorite(h.id)} className="cursor-pointer">
                      <Star className={`w-3.5 h-3.5 ${isFav(h.id) ? 'fill-[#EBC266] text-[#EBC266]' : 'text-[#8C7A60]'}`} />
                    </button>
                  </div>
                  <div className="text-[11px] text-[#A8967B]">{h.faction}</div>
                  <p className="text-[11px] text-[#D8C9B0] line-clamp-2">{h.bio}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'clans' && (
            <div className="flex-1 p-5 overflow-y-auto solmar-scroll grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs content-start">
              {filteredClans.map((c) => (
                <div key={c.id} className="bronze-inset rounded p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-3 h-3 rounded-xs shrink-0 border border-[#C9A45C]/60" style={{ backgroundColor: c.color }} />
                      <span className="font-serif-display text-sm text-[#F2E0BA] truncate">{c.name}</span>
                    </div>
                    <span className="text-[10px] text-[#E0B866] shrink-0">Tier {c.tier}</span>
                  </div>
                  <div className="text-[10px] text-[#C9A45C]">{c.kind} · {c.kingdom}</div>
                  <div className="text-[11px] text-[#A8967B] tabular-nums">
                    Leader: {c.leader} · Strength {c.strength} · Fiefs {c.fiefs}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'kingdoms' && (
            <div className="flex-1 flex flex-col lg:flex-row min-h-0">
              <div className="w-full lg:w-72 border-b lg:border-b-0 lg:border-r border-[#5B4728] bg-[#19130E] overflow-y-auto solmar-scroll p-2 space-y-1.5">
                {state.kingdoms.map((k) => (
                  <button
                    key={k.id}
                    onClick={() => navigate({ tab: 'kingdoms', selectedId: k.id })}
                    className={`w-full p-2 rounded border flex items-center gap-2.5 text-left cursor-pointer ${
                      selectedKingdom?.id === k.id ? 'bg-[#3C2B1B] border-[#E09A42]' : 'bg-[#15110D] border-[#4A3820] hover:border-[#7A6035]'
                    }`}
                  >
                    <BannerCrest banner={k.banner} width={24} height={30} />
                    <div className="min-w-0">
                      <div className="font-serif-display text-xs text-[#F2E0BA] truncate">{k.name}</div>
                      <div className="text-[10px] text-[#9E8B6C] truncate">{k.rulerName}</div>
                    </div>
                  </button>
                ))}
              </div>
              {selectedKingdom && (
                <div className="flex-1 p-5 overflow-y-auto solmar-scroll space-y-4 text-xs">
                  <div className="flex items-center gap-4">
                    <BannerCrest banner={selectedKingdom.banner} width={58} height={74} />
                    <div>
                      <h3 className="font-serif-display text-2xl text-[#F2E0BA]">{selectedKingdom.name}</h3>
                      <div className="text-[#C9A45C]">Ruler: {selectedKingdom.rulerName} · Culture: {CULTURES[selectedKingdom.culture].name}</div>
                      <div className="text-[11px] italic text-[#A8967B]">"{selectedKingdom.banner.motto}"</div>
                    </div>
                  </div>
                  <p className="text-sm text-[#DDD0B6] leading-relaxed">{selectedKingdom.lore}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 tabular-nums">
                    <div className="bronze-inset p-3 rounded">
                      <div className="text-[10px] text-[#9E8B6C]">Fiefs Held</div>
                      <div className="text-lg font-serif-display text-[#F2E0BA]">
                        {state.settlements.filter((s) => s.ownerKingdom === selectedKingdom.id && s.type !== 'village').length}
                      </div>
                    </div>
                    <div className="bronze-inset p-3 rounded">
                      <div className="text-[10px] text-[#9E8B6C]">Noble Clans</div>
                      <div className="text-lg font-serif-display text-[#F2E0BA]">
                        {nobleClans.filter((c) => c.kingdom === selectedKingdom.id).length}
                      </div>
                    </div>
                    <div className="bronze-inset p-3 rounded">
                      <div className="text-[10px] text-[#9E8B6C]">Active Wars</div>
                      <div className="text-lg font-serif-display text-[#C8655B]">{selectedKingdom.atWarWith.length}</div>
                    </div>
                  </div>
                  <div className="bronze-inset p-3 rounded space-y-1.5">
                    <div className="text-[11px] font-serif-display text-[#C9A45C]">Enacted Policies</div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedKingdom.policies.map((p) => (
                        <span key={p} className="px-2 py-0.5 rounded bg-[#2A2016] border border-[#6E542E] text-[#E6D6B8] text-[11px]">
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
