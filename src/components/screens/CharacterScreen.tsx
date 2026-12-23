import React, { useState } from 'react';
import { Award, Coins, Crown, Info, Plus, Shield, Users } from 'lucide-react';
import { ATTRIBUTES, SKILLS, SKILL_MAP, TRAIT_DEFS, learningRateForSkill, xpForNextSkillLevel } from '../../data/skills';
import { getPartyCapacity, getPartyCounts } from '../../core/gameState';
import type { AttributeId, CampaignState, SkillId } from '../../data/types';
import { SkillGeometricIcon } from '../ui/OrnatePrimitives';

interface Props {
  state: CampaignState;
  onAddAttribute: (attr: AttributeId) => void;
  onAddFocus: (skill: SkillId) => void;
  onUnlockPerk: (skill: SkillId, perkId: string) => void;
  onClose: () => void;
}

const MILESTONES = [25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275];

export const CharacterScreen: React.FC<Props> = ({
  state,
  onAddAttribute,
  onAddFocus,
  onUnlockPerk,
  onClose,
}) => {
  const [selectedSkill, setSelectedSkill] = useState<SkillId>('medicine');
  const [hoveredPerkId, setHoveredPerkId] = useState<string | null>(null);

  const hero = state.hero;
  const skDef = SKILL_MAP[selectedSkill];
  const skState = hero.skills[selectedSkill];
  const attrVal = hero.attributes[skDef.attribute];
  const needXp = xpForNextSkillLevel(skState.level);
  const xpPct = Math.min(100, (skState.xp / Math.max(1, needXp)) * 100);
  const learnRate = learningRateForSkill(attrVal, skState.focus, skState.level);
  const activePerk = skDef.perks.find((p) => p.id === hoveredPerkId) || skDef.perks[0];
  const partyCount = getPartyCounts(state.troops);
  const partyCap = getPartyCapacity(state);

  // Needle position along the 25..275 amber milestone ribbon
  const needlePct = Math.max(0, Math.min(100, ((skState.level - 10) / 270) * 100));

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-2.5 md:p-4 pointer-events-none">
      {/* Top Arched Nameplate + Shield + Level + SP */}
      <div className="flex flex-col items-center pointer-events-auto">
        <div className="bronze-frame-solid rounded-b-lg px-8 py-1.5 flex items-center gap-3 border-t-0">
          <span className="font-serif-display text-lg font-bold text-[#F2E0BA] tracking-wide">{hero.name}</span>
          <Shield className="w-4 h-4 text-[#C9A45C]" />
        </div>
        <div className="text-[11px] text-[#C9A45C] tabular-nums mt-0.5 bg-[#16120E]/85 px-3 py-0.5 rounded border border-[#5B4728]/60">
          Level {hero.level} · SP {Math.round(hero.xp)} / {180 + hero.level * 140}
        </div>
      </div>

      {/* Main 3-Column Layout (Screenshot #5 parity) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[360px_1fr_210px] gap-3 my-2 min-h-0">
        {/* Left: Skills Header with Attribute/Focus Counters + 6x3 Mosaic-Parchment Grid */}
        <div className="bronze-frame rounded flex flex-col overflow-hidden pointer-events-auto bg-[#17120E]/95">
          <div className="px-3 py-2 border-b border-[#7A6035]/70 bg-gradient-to-b from-[#2E2318] to-[#1A140F] flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs tabular-nums" title="Attribute Points">
              <span className="w-5 h-5 rounded-full bg-[#3A2D1E] border border-[#E0B866] flex items-center justify-center text-[10px] font-bold text-[#F6DC92]">
                {hero.attributePoints}
              </span>
            </div>
            <h2 className="font-serif-display text-lg font-bold text-[#F2E0BA] tracking-wide">Skills</h2>
            <div className="flex items-center gap-1.5 text-xs tabular-nums" title="Focus Points">
              <span className="text-[#E09A42] font-bold">{hero.focusPoints}</span>
              <span className="w-5 h-5 rounded-full bg-[#5A3A18] border border-[#E09A42] flex items-center justify-center text-[10px] text-[#FFF0C2]">
                +
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto solmar-scroll p-2 space-y-1.5">
            {ATTRIBUTES.map((attr) => {
              const attrSkills = SKILLS.filter((s) => s.attribute === attr.id);
              const val = hero.attributes[attr.id];
              return (
                <div key={attr.id} className="flex items-stretch gap-1">
                  <button
                    disabled={hero.attributePoints <= 0}
                    onClick={() => onAddAttribute(attr.id)}
                    className="w-10 shrink-0 rounded-sm bg-[#251C14] border border-[#7A6035] flex flex-col items-center justify-center py-1 cursor-pointer disabled:cursor-default hover:border-[#E09A42]"
                    title={`${attr.fullName}: ${attr.desc}`}
                  >
                    <span className="font-serif-display text-[9px] font-bold text-[#C9A45C]">{attr.name}</span>
                    <span className="text-sm font-bold text-[#F2E0BA] tabular-nums">{val}</span>
                  </button>

                  <div className="flex-1 grid grid-cols-3 gap-1">
                    {attrSkills.map((sk) => {
                      const st = hero.skills[sk.id];
                      const active = selectedSkill === sk.id;
                      return (
                        <button
                          key={sk.id}
                          onClick={() => setSelectedSkill(sk.id)}
                          className={`p-1 rounded-sm border text-left cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#3D2C1B] border-[#E09A42]'
                              : 'bg-[#1D1712] border-[#5B4728] hover:border-[#8A6B39]'
                          }`}
                        >
                          <div className="text-[9px] text-[#E6D9C2] truncate leading-tight mb-0.5">{sk.name}</div>
                          <div className="flex items-center justify-between gap-1">
                            <div className="w-9 h-8 rounded-[2px] border border-[#8A6D3F] bg-[#C8B99D]/25 flex items-center justify-center shrink-0">
                              <SkillGeometricIcon icon={sk.icon} size={18} color={active ? '#FFF0C2' : '#E2D0A8'} />
                            </div>
                            <div className="flex flex-col items-end flex-1 min-w-0">
                              <span className="text-xs font-bold text-[#E09A42] tabular-nums leading-none">{st.level}</span>
                              <div className="flex gap-[2px] mt-1 w-full justify-end">
                                {[0, 1, 2, 3, 4].map((bar) => (
                                  <span
                                    key={bar}
                                    className={`w-1 h-2.5 rounded-[1px] ${bar < st.focus ? 'bg-[#E09A42]' : 'bg-[#2B2219]'}`}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Center: Active Skill Mosaic Icon, Dual-Row Perk Ribbon, XP, Learning Rate & Tall Vertical Focus Bars */}
        <div className="bronze-frame rounded p-4 flex flex-col justify-between gap-3 pointer-events-auto overflow-y-auto solmar-scroll bg-[#14100C]/90">
          {/* Active Skill Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-16 h-16 rounded-sm border-2 border-[#C9A45C] bg-[#C8B99D]/20 flex items-center justify-center shrink-0">
                <SkillGeometricIcon icon={skDef.icon} size={36} color="#F2E0BA" />
              </div>
              <div className="space-y-0.5">
                <h3 className="font-serif-display text-2xl font-bold text-[#F2E0BA] leading-none">{skDef.name}</h3>
                <div className="text-[11px] text-[#C8B99E] tabular-nums">
                  ({skDef.passiveLabel}) {skDef.passivePerPoint} — Current Level {skState.level}
                </div>
                <div className="text-[10px] text-[#A8967B]">
                  (Governor) Town bonus active when assigned · ({skDef.attribute.toUpperCase()}) Attribute {attrVal}
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-1.5 text-[#C9A45C]">
              <button
                disabled={hero.focusPoints <= 0 || skState.focus >= 5}
                onClick={() => onAddFocus(skDef.id)}
                className="w-7 h-7 rounded-full border border-[#8A6D3F] bg-[#211A13] flex items-center justify-center hover:border-[#F6DC92] cursor-pointer disabled:opacity-40"
                title="Invest Focus Point"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <div className="w-7 h-7 rounded-full border border-[#5B4728] bg-[#1A140F] flex items-center justify-center" title={skDef.description}>
                <Info className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>

          {/* Sliding Green-Gold Level Needle over Horizontal Amber Dual-Row Perk Ribbon */}
          <div className="space-y-2">
            <div className="text-center font-serif-display text-xl font-bold text-[#EBC266] tabular-nums leading-none">
              {skState.level}
            </div>
            <div className="relative overflow-x-auto solmar-scroll pb-1">
              <div className="relative min-w-[540px] px-4 py-3 rounded border border-[#8C6429]" style={{ background: 'linear-gradient(90deg, rgba(168,108,28,0.42) 0%, rgba(196,132,38,0.34) 55%, rgba(92,64,28,0.28) 100%)' }}>
                {/* Green-gold sliding vertical level needle */}
                <div
                  className="absolute top-0 bottom-0 w-1 bg-[#6FA352] z-10 pointer-events-none"
                  style={{ left: `${needlePct}%` }}
                >
                  <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#F6DC92] border border-[#3B5C29]" />
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#F6DC92] border border-[#3B5C29]" />
                </div>

                {/* 11 milestone columns x 2 rows */}
                <div className="grid grid-cols-11 gap-2 relative z-20">
                  {MILESTONES.map((req) => {
                    const topPerk = skDef.perks.find((p) => p.levelReq === req && (p.row === 0 || p.row === undefined));
                    const botPerk = skDef.perks.find((p) => p.levelReq === req && p.row === 1);
                    return (
                      <div key={req} className="flex flex-col items-center gap-1.5">
                        {[topPerk, botPerk].map((pk, idx) => {
                          if (!pk) return <div key={idx} className="w-8 h-8" />;
                          const unlocked = skState.unlockedPerks.includes(pk.id);
                          const eligible = skState.level >= pk.levelReq && !unlocked;
                          return (
                            <button
                              key={pk.id}
                              onMouseEnter={() => setHoveredPerkId(pk.id)}
                              onClick={() => eligible && onUnlockPerk(skDef.id, pk.id)}
                              className={`w-8 h-8 rounded-b-lg border flex items-center justify-center cursor-pointer transition-transform ${
                                unlocked
                                  ? 'bg-[#D69D3A] border-[#FFF2C6] text-[#1D140B]'
                                  : eligible
                                  ? 'bg-[#3C5C2A] border-[#8BD164] text-[#F0FCE8] hover:scale-110'
                                  : 'bg-[#241C15]/85 border-[#6E5634] text-[#9E8B6C]'
                              }`}
                              title={`${pk.name} (${pk.levelReq})`}
                            >
                              <Shield className="w-3.5 h-3.5" />
                            </button>
                          );
                        })}
                        <span className="text-[9px] text-[#E6D6B8] tabular-nums">{req}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {activePerk && (
              <div className="bronze-inset px-3 py-2 rounded text-xs flex items-center justify-between gap-3">
                <div>
                  <div className="font-serif-display text-sm text-[#F2E0BA]">
                    {activePerk.name}{' '}
                    <span className="text-[10px] text-[#E09A42] font-sans ml-1">({activePerk.role})</span>
                  </div>
                  <div className="text-[11px] text-[#89C268]">{activePerk.bonusText}</div>
                </div>
                <div className="text-[10px] text-[#B8AA92] tabular-nums shrink-0">
                  Req. {activePerk.levelReq}
                </div>
              </div>
            )}
          </div>

          {/* XP Bar, Learning Rate & 5 Tall Vertical Focus Bars */}
          <div className="flex flex-col items-center gap-2 pt-2 border-t border-[#5B4728]/70">
            <div className="w-full max-w-md">
              <div className="h-2 bg-[#16120E] border border-[#7A6035] rounded-xs overflow-hidden">
                <div className="h-full bg-gradient-to-r from-[#A66E24] to-[#EBC266]" style={{ width: `${xpPct}%` }} />
              </div>
              <div className="text-center text-[10px] text-[#C8B99E] tabular-nums mt-0.5">
                {Math.round(skState.xp)} / {needXp} xp
              </div>
            </div>

            <div className="text-xs font-serif-display text-[#F2E0BA]">
              Learning Rate: <span className="text-[#EBC266] tabular-nums">x {learnRate.toFixed(2)}</span>
            </div>

            <div className="text-[10px] text-[#C9A45C]">Focus Points</div>
            <div className="flex items-end gap-1.5">
              {[0, 1, 2, 3, 4].map((b) => (
                <div
                  key={b}
                  className={`w-3.5 h-9 rounded-[2px] border ${
                    b < skState.focus
                      ? 'bg-gradient-to-b from-[#F6D078] to-[#9E651E] border-[#FFF0C2]'
                      : 'bg-[#18130E] border-[#6E542E]'
                  }`}
                />
              ))}
            </div>
            <button
              disabled={hero.focusPoints <= 0 || skState.focus >= 5}
              onClick={() => onAddFocus(skDef.id)}
              className="w-9 h-9 rounded-full btn-solmar flex items-center justify-center cursor-pointer disabled:opacity-40"
              title="Add Focus Point"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right: Trait(s) gold emblems beside open 3D hero viewport */}
        <div className="flex flex-col items-center justify-between pointer-events-auto">
          <div className="bronze-frame rounded p-3 w-full space-y-2 bg-[#16120E]/82">
            <div className="text-center font-serif-display text-xs text-[#E0B866] border-b border-[#5B4728] pb-1">
              Trait(s)
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {TRAIT_DEFS.map((t) => {
                const v = hero.traits[t.id];
                return (
                  <div
                    key={t.id}
                    className={`w-12 h-12 rounded border flex flex-col items-center justify-center text-center p-0.5 ${
                      v > 0
                        ? 'bg-[#3C2D18] border-[#EBC266] text-[#FFF0C2]'
                        : v < 0
                        ? 'bg-[#361E1C] border-[#C8655B] text-[#F2C6C2]'
                        : 'bg-[#18130E] border-[#4A3820] text-[#8E7D66]'
                    }`}
                    title={`${t.name}: ${v > 0 ? t.posLabel : v < 0 ? t.negLabel : 'Neutral'}`}
                  >
                    <Award className="w-4 h-4" />
                    <span className="text-[8px] truncate w-full">{t.name}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="hidden lg:block text-[10px] text-[#9E8B6C] bg-[#140F0B]/70 px-2 py-1 rounded">
            Traits shift through battle &amp; council choices
          </div>
        </div>
      </div>

      {/* Bottom Cancel / Green Done + Compact Resource Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-2 mx-auto lg:mx-0">
          <button onClick={onClose} className="btn-solmar px-8 py-1.5 rounded text-xs cursor-pointer">
            Cancel
          </button>
          <button
            onClick={onClose}
            className="px-9 py-1.5 rounded text-xs font-serif-display font-semibold border border-[#8BD164] bg-[#4A6E31] hover:bg-[#5B853D] text-[#F4FCEB] cursor-pointer"
          >
            Done
          </button>
        </div>

        <div className="bronze-frame rounded px-3 py-1.5 flex items-center gap-3 text-[11px] tabular-nums">
          <span className="flex items-center gap-1 text-[#E0B866]"><Coins className="w-3.5 h-3.5" /> {hero.gold.toLocaleString()}</span>
          <span className="flex items-center gap-1 text-[#C9A45C]"><Crown className="w-3.5 h-3.5" /> {Math.round(hero.influence)}</span>
          <span className="flex items-center gap-1 text-[#F0E4CE]"><Users className="w-3.5 h-3.5 text-[#89C268]" /> {partyCount.total}/{partyCap}</span>
          <span className="text-[#B8AA92]">Food {state.foodDays}d</span>
          <span className="text-[#89C268]">Morale {state.morale}</span>
        </div>
      </div>
    </div>
  );
};
