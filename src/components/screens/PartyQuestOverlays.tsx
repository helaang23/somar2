import React from 'react';
import { ArrowUpCircle, X } from 'lucide-react';
import { TROOPS } from '../../data/cultures';
import type { CampaignState } from '../../data/types';

export const PartyDrawer: React.FC<{
  state: CampaignState;
  onUpgradeTroop: (fromId: string, toId: string) => void;
  onClose: () => void;
}> = ({ state, onUpgradeTroop, onClose }) => (
  <div className="fixed left-4 bottom-20 z-30 bronze-frame-solid rounded p-4 w-80 max-h-[60vh] flex flex-col pointer-events-auto">
    <div className="flex justify-between items-center border-b border-[#5B4728] pb-2 mb-2">
      <h3 className="font-serif-display text-sm text-[#E0B866]">Warband Troops</h3>
      <button onClick={onClose} className="text-[#B8AA92] hover:text-[#F0E4CE] cursor-pointer"><X className="w-4 h-4" /></button>
    </div>
    <div className="flex-1 overflow-y-auto solmar-scroll space-y-2 text-xs">
      {state.troops.map((stack) => {
        const def = TROOPS[stack.troopId];
        if (!def) return null;
        return (
          <div key={stack.troopId} className="bronze-inset p-2 rounded space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#F0E4CE] font-medium">{def.name} <span className="text-[#C9A45C]">T{def.tier}</span></span>
              <span className="tabular-nums text-[#E0B866]">{stack.count} ({stack.wounded}w)</span>
            </div>
            {def.upgradeTo.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {def.upgradeTo.map((upId) => {
                  const nextDef = TROOPS[upId];
                  if (!nextDef) return null;
                  return (
                    <button
                      key={upId}
                      disabled={state.hero.gold < def.upgradeCost || stack.count <= 0}
                      onClick={() => onUpgradeTroop(def.id, upId)}
                      className="btn-solmar px-2 py-0.5 rounded text-[10px] flex items-center gap-1 cursor-pointer tabular-nums"
                    >
                      <ArrowUpCircle className="w-3 h-3 text-[#6FA352]" /> {nextDef.name} ({def.upgradeCost}d)
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  </div>
);

export const QuestDrawer: React.FC<{
  state: CampaignState;
  onClose: () => void;
}> = ({ state, onClose }) => (
  <div className="fixed right-4 bottom-20 z-30 bronze-frame-solid rounded p-4 w-80 max-h-[60vh] flex flex-col pointer-events-auto">
    <div className="flex justify-between items-center border-b border-[#5B4728] pb-2 mb-2">
      <h3 className="font-serif-display text-sm text-[#E0B866]">Active Quests & Log</h3>
      <button onClick={onClose} className="text-[#B8AA92] hover:text-[#F0E4CE] cursor-pointer"><X className="w-4 h-4" /></button>
    </div>
    <div className="flex-1 overflow-y-auto solmar-scroll space-y-2 text-xs">
      {state.quests.map((q) => (
        <div key={q.id} className="bronze-inset p-2.5 rounded space-y-1">
          <div className="flex justify-between">
            <span className={q.completed ? 'text-[#6FA352] font-medium' : 'text-[#F0E4CE] font-medium'}>{q.title}</span>
            <span className="text-[10px] text-[#C9A45C] tabular-nums">{q.completed ? 'Done' : `${q.daysLeft}d`}</span>
          </div>
          <p className="text-[10px] text-[#B8AA92]">{q.description}</p>
          <div className="text-[10px] text-[#E0B866] tabular-nums">Reward: {q.rewardDenar}d · +{q.rewardRenown} Renown</div>
        </div>
      ))}
      <div className="pt-2 border-t border-[#5B4728] space-y-1">
        <div className="text-[10px] text-[#C9A45C]">Chronicle</div>
        {state.logs.slice(0, 8).map((l, i) => (
          <div key={i} className="text-[10px] text-[#B8AA92]">Day {l.day}: {l.text}</div>
        ))}
      </div>
    </div>
  </div>
);
