import { Activity, Pencil, Sparkles } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { Bar, Btn, Head, Screen, Stage, Tab, Tip, Traits, TurnButton } from '../kit';
import { CircleMedallion, GoldDivider } from '../ui/Ornate';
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
  useEffect(() => { if (!engine) return; if (!built) { engine.buildStudioScene(look); setBuilt(true); } else engine.updateStudio(look); if (!edit) engine.studioCamera('full', -0.42); }, [engine, look]);
  const aim = (x: StudioShot): void => { setShot(x); engine?.studioCamera(x, x === 'full' && !edit ? -0.42 : undefined); };
  const sk = SKILL_MAP[pick];
  const st = h.skills[pick];
  const rate = learningRateForSkill(h.attributes[sk.attribute], st.focus, st.level);

  const ribbon = useRef<HTMLDivElement>(null);
  const rungs = [...new Set(sk.perks.map((p) => p.levelReq))];
  // Opens at the rung the hero has reached
  useEffect(() => { const el = ribbon.current; if (el) el.scrollLeft = Math.max(0, rungs.filter((r) => r <= st.level).length - 1) * RUNG; }, [pick, edit]);
  const saveFace = (): void => { if (!edit) { setEdit({ ...h.appearance.dna }); aim('face'); return; } act((d) => { d.hero.appearance = appearanceOf(edit); }, { k: 'char.faceSaved' }); setEdit(null); aim('full'); };

  return (
    <Screen title={h.name} topic="character" clear right={<>{edit && <Btn small onClick={() => { setEdit(null); aim('full'); }}>{t('ui.cancel')}</Btn>}<Btn small primary={!!edit} data-edit-face onClick={saveFace}><Pencil size={12} />{t(edit ? 'char.saveFace' : 'char.editFace')}</Btn></>}>
      <div className="relative isolate flex h-full min-h-0"><div className="stage-warmth pointer-events-none absolute inset-0 -z-10" />
        {edit ? (
          <>
            <aside className="hall pointer-events-auto m-2 flex w-[340px] shrink-0 flex-col p-3 short:m-1 short:w-[270px] short:p-2">
              <div className="mb-1 flex">{FACE_TABS.map((x) => <Tab key={x} on={tab === x} title={t(`facetab.${x}`)} onClick={() => { setTab(x); aim(SHOT_OF[x]); }}>{TAB_ICON[x]}</Tab>)}</div>
              <Head right={<FaceTools dna={edit} culture={h.culture} set={setEdit} />}>{t(`facetab.${tab}`)}</Head>
              <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto pr-1"><FaceEditor tab={tab} dna={edit} set={setEdit} name={h.name} culture={h.culture} genderLocked /></div>
            </aside>
            <div className="relative min-w-0 flex-1"><Stage className="absolute inset-0" /><div className="absolute inset-x-1 bottom-2 flex justify-center"><ShotBar shot={shot} set={aim} /></div></div>
          </>
        ) : (
          <>
            <aside className="hall pointer-events-auto m-2 mr-0 flex w-[37%] max-w-[560px] shrink-0 flex-col p-2.5 short:m-1 short:mr-0 short:w-[320px] short:p-1.5" data-skills>
              <div className="flex shrink-0 items-center gap-2 pb-1 text-[11px]"><b className="shrink-0">{t('char.level', { n: h.level })}</b><Bar v={h.xp} max={xpForLevel(h.level)} h={5} label={t('char.level', { n: h.level })} /><span className="shrink-0 tabular-nums text-muted">{num(h.xp)}/{num(xpForLevel(h.level))}</span></div>
              <div className="shrink-0 pb-1 text-[11px] tabular-nums text-gold">{t('char.pointsShort', { a: h.attributePoints, f: h.focusPoints })}</div>
              <GoldDivider className="shrink-0" />
              <div className="solmar-scroll grid min-h-0 flex-1 auto-rows-[minmax(41px,1fr)] gap-1 overflow-y-auto pt-1.5">
                {ATTRIBUTES.map((a) => (
                  <div key={a.id} className="grid grid-cols-[62px_repeat(4,minmax(0,1fr))] gap-1 short:grid-cols-[56px_repeat(4,minmax(0,1fr))]">
                    <div className="relative flex min-w-0 flex-col justify-center border-r border-gold/40 bg-gradient-to-r from-gold/15 to-transparent pl-1.5 pr-1">
                      <Tip side="right" body={<><b className="font-serif-display text-gold">{t(`attr.${a.id}`)}</b><br />{t(`attr.${a.id}.d`)}</>}><span className="min-w-0"><span className="trunc block text-[10px] leading-tight text-soft">{t(`attr.${a.id}`)}</span><b className="font-serif-display block text-base leading-tight text-gold short:text-sm">{h.attributes[a.id]}</b></span></Tip>
                      {h.attributePoints > 0 && <button data-attr={a.id} onClick={() => act((d) => spendAttribute(d, a.id))} aria-label={t('char.addAttr', { a: `@attr.${a.id}` })} className="btn-solmar-primary !absolute bottom-1 right-1 h-5 w-5 text-xs leading-none">+</button>}
                    </div>
                    {SKILLS.filter((k) => k.attribute === a.id).map((k) => {
                      const v = h.skills[k.id];
                      const free = k.perks.some((p) => v.level >= p.levelReq && !v.unlockedPerks.some((u) => k.perks.find((q) => q.id === u)?.levelReq === p.levelReq));
                      return (
                        <button key={k.id} data-skill={k.id} aria-pressed={pick === k.id} aria-label={`${t(`skill.${k.id}`)} ${v.level}`} title={t(`skill.${k.id}`)} onClick={() => setPick(k.id)} className={`plate plate-hover skill-tile relative min-w-0 overflow-hidden ${pick === k.id ? 'plate-on' : ''}`}>
                          <span className="absolute inset-0 flex items-center justify-center pb-0.5 opacity-70 min-[1200px]:pb-4"><SkillGeometricIcon icon={k.icon} size={30} color={pick === k.id ? '#d8a449' : '#9a8a6c'} /></span>
                          <b className="absolute right-1 top-0.5 text-[13px] leading-none tabular-nums">{v.level}</b>
                          <span className="absolute bottom-1 left-1 flex gap-[2px] min-[1200px]:bottom-auto min-[1200px]:top-1" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={`h-2.5 w-[3px] ${i < v.focus ? 'bg-gold' : 'bg-white/12'}`} />)}</span>
                          {free && <Sparkles size={11} className="absolute bottom-0.5 right-0.5 text-lit" />}
                          <span className="trunc absolute inset-x-1 bottom-1 hidden text-center text-[11px] text-soft min-[1200px]:block">{t(`skill.${k.id}`)}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </aside>
            <section className="pointer-events-auto relative m-2 flex min-w-0 flex-1 flex-col short:m-1" data-perks>
              <div className="smoke-glass shrink-0 px-3 py-2 short:px-2 short:py-1">
                <div className="flex items-center gap-2.5"><CircleMedallion size={38} on><SkillGeometricIcon icon={sk.icon} size={22} /></CircleMedallion><div className="min-w-0 flex-1"><div className="flex items-baseline gap-2"><b className="font-serif-display trunc text-base text-gold short:text-sm">{t(`skill.${pick}`)}</b><b className="tabular-nums">{st.level}</b></div><Bar v={st.xp} max={xpForNextSkillLevel(st.level)} h={4} label={t('char.next')} /></div><Btn small data-focus disabled={h.focusPoints <= 0 || st.focus >= 5} onClick={() => act((d) => spendFocus(d, pick))} aria-label={t('char.addFocus')}><span className="flex gap-[2px]">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={`h-3 w-[3px] ${i < st.focus ? 'bg-gold' : 'bg-white/20'}`} />)}</span>+</Btn></div>
                <div className="mt-1 flex items-center justify-between gap-3 text-[11px] text-muted"><div className="min-w-0 flex-1 short:hidden"><p className="clamp2 leading-snug">{t(`skill.${pick}.d`)}</p></div><span className="hidden tabular-nums short:block">{num(st.xp)}/{num(xpForNextSkillLevel(st.level))}</span><Tip className="shrink-0" body={t('char.rate.d')}><span className="flex items-center gap-1 whitespace-nowrap"><Activity size={12} />{t('char.rate')} <b className="tabular-nums text-main">×{num(rate, 2)}</b></span></Tip></div>
              </div>
              <div ref={ribbon} className="solmar-scroll relative mt-1.5 min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
                <div className="relative mx-0 flex h-full max-h-[430px]" style={{ width: rungs.length * RUNG + 40 }}>
                  <BrushRibbon reached={(rungs.filter((r) => r <= st.level).length * RUNG - RUNG / 2 + 20) / (rungs.length * RUNG + 40)} />
                  {rungs.map((rung) => {
                    const pair = sk.perks.filter((p) => p.levelReq === rung);
                    const taken = pair.find((p) => st.unlockedPerks.includes(p.id));
                    const can = st.level >= rung;
                    const card = (p: (typeof pair)[number] | undefined): React.ReactNode => p && (
                      <button key={p.id} type="button" data-perk={p.id} disabled={!can || !!taken} onClick={() => act((d) => takePerk(d, pick, p.id))} className={`perk-card solmar-scroll flex min-h-0 flex-1 flex-col overflow-y-auto p-2 text-left ${taken === p ? 'perk-taken' : taken ? 'opacity-50' : can ? 'perk-open' : 'perk-far'}`}>
                        <span className="mb-0.5 flex w-full items-baseline justify-between gap-1"><b className="font-serif-display text-[11px] leading-tight text-main">{t(`perk.${p.id}`)}</b>{taken === p && <span className="num-up shrink-0">✔</span>}</span>
                        <span className="block text-[11px] leading-snug text-soft">{perkText(p.statKey, p.value)}</span><span className="block text-[10px] text-muted">{t(`perkrole.${p.role}`)}</span>
                      </button>
                    );
                    return <div key={rung} data-rung={rung} className="relative flex flex-col gap-1 px-1 py-1" style={{ width: RUNG }}>{card(pair[0])}<span className={`flex h-5 shrink-0 items-center justify-center gap-1 text-[11px] font-bold tabular-nums ${can ? 'shade text-main' : 'text-muted'}`}><i className={`h-2 w-2 rotate-45 border border-gold ${can ? 'bg-gold' : 'bg-ink'}`} />{rung}</span>{card(pair[1])}</div>;
                  })}
                </div>
              </div>
            </section>
            <div className="relative w-[24%] min-w-[150px] shrink-0">
              <Stage className="absolute inset-x-0 bottom-12 top-9" />
              <div className="pointer-events-auto absolute right-2 top-2"><Traits traits={h.traits} all /></div>
              <div className="pointer-events-auto absolute bottom-2 left-1/2 -translate-x-1/2"><TurnButton /></div>
            </div>
          </>
        )}
      </div>
    </Screen>
  );
};
const RUNG = 138;
/** Amber laid down with a dry brush: bright as far as the hero has come, thinning out to the right. */
const BrushRibbon: React.FC<{ reached: number }> = ({ reached }) => (
  <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-[14%] h-[72%] w-full" aria-hidden="true">
    <defs>
      <linearGradient id="brush-a"><stop offset="0" stopColor="#d8963a" stopOpacity={0.62} /><stop offset={Math.max(0.02, reached)} stopColor="#c98730" stopOpacity={0.55} /><stop offset={Math.min(1, reached + 0.07)} stopColor="#8a6228" stopOpacity={0.2} /><stop offset="1" stopColor="#6b4d22" stopOpacity={0} /></linearGradient>
      <linearGradient id="brush-b"><stop offset="0" stopColor="#f0bd66" stopOpacity={0.5} /><stop offset={Math.max(0.02, reached)} stopColor="#e2a848" stopOpacity={0.3} /><stop offset={Math.min(1, reached + 0.05)} stopColor="#e2a848" stopOpacity={0} /></linearGradient>
    </defs>
    <path d="M0 9 Q120 3 260 8 T560 6 T1000 14 L1000 88 Q820 96 600 91 T240 95 T0 90Z" fill="url(#brush-a)" />
    {STROKES.map(([y, h, x, w], i) => <path key={i} d={`M${x} ${y} q${w / 2} ${i % 2 ? -2.4 : 2.2} ${w} 0 l-3 ${h} q${-w / 2} ${i % 3 ? 1.8 : -1.6} ${-w + 5} 0Z`} fill={i % 3 === 0 ? '#1a120a' : 'url(#brush-b)'} opacity={i % 3 === 0 ? 0.2 : 0.8} />)}
  </svg>
);
const STROKES: [number, number, number, number][] = Array.from({ length: 34 }, (_, i) => [8 + ((i * 37) % 82), 0.8 + ((i * 13) % 5) * 0.55, (i * 61) % 240 - 10, 240 + ((i * 97) % 560)]);
export const perkText = (key: string, v: number): string => t(`eff.${key}`, { v: Math.abs(v) < 1 ? `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%` : `${v > 0 ? '+' : '−'}${Math.abs(v)}` });
