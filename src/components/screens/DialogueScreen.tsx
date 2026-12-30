import { CircleHelp, FastForward, Heart, RotateCcw, SkipForward, User, Volume2, VolumeX } from 'lucide-react';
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
import { BannerCrest, NpcPortrait, RelationBar, Tip, Traits, realmBanner } from '../kit';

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
  const tone = { good: 'text-pos', bad: 'text-foe', gold: 'text-gold' };
  const icon = 'talk-tool touch flex h-8 w-8 items-center justify-center text-soft';
  const p = d.persuasion;
  const name = msg(fullName(s, h));
  const post = `${t(`person.${h.role}`)}${h.kingdom ? ` · ${h.kingdom === 'player_kingdom' ? s.kingdoms.find((k) => k.id === h.kingdom)?.name ?? '' : t(`kingdom.${h.kingdom}`)}` : ''}`;
  const row = 'talk-row flex shrink-0 min-h-10 w-full items-center gap-3 px-3.5 py-1 text-left text-[16px] leading-tight disabled:opacity-45 short:min-h-9 short:px-2.5 short:text-[14px]';
  return (
    <main className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-end" data-screen="dialogue">
      <div className="talk-floor absolute inset-x-0 bottom-0 h-[42%]" />
      {/* Everything said and answered keeps to the lowest third, clear of the speaker's face */}
      <section className="relative mx-auto grid h-[33.3vh] w-full max-w-[1320px] grid-cols-[1.08fr_1fr] gap-4 px-4 pb-3 short:h-[36vh] short:gap-2 short:px-2 short:pb-1.5" data-talk>
        <div className="flex min-h-0 flex-col">
          <div className="relative z-10 flex h-9 shrink-0 items-end justify-between gap-2 pl-2 short:h-8">
            <Tip live body={<div className="w-64"><div className="flex items-center gap-2.5"><NpcPortrait h={h} w={48} /><div className="min-w-0 flex-1"><b className="font-serif-display block text-sm text-gold">{name}</b><span className="block text-[11px] text-muted">{post}</span></div></div><RelationBar v={h.relation} className="mt-2" /><div className="mt-2"><Traits traits={h.traits} /></div>{steps && <div className="mt-2 text-[11px]" data-court-steps><b className="flex items-center gap-1 text-foe"><Heart size={12} />{t('court.title')}</b>{steps.map((x) => <div key={x.key} className={x.done ? 'num-up' : 'text-soft'}>{x.done ? '✔' : '○'} {t(`court.${x.key}`, { n: x.goal })}</div>)}</div>}</div>}>
              <button className="talk-name pointer-events-auto flex h-9 max-w-[34vw] items-center gap-2 pl-2 pr-4 short:h-8" data-speaker aria-label={name}>
                {banner ? <BannerCrest banner={banner} width={19} height={25} className="shrink-0" /> : <User size={15} className="shrink-0 text-gold" />}
                <b className="font-serif-display trunc text-[15px] tracking-[0.04em] text-gold short:text-[13px]">{name}</b>
                {steps && <Heart size={12} className="shrink-0 text-foe" data-court />}
              </button>
            </Tip>
            <div className="pointer-events-auto flex shrink-0 gap-1.5 pb-1">
              <button className={icon} data-voice onClick={() => g.setSettings({ npcVoice: !settings.npcVoice })} aria-pressed={settings.npcVoice} aria-label={t('set.npcVoice')} title={t('set.npcVoice')}>{settings.npcVoice ? <Volume2 size={14} /> : <VolumeX size={14} />}</button>
              <button className={`${icon} ${settings.autoAdvance ? '!text-gold' : ''}`} data-auto onClick={() => g.setSettings({ autoAdvance: !settings.autoAdvance })} aria-pressed={settings.autoAdvance} aria-label={t('set.autoAdvance')} title={t('set.autoAdvance')}><FastForward size={14} /></button>
              <button className={icon} data-replay onClick={say} aria-label={t('dlgui.replay')} title={t('dlgui.replay')}><RotateCcw size={13} /></button>
              <button className={`${icon} disabled:opacity-40`} data-skip disabled={!speaking && open} onClick={next} aria-label={t('dlgui.skip')} title={t('dlgui.skip')}><SkipForward size={13} /></button>
              <button className={icon} data-help="dialogue" onClick={() => g.help('dialogue')} aria-label={t('ui.help')} title={t('ui.help')}><CircleHelp size={14} /></button>
            </div>
          </div>
          <div className="talk-box solmar-scroll pointer-events-auto min-h-0 flex-1 overflow-y-auto px-5 py-3 short:px-3 short:py-2" onClick={() => { if (!open) next(); }}>
            <p className="font-book text-[19px] leading-relaxed text-main short:text-[15px] short:leading-snug" aria-live="polite" data-line><span>{line.slice(0, read)}</span><span className="opacity-45">{line.slice(read)}</span></p>
          </div>
        </div>
        <div className="flex min-h-0 flex-col">
          {p && <div className="flex h-9 shrink-0 items-center justify-center gap-3 short:h-8">
            <div className="talk-tool flex items-center gap-2.5 !rounded-full px-3 py-1 text-[11px]" data-persuasion role="meter" aria-label={t('dlgui.persuade')} aria-valuenow={p.pips} aria-valuemax={PIPS}><span className="text-gold">{t('dlgui.persuade')}</span><span className="flex gap-1.5">{Array.from({ length: PIPS }, (_, i) => <i key={i} className={`h-3.5 w-3.5 rounded-full border border-gold ${i < p.pips ? 'bg-gold shadow-[0_0_7px_rgba(216,164,73,.7)]' : 'bg-ink'}`} />)}</span><span className="text-soft">{t('dlgui.tries', { n: p.tries })}</span></div>
          </div>}
          <div ref={box} className="solmar-scroll pointer-events-auto flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto" data-answers>
            {!open ? <button className={`${row} text-gold`} data-continue onClick={next}><span className="flex-1">{t('ui.continue')}</span><SkipForward size={14} /></button> : <>
              {p?.options.map((o, i) => <button key={i} data-choice={`p${i}`} onClick={() => onChoose(`p${i}`)} className={row}><span className="flex-1">{t(o.key)}<i className="ml-2 text-[12px] text-muted">{t(o.trait === 'charm' ? 'skill.charm' : `trait.${o.trait}`)}</i></span><span className={`shrink-0 font-sans text-[12px] tabular-nums opacity-90 ${o.chance > 0.5 ? 'num-up' : o.chance < 0.3 ? 'num-down' : 'text-gold'}`}>{num(o.chance * 100)}%</span></button>)}
              {d.choices.map((c) => <button key={c.id} data-choice={c.id} disabled={c.disabled} onClick={() => onChoose(c.id)} className={`${row} ${c.tone ? tone[c.tone] : ''}`}><span className="flex-1">{msg(c.label)}</span>{c.hint && <span className="shrink-0 font-sans text-[11px] text-gold">{msg(c.hint)}</span>}</button>)}
            </>}
          </div>
        </div>
      </section>
    </main>
  );
};
