import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, ChevronRight } from 'lucide-react';
import { CULTURES } from '../../data/cultures';
import { ATTRIBUTES, BACKGROUND_STAGES, SKILLS } from '../../data/skills';
import type { AttributeId, BannerConfig, CharacterAppearance, CultureId, SkillId } from '../../data/types';
import { BannerCrest, BronzeDivider, SkillGeometricIcon } from '../ui/OrnatePrimitives';

interface Props {
  onCancel: () => void;
  onChangePreview: (culture: CultureId, clothColor: string, showCompanionHorse?: boolean) => void;
  onComplete: (
    name: string,
    culture: CultureId,
    bgIds: string[],
    appearance: CharacterAppearance,
    banner: BannerConfig
  ) => void;
}

const BANNER_COLORS = ['#7A2D2A', '#8C2D23', '#9A6E26', '#2E5939', '#2B4263', '#366166', '#5B2A5A', '#2B241E'];
const EMBLEMS: BannerConfig['emblem'][] = ['sun', 'crown', 'eagle', 'stag', 'wolf', 'crescent', 'raven', 'shield', 'tower'];
const PATTERNS: BannerConfig['pattern'][] = ['plain', 'halved', 'quartered', 'chevron', 'cross', 'sunburst'];
const STEPS = ['culture', 'background', 'appearance', 'banner', 'review'] as const;
type CreationStep = (typeof STEPS)[number];

