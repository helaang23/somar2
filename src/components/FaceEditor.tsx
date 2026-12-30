import { Dices, Eye, RotateCcw, Scissors, Smile, Sparkles, User, Volume2 } from 'lucide-react';
import React, { useState } from 'react';
import { voice } from '../audio/voiceEngine';
import type { CultureId, FaceDNA } from '../data/types';
import { t } from '../i18n/translations';
import { BEARD_STYLES, BROW_STYLES, FACE_SLIDERS, HAIR_PALETTE, HAIR_STYLES, IRIS_PALETTE, MARKINGS, SKIN_PALETTE, VOICES, faceFromSeed, heightCm, luminance, presetFace, rebase } from '../three/faceDna';
import type { StudioShot } from '../game/SolmarEngine';
import { Btn, Range } from './kit';

export const FACE_TABS = ['body', 'shape', 'eyes', 'brows', 'nose', 'mouth', 'hair'] as const;
export type FaceTab = (typeof FACE_TABS)[number];
export const SHOT_OF: Record<FaceTab, StudioShot> = { body: 'full', shape: 'face', eyes: 'face', brows: 'face', nose: 'side', mouth: 'face', hair: 'portrait' };
const glyph = (d: React.ReactNode): React.ReactNode => <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
export const TAB_ICON: Record<FaceTab, React.ReactNode> = {
  body: <User size={18} />, shape: glyph(<path d="M5 10 Q5 3 12 3 Q19 3 19 10 Q19 17 12 21 Q5 17 5 10Z" />), eyes: <Eye size={18} />, brows: glyph(<path d="M3 10 Q7 5 11 9 M13 9 Q17 5 21 10 M5 15 Q7 13 9 15 M15 15 Q17 13 19 15" />), nose: glyph(<path d="M13 3 Q12 10 8 16 Q8 19 12 18.5 M12 18.5 Q16 20 16 17" />), mouth: <Smile size={18} />, hair: <Scissors size={18} />,
};
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

const Swatches: React.FC<{ label: string; colors: readonly number[]; cur: number; set: (i: number) => void; sorted?: boolean }> = ({ label, colors, cur, set, sorted }) => (
  <div className="mb-2.5"><div className="mb-1 text-[11px] text-soft">{label}</div><div className="flex flex-wrap gap-1.5">{colors.map((c, i) => [c, i] as const).sort((a, b) => (sorted ? luminance(b[0]) - luminance(a[0]) : 0)).map(([c, i]) => <button key={i} aria-label={`${label} ${i + 1}`} aria-pressed={i === cur} onClick={() => set(i)} className="h-6 w-6 rounded-full" style={{ background: hex(c), border: i === cur ? '2px solid #FFE39A' : '1px solid #000', boxShadow: i === cur ? '0 0 6px #EBC266' : undefined }} />)}</div></div>
);
const Choices: React.FC<{ label: string; ids: readonly string[]; prefix: string; cur: number; set: (i: number) => void }> = ({ label, ids, prefix, cur, set }) => (
  <div className="mb-2.5"><div className="mb-1 text-[11px] text-soft">{label}</div><div className="grid grid-cols-3 gap-1">{ids.map((x, i) => <button key={x} data-choice={`${prefix}.${x}`} aria-pressed={i === cur} onClick={() => set(i)} className={`plate plate-hover min-h-7 rounded px-1 text-[11px] leading-tight ${i === cur ? 'plate-on font-semibold' : ''}`}>{t(`${prefix}.${x}`)}</button>)}</div></div>
);

