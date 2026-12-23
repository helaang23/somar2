import React, { useState } from 'react';
import { Bug, ChevronDown, ChevronUp, Shield, Smartphone, Sun, Swords, Anchor, Coins } from 'lucide-react';
import type { BattleType, GameSettings, TimeMood } from '../../data/types';

interface Props {
  fps: number;
  drawCalls: number;
  activeUnits: number;
  settings: GameSettings;
  onUpdateSettings: (next: Partial<GameSettings>) => void;
  onGrantResources: () => void;
  onJumpBattle: (type: BattleType) => void;
}

const MOODS: TimeMood[] = ['daylight', 'golden', 'sunset', 'night', 'dawn'];

export const DebugDrawer: React.FC<Props> = ({
  fps,
  drawCalls,
  activeUnits,
  settings,
  onUpdateSettings,
  onGrantResources,
  onJumpBattle,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed top-2 right-2 z-50 flex flex-col items-end pointer-events-auto">
      <button
        onClick={() => setOpen((o) => !o)}
        className="bronze-frame px-2.5 py-1.5 rounded text-[11px] font-medium text-[#E0C088] flex items-center gap-1.5 hover:border-[#E09A42]"
        title="Developer & Performance Tools"
      >
        <Bug className="w-3.5 h-3.5" />
        <span className="tabular-nums">{fps} FPS</span>
        {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
      </button>

      {open && (
        <div className="bronze-frame-solid mt-1.5 w-64 rounded p-3 text-xs space-y-2.5">
          <div className="flex justify-between text-[#B8AA92] border-b border-[#5B4728] pb-1.5 tabular-nums">
            <span>Draw Calls: <strong className="text-[#F0E4CE]">{drawCalls}</strong></span>
            <span>Units: <strong className="text-[#F0E4CE]">{activeUnits}</strong></span>
          </div>

          <div>
            <div className="flex items-center gap-1 text-[#C9A45C] mb-1">
              <Sun className="w-3 h-3" /> Time of Day
            </div>
            <div className="grid grid-cols-3 gap-1">
              {MOODS.map((m) => (
                <button
                  key={m}
                  onClick={() => onUpdateSettings({ timeMood: m })}
                  className={`px-1.5 py-1 rounded capitalize border text-[11px] ${
                    settings.timeMood === m
                      ? 'bg-[#7D4F18] border-[#E0B866] text-[#FFF6E6]'
                      : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92] hover:border-[#C9A45C]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[#C9A45C] mb-1">Instant Jump</div>
            <div className="grid grid-cols-2 gap-1">
              <button onClick={() => onJumpBattle('field')} className="btn-solmar py-1 px-2 rounded text-[11px] flex items-center justify-center gap-1">
                <Swords className="w-3 h-3" /> Field
              </button>
              <button onClick={() => onJumpBattle('siege')} className="btn-solmar py-1 px-2 rounded text-[11px] flex items-center justify-center gap-1">
                <Shield className="w-3 h-3" /> Siege
              </button>
              <button onClick={() => onJumpBattle('arena')} className="btn-solmar py-1 px-2 rounded text-[11px] flex items-center justify-center gap-1">
                <Swords className="w-3 h-3" /> Arena
              </button>
              <button onClick={() => onJumpBattle('naval')} className="btn-solmar py-1 px-2 rounded text-[11px] flex items-center justify-center gap-1">
                <Anchor className="w-3 h-3" /> Naval
              </button>
            </div>
          </div>

          <button
            onClick={onGrantResources}
            className="w-full btn-solmar py-1.5 px-2 rounded text-[11px] flex items-center justify-center gap-1.5"
          >
            <Coins className="w-3 h-3 text-[#E0B866]" /> +5,000 Denar · +50 Inf · +10 Troops
          </button>

          <button
            onClick={() => onUpdateSettings({ forceMobileHud: !settings.forceMobileHud })}
            className={`w-full py-1.5 px-2 rounded text-[11px] border flex items-center justify-center gap-1.5 ${
              settings.forceMobileHud
                ? 'bg-[#3C5630] border-[#6FA352] text-[#F0E4CE]'
                : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
            }`}
          >
            <Smartphone className="w-3 h-3" />
            Force Mobile Touch HUD: {settings.forceMobileHud ? 'ON' : 'OFF'}
          </button>
        </div>
      )}
    </div>
  );
};
