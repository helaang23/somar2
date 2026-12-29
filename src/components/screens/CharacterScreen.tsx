import { Activity, Pencil, Sparkles, User } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { spendAttribute, spendFocus, takePerk } from '../../core/actions';
import { findItem } from '../../core/economy';
import { xpForLevel } from '../../core/gameState';
import { ATTRIBUTES, SKILLS, SKILL_MAP, learningRateForSkill, xpForNextSkillLevel } from '../../data/skills';
import type { FaceDNA, SkillId } from '../../data/types';
import { heroLook } from '../../game/characterEquipmentSync';
import type { StudioShot } from '../../game/SolmarEngine';
import { num, t } from '../../i18n/translations';
import { appearanceOf } from '../../three/faceDna';
import { FACE_TABS, FaceEditor, FaceTools, SHOT_OF, ShotBar, TAB_ICON, type FaceTab } from '../FaceEditor';
import { useGame } from '../game';
import { Bar, Btn, Head, HeroPortrait, Screen, Stage, Tab, Tip, Traits } from '../kit';
import { SkillGeometricIcon } from '../ui/OrnatePrimitives';

export const CharacterScreen: React.FC = () => {
  const g = useGame();
  const { s, act, engine } = g;
  const h = s.hero;
  const [pick, setPick] = useState<SkillId>('one_handed');
  const [edit, setEdit] = useState<FaceDNA | null>(null);
  const [tab, setTab] = useState<FaceTab>('shape');
  const [shot, setShot] = useState<StudioShot>('full');
  const shown = edit ? { ...h, appearance: appearanceOf(edit) } : h;
  const look = useMemo(() => heroLook(shown, findItem(s), { onFoot: true, portrait: !!edit, colors: { cloth: h.banner.primaryColor, trim: h.banner.secondaryColor } }), [edit, h.appearance, JSON.stringify(h.loadouts[h.activeLoadout])]);
  const [built, setBuilt] = useState(false);
  useEffect(() => { if (!engine) return; if (!built) { engine.buildStudioScene(look); setBuilt(true); } else engine.updateStudio(look); }, [engine, look]);
  const aim = (x: StudioShot): void => { setShot(x); engine?.studioCamera(x); };
  const sk = SKILL_MAP[pick];
  const st = h.skills[pick];
  const rate = learningRateForSkill(h.attributes[sk.attribute], st.focus, st.level);

  return (
    <Screen title={t('nav.character')} topic="character" clear icon={<User size={20} className="text-[#E0B866]" />} right={<><span className="text-xs tabular-nums text-[#E8C88A]">{t('char.points', { a: h.attributePoints, f: h.focusPoints })}</span><Btn small data-edit-face onClick={() => { if (edit) { act((d) => { d.hero.appearance = appearanceOf(edit); }, { k: 'char.faceSaved' }); setEdit(null); aim('full'); } else { setEdit({ ...h.appearance.dna }); aim('face'); } }}><Pencil size={12} />{t(edit ? 'char.saveFace' : 'char.editFace')}</Btn>{edit && <Btn small onClick={() => { setEdit(null); aim('full'); }}>{t('ui.cancel')}</Btn>}</>}>
      <div className="flex h-full min-h-0">
        {edit ? (
          <aside className="hall pointer-events-auto flex w-[340px] shrink-0 flex-col border-r border-[#7A6035] p-3 short:w-[270px] short:p-2">
            <div className="mb-1 flex">{FACE_TABS.map((x) => <Tab key={x} on={tab === x} title={t(`facetab.${x}`)} onClick={() => { setTab(x); aim(SHOT_OF[x]); }}>{TAB_ICON[x]}</Tab>)}</div>
            <Head right={<FaceTools dna={edit} culture={h.culture} set={setEdit} />}>{t(`facetab.${tab}`)}</Head>
            <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto pr-1"><FaceEditor tab={tab} dna={edit} set={setEdit} name={h.name} genderLocked /></div>
          </aside>
        ) : (
          <aside className="hall solmar-scroll pointer-events-auto w-[33%] min-w-[270px] max-w-[440px] overflow-y-auto border-r border-[#7A6035] p-3 short:p-2">
            <div className="mb-2 flex gap-3">
              <HeroPortrait hero={h} w={64} />
              <div className="min-w-0 flex-1"><b className="font-serif-display trunc block text-sm text-[#F2D9A2]">{h.name}</b><div className="trunc text-[11px] text-[#B8AA92]">{t(h.title)} · {t(`culture.${h.culture}`)} · {t('ui.years', { n: h.appearance.age })}</div><div className="mt-1 flex justify-between text-[11px]"><span>{t('char.level', { n: h.level })}</span><span className="tabular-nums">{num(h.xp)}/{num(xpForLevel(h.level))}</span></div><Bar v={h.xp} max={xpForLevel(h.level)} label={t('char.level', { n: h.level })} /><div className="mt-1.5"><Traits traits={h.traits} all /></div></div>
            </div>
            {ATTRIBUTES.map((a) => (
              <div key={a.id} className="mb-1.5">
                <div className="flex items-center gap-2"><Tip body={t(`attr.${a.id}.d`)}><b className="font-serif-display text-xs text-[#E8C88A]">{t(`attr.${a.id}`)}</b></Tip><span className="text-xs tabular-nums">{h.attributes[a.id]}</span><span className="h-px flex-1 bg-[#5B4728]" />{h.attributePoints > 0 && <button data-attr={a.id} onClick={() => act((d) => spendAttribute(d, a.id))} aria-label={t('char.addAttr', { a: `@attr.${a.id}` })} className="btn-solmar-primary h-6 w-6 rounded text-sm leading-none">+</button>}</div>
                <div className="mt-0.5 grid grid-cols-3 gap-1 short:grid-cols-2">
                  {SKILLS.filter((k) => k.attribute === a.id).map((k) => {
                    const v = h.skills[k.id];
                    const free = k.perks.some((p) => v.level >= p.levelReq && !v.unlockedPerks.includes(p.id));
                    return (
                      <button key={k.id} data-skill={k.id} aria-pressed={pick === k.id} onClick={() => setPick(k.id)} className={`plate plate-hover relative flex min-w-0 items-center gap-1.5 rounded p-1 text-left ${pick === k.id ? 'plate-on' : ''}`}>
                        <SkillGeometricIcon icon={k.icon} size={22} /><span className="min-w-0 flex-1"><span className="trunc block text-[11px] leading-tight">{t(`skill.${k.id}`)}</span><span className="text-[11px] tabular-nums text-[#F2D9A2]">{v.level}</span><i className="ml-1 text-[9px] not-italic text-[#E0B866]">{'●'.repeat(v.focus)}</i></span>{free && <Sparkles size={11} className="absolute right-0.5 top-0.5 text-[#FFE39A]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>
        )}
        <Stage className="relative min-w-0 flex-1"><div className="absolute inset-x-1 bottom-2 flex justify-center"><ShotBar shot={shot} set={aim} /></div></Stage>
        {!edit && (
          <aside className="hall solmar-scroll pointer-events-auto w-[27%] min-w-[228px] max-w-[360px] overflow-y-auto border-l border-[#7A6035] p-3 short:p-2">
            <div className="flex items-center gap-2"><SkillGeometricIcon icon={sk.icon} size={34} /><div className="min-w-0"><b className="font-serif-display trunc block text-sm text-[#F2D9A2]">{t(`skill.${pick}`)}</b><span className="text-[11px] text-[#B8AA92]">{t('char.level', { n: st.level })}</span></div></div>
            <p className="my-1.5 text-[11px] leading-snug text-[#CDBFA5]">{t(`skill.${pick}.d`)}</p>
            <div className="flex justify-between text-[11px] tabular-nums"><span>{t('char.next')}</span><span>{num(st.xp)}/{num(xpForNextSkillLevel(st.level))}</span></div><Bar v={st.xp} max={xpForNextSkillLevel(st.level)} label={t('char.next')} />
            <Tip block body={t('char.rate.d')}><div className="mt-1.5 flex items-center justify-between text-xs"><span className="flex items-center gap-1 text-[#B8AA92]"><Activity size={12} />{t('char.rate')}</span><b className="tabular-nums">×{num(rate, 2)}</b></div></Tip>
            <div className="my-1.5 flex items-center justify-between text-xs"><span className="text-[#B8AA92]">{t('char.focus')} <span className="text-[#E0B866]">{'●'.repeat(st.focus)}{'○'.repeat(5 - st.focus)}</span></span><Btn small data-focus disabled={h.focusPoints <= 0 || st.focus >= 5} onClick={() => act((d) => spendFocus(d, pick))}>{t('char.addFocus')}</Btn></div>
            <Head className="mt-2">{t('char.perks')}</Head>
            <p className="mb-1.5 text-[11px] text-[#B8AA92]">{t('char.pair')}</p>
            {[...new Set(sk.perks.map((p) => p.levelReq))].map((rung) => {
              const pair = sk.perks.filter((p) => p.levelReq === rung);
              const taken = pair.find((p) => st.unlockedPerks.includes(p.id));
              const can = st.level >= rung;
              return (
                <div key={rung} data-rung={rung} className={`mb-1.5 flex gap-1.5 ${can ? '' : 'opacity-60'}`}>
                  <span className="flex w-8 shrink-0 items-center justify-center rounded bg-black/40 text-[11px] font-bold tabular-nums text-[#E8C88A]">{rung}</span>
                  <div className="min-w-0 flex-1 space-y-1">
                    {pair.map((p) => (
                      <button key={p.id} type="button" data-perk={p.id} disabled={!can || !!taken} onClick={() => act((d) => takePerk(d, pick, p.id))} className={`plate block w-full rounded p-1.5 text-left ${taken === p ? 'plate-on' : taken ? 'opacity-45' : can ? 'plate-hover border-[#C9A45C]' : ''}`}>
                        <span className="flex items-baseline justify-between gap-1.5"><b className="text-xs">{t(`perk.${p.id}`)}</b>{taken === p ? <span className="num-up shrink-0">✔</span> : <span className="shrink-0 text-[11px] text-[#9CC0E6]">{t(`perkrole.${p.role}`)}</span>}</span>
                        <span className="block text-[11px] leading-snug text-[#CDBFA5]">{perkText(p.statKey, p.value)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </aside>
        )}
      </div>
    </Screen>
  );
};
export const perkText = (key: string, v: number): string => t(`eff.${key}`, { v: Math.abs(v) < 1 ? `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%` : `${v > 0 ? '+' : '−'}${Math.abs(v)}` });
