import React, { useState } from 'react';
import { ArrowLeft, Swords, Trophy } from 'lucide-react';

interface Props {
  heroGold: number;
  currentRound: number;
  settlementName: string;
  onStartRound: (bet: number) => void;
  onClose: () => void;
}

const ROUNDS = [
  { round: 1, label: 'Round I — 4v4v4v4 Melee', odds: 2.2 },
  { round: 2, label: 'Round II — 2v2 Team Skirmish', odds: 1.8 },
  { round: 3, label: 'Round III — 1v1 Semi-Final', odds: 1.6 },
  { round: 4, label: 'Round IV — Champion Duel', odds: 2.6 },
];

export const ArenaScreen: React.FC<Props> = ({ heroGold, currentRound, settlementName, onStartRound, onClose }) => {
  const [bet, setBet] = useState(Math.min(150, Math.max(0, heroGold)));
  const active = ROUNDS[Math.min(ROUNDS.length - 1, Math.max(0, currentRound - 1))];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#140F0B]/70 pointer-events-auto">
      <div className="bronze-frame-solid rounded p-6 max-w-lg w-full space-y-4">
        <div className="flex items-center justify-between border-b border-[#7A6035]/60 pb-3">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-[#EBC266]" />
            <div>
              <h2 className="font-serif-display text-xl font-bold text-[#F0E4CE]">{settlementName} Arena</h2>
              <div className="text-[11px] text-[#C9A45C]">Prize: Masterwork Spathion & 1,000 Denar Purse</div>
            </div>
          </div>
          <button onClick={onClose} className="btn-solmar px-3 py-1.5 rounded text-xs flex items-center gap-1 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
        </div>

        <div className="space-y-2">
          {ROUNDS.map((r) => (
            <div
              key={r.round}
              className={`px-3 py-2.5 rounded border flex justify-between items-center text-xs ${
                r.round === active.round
                  ? 'bg-[#3D2E1E] border-[#E09A42] text-[#F0E4CE]'
                  : r.round < active.round
                  ? 'bg-[#22301C] border-[#6FA352]/60 text-[#9AD474]'
                  : 'bg-[#18130F] border-[#5B4728] text-[#9E8F78]'
              }`}
            >
              <span>{r.label}</span>
              <span className="tabular-nums">Odds {r.odds.toFixed(1)}×</span>
            </div>
          ))}
        </div>

        <div className="bronze-inset p-3 rounded space-y-2 text-xs">
          <div className="flex justify-between tabular-nums">
            <span className="text-[#C9A45C]">Wager on Yourself</span>
            <span className="text-[#E0B866]">{bet} Denars (Pot: {Math.round(bet * active.odds)}d)</span>
          </div>
          <input
            type="range"
            min="0"
            max={Math.min(500, Math.max(0, heroGold))}
            step="25"
            value={bet}
            onChange={(e) => setBet(Number(e.target.value))}
            className="solmar-range w-full"
          />
          <div className="text-[10px] text-[#B8AA92] tabular-nums">Your Purse: {heroGold.toLocaleString()} Denars</div>
        </div>

        <button
          onClick={() => onStartRound(bet)}
          className="btn-solmar-primary w-full py-3 rounded text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Swords className="w-4 h-4" /> Fight {active.label}
        </button>
      </div>
    </div>
  );
};
