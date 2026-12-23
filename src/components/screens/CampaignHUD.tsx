import React, { useState } from 'react';
import {
  Anchor,
  Backpack,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  FastForward,
  Flame,
  Footprints,
  Pause,
  Play,
  ScrollText,
  Shield,
  ShoppingBag,
  Skull,
  Sun,
  Swords,
  User,
  Users,
} from 'lucide-react';
import {
  SEASON_NAMES,
  computeDailyWage,
  getPartyCapacity,
  getPartyCounts,
} from '../../core/gameState';
import { getRecruitableTroops } from '../../data/cultures';
import type { CampaignState, ProjectedMarker, SettlementDef } from '../../data/types';
import { BannerCrest } from '../ui/OrnatePrimitives';

interface Props {
  state: CampaignState;
  warSailsNaval: boolean;
  markers?: ProjectedMarker[];
  onSetSpeed: (spd: 0 | 1 | 2) => void;
  onOpenScreen: (scr: 'character' | 'inventory' | 'forge' | 'arena' | 'kingdom' | 'encyclopedia') => void;
  onTogglePartyPanel: () => void;
  onToggleQuestPanel: () => void;
  onEnterSettlement: (settlementId: string) => void;
  onLeaveSettlement: () => void;
  onRecruitTroop: (troopId: string, cost: number) => void;
  onOpenDialogue: (speakerName: string, speakerTitle: string, settlement: SettlementDef, isNoble?: boolean) => void;
  onRecruitCompanion: (companionId: string) => void;
  onToggleShipMode: () => void;
  onUpgradeShipyard: (settlementId: string) => void;
  onEngageNearestBattle: (type: 'field' | 'siege' | 'naval') => void;
  onQuickSave: () => void;
  onStartSiegePrep?: (settlementId: string) => void;
  onEncounterAction?: (action: 'attack' | 'autoresolve' | 'retreat') => void;
  onSiegeAction?: (action: 'build_ram' | 'build_tower' | 'build_trebuchet' | 'build_onager' | 'assault' | 'leave') => void;
  onCycleBattleCap?: () => void;
}

