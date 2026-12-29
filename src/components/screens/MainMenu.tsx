import React from 'react';
import { Play, Settings, Shield, Swords, RotateCcw } from 'lucide-react';
import { LORE_SUMMARY } from '../../data/cultures';
import { BronzeDivider, SunsplitEmblem } from '../ui/OrnatePrimitives';

interface Props {
  hasContinue: boolean;
  onNewCampaign: () => void;
  onContinue: () => void;
  onQuickBattle: () => void;
  onQuickArena: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<Props> = ({
  hasContinue,
  onNewCampaign,
  onContinue,
  onQuickBattle,
  onQuickArena,
  onOpenSettings,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 short:p-4 pointer-events-none">
      {/* Calm scrim on left for readable serif title over live 3D citadel */}
      <div className="fixed inset-0 bg-gradient-to-r from-[#140F0B]/88 via-[#18120D]/45 to-transparent pointer-events-none" />

      <div className="relative z-10 max-w-md flex flex-col items-start gap-5 pt-4 md:pt-10 pointer-events-auto short:max-w-2xl short:grid short:grid-cols-[1fr_260px] short:gap-x-8 short:gap-y-3 short:pt-8 short:content-start">
        <div className="flex items-center gap-3">
          <SunsplitEmblem size={68} />
          <div>
            <h1 className="font-serif-display text-4xl md:text-5xl font-bold tracking-wider text-[#F0E4CE] leading-tight">
              Sunsplit
            </h1>
            <p className="font-serif-display text-sm md:text-base tracking-[0.22em] text-[#D9A74A]">
              Realms of Solmar
            </p>
          </div>
        </div>

        <BronzeDivider />

        <p className="text-xs md:text-sm text-[#D6C8AE] leading-relaxed">
          {LORE_SUMMARY.body}
        </p>

        <div className="w-full max-w-xs flex flex-col gap-2.5 pt-2 short:col-start-2 short:row-start-1 short:row-span-4 short:pt-0">
          <button
            onClick={onNewCampaign}
            className="btn-solmar-primary w-full py-3.5 px-6 rounded text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <Play className="w-4 h-4" /> New Campaign
          </button>

          <button
            onClick={onContinue}
            disabled={!hasContinue}
            className="btn-solmar w-full py-3 px-6 rounded text-sm flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Continue
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={onQuickBattle}
              className="btn-solmar py-2.5 px-3 rounded text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5 text-[#E09A42]" /> Quick Battle
            </button>
            <button
              onClick={onQuickArena}
              className="btn-solmar py-2.5 px-3 rounded text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-[#C9A45C]" /> Quick Arena
            </button>
          </div>

          <button
            onClick={onOpenSettings}
            className="btn-solmar w-full py-2.5 px-5 rounded text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" /> Settings
          </button>
        </div>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#B8AA92]/90">
        <span>{LORE_SUMMARY.title} ({LORE_SUMMARY.subtitle})</span>
        <span>WASD Move · LMB 4-Dir Strike · RMB Block · R Camera · F1–F3 Orders</span>
      </div>
    </div>
  );
};
