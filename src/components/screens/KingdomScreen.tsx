import React, { useState } from 'react';
import {
  ArrowLeft,
  Crown,
  Handshake,
  Landmark,
  Shield,
  Store,
  Swords,
  Users,
  X,
} from 'lucide-react';
import {
  computeFinanceBreakdown,
  getClanTierInfo,
  getPartyCapacity,
  getPartyCounts,
} from '../../core/gameState';
import { KINGDOM_POLICIES, TROOPS } from '../../data/cultures';
import { WORKSHOP_TYPES } from '../../data/items';
import { CLAN_ROLES } from '../../data/skills';
import type { CampaignState, ClanRoleId, KingdomId } from '../../data/types';
import { BannerCrest } from '../ui/OrnatePrimitives';

interface Props {
  state: CampaignState;
  onClose: () => void;
  onAssignRole: (companionId: string, role: ClanRoleId | null) => void;
  onSpawnSubParty: (companionId: string) => void;
  onBuyWorkshop: (settlementId: string, type: (typeof WORKSHOP_TYPES)[number]['type']) => void;
  onLaunchCaravan: (settlementId: string) => void;
  onVote: (voteId: string, optionIdx: number) => void;
  onDiplomacy: (targetKingdom: KingdomId, action: 'war' | 'peace' | 'mercenary' | 'vassal' | 'exile') => void;
  onHireMinorClan: (clanId: string) => void;
  onFoundKingdom: () => void;
  onRansomCaptives: () => void;
  onRetireSuccession: () => void;
  onTogglePolicy?: (policyId: string) => void;
  onFormArmy?: () => void;
  onMaintainArmy?: (armyId: string) => void;
  onSetSettlementProject?: (settlementId: string, projectId?: string, continuous?: 'irrigation' | 'festival' | 'militia' | 'housing') => void;
  onSetGarrisonCap?: (settlementId: string, cap: number) => void;
  onRecruitPrisoner?: () => void;
}

