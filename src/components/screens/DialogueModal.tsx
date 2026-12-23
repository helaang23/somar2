import React from 'react';
import type { BannerConfig, DialogueState } from '../../data/types';

interface Props {
  dialogue: DialogueState;
  banner: BannerConfig;
  onChoice: (choiceId: string) => void;
}

export const DialogueModal: React.FC<Props> = ({ dialogue, onChoice }) => {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-end p-4 md:p-7 pointer-events-none">
      {/* Subtle lower edge vignette keeping sunlit cliff & leader portrait crisp */}
      <div className="fixed inset-0 bg-gradient-to-t from-[#0E0B08]/78 via-transparent to-transparent pointer-events-none" />

      <div className="relative z-10 max-w-5xl w-full mx-auto grid grid-cols-1 md:grid-cols-[1.05fr_1.15fr] gap-4 items-end pointer-events-auto">
        {/* Bottom-Left Rounded Bronze Speech Card with Speaker Name Tab + Relation Square (Reference #1) */}
        <div className="relative pt-4">
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-t bg-[#1B1510]/95 border-t border-x border-[#9C7B42] ml-4 relative z-10 -mb-px">
            <span
              className={`w-3.5 h-3.5 rounded-[2px] flex items-center justify-center text-[9px] font-bold text-[#FFF8E8] ${
                dialogue.relation >= 0 ? 'bg-[#2E8C88]' : 'bg-[#9E3A32]'
              }`}
              title={`Relation: ${dialogue.relation}`}
            >
              {dialogue.relation >= 0 ? '+' : '−'}
            </span>
            <span className="font-serif-display text-sm text-[#F2E0BA]">{dialogue.speakerName}</span>
          </div>

          <div
            className="rounded-xl border-2 border-[#9C7B42] px-6 py-6 min-h-[116px] flex flex-col justify-center"
            style={{ backgroundColor: 'rgba(24, 18, 13, 0.86)' }}
          >
            <p className="text-sm text-[#F4EBD6] leading-relaxed">
              {dialogue.speech}
            </p>
            <div className="text-[10px] text-[#C9A45C] mt-2">
              {dialogue.speakerTitle} · Relation{' '}
              <span className={dialogue.relation >= 0 ? 'text-[#7CC26E]' : 'text-[#E07268]'}>
                {dialogue.relation >= 0 ? `+${dialogue.relation}` : dialogue.relation}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom-Right Vertical Dialogue Options Separated by Golden Hairlines */}
        <div
          className="rounded-lg border border-[#8A6D3F]/80 px-4 py-2"
          style={{ backgroundColor: 'rgba(20, 15, 11, 0.82)' }}
        >
          {dialogue.choices.map((ch, idx) => (
            <button
              key={ch.id}
              disabled={ch.disabled}
              onClick={() => onChoice(ch.id)}
              className={`w-full text-left py-2.5 px-2 text-xs text-[#F2E8D2] hover:text-[#FFF5DC] hover:bg-[#5E4521]/45 transition-colors cursor-pointer disabled:opacity-40 flex items-center justify-between gap-2 ${
                idx < dialogue.choices.length - 1 ? 'border-b border-[#9C7B42]/45' : ''
              }`}
            >
              <div>
                <div>{ch.label}</div>
                {ch.hint && <div className="text-[10px] text-[#C9A45C] mt-0.5">{ch.hint}</div>}
              </div>
              <span className="text-[#C9A45C] text-[10px] shrink-0">›</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
