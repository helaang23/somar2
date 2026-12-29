import React from 'react';
import { heroById, kingdomOf, townById } from '../core/gameState';
import type { ActiveBattleSetup, BannerConfig, CampaignState } from '../data/types';
import { HOUSE_WORDS, fullName } from '../data/nameGenerator';
import { house, msg, t } from '../i18n/core';
import { BannerCrest } from './ui/OrnatePrimitives';

interface Side { name: string; words: string; banner?: BannerConfig }

/** Whose banner stands on the other side: the lord leading it, or the house that holds the walls. */
function foeOf(s: CampaignState, setup: ActiveBattleSetup): Side {
  const p = s.mapParties.find((x) => x.id === setup.partyId);
  const place = setup.settlementId ? townById(s, setup.settlementId) : undefined;
  const lord = p?.heroId ? heroById(s, p.heroId) : undefined;
  const clan = s.nobleClans.find((c) => c.id === (lord?.clanId ?? (setup.isSiegeAttacker !== false ? place?.ownerClanId : undefined)));
  const realm = setup.enemyKingdom === 'bandit' ? undefined : kingdomOf(s, setup.enemyKingdom);
  const key = clan ? `words.${clan.id}` : '';
  return { name: lord ? msg(fullName(s, lord)) : clan ? house(clan.name) : realm ? t(`kingdom.${setup.enemyKingdom}`) : '', words: HOUSE_WORDS[key] ? t(key) : '', banner: realm?.banner };
}

/** The moment before a battle, while the field is being built: both banners and the words of the house opposite. */
export const BattleCurtain: React.FC<{ s: CampaignState; setup: ActiveBattleSetup; leaving: boolean }> = ({ s, setup, leaving }) => {
  const foe = foeOf(s, setup);
  return (
    <div data-curtain className={`pointer-events-none fixed inset-0 z-[70] flex flex-col items-center justify-center gap-5 bg-[#120E0A] px-6 text-center transition-opacity duration-500 short:gap-2 ${leaving ? 'opacity-0' : ''}`}>
      <div className="flex items-end justify-center gap-10 short:gap-6">
        <BannerCrest banner={s.hero.banner} width={74} height={95} />
        {foe.banner && <BannerCrest banner={foe.banner} width={74} height={95} />}
      </div>
      <h2 className="font-serif-display text-2xl font-bold text-[#F2D9A2] short:text-lg">{msg(setup.title)}</h2>
      {foe.name && <p className="text-sm text-[#CDBFA5]">{foe.name}</p>}
      {foe.words && <p data-words className="font-serif-display text-lg italic text-[#E8C56E] short:text-sm">“{foe.words}”</p>}
      <span className="animate-pulse text-xs text-[#B8AA92]">{t('ui.loading')}</span>
    </div>
  );
};