/** Sliders and pickers of one tab. Every change goes straight to the figure on the stage. */
export const FaceEditor: React.FC<{ tab: FaceTab; dna: FaceDNA; set: (d: FaceDNA) => void; name?: string; genderLocked?: boolean; culture: CultureId }> = ({ tab, dna, set, name = '', genderLocked, culture }) => {
  const [talking, setTalking] = useState(false);
  const put = (p: Partial<FaceDNA>): void => set({ ...dna, ...p });
  const slider = (k: keyof FaceDNA): React.ReactNode => {
    const age = k === 'age';
    const v = dna[k] as number;
    return (
      <div key={k} className="mb-2" data-slider={k}>
        <div className="mb-0.5 flex justify-between text-[11px]"><span className="text-soft">{t(`face.${k}`)}</span><span className="tabular-nums text-gold">{age ? t('ui.years', { n: v }) : k === 'height' ? t('ui.cm', { n: Math.round(heightCm(dna)) }) : Math.round(v * 100)}</span></div>
        <Range label={t(`face.${k}`)} v={v} min={age ? 18 : 0} max={age ? 75 : 1} step={age ? 1 : 0.01} on={(n) => put({ [k]: n } as Partial<FaceDNA>)} />
      </div>
    );
  };
  const say = (): void => {
    setTalking(true);
    voice.speak({ text: t('voice.test', { name: name || t('ui.traveller') }), archetype: dna.voiceArchetype, seed: 7, slider: dna.voicePitch, onEnd: () => setTalking(false) });
  };
  return (
    <div>
      {tab === 'body' && <>{!genderLocked && <div className="mb-3 grid grid-cols-2 gap-1.5">{(['male', 'female'] as const).map((x) => <button key={x} data-gender={x} aria-pressed={dna.gender === x} onClick={() => x !== dna.gender && set(rebase(dna, presetFace(culture, dna.gender), presetFace(culture, x)))} className={`plate plate-hover min-h-9 rounded text-xs ${dna.gender === x ? 'plate-on font-semibold' : ''}`}>{t(`gender.${x}`)}</button>)}</div>}{FACE_SLIDERS.body.map(slider)}<Swatches sorted label={t('face.skinTone')} colors={SKIN_PALETTE} cur={dna.skinTone} set={(skinTone) => put({ skinTone })} /></>}
      {tab === 'shape' && FACE_SLIDERS.shape.map(slider)}
      {tab === 'eyes' && <><Swatches label={t('face.irisColor')} colors={IRIS_PALETTE} cur={dna.irisColor} set={(irisColor) => put({ irisColor })} />{FACE_SLIDERS.eyes.map(slider)}</>}
      {tab === 'brows' && <><Choices label={t('face.browStyle')} ids={BROW_STYLES} prefix="brow" cur={dna.browStyle} set={(browStyle) => put({ browStyle })} /><Swatches label={t('face.browColor')} colors={HAIR_PALETTE} cur={dna.browColor} set={(browColor) => put({ browColor })} />{FACE_SLIDERS.brows.map(slider)}</>}
      {tab === 'nose' && FACE_SLIDERS.nose.map(slider)}
      {tab === 'mouth' && FACE_SLIDERS.mouth.map(slider)}
      {tab === 'hair' && (
        <>
          <Choices label={t('face.hairStyle')} ids={HAIR_STYLES} prefix="hair" cur={dna.hairStyle} set={(hairStyle) => put({ hairStyle })} />
          <Swatches label={t('face.hairColor')} colors={HAIR_PALETTE} cur={dna.hairColor} set={(hairColor) => put({ hairColor })} />
          {dna.gender === 'male' && <><Choices label={t('face.beardStyle')} ids={BEARD_STYLES} prefix="beard" cur={dna.beardStyle} set={(beardStyle) => put({ beardStyle })} /><Swatches label={t('face.beardColor')} colors={HAIR_PALETTE} cur={dna.beardColor} set={(beardColor) => put({ beardColor })} /></>}
          <Choices label={t('face.marking')} ids={MARKINGS} prefix="mark" cur={dna.marking} set={(marking) => put({ marking })} />
          {slider('markingOpacity')}
          <Choices label={t('face.voiceArchetype')} ids={VOICES} prefix="voice" cur={VOICES.indexOf(dna.voiceArchetype)} set={(i) => put({ voiceArchetype: VOICES[i] })} />
          {slider('voicePitch')}
          <Btn className="w-full" onClick={say} data-voice-test><Volume2 size={15} className={talking ? 'text-lit' : ''} />{t('face.voiceTest')}</Btn>
        </>
      )}
    </div>
  );
};
export const FaceTools: React.FC<{ dna: FaceDNA; culture: CultureId; set: (d: FaceDNA, rolled: boolean) => void }> = ({ dna, culture, set }) => (
  <div className="flex gap-1.5">
    <Btn small data-random onClick={() => set(faceFromSeed(Math.floor(Math.random() * 1e9), culture, dna.gender, dna.age), true)}><Dices size={14} />{t('face.random')}</Btn>
    <Btn small data-reset aria-label={t('face.reset')} title={t('face.reset')} onClick={() => set(presetFace(culture, dna.gender), false)}><RotateCcw size={13} /><span className="short:hidden">{t('face.reset')}</span></Btn>
  </div>
);
export const ShotBar: React.FC<{ shot: StudioShot; set: (s: StudioShot) => void; light?: 'studio' | 'torch'; setLight?: (l: 'studio' | 'torch') => void }> = ({ shot, set, light, setLight }) => (
  <div className="bronze-inset pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded p-1">
    {(['face', 'portrait', 'side', 'full'] as StudioShot[]).map((x) => <button key={x} data-shot={x} aria-pressed={shot === x} onClick={() => set(x)} className={`touch min-h-8 rounded px-2.5 text-[11px] ${shot === x ? 'plate plate-on text-gold' : 'text-soft hover:text-main'}`}>{t(`shot.${x}`)}</button>)}
    {setLight && <button onClick={() => setLight(light === 'torch' ? 'studio' : 'torch')} className="flex min-h-7 items-center gap-1 rounded px-2 text-[11px] text-gold"><Sparkles size={12} />{t(light === 'torch' ? 'shot.torch' : 'shot.studio')}</button>}
  </div>
);
