import { BookOpen, Flame, Languages, Play, Save, Settings, Sparkles, Swords, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AUTO_SLOT, deleteSaveSlot, latestSlot, listSaveSlots } from '../../core/saveManager';
import { CULTURES } from '../../data/cultures';
import type { BattleType, CultureId } from '../../data/types';
import { num, t, useLanguage } from '../../i18n/translations';
import { clanTierOf } from '../../core/gameState';
import { heroLook } from '../../game/characterEquipmentSync';
import { createInitialHero } from '../../core/setup';
import { Btn, Modal, Portrait } from '../kit';
import { SunsplitEmblem } from '../ui/OrnatePrimitives';

export interface QuickPick { mode: BattleType; mine: CultureId; foe: CultureId; size: number; tier: number; round: number }
export const LanguageSwitch: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [lang, set] = useLanguage();
  return (
    <div className={`bronze-inset inline-flex items-center rounded p-0.5 ${className}`} role="group" aria-label={t('set.language')} data-lang>
      <Languages size={14} className="mx-1.5 text-[#C9A45C]" />
      {(['id', 'en'] as const).map((l) => <button key={l} data-set-lang={l} aria-pressed={lang === l} onClick={() => set(l)} className={`min-h-7 rounded px-2.5 text-[11px] font-semibold ${lang === l ? 'btn-solmar-primary' : 'text-[#B8AA92] hover:text-[#F0E4CE]'}`}>{l === 'id' ? 'Indonesia' : 'English'}</button>)}
    </div>
  );
};

export const SaveList: React.FC<{ onLoad: (slot: number) => void; onSave?: (slot: number) => void; ironman?: boolean }> = ({ onLoad, onSave, ironman }) => {
  const [tick, setTick] = useState(0);
  const [sure, setSure] = useState<number | null>(null);
  const slots = useMemo(() => listSaveSlots(), [tick]);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {slots.map((x) => (
        <div key={x.slot} className="plate flex items-center gap-2.5 rounded p-2">
          {x.empty || !x.appearance || !x.culture ? <div className="bronze-inset h-14 w-12 shrink-0 rounded" /> : <SlotFace name={x.heroName!} culture={x.culture} appearance={x.appearance} />}
          <div className="min-w-0 flex-1">
            <div className="font-serif-display trunc text-[13px] font-semibold text-[#F2D9A2]">{x.empty ? t('save.empty') : x.heroName}</div>
            <div className="trunc text-[11px] text-[#B8AA92]">{x.slot === AUTO_SLOT ? t('save.auto') : t('save.slot', { n: x.slot })}{!x.empty && ` · ${t('ui.tier', { n: clanTierOf(x.renown ?? 0) })}`}{x.ironman ? ` · ${t('rule.ironman')}` : ''}</div>
            {!x.empty && <div className="trunc text-[11px] tabular-nums text-[#B8AA92]">{t('ui.date', { d: x.day!, s: `@season.${x.season}`, y: String(x.year) })} · {num(x.gold ?? 0)} ¤</div>}
          </div>
          <div className="flex shrink-0 flex-col gap-1">
            {!x.empty && <Btn small onClick={() => onLoad(x.slot)}>{t('save.load')}</Btn>}
            {onSave && x.slot !== AUTO_SLOT && !ironman && <Btn small onClick={() => { onSave(x.slot); setTick((v) => v + 1); }}>{t('save.save')}</Btn>}
            {!x.empty && <Btn small aria-label={t('save.delete')} title={t('save.delete')} onClick={() => { if (sure === x.slot) { deleteSaveSlot(x.slot); setSure(null); setTick((v) => v + 1); } else setSure(x.slot); }}>{sure === x.slot ? t('ui.sure') : <Trash2 size={12} />}</Btn>}
          </div>
        </div>
      ))}
    </div>
  );
};
const SlotFace: React.FC<{ name: string; culture: CultureId; appearance: Parameters<typeof createInitialHero>[3] }> = ({ name, culture, appearance }) => {
  const look = useMemo(() => heroLook(createInitialHero(name, culture, [], appearance, { pattern: 'plain', primaryColor: CULTURES[culture].palette.clothTint, secondaryColor: CULTURES[culture].palette.secondary, emblem: 'sun', emblemColor: '#EBC266', motto: '' }), undefined, { portrait: true }), [name, culture]);
  return <Portrait look={look} name={name} w={48} />;
};

