import React, { useState } from 'react';
import { Bug, ChevronDown, ChevronUp, Shield, SlidersHorizontal, Smartphone, Sun, Swords, Anchor, Coins } from 'lucide-react';
import type { BattleType, GameSettings, QualityPreset, TimeMood } from '../../data/types';

interface Props {
  fps: number;
  drawCalls: number;
  activeUnits: number;
  /** Which character models are in use, and what is currently on screen. */
  models?: string;
  grassBlades?: number;
  cascades?: number;
  settings: GameSettings;
  onUpdateSettings: (next: Partial<GameSettings>) => void;
  onGrantResources: () => void;
  onJumpBattle: (type: BattleType) => void;
}

const MOODS: TimeMood[] = ['daylight', 'golden', 'sunset', 'night', 'dawn'];

const QUALITY: QualityPreset[] = ['auto', 'low', 'medium', 'high', 'ultra'];

type ToggleKey = 'csmShadows' | 'dustMotes' | 'planarReflections' | 'bloom' | 'volumetricLight' | 'colorGrading';
const TOGGLES: [ToggleKey, string][] = [
  ['csmShadows', 'CSM Shadows'],
  ['dustMotes', 'Dust Motes'],
  ['planarReflections', 'Reflections'],
  ['bloom', 'Bloom'],
  ['volumetricLight', 'Volumetric Light'],
  ['colorGrading', 'Color Grading'],
];

const chip = (on: boolean): string =>
  `px-1.5 py-1 rounded border text-[11px] ${
    on ? 'bg-[#7D4F18] border-[#E0B866] text-[#FFF6E6]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92] hover:border-[#C9A45C]'
  }`;

export const DebugDrawer: React.FC<Props> = ({
  fps,
  drawCalls,
  activeUnits,
  models,
  grassBlades,
  cascades,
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
        <div className="bronze-frame-solid mt-1.5 w-64 rounded p-3 text-xs space-y-2.5 max-h-[calc(100dvh-3.5rem)] overflow-y-auto">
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
            <div className="flex items-center gap-1 text-[#C9A45C] mb-1">
              <SlidersHorizontal className="w-3 h-3" /> Graphics
            </div>
            <div className="grid grid-cols-5 gap-1 mb-1">
              {QUALITY.map((q) => (
                <button
                  key={q}
                  onClick={() => onUpdateSettings({ quality: q })}
                  aria-pressed={settings.quality === q}
                  className={`${chip(settings.quality === q)} capitalize !px-0.5`}
                >
                  {q === 'medium' ? 'Med' : q}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {TOGGLES.map(([key, label]) => (
                <button key={key} onClick={() => onUpdateSettings({ [key]: !settings[key] })} aria-pressed={settings[key]} className={chip(settings[key])}>
                  {label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 mt-1.5 text-[11px] text-[#B8AA92]">
              <span className="w-[86px] shrink-0">Grass Density</span>
              <input
                type="range" min={0} max={1.5} step={0.1} value={settings.grassDensity}
                onChange={(e) => onUpdateSettings({ grassDensity: Number(e.target.value) })}
                className="flex-1 min-w-0 accent-[#E0B866]"
              />
              <span className="tabular-nums w-6 text-right">{settings.grassDensity.toFixed(1)}</span>
            </label>
            <label className="flex items-center gap-2 mt-1 text-[11px] text-[#B8AA92]">
              <span className="w-[86px] shrink-0">Wind Strength</span>
              <input
                type="range" min={0} max={2} step={0.1} value={settings.windStrength}
                onChange={(e) => onUpdateSettings({ windStrength: Number(e.target.value) })}
                className="flex-1 min-w-0 accent-[#E0B866]"
              />
              <span className="tabular-nums w-6 text-right">{settings.windStrength.toFixed(1)}</span>
            </label>
            <div className="grid grid-cols-2 gap-1 mt-1.5">
              <button onClick={() => onUpdateSettings({ forceProcedural: true })} aria-pressed={settings.forceProcedural} className={chip(settings.forceProcedural)}>
                Force Procedural
              </button>
              <button onClick={() => onUpdateSettings({ forceProcedural: false })} aria-pressed={!settings.forceProcedural} className={chip(!settings.forceProcedural)}>
                GLB if present
              </button>
            </div>
            <div className="mt-1 text-[10px] text-[#8F8168] leading-snug break-words tabular-nums">
              Models: {models ?? '-'} · Grass: {(grassBlades ?? 0).toLocaleString()} · Cascades: {cascades ?? 0}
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
