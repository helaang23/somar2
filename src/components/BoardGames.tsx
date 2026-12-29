import React, { useEffect, useState } from 'react';
import { boardOf, hallAll, hallMoves, hallReply, newHall, newPits, pitMoves, pitReply, slidePiece, sow, SIDE } from '../core/boards';
import type { CultureId } from '../data/types';
import { t } from '../i18n/translations';
import { Btn, Modal } from './kit';
import { ThreeSpears } from './screens/TownScreens';

type End = (won: boolean | null) => void;
const verdict = (w: boolean | null): string => t(w ? 'board.win' : w === false ? 'board.lose' : 'board.draw');
const Frame: React.FC<{ id: string; result?: boolean | null; onEnd: End; children: React.ReactNode }> = ({ id, result, onEnd, children }) => (
  <Modal title={t(`board.${id}`)} name="board" onClose={() => onEnd(result === undefined ? false : result)} foot={result === undefined ? undefined : <Btn primary data-board-end onClick={() => onEnd(result)}>{verdict(result)}</Btn>}>
    <div className="flex flex-wrap items-center justify-center gap-5 short:gap-3">{children}<p className="max-w-56 text-xs leading-relaxed text-[#CDBFA5]">{t(`board.${id}.d`)}</p></div>
  </Modal>
);

const Pits: React.FC<{ onEnd: End }> = ({ onEnd }) => {
  const [g, setG] = useState(newPits);
  useEffect(() => { if (g.over || !g.turn) return undefined; const id = setTimeout(() => setG(sow(g, pitReply(g, Math.random))), 650); return () => clearTimeout(id); }, [g]);
  const open = g.turn ? [] : pitMoves(g);
  const pit = (i: number): React.ReactElement => (
    <button key={i} type="button" data-pit={i} disabled={!open.includes(i)} onClick={() => setG(sow(g, i))} className={`flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-bold tabular-nums ${open.includes(i) ? 'border-[#E8C56E] bg-[#4A3018] text-[#F6E2B2]' : 'border-[#3A2616] bg-[#2E1E10] text-[#CDBFA5]'}`}>{g.p[i]}</button>
  );
  const store = (i: number, c: string): React.ReactElement => <span className={`flex h-24 w-11 items-center justify-center rounded-full border-2 border-[#1A0F08] bg-[#2E1E10] text-lg font-bold tabular-nums ${c}`}>{g.p[i]}</span>;
  return (
    <Frame id="pits" onEnd={onEnd} result={g.over ? (g.p[6] === g.p[13] ? null : g.p[6] > g.p[13]) : undefined}>
      <div className="flex items-center gap-2 rounded-md border-2 border-[#C9A45C] bg-[#6B4A28] p-2.5">{store(13, 'text-[#E08A80]')}<div className="space-y-2"><div className="flex gap-1.5">{[12, 11, 10, 9, 8, 7].map(pit)}</div><div className="flex gap-1.5">{[0, 1, 2, 3, 4, 5].map(pit)}</div></div>{store(6, 'text-[#F2D58E]')}</div>
    </Frame>
  );
};

const King: React.FC<{ onEnd: End }> = ({ onEnd }) => {
  const [g, setG] = useState(newHall);
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => { if (g.won || !g.turn) return undefined; const id = setTimeout(() => { const [a, b] = hallReply(g, Math.random); setG(slidePiece(g, a, b)); }, 550); return () => clearTimeout(id); }, [g]);
  const to = pick === null ? [] : hallMoves(g, pick);
  const stuck = !g.won && (g.ply >= 80 || !hallAll(g).length);
  const tap = (i: number): void => {
    if (g.turn || g.won || stuck) return;
    if (g.c[i] === 1 || g.c[i] === 3) setPick(i);
    else if (pick !== null && to.includes(i)) { setG(slidePiece(g, pick, i)); setPick(null); }
  };
  return (
    <Frame id="king" onEnd={onEnd} result={g.won ? g.won === 1 : stuck ? null : undefined}>
      <div className="grid rounded-md border-2 border-[#C9A45C] bg-[#6B4A28] p-1.5" style={{ gridTemplateColumns: `repeat(${SIDE}, minmax(0, 1fr))` }} role="group" aria-label={t('board.king')}>
        {g.c.map((v, i) => (
          <button key={i} type="button" data-cell={i} aria-label={`${i % SIDE + 1}, ${Math.floor(i / SIDE) + 1}`} onClick={() => tap(i)} className={`flex h-9 w-9 items-center justify-center border border-[#2A1A0E] short:h-8 short:w-8 ${[0, 6, 42, 48, 24].includes(i) ? 'bg-[#8A6B39]' : to.includes(i) ? 'bg-[#5E6B34]' : 'bg-[#4A3018]'}`}>
            {v > 0 && <i className={`block rounded-full border-2 ${v === 3 ? 'h-6 w-6 border-[#FFF2C8] bg-[#EBC266]' : v === 1 ? 'h-5 w-5 border-[#2A1A0E] bg-[#D9B26A]' : 'h-5 w-5 border-[#1A0F08] bg-[#8E3A34]'} ${pick === i ? 'ring-2 ring-white' : ''}`} />}
          </button>
        ))}
      </div>
    </Frame>
  );
};

/** The board on the table depends on whose town it is. */
export const BoardGame: React.FC<{ culture: CultureId; onEnd: End }> = ({ culture, onEnd }) => {
  const id = boardOf(culture);
  return id === 'pits' ? <Pits onEnd={onEnd} /> : id === 'king' ? <King onEnd={onEnd} /> : <ThreeSpears onEnd={onEnd} />;
};