export const MainMenu: React.FC<{ onNew: () => void; onLoad: (slot: number) => void; onQuick: (q: QuickPick) => void; onSettings: () => void; onGuide: () => void }> = ({ onNew, onLoad, onQuick, onSettings, onGuide }) => {
  const [dlg, setDlg] = useState<'load' | 'quick' | 'arena' | null>(null);
  const last = useMemo(() => latestSlot(), [dlg]);
  const item = (icon: React.ReactNode, text: string, fn: () => void, primary = false, name?: string): React.ReactNode => (
    <button data-menu={name} onClick={fn} className={`${primary ? 'btn-solmar-primary' : 'btn-solmar'} flex min-h-11 w-full items-center gap-3 rounded px-4 text-left text-sm font-semibold short:min-h-9 short:gap-2 short:px-2.5 short:text-[11px] short:tracking-normal`}>{icon}<span className="trunc">{text}</span></button>
  );
  return (
    <main className="fixed inset-0 z-30 flex" data-screen="menu">
      <div className="flex h-full w-[min(400px,48vw)] flex-col justify-center gap-4 overflow-hidden bg-gradient-to-r from-black/85 via-black/60 to-transparent px-8 short:gap-2 short:px-5">
        <div className="flex items-center gap-3">
          <SunsplitEmblem size={64} className="shrink-0 short:h-10 short:w-10" />
          <div className="min-w-0"><h1 className="font-serif-display shade text-3xl font-extrabold leading-none tracking-wider text-[#F6DC92] short:text-xl">SUNSPLIT</h1><p className="font-serif-display shade mt-1 text-xs tracking-[0.18em] text-[#D9C39A] short:text-[10px]">{t('menu.tagline')}</p></div>
        </div>
        <nav className="flex flex-col gap-2 short:grid short:grid-cols-2 short:gap-1.5">
          {last !== null && item(<Play size={17} />, t('menu.continue'), () => onLoad(last), true, 'continue')}
          {item(<Sparkles size={17} />, t('menu.new'), onNew, last === null, 'new')}
          {last !== null && item(<Save size={17} />, t('menu.load'), () => setDlg('load'))}
          {item(<Swords size={17} />, t('menu.quick'), () => setDlg('quick'), false, 'quick')}
          {item(<Flame size={17} />, t('menu.arena'), () => setDlg('arena'), false, 'arena')}
          {item(<BookOpen size={17} />, t('menu.guide'), onGuide, false, 'guide')}
          {item(<Settings size={17} />, t('menu.settings'), onSettings, false, 'settings')}
        </nav>
        <LanguageSwitch className="self-start" />
      </div>
      {dlg === 'load' && <Modal title={t('menu.load')} onClose={() => setDlg(null)} wide><SaveList onLoad={onLoad} /></Modal>}
      {(dlg === 'quick' || dlg === 'arena') && <Quick arena={dlg === 'arena'} onClose={() => setDlg(null)} onStart={onQuick} />}
    </main>
  );
};

const CULTURE_IDS = Object.keys(CULTURES) as CultureId[];
const Quick: React.FC<{ arena: boolean; onClose: () => void; onStart: (q: QuickPick) => void }> = ({ arena, onClose, onStart }) => {
  const [q, setQ] = useState<QuickPick>({ mode: arena ? 'arena' : 'field', mine: 'aurelia', foe: 'volgrad', size: 30, tier: 4, round: 1 });
  const row = <T extends string | number>(name: string, opts: T[], cur: T, set: (v: T) => void, show: (v: T) => string): React.ReactNode => (
    <div className="mb-3 short:mb-2"><div className="mb-1 text-[11px] text-[#B8AA92]">{name}</div><div className="flex flex-wrap gap-1.5">{opts.map((o) => <button key={o} aria-pressed={o === cur} onClick={() => set(o)} className={`plate plate-hover min-h-8 rounded px-2.5 text-xs ${o === cur ? 'plate-on font-semibold' : ''}`}>{show(o)}</button>)}</div></div>
  );
  return (
    <Modal title={t(arena ? 'menu.arena' : 'menu.quick')} onClose={onClose} foot={<Btn primary onClick={() => onStart(q)}><Swords size={14} />{t('quick.start')}</Btn>}>
      <p className="mb-3 text-xs text-[#CDBFA5]">{t(arena ? 'quick.arenaNote' : 'quick.note')}</p>
      {arena ? row(t('quick.round'), [0, 1, 2, 3, 4], q.round, (round) => setQ({ ...q, round }), (r) => t(`arena.round${r}`)) : (
        <>
          {row(t('quick.mode'), ['field', 'siege', 'naval'] as BattleType[], q.mode, (mode) => setQ({ ...q, mode }), (m) => t(`quick.${m}`))}
          {row(t('quick.mine'), CULTURE_IDS, q.mine, (mine) => setQ({ ...q, mine }), (c) => t(`culture.${c}`))}
          {row(t('quick.foe'), CULTURE_IDS, q.foe, (foe) => setQ({ ...q, foe }), (c) => t(`culture.${c}`))}
          {row(t('quick.size'), [15, 30, 60, 100, 250, 600], q.size, (size) => setQ({ ...q, size }), (n) => t('ui.men', { n }))}
          {row(t('quick.tier'), [3, 4, 5], q.tier, (tier) => setQ({ ...q, tier }), (n) => t('ui.tier', { n }))}
        </>
      )}
    </Modal>
  );
};
