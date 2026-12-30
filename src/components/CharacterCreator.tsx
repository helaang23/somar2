import { ArrowLeft, ArrowRight, Check, Landmark, ScrollText } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { voice } from '../audio/voiceEngine';
import { RULE_PRESETS } from '../core/rules';
import { loadCreatorDraft, saveCreatorDraft } from '../core/saveManager';
import { createInitialHero } from '../core/setup';
import { CULTURES } from '../data/cultures';
import { ITEMS } from '../data/items';
import { CULTURE_PROFILES } from '../data/cultureProfiles';
import { generatePersonName } from '../data/nameGenerator';
import { ATTRIBUTES, BACKGROUND_STAGES, SKILLS } from '../data/skills';
import type { BannerConfig, CampaignRules, CharacterAppearance, CultureId, FaceDNA, HeroCharacter, SkillId } from '../data/types';
import { heroLook } from '../game/characterEquipmentSync';
import type { SolmarEngine, StudioShot } from '../game/SolmarEngine';
import { signed, t } from '../i18n/translations';
import { appearanceOf, faceFromSeed, hashSeed, presetFace, rebase } from '../three/faceDna';
import { FACE_TABS, FaceEditor, FaceTools, SHOT_OF, ShotBar, TAB_ICON, type FaceTab } from './FaceEditor';
import { ItemTile } from './ItemIcon';
import { BannerCrest, Btn, Gold, Head, HelpButton, Modal, StageArea, Tip } from './kit';
import { LanguageSwitch } from './screens/MainMenu';
import { RulesPanel } from './screens/SettingsModal';

export interface CreatedHero { hero: HeroCharacter; clanName: string; rules: CampaignRules; volunteers: boolean; tutorial: boolean }
const CULTURE_IDS = Object.keys(CULTURES) as CultureId[];
const PATTERNS: BannerConfig['pattern'][] = ['plain', 'halved', 'quartered', 'chevron', 'cross', 'sunburst'];
const EMBLEMS: BannerConfig['emblem'][] = ['sun', 'crown', 'crescent', 'eagle', 'stag', 'wolf', 'raven', 'axe', 'shield', 'tower'];
const DYES = ['#7A2D3A', '#2F4A7A', '#C08A2E', '#2F6A44', '#5A3B6E', '#2E7078', '#3C4652', '#8E3B22', '#D9CDB0', '#1F1B18'];

