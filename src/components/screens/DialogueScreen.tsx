import { FastForward, Heart, RotateCcw, SkipForward, Volume2, VolumeX } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { spoken, voice } from '../../audio/voiceEngine';
import { PIPS } from '../../core/dialogue';
import { canCourt, courtSteps } from '../../core/dynasty';
import { heroById, townById } from '../../core/gameState';
import { CULTURES } from '../../data/cultures';
import { TROOPS } from '../../data/troops';
import type { DialogueState } from '../../data/types';
import { fullName } from '../../data/nameGenerator';
import { msg, num, t, useLanguage } from '../../i18n/translations';
import { npcLook } from '../../game/characterEquipmentSync';
import { faceFromSeed } from '../../three/faceDna';
import { useGame } from '../game';
import { Btn, HelpButton, NpcPortrait, RelationBar, Traits, realmBanner } from '../kit';

/** Face to face: the 3D speaker fills the stage, the conversation sits below. */
export const DialogueScreen: React.FC<{ d: DialogueState; onChoose: (id: string) => void }> = ({ d, onChoose }) => {
  const g = useGame();
  const { s, engine, settings } = g;
  const [lang] = useLanguage();
  const h = heroById(s, d.heroId)!;
  const banner = realmBanner(s, h.kingdom);
  const face = useMemo(() => faceFromSeed(h.seed, h.culture, h.gender, h.age), [h.id]);
  const party = s.mapParties.find((p) => p.id === d.partyId);
  const place = townById(s, d.settlementId);
  const line = msg(d.speech);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const speaking = useSyncExternalStore(voice.subscribe, () => voice.speaking, () => false);
  const progress = useSyncExternalStore(voice.subscribe, () => voice.progress, () => 0);

  useEffect(() => {
    engine?.buildDialogueScene({
      look: npcLook(h, banner ? { cloth: banner.primaryColor, trim: banner.secondaryColor } : undefined), guards: ['lord', 'ruler'].includes(h.role) ? { culture: h.culture, clothColor: banner?.primaryColor, helmetStyle: TROOPS[`${h.culture}_t3_shield`]?.helmetStyle, weaponKind: 'spear', hasShield: true, armorTier: 3 } : null, cloth: banner?.primaryColor ?? CULTURES[h.culture].palette.clothTint,
      venue: party ? 'field' : 'hall', biome: party ? s.settlements.reduce((a, b) => (Math.hypot(a.x - party.x, a.z - party.z) < Math.hypot(b.x - party.x, b.z - party.z) ? a : b)).biome : place?.biome, mounted: !!party && h.role !== 'bandit', mood: s.clock.hour > 19 || s.clock.hour < 5 ? 'night' : 'golden',
    });
  }, [engine, d.heroId]);
  useEffect(() => { engine?.setSpeakerMood(d.expression); }, [engine, d.expression, d.speech]);

  const say = (): void => voice.speak({ text: line, archetype: h.role === 'bandit' ? 'gruff_bandit' : face.voiceArchetype, seed: h.seed, slider: face.voicePitch, mood: d.expression, onEnd: () => { if (g.settings.autoAdvance) setOpen(true); } });
  useEffect(() => {
    setOpen(!settings.npcVoice);
    say();
    // A silent line has nothing to wait for
    if (voice.mode === 'silent') setOpen(true);
    return () => voice.stop();
  }, [line, lang, settings.npcVoice]);
  useEffect(() => { box.current?.scrollTo({ top: 0 }); }, [d.choices, d.persuasion]);
  const next = (): void => { voice.stop(); setOpen(true); };
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.code === 'Space' || e.code === 'Enter') { if (!open) { e.preventDefault(); next(); } return; }
      const n = /^Digit([1-9])$/.exec(e.code);
      if (!n || !open) return;
      const all = [...(d.persuasion ? d.persuasion.options.map((_, i) => ({ id: `p${i}`, disabled: false })) : []), ...d.choices];
      const c = all[Number(n[1]) - 1];
      if (c && !c.disabled) onChoose(c.id);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const steps = canCourt(s, h) || h.romance > 0 ? courtSteps(s, h) : null;
  const read = speaking ? Math.min(line.length, Math.round((progress / Math.max(1, spoken(line).length)) * line.length)) : line.length;
  const tone = { good: 'border-l-[#89C268]', bad: 'border-l-[#C8655B]', gold: 'border-l-[#E0B866]' };
  const icon = 'btn-solmar flex h-8 w-8 items-center justify-center rounded';
  return (
    <main className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between" data-screen="dialogue">
      <header className="flex items-start gap-3 p-3 short:p-1.5">
        <div className="hall pointer-events-auto flex max-w-[430px] items-center gap-3 rounded border border-[#7A6035] p-2 short:max-w-[330px] short:p-1.5">
          <NpcPortrait h={h} w={52} />
          <div className="min-w-0 flex-1"><b className="font-serif-display clamp2 block text-sm leading-tight text-[#F2D9A2] short:text-xs" title={msg(fullName(s, h))}>{msg(fullName(s, h))}</b><span className="trunc block text-[11px] text-[#B8AA92]">{t(`person.${h.role}`)}{h.kingdom ? ` · ${h.kingdom === 'player_kingdom' ? s.kingdoms.find((k) => k.id === h.kingdom)?.name ?? '' : t(`kingdom.${h.kingdom}`)}` : ''}</span><RelationBar v={h.relation} className="mt-0.5" /></div>
          <Traits traits={h.traits} />
        </div>
        {steps && (
          <div className="hall pointer-events-auto rounded border border-[#7A6035] p-2 text-[11px] short:hidden" data-court>
            <b className="flex items-center gap-1 text-[#E98F84]"><Heart size={12} />{t('court.title')}</b>
            {steps.map((x) => <div key={x.key} className={x.done ? 'num-up' : 'text-[#CDBFA5]'}>{x.done ? '✔' : '○'} {t(`court.${x.key}`, { n: x.goal })}</div>)}
          </div>
        )}
        <span className="flex-1" />
        <div className="pointer-events-auto flex gap-1.5">
          <button className={icon} data-voice onClick={() => g.setSettings({ npcVoice: !settings.npcVoice })} aria-pressed={settings.npcVoice} aria-label={t('set.npcVoice')} title={t('set.npcVoice')}>{settings.npcVoice ? <Volume2 size={15} /> : <VolumeX size={15} />}</button>
          <button className={`${icon} ${settings.autoAdvance ? 'text-[#FFE39A]' : ''}`} data-auto onClick={() => g.setSettings({ autoAdvance: !settings.autoAdvance })} aria-pressed={settings.autoAdvance} aria-label={t('set.autoAdvance')} title={t('set.autoAdvance')}><FastForward size={15} /></button>
          <HelpButton topic="dialogue" />
        </div>
      </header>
      <section className="hall pointer-events-auto mx-auto mb-3 w-[min(860px,96vw)] rounded border border-[#8A6B39] p-3 short:mb-1 short:p-2">
        <div className="flex items-start gap-2">
          <p className="min-h-11 flex-1 text-[15px] leading-relaxed text-[#F0E4CE] short:min-h-8 short:text-xs" aria-live="polite" data-line><span>{line.slice(0, read)}</span><span className="opacity-45">{line.slice(read)}</span></p>
          <button className={icon} data-replay onClick={say} aria-label={t('dlgui.replay')} title={t('dlgui.replay')}><RotateCcw size={14} /></button>
          <button className={icon} data-skip disabled={!speaking && open} onClick={next} aria-label={t('dlgui.skip')} title={t('dlgui.skip')}><SkipForward size={14} /></button>
        </div>
        {d.persuasion && (
          <div className="mt-2 flex items-center gap-3 text-[11px]" data-persuasion><span className="flex gap-1">{Array.from({ length: PIPS }, (_, i) => <i key={i} className="h-3.5 w-3.5 rotate-45 border border-[#C9A45C]" style={{ background: i < d.persuasion!.pips ? '#E0B866' : '#1A130D' }} />)}</span><span className="text-[#CDBFA5]">{t('dlgui.tries', { n: d.persuasion.tries })}</span></div>
        )}
        {!open ? <Btn primary className="mt-2" data-continue onClick={next}>{t('ui.continue')}</Btn> : (
          <div ref={box} className="solmar-scroll mt-2 grid max-h-[31vh] gap-1 overflow-y-auto sm:grid-cols-2 short:max-h-[36vh]">
            {d.persuasion?.options.map((o, i) => <button key={i} data-choice={`p${i}`} onClick={() => onChoose(`p${i}`)} className="plate plate-hover flex min-h-9 items-center gap-2 rounded border-l-4 border-l-[#E0B866] px-2.5 py-1 text-left text-[13px] short:text-xs"><span className="flex-1">{t(o.key)}<i className="ml-1.5 text-[11px] not-italic text-[#B8AA92]">{t(o.trait === 'charm' ? 'skill.charm' : `trait.${o.trait}`)}</i></span><b className={`tabular-nums ${o.chance > 0.5 ? 'num-up' : o.chance < 0.3 ? 'num-down' : 'text-[#E8C88A]'}`}>{num(o.chance * 100)}%</b></button>)}
            {d.choices.map((c) => <button key={c.id} data-choice={c.id} disabled={c.disabled} onClick={() => onChoose(c.id)} className={`plate plate-hover flex min-h-9 items-center gap-2 rounded border-l-4 px-2.5 py-1 text-left text-[13px] disabled:opacity-45 short:text-xs ${c.tone ? tone[c.tone] : 'border-l-[#5B4728]'}`}><span className="flex-1">{msg(c.label)}</span>{c.hint && <span className="shrink-0 text-[11px] text-[#E8C88A]">{msg(c.hint)}</span>}</button>)}
          </div>
        )}
      </section>
    </main>
  );
};
