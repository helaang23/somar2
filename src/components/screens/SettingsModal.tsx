import { RotateCcw } from 'lucide-react';
import React, { useState } from 'react';
import { RULE_PRESETS, withRule } from '../../core/rules';
import type { CampaignRules, GameSettings, QualityPreset, RulePreset } from '../../data/types';
import { MARKS } from '../ui/Marks';
import { num, t } from '../../i18n/translations';
import { useGame } from '../game';
import { Btn, HelpButton, Modal, Range, Tab } from '../kit';
import { LanguageSwitch, SaveList } from './MainMenu';

const Row: React.FC<{ k: string; d?: string; children: React.ReactNode }> = ({ k, d, children }) => (
  <div className="flex items-center justify-between gap-3 border-b border-line/50 py-2 short:py-1.5"><div className="min-w-0 flex-1"><div className="text-[13px] text-main short:text-xs">{k}</div>{d && <div className="text-[11px] leading-snug text-muted">{d}</div>}</div><div className="flex w-[46%] shrink-0 items-center justify-end gap-2">{children}</div></div>
);
const Toggle: React.FC<{ on: boolean; set: (v: boolean) => void; label: string }> = ({ on, set, label }) => (
  <button role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} className={`relative h-6 w-11 rounded-full border ${on ? 'border-gold bg-on' : 'border-line bg-ink'}`}><span className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-[#F0E4CE] transition-[left] ${on ? 'left-[21px]' : 'left-0.5'}`} /></button>
);
const Pick = <T extends string | number>({ opts, cur, set, show }: { opts: readonly T[]; cur: T; set: (v: T) => void; show: (v: T) => string }): React.ReactElement => (
  <div className="flex flex-wrap justify-end gap-1">{opts.map((o) => <button key={o} aria-pressed={o === cur} onClick={() => set(o)} className={`plate plate-hover min-h-7 rounded px-2 text-[11px] ${o === cur ? 'plate-on font-semibold' : ''}`}>{show(o)}</button>)}</div>
);

/** The rules of the world, the same panel before a campaign and during it. */
export const RulesPanel: React.FC<{ rules: CampaignRules; set: (r: CampaignRules) => void; running?: boolean }> = ({ rules, set, running }) => {
  const pct = (v: number): string => `${Math.round(v * 100)}%`;
  const put = <K extends keyof CampaignRules>(k: K, v: CampaignRules[K]): void => set(withRule(rules, k, v));
  return (
    <div data-rules>
      <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(['freebooter', 'warrior', 'bannerlord', 'custom'] as RulePreset[]).map((p) => (
          <button key={p} data-preset={p} disabled={p === 'custom'} aria-pressed={rules.preset === p} onClick={() => p !== 'custom' && set({ ...RULE_PRESETS[p], ironman: rules.ironman })} className={`plate plate-hover rounded p-2 text-left ${rules.preset === p ? 'plate-on' : ''} ${p === 'custom' && rules.preset !== 'custom' ? 'opacity-55' : ''}`}>
            <div className="flex items-center gap-1.5"><span className="shrink-0">{MARKS[p]}</span><b className="font-serif-display trunc text-xs text-main">{t(`preset.${p}`)}</b></div>
            <div className="mt-0.5 text-[11px] leading-snug text-soft">{t(`preset.${p}.d`)}</div>
          </button>
        ))}
      </div>
      <Row k={t('rule.damageToPlayer')} d={t('rule.damageToPlayer.d')}><Pick opts={[1, 0.75, 0.5, 0.25] as const} cur={rules.damageToPlayer} set={(v) => put('damageToPlayer', v)} show={pct} /></Row>
      <Row k={t('rule.damageToFriends')} d={t('rule.damageToFriends.d')}><Pick opts={[1, 0.75, 0.5] as const} cur={rules.damageToFriends} set={(v) => put('damageToFriends', v)} show={pct} /></Row>
      <Row k={t('rule.combatAI')} d={t('rule.combatAI.d')}><Pick opts={['normal', 'veteran', 'master'] as const} cur={rules.combatAI} set={(v) => put('combatAI', v)} show={(v) => t(`ai.${v}`)} /></Row>
      <Row k={t('rule.blocking')} d={t('rule.blocking.d')}><Pick opts={['manual', 'auto'] as const} cur={rules.blocking} set={(v) => put('blocking', v)} show={(v) => t(`block.${v}`)} /></Row>
      <Row k={t('rule.friendlyFire')} d={t('rule.friendlyFire.d')}><Pick opts={[0, 0.5, 1] as const} cur={rules.friendlyFire} set={(v) => put('friendlyFire', v)} show={(v) => (v ? pct(v) : t('ui.off'))} /></Row>
      <Row k={t('rule.recruitment')} d={t('rule.recruitment.d')}><Pick opts={['hard', 'medium', 'easy'] as const} cur={rules.recruitment} set={(v) => put('recruitment', v)} show={(v) => t(`recruit.${v}`)} /></Row>
      <Row k={t('rule.mapSpeedBonus')} d={t('rule.mapSpeedBonus.d')}><Pick opts={[0, 0.05, 0.1] as const} cur={rules.mapSpeedBonus} set={(v) => put('mapSpeedBonus', v)} show={(v) => `+${pct(v)}`} /></Row>
      <Row k={t('rule.heroDeath')} d={t('rule.heroDeath.d')}><Pick opts={['disabled', 'reduced', 'realistic'] as const} cur={rules.heroDeath} set={(v) => put('heroDeath', v)} show={(v) => t(`death.${v}`)} /></Row>
      <Row k={t('rule.ironman')} d={t(running ? 'rule.ironmanLocked' : 'rule.ironman.d')}><Toggle on={rules.ironman} set={(v) => !running && put('ironman', v)} label={t('rule.ironman')} /></Row>
    </div>
  );
};