export const CharacterCreator: React.FC<{ engine: SolmarEngine | null; onDone: (c: CreatedHero) => void; onBack: () => void }> = ({ engine, onDone, onBack }) => {
  const [dna, setDna] = useState<FaceDNA>(() => loadCreatorDraft()?.dna ?? presetFace('aurelia', 'male'));
  const [culture, setCulture] = useState<CultureId>('aurelia');
  // The face the game last proposed: choosing another homeland changes only what the player has left alone
  const base = useRef<{ face: FaceDNA | null; rolled: boolean }>({ face: null, rolled: false });
  const settle = (c: CultureId): void => {
    const next = base.current.rolled ? faceFromSeed(Math.floor(Math.random() * 1e9), c, dna.gender, dna.age) : presetFace(c, dna.gender);
    setDna(rebase(dna, base.current.rolled && base.current.face?.gender === dna.gender ? base.current.face : presetFace(culture, dna.gender), next));
    base.current.face = next;
    setCulture(c);
  };
  const [tab, setTab] = useState<FaceTab | 'origin'>('body');
  const [stage, setStage] = useState(-1);
  const [bg, setBg] = useState<string[]>(() => BACKGROUND_STAGES.map((x) => x.choices[2].id));
  const [name, setName] = useState('');
  const [clan, setClan] = useState('');
  const [banner, setBanner] = useState<BannerConfig>({ pattern: 'halved', primaryColor: '#7A2D3A', secondaryColor: '#D9CDB0', emblem: 'sun', emblemColor: '#EBC266', motto: '' });
  const [shot, setShot] = useState<StudioShot>('full');
  const [light, setLight] = useState<'studio' | 'torch'>('studio');
  const [volunteers, setVolunteers] = useState(false);
  const [step, setStep] = useState<'look' | 'rules' | 'tutorial'>('look');
  const [rules, setRules] = useState<CampaignRules>({ ...RULE_PRESETS.warrior });
  const [custom, setCustom] = useState(false);

  const appearance: CharacterAppearance = useMemo(() => appearanceOf(dna), [dna]);
  const autoName = useMemo(() => generatePersonName(culture, dna.gender, hashSeed(culture + dna.gender)), [culture, dna.gender]);
  const shownName = name.trim() || autoName;
  const hero = useMemo(() => createInitialHero(shownName, culture, bg, appearance, banner), [shownName, culture, bg, appearance, banner]);
  const look = useMemo(() => heroLook(hero, undefined, { onFoot: true, colors: { cloth: banner.primaryColor, trim: banner.secondaryColor } }), [hero, banner]);
  const built = useRef(false);
  useEffect(() => {
    if (!engine) return;
    if (!built.current) { built.current = true; engine.buildStudioScene(look); } else engine.updateStudio(look);
  }, [engine, look]);
  useEffect(() => { const id = window.setTimeout(() => saveCreatorDraft(appearance), 250); return () => window.clearTimeout(id); }, [appearance]);
  useEffect(() => () => voice.stop(), []);
  const aim = (s: StudioShot): void => { setShot(s); engine?.studioCamera(s); };
  const go = (x: FaceTab | 'origin'): void => { setTab(x); aim(x === 'origin' ? 'full' : SHOT_OF[x]); };
  const done = (tutorial: boolean): void => onDone({ hero, clanName: clan.trim() || shownName.split(' ').slice(-1)[0], rules, volunteers, tutorial });
  const kit = Object.values(hero.loadouts.battle).filter(Boolean) as string[];
  const best = SKILLS.map((k) => ({ id: k.id as SkillId, v: hero.skills[k.id].level, f: hero.skills[k.id].focus })).filter((x) => x.f > 0 || x.v > 10).sort((a, b) => b.v - a.v).slice(0, 7);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col" data-screen="creation">
      <header className="pointer-events-auto flex h-12 shrink-0 items-center gap-2 border-b border-line bg-gradient-to-b from-[#33261A] to-[#1D150E] px-3 short:h-10 short:px-2">
        <button className="btn-solmar flex h-8 w-8 shrink-0 items-center justify-center rounded" onClick={onBack} aria-label={t('ui.back')}><ArrowLeft size={16} /></button>
        <h1 className="font-serif-display trunc flex-1 text-base font-bold text-main short:text-sm">{t('create.title')}</h1>
        <LanguageSwitch className="short:scale-90" />
        <HelpButton topic="creation" />
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="pointer-events-auto flex w-[352px] shrink-0 border-r border-line/70 bg-ink/95 short:w-[290px]">
          <nav className="solmar-scroll flex w-12 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-line/70 py-1 short:w-10">
            {FACE_TABS.map((x) => <button key={x} data-face-tab={x} title={t(`facetab.${x}`)} aria-label={t(`facetab.${x}`)} aria-pressed={tab === x} onClick={() => go(x)} className={`flex h-11 shrink-0 items-center justify-center short:h-9 ${tab === x ? 'bg-on/60 text-lit' : 'text-muted hover:text-white'}`}>{TAB_ICON[x]}</button>)}
            <button data-face-tab="origin" title={t('facetab.origin')} aria-label={t('facetab.origin')} aria-pressed={tab === 'origin'} onClick={() => go('origin')} className={`flex h-11 shrink-0 items-center justify-center short:h-9 ${tab === 'origin' ? 'bg-on/60 text-lit' : 'text-muted hover:text-white'}`}><Landmark size={18} /></button>
          </nav>
          <div className="flex min-w-0 flex-1 flex-col p-3 short:p-2">
            <Head right={tab !== 'origin' && <FaceTools dna={dna} culture={culture} set={(d, rolled) => { base.current = { face: d, rolled }; setDna(d); }} />}>{t(`facetab.${tab}`)}</Head>
            <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto pr-1.5">
              {tab !== 'origin' ? <FaceEditor culture={culture} tab={tab} dna={dna} set={setDna} name={shownName} /> : (
                <>
                  <div className="mb-2 flex items-center gap-1" role="group" aria-label={t('create.chapters')}>{[-1, 0, 1, 2, 3, 4, 5].map((i) => <button key={i} data-stage={i} onClick={() => setStage(i)} aria-label={i < 0 ? t('create.culture') : t(`bg.stage${i}`)} className={`h-6 flex-1 rounded text-[11px] ${stage === i ? 'plate plate-on text-gold' : 'plate'}`}>{i < 0 ? '⚑' : i + 1}</button>)}</div>
                  {stage < 0 ? (
                    <>
                      {CULTURE_IDS.map((c) => (
                        <button key={c} data-culture={c} aria-pressed={culture === c} onClick={() => { settle(c); setBanner((b) => ({ ...b, primaryColor: CULTURES[c].palette.clothTint })); }} className={`plate plate-hover mb-1.5 flex w-full gap-2 rounded p-2 text-left ${culture === c ? 'plate-on' : ''}`}>
                          <span className="mt-0.5 h-9 w-2 shrink-0 rounded-sm" style={{ background: CULTURES[c].palette.clothTint }} />
                          <span className="min-w-0"><b className="font-serif-display text-xs text-main">{t(`culture.${c}`)}</b><span className="block text-[11px] leading-snug text-soft">{t(`culture.${c}.d`)}</span>
                            {culture === c && <span className="block text-[11px] text-gold">{t(`climate.${CULTURE_PROFILES[c].climate}`)} · {t('create.stature', { m: CULTURE_PROFILES[c].heightRangeCm.male.mean, w: CULTURE_PROFILES[c].heightRangeCm.female.mean })}</span>}
                            {culture === c && <span className="mt-1 block">{CULTURES[c].feats.map((f) => <span key={f.key} className={`block text-[11px] ${f.positive ? 'num-up' : 'num-down'}`}>{f.positive ? '＋' : '−'} {t(`feat.${f.key}`)}</span>)}</span>}
                          </span>
                        </button>
                      ))}
                    </>
                  ) : (
                    <>
                      <p className="font-serif-display mb-1.5 text-xs text-gold">{t(`bg.stage${stage}`)}</p>
                      {BACKGROUND_STAGES[stage].choices.map((c) => {
                        const on = bg.includes(c.id);
                        return (
                          <button key={c.id} data-bg={c.id} aria-pressed={on} onClick={() => setBg((v) => v.map((x, i) => (i === stage ? c.id : x)))} className={`parch mb-2 block w-full rounded p-2.5 text-left ${on ? 'ring-2 ring-gold' : 'opacity-80 hover:opacity-100'}`}>
                            <span className="flex items-center gap-1.5"><ScrollText size={14} className="shrink-0" /><b className="font-serif-display flex-1 text-[13px]">{t(`bg.${c.id}`)}</b>{on && <Check size={15} />}</span>
                            <span className="mt-0.5 block text-[11px] leading-snug">{t(`bg.${c.id}.d`)}</span>
                            <span className="mt-1 flex flex-wrap gap-1 text-[11px] font-semibold text-gold">
                              {Object.entries(c.attrBonus).map(([k, v]) => <span key={k} className="rounded bg-gold/10 px-1">{t(`attr.${k}`)} {signed(v as number, 0)}</span>)}
                              {Object.entries(c.skillBonus).map(([k, v]) => <span key={k} className="rounded bg-gold/10 px-1">{t(`skill.${k}`)} {signed(Math.round((v as number) * 0.9), 0)}</span>)}
                              {Object.entries(c.traitBonus).map(([k, v]) => <span key={k} className="rounded bg-gold/10 px-1">{t(`trait.${k}`)} {signed(v as number, 0)}</span>)}
                              {!!c.denarBonus && <span className="rounded bg-gold/10 px-1">{signed(Math.round(c.denarBonus * 0.1), 0)} ¤</span>}
                            </span>
                          </button>
                        );
                      })}
                    </>
                  )}
                </>
              )}
            </div>
            {tab === 'origin' && <div className="mt-1.5 flex justify-between"><Btn small disabled={stage < 0} onClick={() => setStage((i) => i - 1)}><ArrowLeft size={12} />{t('ui.prev')}</Btn><Btn small disabled={stage >= 5} onClick={() => setStage((i) => i + 1)}>{t('ui.next')}<ArrowRight size={12} /></Btn></div>}
          </div>
        </div>
        <StageArea engine={engine} className="relative min-w-0 flex-1">
          <div className="absolute inset-x-1 bottom-2 flex justify-center short:bottom-1"><ShotBar shot={shot} set={aim} light={light} setLight={(l) => { setLight(l); engine?.setStudioLight(l); }} /></div>
        </StageArea>
        <aside className="pointer-events-auto flex w-[268px] shrink-0 flex-col border-l border-line/70 bg-ink/95 p-3 short:w-[196px] short:p-2">
          <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto pr-1">
            <label className="mb-2 block text-[11px] text-soft">{t('create.name')}<input data-hero-name className="bronze-inset mt-0.5 h-8 w-full rounded px-2 text-[13px] text-main" maxLength={26} value={name} placeholder={autoName} onChange={(e) => setName(e.target.value)} /></label>
            <label className="mb-2 block text-[11px] text-soft">{t('create.clan')}<input className="bronze-inset mt-0.5 h-8 w-full rounded px-2 text-[13px] text-main" maxLength={22} value={clan} placeholder={shownName.split(' ').slice(-1)[0]} onChange={(e) => setClan(e.target.value)} /></label>
            <div className="mb-2 flex items-center gap-2">
              <BannerCrest banner={banner} width={34} height={44} className="shrink-0" />
              <div className="grid min-w-0 flex-1 gap-1">
                <Btn small onClick={() => setBanner((b) => ({ ...b, pattern: PATTERNS[(PATTERNS.indexOf(b.pattern) + 1) % PATTERNS.length] }))}>{t('create.pattern')}</Btn>
                <Btn small onClick={() => setBanner((b) => ({ ...b, emblem: EMBLEMS[(EMBLEMS.indexOf(b.emblem) + 1) % EMBLEMS.length] }))}>{t('create.emblem')}</Btn>
              </div>
            </div>
            {(['primaryColor', 'secondaryColor'] as const).map((k) => <div key={k} className="mb-1.5 flex flex-wrap gap-1">{DYES.map((c) => <button key={c} aria-label={`${t(`create.${k}`)} ${c}`} onClick={() => setBanner((b) => ({ ...b, [k]: c }))} className="h-[18px] w-[18px] rounded-sm" style={{ background: c, border: banner[k] === c ? '2px solid #FFE39A' : '1px solid #000' }} />)}</div>)}
            <Head className="mt-2">{t('create.gear')}</Head>
            <div className="mb-2 flex flex-wrap gap-1">{[...kit, 'good_grain'].map((id) => <Tip key={id} body={t(`item.${id}`)}><ItemTile item={ITEMS[id]} size={36} tint={banner.primaryColor} /></Tip>)}</div>
            <div className="mb-2 flex items-center justify-between text-xs"><Gold n={hero.gold} /><span className="text-muted">{t('create.renown', { n: 0 })}</span></div>
            <Head>{t('create.attributes')}</Head>
            <div className="mb-2 grid grid-cols-3 gap-1">{ATTRIBUTES.map((a) => <Tip key={a.id} block body={<><b className="text-main">{t(`attr.${a.id}`)}</b><br />{t(`attr.${a.id}.d`)}</>}><div className="bronze-inset rounded px-1 py-0.5 text-center"><div className="trunc text-[11px] text-muted">{t(`attr.${a.id}`)}</div><b className="text-sm text-main">{hero.attributes[a.id]}</b></div></Tip>)}</div>
            <Head>{t('create.skills')}</Head>
            {best.map((k) => <div key={k.id} className="flex items-center justify-between py-0.5 text-[11px]"><span className="trunc">{t(`skill.${k.id}`)}</span><span className="shrink-0 tabular-nums text-gold">{'●'.repeat(k.f)} {k.v}</span></div>)}
            <label className="mt-2 flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-soft"><input type="checkbox" checked={volunteers} onChange={(e) => setVolunteers(e.target.checked)} className="mt-0.5 h-4 w-4 accent-gold" />{t('create.volunteers')}</label>
          </div>
          <Btn primary className="mt-2 w-full" data-begin onClick={() => setStep('rules')}>{t('create.begin')}<ArrowRight size={14} /></Btn>
        </aside>
      </div>
      {step === 'rules' && (
        <div className="pointer-events-auto"><Modal wide title={t('create.rulesTitle')} onClose={() => setStep('look')} foot={<><Btn onClick={() => setCustom((v) => !v)}>{t(custom ? 'create.rulesHide' : 'create.rulesShow')}</Btn><Btn primary data-rules-ok onClick={() => setStep('tutorial')}>{t('ui.next')}<ArrowRight size={14} /></Btn></>}>
          <p className="mb-3 text-[13px] text-soft">{t('create.rulesLead')}</p>
          {!custom && <div className="mb-3 grid gap-3 sm:grid-cols-2">{(['warrior', 'bannerlord'] as const).map((p) => <button key={p} data-preset-card={p} aria-pressed={rules.preset === p} onClick={() => setRules({ ...RULE_PRESETS[p], ironman: rules.ironman })} className={`parch rounded p-4 text-left short:p-2.5 ${rules.preset === p ? 'ring-3 ring-gold' : 'opacity-75'}`}><b className="font-serif-display text-base">{t(`preset.${p}`)}</b><p className="mt-1 text-xs leading-relaxed">{t(`preset.${p}.long`)}</p></button>)}</div>}
          {custom && <RulesPanel rules={rules} set={setRules} />}
        </Modal></div>
      )}
      {step === 'tutorial' && (
        <div className="pointer-events-auto"><Modal title={t('create.tutTitle')} onClose={() => setStep('rules')}>
          <p className="mb-3 text-[13px] leading-relaxed text-soft">{t('create.tutLead')}</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button data-tutorial-yes onClick={() => done(true)} className="btn-solmar-primary rounded p-3 text-left"><b className="text-sm">{t('create.tutYes')}</b><span className="mt-1 block text-[11px] leading-snug">{t('create.tutYes.d')}</span></button>
            <button data-tutorial-no onClick={() => done(false)} className="btn-solmar rounded p-3 text-left"><b className="text-sm">{t('create.tutNo')}</b><span className="mt-1 block text-[11px] leading-snug">{t('create.tutNo.d')}</span></button>
          </div>
        </Modal></div>
      )}
    </div>
  );
};