export const KingdomScreen: React.FC<Props> = ({
  state,
  onClose,
  onAssignRole,
  onSpawnSubParty,
  onBuyWorkshop,
  onLaunchCaravan,
  onVote,
  onDiplomacy,
  onHireMinorClan,
  onFoundKingdom,
  onRansomCaptives,
  onRetireSuccession,
  onTogglePolicy,
  onFormArmy,
  onMaintainArmy,
  onSetSettlementProject,
  onSetGarrisonCap,
  onRecruitPrisoner,
}) => {
  const [tab, setTab] = useState<'roles' | 'fiefs' | 'economy' | 'policies' | 'diplomacy' | 'dynasty'>('roles');
  const [pickerRole, setPickerRole] = useState<ClanRoleId | null>(null);

  const majorTowns = state.settlements.filter((s) => s.type !== 'village');
  const recruited = state.companions.filter((c) => c.recruited);
  const captiveCount = state.captives.reduce((s, c) => s + c.count, 0);
  const partyCounts = getPartyCounts(state.troops);
  const partyCap = getPartyCapacity(state);
  const clanTier = getClanTierInfo(state.hero.renown);
  const finance = computeFinanceBreakdown(state);
  const playerKingdom = state.kingdoms.find((k) => k.id === state.hero.kingdom);
  const playerFiefs = state.settlements.filter((s) => s.ownerKingdom === 'player_kingdom' && s.type !== 'village');

  // 4 troop class breakdown for Clan & Roles center card (Ref #10)
  const classCounts = state.troops.reduce(
    (acc, s) => {
      const role = TROOPS[s.troopId]?.role || 'infantry';
      acc[role] += s.count;
      return acc;
    },
    { infantry: 0, archer: 0, cavalry: 0, horse_archer: 0 }
  );

  // Reference #10: Transparent left side on Clan & Roles tab so 3D hero + warhorse stay visible!
  const isRolesView = tab === 'roles';

  return (
    <div className={`fixed inset-0 z-30 flex flex-col p-3 md:p-5 pointer-events-none ${isRolesView ? 'bg-transparent' : 'bg-[#120E0A]/86'}`}>
      {/* Top Navigation Header */}
      <div className="bronze-frame-solid rounded px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-3">
          <BannerCrest banner={state.hero.banner} width={30} height={38} />
          <div>
            <h2 className="font-serif-display text-lg font-bold text-[#F2E0BA] leading-tight">
              {state.hero.name}&apos;s Clan <span className="text-xs text-[#E0B866] font-normal ml-1">Tier {clanTier.tier}</span>
            </h2>
            <div className="text-[10px] text-[#C9A45C] tabular-nums">
              Renown {state.hero.renown} / {clanTier.nextRenownReq} · Influence {Math.round(state.hero.influence)} · Gold {state.hero.gold.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'roles', label: 'Clan & Roles', icon: Users },
            { id: 'fiefs', label: 'Fiefs & Projects', icon: Landmark },
            { id: 'economy', label: 'Economy', icon: Store },
            { id: 'policies', label: 'Kingdom & Policies', icon: Crown },
            { id: 'diplomacy', label: 'Diplomacy & Mercs', icon: Handshake },
            { id: 'dynasty', label: 'Family', icon: Shield },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-2.5 py-1.5 rounded text-[11px] font-serif-display flex items-center gap-1 border cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#3D2C1B] border-[#E09A42] text-[#FFF4DC]'
                    : 'bg-[#19130E] border-[#4A3820] text-[#B8AA92] hover:text-[#F0E4CE]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
          <button onClick={onClose} className="btn-solmar px-3 py-1.5 rounded text-xs flex items-center gap-1 cursor-pointer ml-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Done
          </button>
        </div>
      </div>

      {/* Main Content */}
      {isRolesView ? (
        // Reference #10: Left open 3D hero+horse | Center Party & Roles | Right Finance Ledger
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[280px_1fr_290px] gap-4 mt-3 min-h-0">
          {/* Open Left Viewport for 3D Studio Hero + Warhorse */}
          <div className="hidden lg:flex flex-col justify-end pointer-events-none">
            <div className="text-[11px] text-[#C8B99E] bg-[#140F0B]/70 border border-[#6E542E]/50 px-3 py-1 rounded self-start">
              Drag to inspect hero &amp; mount
            </div>
          </div>

          {/* Center Party Size, 4 Classes, Members Row & 4 Roles Picker */}
          <div className="bronze-frame-solid rounded p-4 overflow-y-auto solmar-scroll pointer-events-auto space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#5B4728] pb-2.5">
              <div>
                <h3 className="font-serif-display text-xl text-[#F2E0BA]">{state.hero.name}&apos;s Party</h3>
                <div className="text-[11px] text-[#C9A45C] tabular-nums">
                  Party Size: <strong className="text-[#F6DC92]">{partyCounts.total} / {partyCap}</strong> · Daily Party Wage:{' '}
                  <strong className="text-[#E09A42]">{finance.partyWages}d</strong>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {(state.prisonerRecruitPool || 0) > 0 && onRecruitPrisoner && (
                  <button onClick={onRecruitPrisoner} className="btn-solmar-primary px-2.5 py-1 rounded text-[10px] cursor-pointer">
                    Recruit Prisoner ({state.prisonerRecruitPool})
                  </button>
                )}
                <button
                  disabled={captiveCount === 0}
                  onClick={onRansomCaptives}
                  className="btn-solmar px-2.5 py-1 rounded text-[10px] cursor-pointer"
                >
                  Ransom ({captiveCount})
                </button>
              </div>
            </div>

            {/* 4 Class Icons */}
            <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
              {[
                { label: 'Infantry', count: classCounts.infantry, icon: Shield },
                { label: 'Archers', count: classCounts.archer, icon: Swords },
                { label: 'Cavalry', count: classCounts.cavalry, icon: Crown },
                { label: 'H. Archers', count: classCounts.horse_archer, icon: Users },
              ].map((cls) => {
                const Icon = cls.icon;
                return (
                  <div key={cls.label} className="bronze-inset rounded py-2 px-1">
                    <Icon className="w-4 h-4 mx-auto text-[#C9A45C] mb-1" />
                    <div className="text-sm font-serif-display text-[#F2E0BA]">{cls.count}</div>
                    <div className="text-[9px] text-[#A8967B]">{cls.label}</div>
                  </div>
                );
              })}
            </div>

            {/* Members Portrait Row with Crown */}
            <div className="space-y-1.5">
              <div className="font-serif-display text-sm text-[#E0B866]">Members</div>
              <div className="flex flex-wrap gap-2">
                <div className="bronze-inset p-2 rounded flex flex-col items-center w-20 relative">
                  <Crown className="w-3.5 h-3.5 text-[#EBC266] absolute -top-1.5 -right-1.5" />
                  <div className="w-10 h-10 rounded-full border-2 border-[#EBC266] bg-[#3B2A1A] flex items-center justify-center font-serif-display text-sm text-[#FFF0C2]">
                    {state.hero.name.slice(0, 1)}
                  </div>
                  <div className="text-[10px] text-[#F2E0BA] truncate w-full text-center mt-1">{state.hero.name.split(' ')[0]}</div>
                </div>
                {recruited.map((cmp) => (
                  <div key={cmp.id} className="bronze-inset p-2 rounded flex flex-col items-center w-20">
                    <div className="w-10 h-10 rounded-full border border-[#9C7B42] bg-[#2B2017] flex items-center justify-center font-serif-display text-sm text-[#E6D6B8]">
                      {cmp.name.slice(0, 1)}
                    </div>
                    <div className="text-[10px] text-[#F2E0BA] truncate w-full text-center mt-1">{cmp.name.split(' ')[0]}</div>
                    <div className="text-[8px] text-[#C9A45C] uppercase">{cmp.role || 'Member'}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4 Clan Roles Assignment (Quartermaster / Scout / Surgeon / Engineer) */}
            <div className="space-y-2">
              <div className="font-serif-display text-sm text-[#E0B866]">Roles</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CLAN_ROLES.map((r) => {
                  const holder = recruited.find((c) => c.role === r.id);
                  const picking = pickerRole === r.id;
                  return (
                    <div key={r.id} className="bronze-inset rounded p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-serif-display text-xs text-[#F2E0BA]">{r.label}</div>
                          <div className="text-[9px] text-[#A8967B]">{r.effect}</div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setPickerRole(picking ? null : r.id)}
                            className="px-2 py-1 rounded border border-[#7A6035] bg-[#261D14] text-[10px] text-[#E6D6B8] hover:border-[#E09A42] cursor-pointer"
                          >
                            {holder ? holder.name.split(' ')[0] : 'Assign'}
                          </button>
                          {holder && (
                            <button
                              onClick={() => onAssignRole(holder.id, null)}
                              className="w-6 h-6 rounded border border-[#7A443E] bg-[#2E1A18] text-[#E68278] flex items-center justify-center cursor-pointer"
                              title="Clear Role"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      {picking && (
                        <div className="grid grid-cols-2 gap-1 pt-1 border-t border-[#4A3820]">
                          {recruited.map((c) => (
                            <button
                              key={c.id}
                              onClick={() => {
                                onAssignRole(c.id, r.id);
                                setPickerRole(null);
                              }}
                              className="px-2 py-1 rounded bg-[#18130E] border border-[#5B4728] hover:border-[#E0B866] text-left text-[10px] cursor-pointer truncate"
                            >
                              {c.name.split(' ')[0]} ({r.skill.slice(0, 3)} {c.skills[r.skill] || 15})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Finance Ledger Card (Ref #10) */}
          <div className="bronze-frame-solid rounded p-4 pointer-events-auto flex flex-col justify-between gap-3 text-xs">
            <div className="space-y-3">
              <div className="font-serif-display text-lg text-[#F2E0BA] border-b border-[#7A6035]/60 pb-2 text-center">
                Finance
              </div>

              <div className="space-y-1.5 tabular-nums">
                <div className="text-[10px] uppercase tracking-wider text-[#89C268]">Daily Income</div>
                <div className="flex justify-between">
                  <span className="text-[#C8B99E]">Fief Taxes</span>
                  <span className="text-[#89C268]">+{finance.fiefTaxes}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C8B99E]">Workshops ({state.workshops.length})</span>
                  <span className="text-[#89C268]">+{finance.workshopIncome}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C8B99E]">Caravans ({state.caravans.length})</span>
                  <span className="text-[#89C268]">+{finance.caravanIncome}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C8B99E]">Mercenary Stipend</span>
                  <span className="text-[#89C268]">+{finance.mercStipend}</span>
                </div>
                <div className="flex justify-between border-t border-[#4A3820] pt-1 font-semibold">
                  <span className="text-[#F2E0BA]">Total Income</span>
                  <span className="text-[#89C268]">+{finance.totalIncome}</span>
                </div>
              </div>

              <div className="space-y-1.5 tabular-nums pt-2">
                <div className="text-[10px] uppercase tracking-wider text-[#E07970]">Daily Expenses</div>
                <div className="flex justify-between">
                  <span className="text-[#C8B99E]">Party Wages</span>
                  <span className="text-[#E07970]">-{finance.partyWages}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C8B99E]">Garrison Wages</span>
                  <span className="text-[#E07970]">-{finance.garrisonWages}</span>
                </div>
                <div className="flex justify-between border-t border-[#4A3820] pt-1 font-semibold">
                  <span className="text-[#F2E0BA]">Total Expenses</span>
                  <span className="text-[#E07970]">-{finance.totalExpenses}</span>
                </div>
              </div>
            </div>

            <div className="bronze-inset rounded p-3 space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#C8B99E]">Expected Change</span>
                <span className={finance.netChange >= 0 ? 'text-[#89C268] font-bold' : 'text-[#E07970] font-bold'}>
                  {finance.netChange >= 0 ? `+${finance.netChange}` : finance.netChange}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#4A3820] pt-1.5">
                <span className="text-[#F2E0BA] font-serif-display">Treasury</span>
                <span className="text-[#EBC266] font-bold">{state.hero.gold.toLocaleString()}d</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 bronze-frame-solid rounded mt-3 p-5 overflow-y-auto solmar-scroll pointer-events-auto space-y-4 text-xs">
          {tab === 'economy' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bronze-inset rounded p-4 space-y-2.5">
                <h3 className="font-serif-display text-sm text-[#E0B866]">Workshops &amp; Caravans</h3>
                <div className="space-y-1.5">
                  {state.workshops.map((w) => (
                    <div key={w.id} className="flex justify-between bg-[#18130F] border border-[#5B4728] px-2.5 py-1.5 rounded tabular-nums">
                      <span>{w.name} ({w.rawMaterial})</span>
                      <span className="text-[#89C268]">+{w.dailyProfit}d/day</span>
                    </div>
                  ))}
                  {state.caravans.map((c) => (
                    <div key={c.id} className="flex justify-between bg-[#18130F] border border-[#5B4728] px-2.5 py-1.5 rounded tabular-nums">
                      <span>Caravan: {c.leaderName}</span>
                      <span className="text-[#89C268]">+{c.dailyProfit}d/day</span>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-2">
                  {WORKSHOP_TYPES.map((wt) => (
                    <button
                      key={wt.type}
                      disabled={state.hero.gold < wt.cost}
                      onClick={() => onBuyWorkshop(majorTowns[0].id, wt.type)}
                      className="btn-solmar py-1.5 px-2 rounded text-[10px] cursor-pointer tabular-nums"
                    >
                      + {wt.name} ({wt.cost}d)
                    </button>
                  ))}
                </div>
                <button
                  disabled={state.hero.gold < (state.hero.culture === 'qazari' ? 1400 : 2000)}
                  onClick={() => onLaunchCaravan(majorTowns[0].id)}
                  className="btn-solmar-primary w-full py-2 rounded text-xs cursor-pointer tabular-nums"
                >
                  Launch Caravan ({state.hero.culture === 'qazari' ? '1,400d Qazari -30%' : '2,000d'})
                </button>
              </div>

              <div className="bronze-inset rounded p-4 space-y-2">
                <h3 className="font-serif-display text-sm text-[#E0B866]">Companion Sub-Parties</h3>
                {recruited.map((cmp) => (
                  <div key={cmp.id} className="flex items-center justify-between bg-[#18130F] border border-[#5B4728] px-2.5 py-2 rounded">
                    <div>
                      <div className="text-[#F2E0BA]">{cmp.name}</div>
                      <div className="text-[10px] text-[#A8967B]">{cmp.leadingSubParty ? 'Leading field party' : 'In commander party'}</div>
                    </div>
                    <button
                      disabled={cmp.leadingSubParty}
                      onClick={() => onSpawnSubParty(cmp.id)}
                      className="btn-solmar px-2.5 py-1 rounded text-[10px] cursor-pointer"
                    >
                      {cmp.leadingSubParty ? 'Active' : 'Raise Party'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'fiefs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <p className="text-[#B8AA92]">Manage 54 Towns, 68 Castles, and construction projects across Benua Solmar.</p>
                <button
                  disabled={state.hero.renown < 60}
                  onClick={onFoundKingdom}
                  className="btn-solmar-primary px-3.5 py-1.5 rounded text-xs cursor-pointer"
                >
                  Proclaim Sovereign Kingdom (60 Renown)
                </button>
              </div>

              {playerFiefs.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-serif-display text-sm text-[#E0B866]">Your Controlled Fiefs</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {playerFiefs.map((s) => (
                      <div key={s.id} className="bronze-inset p-3 rounded space-y-2">
                        <div className="flex justify-between">
                          <span className="font-serif-display text-sm text-[#F2E0BA]">{s.name}</span>
                          <span className="text-[10px] text-[#E0B866] uppercase">{s.type}</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {(['irrigation', 'festival', 'militia', 'housing'] as const).map((cp) => (
                            <button
                              key={cp}
                              onClick={() => onSetSettlementProject?.(s.id, undefined, cp)}
                              className={`px-2 py-0.5 rounded border text-[10px] capitalize cursor-pointer ${
                                s.continuousProject === cp ? 'bg-[#5A3E1D] border-[#E0B866] text-[#FFF4DC]' : 'bg-[#18130E] border-[#4A3820] text-[#B8AA92]'
                              }`}
                            >
                              {cp}
                            </button>
                          ))}
                        </div>
                        {onSetGarrisonCap && (
                          <div className="flex items-center gap-2 text-[10px] tabular-nums">
                            <span className="text-[#A8967B]">Wage Cap:</span>
                            <input
                              type="range" min="100" max="2000" step="50"
                              value={s.garrisonWageCap ?? 800}
                              onChange={(e) => onSetGarrisonCap(s.id, Number(e.target.value))}
                              className="solmar-range flex-1"
                            />
                            <span className="text-[#F2E0BA]">{s.garrisonWageCap ?? 800}d</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {majorTowns.slice(0, 60).map((s) => {
                  const k = state.kingdoms.find((kg) => kg.id === s.ownerKingdom);
                  return (
                    <div key={s.id} className="bronze-inset p-2.5 rounded flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-serif-display text-xs text-[#F2E0BA] truncate">{s.name}</div>
                        <div className="text-[10px] text-[#C9A45C] truncate">{k?.shortName || 'Player'} · {s.type.toUpperCase()}</div>
                        <div className="text-[9px] text-[#B8AA92] tabular-nums">
                          Prosp {s.prosperity} · Gar {s.garrison} · Mil {s.militia}
                        </div>
                      </div>
                      {s.shipyardLevel > 0 && (
                        <span className="text-[9px] text-[#6FA3C8] border border-[#6FA3C8]/50 px-1.5 py-0.5 rounded shrink-0">
                          Port {s.shipyardLevel}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'policies' && (
            <div className="space-y-5">
              {/* Armies Section */}
              <div className="bronze-inset rounded p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif-display text-sm text-[#E0B866]">Active Field Armies ({(state.armies || []).length})</h3>
                  {onFormArmy && (
                    <button onClick={onFormArmy} className="btn-solmar-primary px-3 py-1 rounded text-[11px] cursor-pointer">
                      Form Royal Army (15 Influence)
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {(state.armies || []).map((army) => (
                    <div key={army.id} className="bg-[#18130F] border border-[#5B4728] rounded p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-serif-display text-xs text-[#F2E0BA] truncate">{army.name}</div>
                        <div className="text-[10px] text-[#B8AA92] tabular-nums">
                          {army.totalTroops} troops · Cohesion {Math.round(army.cohesion)}%
                        </div>
                      </div>
                      {army.isPlayerArmy && onMaintainArmy && (
                        <button
                          disabled={state.hero.influence < 10}
                          onClick={() => onMaintainArmy(army.id)}
                          className="btn-solmar px-2 py-1 rounded text-[10px] cursor-pointer shrink-0"
                        >
                          +Cohesion
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* 14 Kingdom Policies */}
              <div className="space-y-2">
                <h3 className="font-serif-display text-sm text-[#E0B866]">Realm Policies (14 Active Statutes)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {KINGDOM_POLICIES.map((pol) => {
                    const active = playerKingdom?.policies.includes(pol.id) || playerKingdom?.policies.includes(pol.name);
                    return (
                      <div key={pol.id} className="bronze-inset rounded p-2.5 flex items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="font-serif-display text-xs text-[#F2E0BA]">{pol.name}</div>
                          <div className="text-[10px] text-[#A8967B]">{pol.summary}</div>
                          <div className="text-[10px] text-[#89C268]">{pol.pros.join(' · ')}</div>
                          <div className="text-[10px] text-[#E07970]">{pol.cons.join(' · ')}</div>
                        </div>
                        <button
                          onClick={() => onTogglePolicy?.(pol.id)}
                          className={`px-2.5 py-1 rounded text-[10px] border shrink-0 cursor-pointer ${
                            active ? 'bg-[#4A6E31] border-[#8BD164] text-[#F4FCEB]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                          }`}
                        >
                          {active ? 'Enacted' : 'Propose'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Council Votes */}
              <div className="space-y-2">
                <h3 className="font-serif-display text-sm text-[#E0B866]">Pending Council Votes</h3>
                {state.councilVotes.map((v) => (
                  <div key={v.id} className="bronze-inset p-3.5 rounded space-y-2.5">
                    <div className="flex justify-between items-center">
                      <span className="font-serif-display text-sm text-[#F2E0BA]">{v.title}</span>
                      <span className="text-[10px] text-[#E09A42] tabular-nums">
                        {v.resolved ? 'Resolved' : `${v.costInfluence} Influence`}
                      </span>
                    </div>
                    {v.options.map((opt, idx) => (
                      <div key={opt.label} className="flex items-center gap-2 text-[11px]">
                        <span className="w-36 truncate">{opt.label}</span>
                        <div className="flex-1 h-2 bg-[#16120E] border border-[#5B4728] rounded-xs overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-[#8A642D] to-[#EBC266]" style={{ width: `${opt.supportPct}%` }} />
                        </div>
                        <span className="w-9 text-right tabular-nums text-[#E0B866]">{opt.supportPct}%</span>
                        {!v.resolved && (
                          <button
                            disabled={state.hero.influence < v.costInfluence}
                            onClick={() => onVote(v.id, idx)}
                            className="btn-solmar px-2 py-0.5 rounded text-[10px] cursor-pointer"
                          >
                            Vote
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'diplomacy' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {state.kingdoms.map((k) => {
                  const rel = state.relations[k.id] ?? 0;
                  return (
                    <div key={k.id} className="bronze-inset p-3 rounded space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <BannerCrest banner={k.banner} width={28} height={36} />
                          <div>
                            <div className="font-serif-display text-sm text-[#F2E0BA]">{k.name}</div>
                            <div className="text-[10px] text-[#B8AA92]">{k.rulerName}</div>
                          </div>
                        </div>
                        <span className={`tabular-nums font-semibold ${rel >= 0 ? 'text-[#89C268]' : 'text-[#E07970]'}`}>
                          {rel >= 0 ? `+${rel}` : rel}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button onClick={() => onDiplomacy(k.id, 'mercenary')} className="btn-solmar px-2 py-1 rounded text-[10px] cursor-pointer">Merc Contract</button>
                        <button onClick={() => onDiplomacy(k.id, 'vassal')} className="btn-solmar px-2 py-1 rounded text-[10px] cursor-pointer">Swear Vassalage</button>
                        <button onClick={() => onDiplomacy(k.id, 'peace')} className="btn-solmar px-2 py-1 rounded text-[10px] cursor-pointer">Truce</button>
                        <button onClick={() => onDiplomacy(k.id, 'war')} className="btn-solmar px-2 py-1 rounded text-[10px] cursor-pointer text-[#E07970]">Declare War</button>
                        <button onClick={() => onDiplomacy(k.id, 'exile')} className="btn-solmar px-2 py-1 rounded text-[10px] cursor-pointer text-[#C8655B]">Exile/Disgrace</button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <h3 className="font-serif-display text-sm text-[#E0B866] mb-2">14 Minor Mercenary Clans</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {state.minorClans.map((mc) => (
                    <div key={mc.id} className="bronze-inset p-2.5 rounded flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0">
                        <div className="text-[#F2E0BA] truncate font-medium">{mc.name}</div>
                        <div className="text-[10px] text-[#B8AA92] truncate">{mc.specialty} · {mc.feePerDay}d/day</div>
                      </div>
                      <button
                        onClick={() => onHireMinorClan(mc.id)}
                        disabled={mc.hiredBy === 'player_kingdom'}
                        className="btn-solmar px-2 py-1 rounded text-[10px] shrink-0 cursor-pointer"
                      >
                        {mc.hiredBy === 'player_kingdom' ? 'Hired' : 'Hire'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'dynasty' && (
            <div className="space-y-4">
              <div className="bronze-inset p-4 rounded space-y-2">
                <h3 className="font-serif-display text-base text-[#E0B866]">House Lineage &amp; Heirs</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="bg-[#18130F] border border-[#5B4728] p-3 rounded">
                    <div className="text-[10px] text-[#C9A45C]">Parents</div>
                    <div className="text-[#F2E0BA] mt-0.5">{state.hero.fatherName} &amp; {state.hero.motherName}</div>
                  </div>
                  <div className="bg-[#18130F] border border-[#5B4728] p-3 rounded">
                    <div className="text-[10px] text-[#C9A45C]">Spouse</div>
                    <div className="text-[#F2E0BA] mt-0.5">{state.hero.spouseId ? 'Wedded Noble Consort' : 'Unmarried — Court via Keep dialogue'}</div>
                  </div>
                </div>
                <div className="pt-2">
                  <div className="text-[11px] text-[#C9A45C] mb-1">Children ({state.hero.children.length})</div>
                  {state.hero.children.length === 0 ? (
                    <div className="text-[#B8AA92]">No heirs yet. Children grow as seasons pass.</div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {state.hero.children.map((ch) => (
                        <div key={ch.id} className="bg-[#18130F] border border-[#5B4728] p-2 rounded">
                          <div className="text-[#F2E0BA]">{ch.name} {ch.twin ? '(Twin)' : ''}</div>
                          <div className="text-[10px] text-[#B8AA92] capitalize">{ch.gender} · Age {ch.age}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <button onClick={onRetireSuccession} className="btn-solmar px-4 py-2 rounded text-xs cursor-pointer">
                Retire &amp; Pass Banner to Heir (Succession)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