export const CharacterCreation: React.FC<Props> = ({ onCancel, onChangePreview, onComplete }) => {
  const [step, setStep] = useState<CreationStep>('culture');
  const [culture, setCulture] = useState<CultureId>('aurelia');
  const [name, setName] = useState('Aurelian');
  const [bgChoices, setBgChoices] = useState<string[]>([
    BACKGROUND_STAGES[0].choices[0].id,
    BACKGROUND_STAGES[1].choices[1].id,
    BACKGROUND_STAGES[2].choices[0].id,
    BACKGROUND_STAGES[3].choices[2].id,
    BACKGROUND_STAGES[4].choices[0].id,
    BACKGROUND_STAGES[5].choices[0].id,
  ]);
  const [bgStage, setBgStage] = useState(0);
  const [appearance, setAppearance] = useState<CharacterAppearance>({
    gender: 'male',
    skinTone: 1,
    build: 1.0,
    hairStyle: 1,
    beardStyle: 1,
    hairColor: '#3A281A',
    age: 24,
  });
  const [banner, setBanner] = useState<BannerConfig>({
    pattern: 'sunburst',
    primaryColor: '#7A2D2A',
    secondaryColor: '#3B1916',
    emblem: 'sun',
    emblemColor: '#EBC266',
    motto: 'By Sun and Steel',
  });

  const cDef = CULTURES[culture];

  // Show bridled companion warhorse in Studio on the final Review screen (Reference #4)
  useEffect(() => {
    onChangePreview(culture, banner.primaryColor, step === 'review');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const handleSelectCulture = (cId: CultureId) => {
    setCulture(cId);
    const pal = CULTURES[cId].palette;
    const nextBanner = { ...banner, primaryColor: pal.primary, secondaryColor: pal.secondary };
    setBanner(nextBanner);
    onChangePreview(cId, pal.clothTint, step === 'review');
  };

  // Compute live attribute & focus totals for the Review screen left grid
  const reviewStats = (() => {
    const attrs: Record<AttributeId, number> = { vig: 2, ctr: 2, end: 2, cng: 2, soc: 2, int: 2 };
    const focus: Record<SkillId, number> = {} as Record<SkillId, number>;
    SKILLS.forEach((s) => { focus[s.id] = 0; });
    bgChoices.forEach((id, idx) => {
      const ch = BACKGROUND_STAGES[idx]?.choices.find((c) => c.id === id);
      if (!ch) return;
      Object.entries(ch.attrBonus).forEach(([k, v]) => { attrs[k as AttributeId] += v || 0; });
      Object.entries(ch.skillBonus).forEach(([k]) => { focus[k as SkillId] = Math.min(5, focus[k as SkillId] + 1); });
    });
    return { attrs, focus };
  })();

  // Reference #4: Exact 3-column Bannerlord Review layout
  if (step === 'review') {
    return (
      <div className="fixed inset-0 z-20 flex flex-col md:flex-row justify-between items-stretch pointer-events-none p-4 md:p-6 gap-4">
        {/* Left Vertical 6 Attributes x 3 Mosaic Skills Grid */}
        <div className="bronze-frame rounded w-full md:w-[216px] p-3 flex flex-col justify-between gap-2 overflow-y-auto solmar-scroll pointer-events-auto bg-[#16110D]/92">
          {ATTRIBUTES.map((attr) => {
            const attrSkills = SKILLS.filter((s) => s.attribute === attr.id);
            return (
              <div key={attr.id} className="space-y-1">
                <div className="text-center font-serif-display text-xs text-[#F2E0BA] tracking-wide">
                  {attr.fullName}: <span className="text-[#E0B866] font-bold tabular-nums">{reviewStats.attrs[attr.id]}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {attrSkills.map((sk) => (
                    <div key={sk.id} className="flex flex-col items-center gap-0.5" title={sk.name}>
                      <div className="w-12 h-11 rounded-sm border border-[#8A6D3F] bg-[#C8B99D]/20 flex items-center justify-center">
                        <SkillGeometricIcon icon={sk.icon} size={20} color="#E6D2A8" />
                      </div>
                      <div className="w-12 flex gap-[2px]">
                        {[0, 1, 2, 3, 4].map((b) => (
                          <span
                            key={b}
                            className={`h-1.5 flex-1 rounded-[1px] ${
                              b < reviewStats.focus[sk.id] ? 'bg-[#86B34C]' : 'bg-[#2B2219] border border-[#4A3B27]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center: Unobstructed 3D Hero + Bridled Warhorse */}
        <div className="hidden md:flex flex-1 flex-col items-center justify-end pb-2 pointer-events-none">
          <div className="text-[11px] text-[#C8B99E] bg-[#140F0B]/70 border border-[#6E542E]/50 px-3 py-1 rounded">
            {name} · {cDef.name} · Drag to rotate hero &amp; mount
          </div>
        </div>

        {/* Right Bronze Review Scroll */}
        <div className="bronze-frame-solid rounded w-full md:w-[340px] flex flex-col overflow-hidden pointer-events-auto">
          <div className="px-4 py-2.5 border-b border-[#7A6035]/70 bg-gradient-to-b from-[#33271B] to-[#1D1610] text-center">
            <h2 className="font-serif-display text-2xl font-bold text-[#F2E0BA] tracking-wide">Review</h2>
          </div>

          <div className="flex-1 overflow-y-auto solmar-scroll p-4 space-y-3 text-xs">
            {BACKGROUND_STAGES.map((st, idx) => {
              const ch = st.choices.find((c) => c.id === bgChoices[idx]) || st.choices[0];
              return (
                <div key={st.stage} className="text-center space-y-0.5 pb-2.5 border-b border-[#4A3820]/70 last:border-b-0">
                  <div className="font-serif-display text-sm text-[#E0B866]">
                    {st.title} <span className="text-[#F2E0BA] font-normal">{ch.label}</span>
                  </div>
                  <div className="text-[11px] text-[#D8C9B0]">
                    {Object.entries(ch.skillBonus).map(([k, v]) => `+${v} ${k.replace('_', ' ')}`).join(' · ')}
                  </div>
                  <div className="text-[10px] text-[#89C268]">
                    {Object.entries(ch.attrBonus).map(([k, v]) => `+${v} ${k.toUpperCase()} Attribute`).join(' · ')}
                  </div>
                  {Object.keys(ch.traitBonus).length > 0 && (
                    <div className="text-[10px] text-[#C9A45C]">
                      {Object.entries(ch.traitBonus).map(([k, v]) => `${(v || 0) > 0 ? `+${v}` : v} ${k}`).join(' · ')}
                    </div>
                  )}
                  {ch.denarBonus && (
                    <div className="text-[10px] text-[#EBC266]">+{ch.denarBonus} starting Denars</div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-3 border-t border-[#7A6035]/70 bg-[#1B1510] flex items-center gap-2">
            <button
              onClick={() => setStep('banner')}
              className="btn-solmar px-4 py-2 rounded text-xs cursor-pointer flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
            <button
              onClick={() => onComplete(name, culture, bgChoices, appearance, banner)}
              className="btn-solmar-primary flex-1 py-2 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" /> Next (Enter Solmar)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-20 flex flex-col md:flex-row justify-between pointer-events-none p-4 md:p-6">
      {/* Left Creation Panel — leaves center 3D studio hero unobstructed */}
      <div className="bronze-frame w-full md:w-[400px] max-h-[88vh] flex flex-col rounded pointer-events-auto overflow-hidden">
        <div className="px-4 py-3 border-b border-[#7A6035]/60 flex items-center justify-between">
          <h2 className="font-serif-display text-lg font-semibold text-[#F0E4CE]">Forge Your Legend</h2>
          <button onClick={onCancel} className="text-xs text-[#B8AA92] hover:text-[#F0E4CE] flex items-center gap-1 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Menu
          </button>
        </div>

        {/* Step Tabs */}
        <div className="grid grid-cols-5 border-b border-[#5B4728] text-[10px] font-serif-display">
          {STEPS.map((t) => (
            <button
              key={t}
              onClick={() => setStep(t)}
              className={`py-2 capitalize cursor-pointer border-b-2 transition-colors ${
                step === t
                  ? 'border-[#E09A42] bg-[#2E2318] text-[#F6E4C2]'
                  : 'border-transparent text-[#9E8F78] hover:text-[#F0E4CE]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto solmar-scroll flex-1 space-y-3 text-xs">
          {step === 'culture' && (
            <>
              <p className="text-[#B8AA92] leading-relaxed">
                Choose the homeland whose martial traditions and economic traits shape your clan.
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {(Object.keys(CULTURES) as CultureId[]).map((cId) => {
                  const cd = CULTURES[cId];
                  const active = culture === cId;
                  return (
                    <button
                      key={cId}
                      onClick={() => handleSelectCulture(cId)}
                      className={`text-left px-3 py-2 rounded border flex items-center justify-between cursor-pointer ${
                        active ? 'bg-[#3A2B1C] border-[#E09A42]' : 'bg-[#1A140F] border-[#5B4728] hover:border-[#8A6B39]'
                      }`}
                    >
                      <div>
                        <div className="font-serif-display text-sm text-[#F0E4CE]">{cd.name}</div>
                        <div className="text-[11px] text-[#B8AA92]">{cd.subtitle}</div>
                      </div>
                      <span
                        className="w-4 h-4 rounded-sm border border-[#C9A45C]/60"
                        style={{ backgroundColor: cd.palette.primary }}
                      />
                    </button>
                  );
                })}
              </div>

              <BronzeDivider />
              <div>
                <div className="font-serif-display text-sm text-[#E0B866] mb-1">{cDef.name} Traits</div>
                <p className="text-[11px] text-[#C8B99E] mb-2">{cDef.description}</p>
                <div className="space-y-1">
                  {cDef.feats.map((f) => (
                    <div key={f.key} className={`text-[11px] ${f.positive ? 'text-[#6FA352]' : 'text-[#C8655B]'}`}>
                      {f.positive ? '+' : '−'} {f.label}
                    </div>
                  ))}
                  <div className="text-[11px] text-[#B8AA92] pt-1">
                    Signature: <span className="text-[#F0E4CE]">{cDef.signatureWeapons.join(' · ')}</span>
                  </div>
                  <div className="text-[11px] text-[#B8AA92]">
                    Vessel: <span className="text-[#F0E4CE]">{cDef.shipName}</span>
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 'background' && (
            <>
              <div className="flex gap-1 overflow-x-auto pb-1">
                {BACKGROUND_STAGES.map((st, idx) => (
                  <button
                    key={st.stage}
                    onClick={() => setBgStage(idx)}
                    className={`px-2 py-1 rounded text-[11px] shrink-0 border cursor-pointer ${
                      bgStage === idx
                        ? 'bg-[#6E491B] border-[#E0B866] text-[#FFF4DC]'
                        : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
              <div className="font-serif-display text-sm text-[#E0B866]">
                Stage {bgStage + 1}: {BACKGROUND_STAGES[bgStage].title}
              </div>
              <div className="space-y-2">
                {BACKGROUND_STAGES[bgStage].choices.map((ch) => {
                  const selected = bgChoices[bgStage] === ch.id;
                  return (
                    <button
                      key={ch.id}
                      onClick={() => {
                        const next = [...bgChoices];
                        next[bgStage] = ch.id;
                        setBgChoices(next);
                        if (bgStage < 5) setBgStage(bgStage + 1);
                      }}
                      className={`w-full text-left p-2.5 rounded border cursor-pointer ${
                        selected ? 'bg-[#3A2B1C] border-[#E09A42]' : 'bg-[#1A140F] border-[#5B4728] hover:border-[#8A6B39]'
                      }`}
                    >
                      <div className="font-medium text-[#F0E4CE]">{ch.label}</div>
                      <div className="text-[11px] text-[#B8AA92] mt-0.5">{ch.summary}</div>
                      <div className="text-[10px] text-[#6FA352] mt-1 tabular-nums">
                        {Object.entries(ch.skillBonus).map(([k, v]) => `${k.replace('_', ' ')} +${v}`).join(' · ')}
                        {ch.denarBonus ? ` · +${ch.denarBonus} Denar` : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 'appearance' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[#C9A45C] mb-1">Hero Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={28}
                  className="bronze-inset w-full px-3 py-2 rounded text-sm text-[#F0E4CE] outline-none focus:border-[#E09A42]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['male', 'female'] as const).map((g) => (
                  <button
                    key={g}
                    onClick={() => setAppearance({ ...appearance, gender: g })}
                    className={`py-2 rounded border capitalize cursor-pointer ${
                      appearance.gender === g ? 'bg-[#5A3E1D] border-[#E09A42] text-[#FFF6E6]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>

              <div>
                <div className="flex justify-between text-[#C9A45C] mb-1">
                  <span>Build</span>
                  <span className="tabular-nums">{Math.round(appearance.build * 100)}%</span>
                </div>
                <input
                  type="range" min="0.88" max="1.15" step="0.01"
                  value={appearance.build}
                  onChange={(e) => setAppearance({ ...appearance, build: Number(e.target.value) })}
                  className="solmar-range w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#C9A45C] mb-1">
                  <span>Skin Tone</span>
                  <span className="tabular-nums">{appearance.skinTone + 1} / 5</span>
                </div>
                <input
                  type="range" min="0" max="4" step="1"
                  value={appearance.skinTone}
                  onChange={(e) => setAppearance({ ...appearance, skinTone: Number(e.target.value) })}
                  className="solmar-range w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#C9A45C] mb-1">
                  <span>Starting Age</span>
                  <span className="tabular-nums">{appearance.age} yrs</span>
                </div>
                <input
                  type="range" min="18" max="38" step="1"
                  value={appearance.age}
                  onChange={(e) => setAppearance({ ...appearance, age: Number(e.target.value) })}
                  className="solmar-range w-full"
                />
              </div>
            </div>
          )}

          {step === 'banner' && (
            <div className="space-y-3">
              <div className="flex items-center gap-4 bronze-inset p-3 rounded">
                <BannerCrest banner={banner} width={60} height={76} />
                <div className="flex-1">
                  <div className="font-serif-display text-sm text-[#F0E4CE]">Clan Heraldry</div>
                  <div className="text-[11px] text-[#B8AA92] italic mt-0.5">"{banner.motto}"</div>
                </div>
              </div>

              <div>
                <div className="text-[#C9A45C] mb-1">Banner Pattern</div>
                <div className="grid grid-cols-3 gap-1">
                  {PATTERNS.map((p) => (
                    <button
                      key={p}
                      onClick={() => setBanner({ ...banner, pattern: p })}
                      className={`py-1 rounded border capitalize cursor-pointer text-[11px] ${
                        banner.pattern === p ? 'bg-[#5A3E1D] border-[#E09A42]' : 'bg-[#1A140F] border-[#5B4728]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[#C9A45C] mb-1">Field Color</div>
                <div className="flex flex-wrap gap-1.5">
                  {BANNER_COLORS.map((col) => (
                    <button
                      key={col}
                      onClick={() => {
                        setBanner({ ...banner, primaryColor: col });
                        onChangePreview(culture, col, false);
                      }}
                      className={`w-7 h-7 rounded border-2 cursor-pointer ${
                        banner.primaryColor === col ? 'border-[#F6DC92]' : 'border-[#5B4728]'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[#C9A45C] mb-1">Emblem Sigil</div>
                <div className="grid grid-cols-3 gap-1">
                  {EMBLEMS.map((em) => (
                    <button
                      key={em}
                      onClick={() => setBanner({ ...banner, emblem: em })}
                      className={`py-1 rounded border capitalize cursor-pointer text-[11px] ${
                        banner.emblem === em ? 'bg-[#5A3E1D] border-[#E09A42]' : 'bg-[#1A140F] border-[#5B4728]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[#C9A45C] mb-1">House Motto</label>
                <input
                  value={banner.motto}
                  onChange={(e) => setBanner({ ...banner, motto: e.target.value })}
                  maxLength={32}
                  className="bronze-inset w-full px-3 py-1.5 rounded text-xs text-[#F0E4CE] outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="p-3 border-t border-[#7A6035]/60 flex items-center justify-between gap-2">
          <button
            onClick={() => {
              const idx = STEPS.indexOf(step);
              if (idx < STEPS.length - 1) setStep(STEPS[idx + 1]);
            }}
            className="btn-solmar-primary w-full py-2.5 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {step === 'banner' ? 'Review Hero & Mount' : 'Next Step'} <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Subtle hint beside rotating 3D hero */}
      <div className="hidden md:flex items-end pointer-events-none text-xs text-[#B8AA92] pb-2 pr-2">
        Drag viewport to rotate character preview
      </div>
    </div>
  );
};
