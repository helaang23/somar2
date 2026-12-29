import React from 'react';
import { ArrowLeft, Trash2, Volume2, VolumeX } from 'lucide-react';
import { listSaveSlots } from '../../core/saveManager';
import type { GameSettings, QualityPreset, TimeMood } from '../../data/types';

interface Props {
  settings: GameSettings;
  hasActiveCampaign: boolean;
  onUpdate: (next: Partial<GameSettings>) => void;
  onSaveSlot: (slot: number) => void;
  onLoadSlot: (slot: number) => void;
  onDeleteSlot: (slot: number) => void;
  onClose: () => void;
}

const QUALITIES: QualityPreset[] = ['auto', 'low', 'medium', 'high', 'ultra'];
const EFFECTS: ['csmShadows' | 'planarReflections' | 'bloom' | 'volumetricLight' | 'colorGrading' | 'dustMotes', string][] = [
  ['csmShadows', 'Cascaded Shadows'],
  ['planarReflections', 'Water Reflections'],
  ['bloom', 'Bloom'],
  ['volumetricLight', 'Volumetric Light'],
  ['colorGrading', 'Color Grading'],
  ['dustMotes', 'Dust Motes'],
];
const MOODS: TimeMood[] = ['daylight', 'golden', 'sunset', 'night', 'dawn'];

export const SettingsModal: React.FC<Props> = ({
  settings,
  hasActiveCampaign,
  onUpdate,
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
  onClose,
}) => {
  const slots = listSaveSlots();

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#140F0B]/82 pointer-events-auto">
      <div className="bronze-frame-solid rounded w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-[#7A6035]/60 flex items-center justify-between">
          <h2 className="font-serif-display text-xl font-bold text-[#F0E4CE]">Settings & Save Slots</h2>
          <button onClick={onClose} className="btn-solmar px-3 py-1.5 rounded text-xs flex items-center gap-1 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Close
          </button>
        </div>

        <div className="p-5 overflow-y-auto solmar-scroll space-y-5 text-xs">
          {/* Graphics & Mood */}
          <div className="space-y-2.5">
            <h3 className="font-serif-display text-sm text-[#E0B866]">Graphics & Atmosphere</h3>
            <div className="grid grid-cols-5 gap-1.5">
              {QUALITIES.map((q) => (
                <button
                  key={q}
                  onClick={() => onUpdate({ quality: q })}
                  className={`py-1.5 rounded border capitalize cursor-pointer ${
                    settings.quality === q ? 'bg-[#6E491B] border-[#E0B866] text-[#FFF6E6]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {MOODS.map((m) => (
                <button
                  key={m}
                  onClick={() => onUpdate({ timeMood: m })}
                  className={`py-1.5 rounded border capitalize cursor-pointer ${
                    settings.timeMood === m ? 'bg-[#6E491B] border-[#E0B866] text-[#FFF6E6]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              {EFFECTS.map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={settings[key]} onChange={(e) => onUpdate({ [key]: e.target.checked })} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <div className="text-[#B8AA92] mb-1">Grass Density</div>
                <input type="range" min="0" max="1.5" step="0.1" value={settings.grassDensity} onChange={(e) => onUpdate({ grassDensity: Number(e.target.value) })} className="solmar-range w-full" />
              </label>
              <label>
                <div className="text-[#B8AA92] mb-1">Wind Strength</div>
                <input type="range" min="0" max="2" step="0.1" value={settings.windStrength} onChange={(e) => onUpdate({ windStrength: Number(e.target.value) })} className="solmar-range w-full" />
              </label>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={settings.warSailsNaval} onChange={(e) => onUpdate({ warSailsNaval: e.target.checked })} />
                <span>War Sails Naval Expansion</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={settings.showTelemetry} onChange={(e) => onUpdate({ showTelemetry: e.target.checked })} />
                <span>Combat Telemetry Log</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={settings.autoBlockAssist} onChange={(e) => onUpdate({ autoBlockAssist: e.target.checked })} />
                <span>Auto-Block Assist</span>
              </label>
            </div>
          </div>

          {/* Audio */}
          <div className="space-y-2 border-t border-[#5B4728] pt-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-display text-sm text-[#E0B866]">Audio</h3>
              <button
                onClick={() => onUpdate({ muted: !settings.muted })}
                className="btn-solmar px-3 py-1 rounded text-[11px] flex items-center gap-1.5 cursor-pointer"
              >
                {settings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                {settings.muted ? 'Muted' : 'Enabled'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <div className="text-[#B8AA92] mb-1">Master</div>
                <input type="range" min="0" max="1" step="0.05" value={settings.masterVolume} onChange={(e) => onUpdate({ masterVolume: Number(e.target.value) })} className="solmar-range w-full" />
              </div>
              <div>
                <div className="text-[#B8AA92] mb-1">SFX</div>
                <input type="range" min="0" max="1" step="0.05" value={settings.sfxVolume} onChange={(e) => onUpdate({ sfxVolume: Number(e.target.value) })} className="solmar-range w-full" />
              </div>
              <div>
                <div className="text-[#B8AA92] mb-1">Ambience</div>
                <input type="range" min="0" max="1" step="0.05" value={settings.musicVolume} onChange={(e) => onUpdate({ musicVolume: Number(e.target.value) })} className="solmar-range w-full" />
              </div>
            </div>
          </div>

          {/* Mobile Touch HUD Layout Options */}
          <div className="space-y-2 border-t border-[#5B4728] pt-4">
            <h3 className="font-serif-display text-sm text-[#E0B866]">Mobile Touch Controls</h3>
            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={settings.forceMobileHud} onChange={(e) => onUpdate({ forceMobileHud: e.target.checked })} />
                <span>Force Touch HUD on Desktop</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={settings.leftHanded} onChange={(e) => onUpdate({ leftHanded: e.target.checked })} />
                <span>Left-Handed Layout</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={settings.simpleTapAttack} onChange={(e) => onUpdate({ simpleTapAttack: e.target.checked })} />
                <span>Simple Tap Attack</span>
              </label>
            </div>
          </div>

          {/* Multi-Slot Save / Load */}
          <div className="space-y-2 border-t border-[#5B4728] pt-4">
            <h3 className="font-serif-display text-sm text-[#E0B866]">Campaign Save Slots</h3>
            <div className="space-y-2">
              {slots.map((s) => (
                <div key={s.slot} className="bronze-inset p-2.5 rounded flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[#F0E4CE] font-medium">
                      {s.slot === 0 ? 'Auto-Save Slot' : `Slot ${s.slot}`} {!s.empty && `— ${s.heroName}`}
                    </div>
                    <div className="text-[10px] text-[#B8AA92] tabular-nums">
                      {s.empty ? 'Empty' : `Year ${s.year} · Day ${s.day} · ${s.gold}d`}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {hasActiveCampaign && (
                      <button onClick={() => onSaveSlot(s.slot)} className="btn-solmar px-2.5 py-1 rounded text-[10px] cursor-pointer">
                        Save
                      </button>
                    )}
                    {!s.empty && (
                      <>
                        <button onClick={() => onLoadSlot(s.slot)} className="btn-solmar-primary px-2.5 py-1 rounded text-[10px] cursor-pointer">
                          Load
                        </button>
                        <button onClick={() => onDeleteSlot(s.slot)} className="btn-solmar p-1 rounded cursor-pointer text-[#C8655B]" title="Delete">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