export const CampaignHUD: React.FC<Props> = ({
  state,
  warSailsNaval,
  markers = [],
  onSetSpeed,
  onOpenScreen,
  onTogglePartyPanel,
  onToggleQuestPanel,
  onEnterSettlement,
  onLeaveSettlement,
  onRecruitTroop,
  onOpenDialogue,
  onRecruitCompanion,
  onToggleShipMode,
  onUpgradeShipyard,
  onEngageNearestBattle,
  onQuickSave,
  onStartSiegePrep,
  onEncounterAction,
  onSiegeAction,
  onCycleBattleCap,
}) => {
  const [townTab, setTownTab] = useState<'main' | 'recruit' | 'tavern' | 'shipyard'>('main');
  const [barExpanded, setBarExpanded] = useState(true);

  const settlement = state.currentSettlementId
    ? state.settlements.find((s) => s.id === state.currentSettlementId) || null
    : null;

  const { healthy, wounded, total } = getPartyCounts(state.troops);
  const cap = getPartyCapacity(state);
  const captiveCount = state.captives.reduce((s, c) => s + c.count, 0);
  const dailyWage = computeDailyWage(state);
  const ownerKingdom = settlement ? state.kingdoms.find((k) => k.id === settlement.ownerKingdom) : null;
  const recruitedCompanions = state.companions.filter((c) => c.recruited);

  // Town Bannerlord-style Overlay
  if (settlement) {
    const recruitList = getRecruitableTroops(settlement.originalCulture);
    const localCompanions = state.companions.filter((c) => !c.recruited);

    return (
      <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 md:p-6 pointer-events-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="bronze-frame rounded p-3.5 flex items-start gap-3.5 pointer-events-auto max-w-lg">
            <BannerCrest banner={ownerKingdom?.banner || state.hero.banner} width={48} height={62} />
            <div className="space-y-1.5">
              <div>
                <h2 className="font-serif-display text-xl font-bold text-[#F0E4CE] leading-tight">
                  {settlement.name}
                </h2>
                <div className="text-[11px] text-[#B8AA92]">
                  {ownerKingdom?.name || 'Independent'} · {settlement.type.toUpperCase()}
                  {settlement.formerNames.length > 0 && ` · formerly ${settlement.formerNames[0]}`}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-x-4 gap-y-1 text-[11px] tabular-nums">
                <span className="text-[#B8AA92]">Prosperity <strong className="text-[#F0E4CE]">{settlement.prosperity}</strong></span>
                <span className="text-[#B8AA92]">Garrison <strong className="text-[#F0E4CE]">{settlement.garrison}</strong></span>
                <span className="text-[#B8AA92]">Militia <strong className="text-[#F0E4CE]">{settlement.militia}</strong></span>
                <span className="text-[#B8AA92]">Food <strong className="text-[#6FA352]">+{settlement.food}</strong></span>
                <span className="text-[#B8AA92]">Security <strong className="text-[#E0C088]">{settlement.security}</strong></span>
                <span className="text-[#B8AA92]">Loyalty <strong className="text-[#E0C088]">{settlement.loyalty}</strong></span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            {settlement.notables.map((not) => (
              <button
                key={not.id}
                onClick={() => onOpenDialogue(not.name, not.role, settlement, not.role === 'Lady' || not.role === 'Noble' || not.role === 'Court Scholar' || not.role === 'Jarlina')}
                className="bronze-frame w-20 p-1.5 rounded text-center hover:border-[#E09A42] cursor-pointer"
              >
                <div className="w-10 h-10 mx-auto rounded-full bg-[#3A2D22] border border-[#C9A45C] flex items-center justify-center font-serif-display text-sm text-[#F0E4CE]">
                  {not.name.slice(0, 1)}
                </div>
                <div className="text-[10px] text-[#F0E4CE] truncate mt-1">{not.name.split(' ')[0]}</div>
                <div className="text-[9px] text-[#B8AA92] truncate">{not.role}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col md:flex-row items-start gap-4 my-auto py-4">
          <div className="flex flex-col gap-1.5 w-52 pointer-events-auto">
            {settlement.type !== 'village' && (
              <>
                <button onClick={() => onOpenScreen('arena')} className="town-slate-btn px-4 py-2.5 rounded text-left text-xs font-serif-display flex items-center gap-2 cursor-pointer">
                  <Swords className="w-4 h-4 text-[#E0B866]" /> Arena Tournament
                </button>
                <button onClick={() => setTownTab('tavern')} className="town-slate-btn px-4 py-2.5 rounded text-left text-xs font-serif-display flex items-center gap-2 cursor-pointer">
                  <Users className="w-4 h-4 text-[#E0B866]" /> Tavern &amp; Companions
                </button>
                <button onClick={() => onOpenScreen('inventory')} className="town-slate-btn px-4 py-2.5 rounded text-left text-xs font-serif-display flex items-center gap-2 cursor-pointer">
                  <ShoppingBag className="w-4 h-4 text-[#E0B866]" /> Trade Market
                </button>
                <button onClick={() => onOpenDialogue(ownerKingdom?.rulerName || 'Castellan', 'Keep Lord', settlement, true)} className="town-slate-btn px-4 py-2.5 rounded text-left text-xs font-serif-display flex items-center gap-2 cursor-pointer">
                  <Crown className="w-4 h-4 text-[#E0B866]" /> Enter the Keep
                </button>
                <button onClick={() => onOpenScreen('forge')} className="town-slate-btn px-4 py-2.5 rounded text-left text-xs font-serif-display flex items-center gap-2 cursor-pointer">
                  <Flame className="w-4 h-4 text-[#E09A42]" /> Smithing Forge
                </button>
              </>
            )}
            <button onClick={() => setTownTab('recruit')} className="town-slate-btn px-4 py-2.5 rounded text-left text-xs font-serif-display flex items-center gap-2 cursor-pointer">
              <Shield className="w-4 h-4 text-[#6FA352]" /> Recruit Troops
            </button>
            {warSailsNaval && settlement.shipyardLevel > 0 && (
              <button onClick={() => setTownTab('shipyard')} className="town-slate-btn px-4 py-2.5 rounded text-left text-xs font-serif-display flex items-center gap-2 cursor-pointer">
                <Anchor className="w-4 h-4 text-[#6FA3C8]" /> Shipyard (Lv {settlement.shipyardLevel})
              </button>
            )}
            {settlement.type !== 'village' && (
              <button
                onClick={() => (onStartSiegePrep ? onStartSiegePrep(settlement.id) : onEngageNearestBattle('siege'))}
                className="town-slate-btn px-4 py-2.5 rounded text-left text-xs font-serif-display flex items-center gap-2 cursor-pointer border-[#B84A44]/60"
              >
                <Swords className="w-4 h-4 text-[#C8655B]" /> Besiege Settlement
              </button>
            )}
            <button onClick={() => { setTownTab('main'); onLeaveSettlement(); }} className="btn-solmar px-4 py-2.5 rounded text-left text-xs mt-1 cursor-pointer">
              Leave {settlement.name}
            </button>
          </div>

          {townTab === 'recruit' && (
            <div className="bronze-frame rounded p-4 w-full max-w-md pointer-events-auto space-y-2 max-h-[55vh] overflow-y-auto solmar-scroll">
              <div className="flex justify-between items-center border-b border-[#5B4728] pb-2">
                <h3 className="font-serif-display text-sm text-[#E0B866]">Local Volunteers</h3>
                <span className="text-[11px] text-[#B8AA92] tabular-nums">Denar: {state.hero.gold} · Party {total}/{cap}</span>
              </div>
              {recruitList.map((tr) => {
                const cost = tr.tier * 28;
                return (
                  <div key={tr.id} className="bronze-inset p-2.5 rounded flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="text-[#F0E4CE] font-medium">{tr.name} <span className="text-[10px] text-[#C9A45C]">T{tr.tier}</span></div>
                      <div className="text-[10px] text-[#B8AA92] capitalize">
                        {tr.role}{tr.isMariner ? ' · Mariner' : ''} · {tr.weaponName}
                      </div>
                    </div>
                    <button
                      disabled={state.hero.gold < cost || total >= cap}
                      onClick={() => onRecruitTroop(tr.id, cost)}
                      className="btn-solmar px-3 py-1.5 rounded text-[11px] cursor-pointer tabular-nums"
                    >
                      Hire ({cost}d)
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {townTab === 'tavern' && (
            <div className="bronze-frame rounded p-4 w-full max-w-md pointer-events-auto space-y-2 max-h-[55vh] overflow-y-auto solmar-scroll">
              <div className="flex justify-between items-center border-b border-[#5B4728] pb-2">
                <h3 className="font-serif-display text-sm text-[#E0B866]">Tavern Companions</h3>
                <span className="text-[11px] text-[#B8AA92] tabular-nums">{localCompanions.length} available</span>
              </div>
              {localCompanions.map((cmp) => (
                <div key={cmp.id} className="bronze-inset p-2.5 rounded space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="font-medium text-[#F0E4CE]">{cmp.name} <span className="text-[#C9A45C] italic">{cmp.epithet}</span></div>
                    <button
                      disabled={state.hero.gold < cmp.cost}
                      onClick={() => onRecruitCompanion(cmp.id)}
                      className="btn-solmar px-2.5 py-1 rounded text-[11px] cursor-pointer tabular-nums"
                    >
                      Hire {cmp.cost}d
                    </button>
                  </div>
                  <div className="text-[10px] text-[#B8AA92]">{cmp.bio}</div>
                </div>
              ))}
            </div>
          )}

          {townTab === 'shipyard' && (
            <div className="bronze-frame rounded p-4 w-full max-w-md pointer-events-auto space-y-3 text-xs">
              <div className="font-serif-display text-sm text-[#E0B866] border-b border-[#5B4728] pb-2">
                {settlement.name} Shipyard — Level {settlement.shipyardLevel}
              </div>
              <p className="text-[#B8AA92]">Board your fleet to sail coastal lanes across Benua Solmar or intercept corsair squadrons.</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={onToggleShipMode} className="btn-solmar-primary px-3.5 py-2 rounded text-xs cursor-pointer">
                  {state.partyOnShip ? 'Disembark to Shore' : 'Embark Coastal Fleet'}
                </button>
                <button onClick={() => onEngageNearestBattle('naval')} className="btn-solmar px-3.5 py-2 rounded text-xs cursor-pointer">
                  Sail Naval Skirmish
                </button>
                {settlement.shipyardLevel < 3 && (
                  <button
                    disabled={state.hero.gold < 1200}
                    onClick={() => onUpgradeShipyard(settlement.id)}
                    className="btn-solmar px-3.5 py-2 rounded text-xs cursor-pointer"
                  >
                    Upgrade Dock (1,200d)
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="text-[11px] text-[#B8AA92] flex justify-between">
          <span>Local goods: {settlement.localGoods.join(' · ')}</span>
          <span className="tabular-nums">Daily Wage: {dailyWage}d</span>
        </div>
      </div>
    );
  }

  // Standard 3D Continent Campaign Map HUD (Refs #6 & #9)
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-3 pointer-events-none overflow-hidden">
      {/* Screen-Projected Floating Bannerlord Rectangular Settlement Plates & Party Badges (Ref #6) */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        {markers.map((m) => {
          if (!m.visible || m.kind === 'squad') return null;
          if (m.kind === 'town' || m.kind === 'castle' || m.kind === 'port' || m.kind === 'village') {
            return (
              <button
                key={m.id}
                onClick={() => onEnterSettlement(m.id)}
                className="fixed -translate-x-1/2 -translate-y-full pointer-events-auto flex items-center gap-1 cursor-pointer group"
                style={{ left: `${m.x}px`, top: `${m.y}px` }}
              >
                <div
                  className="flex items-center rounded-[2px] border border-[#241C14] overflow-hidden"
                  style={{ backgroundColor: 'rgba(26, 20, 15, 0.88)' }}
                >
                  <span
                    className="w-4 h-4 flex items-center justify-center border-r border-[#8A6D3F]/60 shrink-0"
                    style={{ backgroundColor: m.color }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: m.emblemColor || '#EBC266' }} />
                  </span>
                  <span className="px-1.5 py-0.5 text-[10px] font-serif-display text-[#F2E8D2] group-hover:text-[#F6DC92] whitespace-nowrap">
                    {m.label}
                  </span>
                  {m.count !== undefined && (
                    <span className="pr-1.5 text-[9px] text-[#C9A45C] tabular-nums">{m.count}</span>
                  )}
                </div>
                {m.banditNearby && (
                  <span className="w-4 h-4 rounded-full bg-[#9C2B23] border border-[#F0A098] flex items-center justify-center" title="Bandit Hideout Nearby">
                    <Skull className="w-2.5 h-2.5 text-[#FFF0EC]" />
                  </span>
                )}
              </button>
            );
          }

          return (
            <div
              key={m.id}
              className="fixed -translate-x-1/2 -translate-y-full px-1.5 py-0.5 rounded-[2px] border text-[10px] tabular-nums font-semibold whitespace-nowrap"
              style={{
                left: `${m.x}px`,
                top: `${m.y}px`,
                backgroundColor: m.kind === 'player' ? 'rgba(54, 42, 24, 0.92)' : m.isEnemy ? 'rgba(92, 28, 24, 0.9)' : 'rgba(26, 36, 28, 0.88)',
                borderColor: m.kind === 'player' ? '#EBC266' : m.isEnemy ? '#E0685A' : '#89C268',
                color: '#F6EEDB',
              }}
            >
              {m.kind === 'player' ? `★ ${m.count}` : `${m.count}`}
            </div>
          );
        })}
      </div>

      {/* Top-Left Action Buttons */}
      <div className="relative z-10 flex flex-wrap items-center gap-2 pointer-events-auto max-w-full">
        <div className="bronze-frame px-3 py-1.5 rounded flex items-center gap-2 text-xs">
          <BannerCrest banner={state.hero.banner} width={20} height={26} />
          <div>
            <div className="font-serif-display text-xs text-[#F0E4CE] leading-none">{state.hero.name}</div>
            <div className="text-[10px] text-[#C9A45C] tabular-nums mt-0.5">{state.settlements.length} Settlements</div>
          </div>
        </div>

        <button onClick={() => onEngageNearestBattle('field')} className="btn-solmar px-2.5 py-1.5 rounded text-[11px] flex items-center gap-1 cursor-pointer">
          <Swords className="w-3.5 h-3.5 text-[#E09A42]" /> Field Battle
        </button>
        {warSailsNaval && (
          <button onClick={() => onEngageNearestBattle('naval')} className="btn-solmar px-2.5 py-1.5 rounded text-[11px] flex items-center gap-1 cursor-pointer">
            <Anchor className="w-3.5 h-3.5 text-[#6FA3C8]" /> Sea Battle
          </button>
        )}
        {onCycleBattleCap && (
          <button onClick={onCycleBattleCap} className="btn-solmar px-2.5 py-1.5 rounded text-[11px] tabular-nums cursor-pointer" title="Active Battlefield Unit Cap">
            Cap: {state.battleSizeCap || 64}
          </button>
        )}
        <button onClick={() => onOpenScreen('encyclopedia')} className="btn-solmar px-2.5 py-1.5 rounded text-[11px] flex items-center gap-1 cursor-pointer">
          <BookOpen className="w-3.5 h-3.5 text-[#E0B866]" /> Encyclopedia
        </button>
        <button onClick={onQuickSave} className="btn-solmar px-2.5 py-1.5 rounded text-[11px] cursor-pointer">
          Save
        </button>
        {state.settlements.filter((s) => Math.hypot(s.x - state.partyX, s.z - state.partyZ) < 16).slice(0, 1).map((near) => (
          <button
            key={near.id}
            onClick={() => onEnterSettlement(near.id)}
            className="btn-solmar-primary px-3 py-1.5 rounded text-[11px] cursor-pointer"
          >
            Enter {near.name}
          </button>
        ))}
      </div>

      {/* Centered Serif PAUSED Banner (Ref #9) */}
      {state.clock.speed === 0 && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10">
          <div className="font-serif-display text-2xl tracking-[0.38em] text-[#F2E8D2]/85 drop-shadow">
            PAUSED
          </div>
        </div>
      )}

      {/* Bottom Campaign Bar: Left Icons | Center Sun/Moon Dial | Right Resources + Companion Portraits (Ref #9) */}
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-2 w-full">
        {/* Left 6 Circular Bannerlord Icons */}
        <div className="bronze-frame rounded px-2.5 py-1.5 flex items-center gap-1.5 pointer-events-auto">
          <button onClick={() => onOpenScreen('character')} className="w-8 h-8 rounded-full btn-solmar flex items-center justify-center cursor-pointer" title="Character & Skills">
            <User className="w-4 h-4" />
          </button>
          <button onClick={onTogglePartyPanel} className="w-8 h-8 rounded-full btn-solmar flex items-center justify-center cursor-pointer" title="Party & Troops">
            <Users className="w-4 h-4" />
          </button>
          <button onClick={() => onOpenScreen('kingdom')} className="w-8 h-8 rounded-full btn-solmar flex items-center justify-center cursor-pointer" title="Clan & Kingdom">
            <Crown className="w-4 h-4" />
          </button>
          <button onClick={() => onOpenScreen('forge')} className="w-8 h-8 rounded-full btn-solmar flex items-center justify-center cursor-pointer" title="Smithing Forge">
            <Flame className="w-4 h-4" />
          </button>
          <button onClick={() => onOpenScreen('inventory')} className="w-8 h-8 rounded-full btn-solmar flex items-center justify-center cursor-pointer" title="Inventory">
            <Backpack className="w-4 h-4" />
          </button>
          <button onClick={onToggleQuestPanel} className="w-8 h-8 rounded-full btn-solmar flex items-center justify-center cursor-pointer" title="Quests & Log">
            <ScrollText className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom-Center Sun/Moon Dial + Date + Speed Buttons */}
        <div className="bronze-frame rounded px-3.5 py-1.5 flex items-center gap-3 pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <Sun className="w-4 h-4 text-[#EBC266]" />
            <span className="font-serif-display text-xs text-[#F2E0BA] tabular-nums">
              {SEASON_NAMES[state.clock.season]} {state.clock.day}, {state.clock.year}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => onSetSpeed(0)} className={`p-1 rounded border cursor-pointer ${state.clock.speed === 0 ? 'bg-[#7D4F18] border-[#E0B866]' : 'bg-[#1A140F] border-[#5B4728]'}`} title="Pause">
              <Pause className="w-3 h-3" />
            </button>
            <button onClick={() => onSetSpeed(1)} className={`p-1 rounded border cursor-pointer ${state.clock.speed === 1 ? 'bg-[#7D4F18] border-[#E0B866]' : 'bg-[#1A140F] border-[#5B4728]'}`} title="1x Speed">
              <Play className="w-3 h-3" />
            </button>
            <button onClick={() => onSetSpeed(2)} className={`p-1 rounded border cursor-pointer ${state.clock.speed === 2 ? 'bg-[#7D4F18] border-[#E0B866]' : 'bg-[#1A140F] border-[#5B4728]'}`} title="2x Speed">
              <FastForward className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Bottom-Right Resource Strip + Extend/Shrink Toggle + Companion Portraits */}
        <div className="flex flex-col items-end gap-1 pointer-events-auto">
          {barExpanded && recruitedCompanions.length > 0 && (
            <div className="flex items-center gap-1">
              {recruitedCompanions.slice(0, 5).map((cmp) => (
                <div
                  key={cmp.id}
                  title={`${cmp.name} (${cmp.role || 'Companion'})`}
                  className="w-7 h-7 rounded-full border border-[#9C7B42] bg-[#2B2017] flex items-center justify-center text-[10px] font-serif-display text-[#F2E0BA]"
                >
                  {cmp.name.slice(0, 1)}
                </div>
              ))}
            </div>
          )}
          <div className="bronze-frame rounded px-3 py-1.5 flex items-center gap-3 text-[11px] tabular-nums">
            <span className="flex items-center gap-1 text-[#E0B866]"><Coins className="w-3.5 h-3.5" /> {state.hero.gold.toLocaleString()}</span>
            {barExpanded && (
              <>
                <span className="flex items-center gap-1 text-[#C9A45C]"><Crown className="w-3.5 h-3.5" /> {Math.round(state.hero.influence)}</span>
                <span className="text-[#89C268]">Mor {state.morale}</span>
                <span className="text-[#B8AA92]">Food {state.foodDays}d</span>
                <span className="flex items-center gap-1 text-[#F0E4CE]">
                  <Users className="w-3 h-3 text-[#89C268]" /> {healthy}/{wounded}w/{captiveCount}c
                </span>
                <span className="flex items-center gap-0.5 text-[#D6C8AE]">
                  <Footprints className="w-3 h-3" /> {state.partySpeed.toFixed(1)}
                </span>
              </>
            )}
            <button
              onClick={() => setBarExpanded((e) => !e)}
              className="text-[#C9A45C] hover:text-[#F6DC92] cursor-pointer"
              title={barExpanded ? 'Shrink Map Bar' : 'Extend Map Bar'}
            >
              {barExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Pre-Battle Encounter Modal */}
      {state.encounter && onEncounterAction && (
        <div className="fixed inset-0 z-50 bg-[#120E0A]/76 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bronze-frame-solid rounded p-5 max-w-md w-full space-y-4 text-center">
            <h3 className="font-serif-display text-2xl text-[#F2E0BA]">{state.encounter.name}</h3>
            <p className="text-xs text-[#C9A45C]">
              Led by {state.encounter.leaderName} · Your Party: {state.encounter.allyCount} vs Hostile: {state.encounter.enemyCount}
            </p>
            <div className="h-3 bg-[#3A1E1C] border border-[#8A6B39] rounded-xs overflow-hidden flex">
              <div
                className="h-full bg-[#6FA352]"
                style={{ width: `${Math.round((state.encounter.allyPower / Math.max(1, state.encounter.allyPower + state.encounter.enemyPower)) * 100)}%` }}
              />
              <div className="h-full bg-[#B84A44] flex-1" />
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={() => onEncounterAction('attack')} className="btn-solmar-primary py-2.5 rounded text-xs font-semibold cursor-pointer">
                Attack! (Lead 3D Battle)
              </button>
              <button onClick={() => onEncounterAction('autoresolve')} className="btn-solmar py-2 rounded text-xs cursor-pointer">
                Send Troops (Auto-Resolve)
              </button>
              <button onClick={() => onEncounterAction('retreat')} className="btn-solmar py-2 rounded text-xs text-[#C8B99E] cursor-pointer">
                Try to Get Away
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Siege Camp Prep Modal */}
      {state.siegePrep && onSiegeAction && (
        <div className="fixed inset-0 z-50 bg-[#120E0A]/78 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bronze-frame-solid rounded p-5 max-w-lg w-full space-y-4 text-xs">
            <div className="text-center border-b border-[#5B4728] pb-2">
              <h3 className="font-serif-display text-2xl text-[#F2E0BA]">Siege of {state.siegePrep.name}</h3>
              <div className="text-[#C9A45C] tabular-nums mt-0.5">
                Walls Lv {state.siegePrep.wallsLevel} · Defenders {state.siegePrep.defenderCount} + {state.siegePrep.militiaCount} Militia · Food {state.siegePrep.foodDays}d
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onSiegeAction('build_ram')}
                className={`p-2.5 rounded border text-left cursor-pointer ${state.siegePrep.ramBuilt ? 'bg-[#364A26] border-[#89C268]' : 'bg-[#1A140F] border-[#5B4728] hover:border-[#E09A42]'}`}
              >
                <div className="font-serif-display text-[#F2E0BA]">Battering Ram</div>
                <div className="text-[10px] text-[#C9A45C]">{state.siegePrep.ramBuilt ? 'Built ✓' : 'Construct (+Gate Damage)'}</div>
              </button>
              <button
                onClick={() => onSiegeAction('build_tower')}
                className={`p-2.5 rounded border text-left cursor-pointer ${state.siegePrep.towerBuilt ? 'bg-[#364A26] border-[#89C268]' : 'bg-[#1A140F] border-[#5B4728] hover:border-[#E09A42]'}`}
              >
                <div className="font-serif-display text-[#F2E0BA]">Siege Tower</div>
                <div className="text-[10px] text-[#C9A45C]">{state.siegePrep.towerBuilt ? 'Built ✓' : 'Construct (+Wall Access)'}</div>
              </button>
              <button onClick={() => onSiegeAction('build_trebuchet')} className="p-2.5 rounded border bg-[#1A140F] border-[#5B4728] hover:border-[#E09A42] text-left cursor-pointer">
                <div className="font-serif-display text-[#F2E0BA]">Trebuchet ({state.siegePrep.trebuchets})</div>
                <div className="text-[10px] text-[#C9A45C]">Bombard walls &amp; towers</div>
              </button>
              <button onClick={() => onSiegeAction('build_onager')} className="p-2.5 rounded border bg-[#1A140F] border-[#5B4728] hover:border-[#E09A42] text-left cursor-pointer">
                <div className="font-serif-display text-[#F2E0BA]">Fire Onager ({state.siegePrep.onagers})</div>
                <div className="text-[10px] text-[#C9A45C]">Break rampart defenders</div>
              </button>
            </div>

            <div className="flex gap-2">
              <button onClick={() => onSiegeAction('leave')} className="btn-solmar px-4 py-2.5 rounded cursor-pointer">
                Break Siege
              </button>
              <button onClick={() => onSiegeAction('assault')} className="btn-solmar-primary flex-1 py-2.5 rounded font-semibold cursor-pointer">
                Lead Assault!
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