type Section = 'game' | 'rules' | 'battle' | 'sound' | 'video' | 'control' | 'save';
export const SettingsModal: React.FC<{ live: boolean; inBattle: boolean; onClose: () => void; onLoad: (slot: number) => void; onSave: (slot: number) => void; onMenu: () => void; onTutorial: () => void; onEncyclopedia: () => void }> = ({ live, inBattle, onClose, onLoad, onSave, onMenu, onTutorial, onEncyclopedia }) => {
  const g = useGame();
  const { settings: v, setSettings: set } = g;
  const [tab, setTab] = useState<Section>('game');
  const vol = (k: 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambienceVolume' | 'voiceVolume'): React.ReactNode => <Row k={t(`set.${k}`)}><Range v={v[k]} on={(n) => set({ [k]: n })} label={t(`set.${k}`)} /><span className="w-9 text-right text-[11px] tabular-nums">{Math.round(v[k] * 100)}%</span></Row>;
  const flag = (k: { [K in keyof GameSettings]: GameSettings[K] extends boolean ? K : never }[keyof GameSettings], d = false): React.ReactNode => <Row k={t(`set.${k}`)} d={d ? t(`set.${k}.d`) : undefined}><Toggle on={v[k]} set={(n) => set({ [k]: n })} label={t(`set.${k}`)} /></Row>;
  const tabs: Section[] = live ? ['game', 'rules', 'battle', 'sound', 'video', 'control', 'save'] : ['game', 'battle', 'sound', 'video', 'control'];
  return (
    <Modal title={t(live ? 'set.pause' : 'set.title')} onClose={onClose} wide name="settings">
      <div className="solmar-scroll -mt-2 mb-2 flex items-center overflow-x-auto border-b border-line/60">{tabs.map((x) => <Tab key={x} id={`set-${x}`} on={tab === x} onClick={() => setTab(x)}>{t(`set.tab.${x}`)}</Tab>)}<span className="ml-auto"><HelpButton topic="settings" /></span></div>
      {tab === 'game' && (
        <>
          <Row k={t('set.language')} d={t('set.language.d')}><LanguageSwitch /></Row>
          {flag('autoTimeCycle', true)}
          {!v.autoTimeCycle && <Row k={t('set.timeMood')}><Pick opts={['dawn', 'daylight', 'golden', 'sunset', 'night'] as const} cur={v.timeMood} set={(timeMood) => set({ timeMood })} show={(m) => t(`mood.${m}`)} /></Row>}
          {flag('warSailsNaval', true)}{flag('showTelemetry', true)}
          {live && !inBattle && <Row k={t('set.tutorial')} d={t('set.tutorial.d')}><Btn small onClick={onTutorial}><RotateCcw size={12} />{t('set.replay')}</Btn></Row>}
          <Row k={t('menu.guide')}><Btn small onClick={onEncyclopedia} disabled={inBattle}>{t('ui.open')}</Btn></Row>
          <div className="mt-3 flex flex-wrap justify-end gap-2">{live && <Btn onClick={onMenu}>{t('set.toMenu')}</Btn>}<Btn primary onClick={onClose}>{t(live ? 'set.resume' : 'ui.close')}</Btn></div>
        </>
      )}
      {tab === 'rules' && <RulesPanel running rules={g.s.rules} set={(r) => g.act((d) => { d.rules = { ...r, ironman: d.rules.ironman }; })} />}
      {tab === 'battle' && (
        <>
          <Row k={t('set.battleSize')} d={t('set.battleSize.d')}><Pick opts={[0, 40, 60, 80, 100, 200, 300, 500, 750, 1000] as const} cur={v.battleSize} set={(battleSize) => set({ battleSize })} show={(n) => (n ? num(n) : t('set.auto'))} /></Row>
          <Row k={t('set.waveRule')} d={t('set.waveRule.d')}><Pick opts={[3, 4, 5, 'unlimited'] as const} cur={v.waveRule} set={(waveRule) => set({ waveRule })} show={(n) => (n === 'unlimited' ? '∞' : `${n}`)} /></Row>
          <Row k={t('set.spawnPriority')} d={t('set.spawnPriority.d')}><Pick opts={['balanced', 'high', 'low', 'proportional'] as const} cur={v.spawnPriority} set={(spawnPriority) => set({ spawnPriority })} show={(n) => t(`spawn.${n}`)} /></Row>
          {flag('orderOfBattle', true)}{flag('showSquadBanners')}{flag('showTelemetry', true)}
        </>
      )}
      {tab === 'sound' && <>{flag('muted')}{vol('masterVolume')}{vol('musicVolume')}{vol('sfxVolume')}{vol('ambienceVolume')}{vol('voiceVolume')}{flag('npcVoice', true)}{flag('autoAdvance', true)}{flag('showMusicBadge', true)}</>}
      {tab === 'video' && (
        <>
          <Row k={t('set.quality')} d={t('set.quality.d')}><Pick opts={['auto', 'low', 'medium', 'high', 'ultra'] as readonly QualityPreset[]} cur={v.quality} set={(quality) => set({ quality })} show={(q) => t(`quality.p.${q}`)} /></Row>
          <Row k={t('set.brightness')}><Range v={v.brightness} min={0.7} max={1.6} step={0.05} on={(brightness) => set({ brightness })} label={t('set.brightness')} /><span className="w-9 text-right text-[11px] tabular-nums">{Math.round(v.brightness * 100)}%</span></Row>
          <Row k={t('set.fpsTarget')}><Pick opts={[30, 60] as const} cur={v.fpsTarget} set={(fpsTarget) => set({ fpsTarget })} show={(n) => `${n} FPS`} /></Row>
          <Row k={t('set.grassDensity')}><Range v={v.grassDensity} max={1.5} step={0.05} on={(grassDensity) => set({ grassDensity })} label={t('set.grassDensity')} /></Row>
          <Row k={t('set.windStrength')}><Range v={v.windStrength} max={2} step={0.05} on={(windStrength) => set({ windStrength })} label={t('set.windStrength')} /></Row>
          <Row k={t('set.toneMap')} d={t('set.toneMap.d')}><Pick opts={['aces', 'filmic'] as const} cur={v.toneCurve} set={(toneCurve) => set({ toneCurve })} show={(c) => (c === 'aces' ? 'ACES' : 'Filmic')} /></Row>
          {flag('csmShadows')}{flag('bloom')}{flag('volumetricLight')}{flag('colorGrading')}{flag('planarReflections')}{flag('dustMotes')}{flag('forceProcedural', true)}
        </>
      )}
      {tab === 'control' && <>{flag('forceMobileHud', true)}{flag('leftHanded')}{flag('simpleTapAttack', true)}<Row k={t('set.look')}><Range v={v.lookSensitivity} min={0.4} max={2} step={0.05} on={(lookSensitivity) => set({ lookSensitivity })} label={t('set.look')} /></Row><Row k={t('set.stick')}><Range v={v.hudElements.joystick.scale} min={0.7} max={1.4} step={0.05} on={(scale) => set({ hudElements: { ...v.hudElements, joystick: { ...v.hudElements.joystick, scale } } })} label={t('set.stick')} /></Row><Row k={t('set.buttons')}><Range v={v.hudElements.attack.opacity} min={0.3} max={1} step={0.05} on={(opacity) => set({ hudElements: { ...v.hudElements, attack: { ...v.hudElements.attack, opacity } } })} label={t('set.buttons')} /></Row></>}
      {tab === 'save' && (inBattle ? <p className="p-4 text-center text-sm text-soft">{t('save.notNow')}</p> : <><p className="mb-2 text-xs text-soft">{t(g.s.rules.ironman ? 'save.ironman' : 'save.note')}</p><SaveList onLoad={onLoad} onSave={onSave} ironman={g.s.rules.ironman} /></>)}
    </Modal>
  );
};
