import { X } from 'lucide-react';
import React, { useState } from 'react';
import { TROOPS } from '../../data/troops';
import type { FormationType } from '../../data/types';
import { has, t } from '../../i18n/translations';
import { useGame, type HelpTopic } from '../game';
import { ItemIcon } from '../ItemIcon';
import { Btn, Coin } from '../kit';
import { TroopBadge } from '../ui/Marks';
import { SunsplitEmblem } from '../ui/OrnatePrimitives';
import { FormIcon } from './BattleHUD';

/** The `?` on every screen opens this: what it is, what the numbers mean, the controls, and what to do next. */
export const HelpDrawer: React.FC<{ topic: HelpTopic; onClose: () => void; onGuide: (id: string) => void }> = ({ topic, onClose, onGuide }) => {
  const part = (k: 'what' | 'nums' | 'pc' | 'mob' | 'next'): React.ReactNode => has(`help.${topic}.${k}`) && (
    <section key={k} className="mb-3"><h3 className="font-serif-display mb-0.5 text-xs font-bold uppercase tracking-wide text-[#E0B866]">{t(`help.${k}`)}</h3><ul className="space-y-1 text-[13px] leading-relaxed text-[#E8DCC2]">{t(`help.${topic}.${k}`).split('|').map((x, i) => <li key={i} className="flex gap-2"><span className="text-[#C9A45C]">◆</span><span>{x.trim()}</span></li>)}</ul></section>
  );
  const page = PAGE_OF[topic];
  return (
    <div className="fixed inset-0 z-[60] bg-black/50" onClick={onClose} data-help={topic}>
      <aside role="dialog" aria-modal="true" aria-label={t('help.title')} onClick={(e) => e.stopPropagation()} className="bronze-frame-solid absolute bottom-0 right-0 top-0 flex w-[min(430px,92vw)] flex-col">
        <header className="flex items-center gap-2 border-b border-[#7A6035] px-4 py-2.5 short:py-1.5"><h2 className="font-serif-display flex-1 text-base font-bold text-[#F2D9A2]">{t('help.title')}: {t(`help.${topic}.t`)}</h2><button className="btn-solmar flex h-8 w-8 items-center justify-center rounded" onClick={onClose} aria-label={t('ui.close')}><X size={15} /></button></header>
        <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto p-4 short:p-3">{(['what', 'nums', 'pc', 'mob', 'next'] as const).map(part)}</div>
        <footer className="border-t border-[#7A6035] p-3 short:p-2"><Btn className="w-full" onClick={() => onGuide(page)}>{t('help.more', { page: `@guide.${page}.t` })}</Btn></footer>
      </aside>
    </div>
  );
};
export type GuideId = 'start' | 'combat' | 'economy' | 'marriage' | 'politics' | 'crime';
const PAGE_OF: Record<HelpTopic, GuideId> = { map: 'start', town: 'start', battle: 'combat', siege: 'combat', naval: 'crime', inventory: 'economy', character: 'start', party: 'start', clan: 'politics', kingdom: 'politics', dynasty: 'marriage', forge: 'economy', arena: 'combat', dialogue: 'marriage', port: 'crime', notables: 'start', tavern: 'start', quests: 'start', encyclopedia: 'start', creation: 'start', walk: 'start', keep: 'politics', quarter: 'economy', settings: 'start' };
const PAGES: { id: GuideId; cards: number }[] = [{ id: 'start', cards: 5 }, { id: 'combat', cards: 7 }, { id: 'economy', cards: 6 }, { id: 'marriage', cards: 6 }, { id: 'politics', cards: 6 }, { id: 'crime', cards: 5 }];

const Art: React.FC<{ page: GuideId; n: number }> = ({ page, n }) => {
  const item = (id: string): React.ReactNode => <ItemIcon item={id} size={46} />;
  const badge = (id: string): React.ReactNode => (TROOPS[id] ? <TroopBadge def={TROOPS[id]} size={42} /> : null);
  const form = (f: FormationType): React.ReactNode => <FormIcon f={f} size={44} />;
  const glyph = (g: string, c = '#E0B866'): React.ReactNode => <span className="text-4xl leading-none" style={{ color: c }}>{g}</span>;
  const set: Record<GuideId, React.ReactNode[]> = {
    start: [<SunsplitEmblem key={0} size={46} />, badge('aurelia_t1'), item('good_grain'), glyph('⚔'), glyph('★')],
    combat: [glyph('✛'), item('sword_1h_t1'), glyph('♞'), form('line'), form('shield_wall'), glyph('⌁', '#9CC4E0'), glyph('⇄')],
    economy: [<Coin key={0} size={42} />, item('good_grain'), glyph('⚒'), glyph('⛟'), glyph('⚖'), glyph('⌂')],
    marriage: [glyph('◈'), glyph('♡', '#E98F84'), glyph('❝'), glyph('◆'), glyph('⚭', '#EFC04E'), glyph('♛', '#EFC04E')],
    politics: [glyph('⚑'), glyph('✦'), glyph('⛨'), glyph('♜'), glyph('⚖'), glyph('♛', '#EFC04E')],
    crime: [glyph('⚖'), glyph('☾', '#9CC4E0'), glyph('⛓'), glyph('⛵', '#9CC4E0'), glyph('⚓', '#9CC4E0')],
  };
  return <span className="bronze-inset flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded">{set[page][n] ?? glyph('◆')}</span>;
};
export const GuidePages: React.FC<{ start?: string }> = ({ start }) => {
  const g = useGame();
  const [id, setId] = useState<GuideId>(PAGES.find((p) => p.id === start)?.id ?? 'start');
  const page = PAGES.find((p) => p.id === id)!;
  return (
    <div className="grid h-full grid-cols-[210px_1fr] short:grid-cols-[160px_1fr]" data-guide={id}>
      <nav className="solmar-scroll overflow-y-auto border-r border-[#7A6035] p-2">{PAGES.map((p, i) => <button key={p.id} data-page={p.id} aria-current={p.id === id} onClick={() => setId(p.id)} className={`plate plate-hover mb-1.5 flex w-full items-center gap-2 rounded p-2 text-left text-xs ${p.id === id ? 'plate-on font-semibold' : ''}`}><b className="text-[#E0B866]">{i + 1}</b>{t(`guide.${p.id}.t`)}</button>)}</nav>
      <div className="solmar-scroll overflow-y-auto p-4 short:p-2"><h2 className="font-serif-display text-lg font-bold text-[#F2D9A2] short:text-sm">{t(`guide.${id}.t`)}</h2><p className="mb-3 max-w-2xl text-[13px] leading-relaxed text-[#CDBFA5] short:text-xs">{t(`guide.${id}.d`)}</p>
        <div className="grid max-w-4xl gap-2 md:grid-cols-2">{Array.from({ length: page.cards }, (_, i) => <article key={i} className="parch flex gap-3 rounded p-3"><Art page={id} n={i} /><div className="min-w-0"><h3 className="font-serif-display text-[13px] font-bold">{i + 1}. {t(`guide.${id}.${i + 1}.t`)}</h3><p className="text-xs leading-relaxed">{t(`guide.${id}.${i + 1}.d`)}</p></div></article>)}</div>
        {id === 'marriage' && <Btn className="mt-3" onClick={() => g.open('encyclopedia', 'nobles:unmarried')}>{t('dyn.find')}</Btn>}
        {id === 'politics' && <Btn className="mt-3" onClick={() => g.open('kingdom')}>{t('nav.kingdom')}</Btn>}</div>
    </div>
  );
};
