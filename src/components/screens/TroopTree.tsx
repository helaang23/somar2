import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CULTURES } from '../../data/cultures';
import { TROOPS } from '../../data/troops';
import { helmStyle } from '../../data/forms';
import { troopForms } from '../../data/styleGuides';
import type { CultureId, TroopDef } from '../../data/types';
import { calculateUnitPower } from '../../game/combatMath';
import { num, t } from '../../i18n/translations';
import { useGame } from '../game';
import { Coin, Head, Stage, Tip, TurnButton } from '../kit';
import { CircleMedallion, GoldDivider, OrnateHeaderTab } from '../ui/Ornate';
import { TroopBadge } from '../ui/Marks';

const COL = 60;
const ROW = 78;
const NODE = 44;
interface Spot { d: TroopDef; x: number; y: number }
interface Tree { spots: Spot[]; lines: string[]; w: number; h: number }

/** Lays one family out: a rank per row, parents centred over the men they turn into. */
function plant(root: TroopDef, taken: Set<string>): Tree {
  const spots: Spot[] = [];
  const lines: string[] = [];
  let leaf = 0;
  const walk = (d: TroopDef, depth: number): number => {
    taken.add(d.id);
    const kids = d.upgradeTo.map((x) => TROOPS[x]).filter((x) => x && x.culture === d.culture && !taken.has(x.id));
    const y = depth * ROW + NODE / 2 + 2;
    const xs = kids.map((k) => (taken.has(k.id) ? NaN : walk(k, depth + 1))).filter((v) => !Number.isNaN(v));
    const x = xs.length ? (xs[0] + xs[xs.length - 1]) / 2 : leaf++ * COL + COL / 2;
    if (xs.length) {
      const from = y + NODE / 2 + 15;
      const mid = y + ROW - NODE / 2 - 8;
      lines.push(`M${x} ${from} V${mid}`);
      if (xs.length > 1) lines.push(`M${xs[0]} ${mid} H${xs[xs.length - 1]}`);
      xs.forEach((k) => lines.push(`M${k} ${mid} V${y + ROW - NODE / 2}`));
    }
    spots.push({ d, x, y });
    return x;
  };
  walk(root, 0);
  return { spots, lines, w: leaf * COL, h: Math.max(...spots.map((s) => s.y)) + NODE / 2 + 18 };
}
function forest(culture: CultureId): { main: Tree[]; rest: Tree[] } {
  const all = Object.values(TROOPS).filter((x) => x.culture === culture);
  const born = new Set(all.flatMap((x) => x.upgradeTo));
  const roots = all.filter((x) => !born.has(x.id));
  const taken = new Set<string>();
  const main = [...roots.filter((x) => x.branch === 'villager'), ...roots.filter((x) => x.branch === 'noble')].map((r) => plant(r, taken));
  return { main, rest: roots.filter((x) => !taken.has(x.id)).map((r) => plant(r, taken)) };
}

const Card: React.FC<{ d: TroopDef }> = ({ d }) => {
  const row = (k: string, v: React.ReactNode): React.ReactNode => <div className="flex justify-between gap-6"><span className="text-muted">{t(k)}</span><b className="text-right tabular-nums">{v}</b></div>;
  return (
    <div className="w-48">
      <b className="font-serif-display block text-[13px] leading-tight text-gold">{t(`troop.${d.id}`)}</b><span className="text-[11px] text-muted">{t(`arch.${d.archetype}`)} · {t('ui.tier', { n: d.tier })}</span>
      <GoldDivider className="my-1" />
      {row('st.hp', d.hp)}{row('st.armor', d.armor)}{row('st.skill', d.skill)}{row('st.damage', `${d.damage} ${t(`dmg.${d.damageType}`)}`)}{row('tree.weapon', t(`wkind.${d.weaponKind}`))}
      {d.hasShield && row('st.shieldHp', d.shieldHp)}{d.ammo > 0 && row('st.ammo', d.ammo)}{d.mounted && row('st.mountHp', d.mountHp)}{row('st.speed', num(d.speed, 1))}{row('party.power', num(calculateUnitPower(d), 1))}
      <GoldDivider className="my-1" />
      {row('tree.wage', <span className="inline-flex items-center gap-1"><Coin size={11} />{d.wage}</span>)}{d.upgradeTo.length > 0 && row('tree.train', <span className="inline-flex items-center gap-1"><Coin size={11} />{d.upgradeCost}</span>)}
    </div>
  );
};

const Family: React.FC<{ tree: Tree; pick: string; q: (d: TroopDef) => boolean; onPick: (id: string) => void }> = ({ tree, pick, q, onPick }) => (
  <div className="relative shrink-0" style={{ width: tree.w, height: tree.h }}>
    <svg width={tree.w} height={tree.h} className="absolute inset-0" aria-hidden="true"><path d={tree.lines.join(' ')} fill="none" stroke="#cfa04e" strokeOpacity={0.75} strokeWidth={1} shapeRendering="crispEdges" /></svg>
    {tree.spots.map(({ d, x, y }) => (
      <div key={d.id} className={`absolute -translate-x-1/2 ${q(d) ? '' : 'opacity-25'}`} style={{ left: x, top: y - NODE / 2 }}>
        <Tip body={<Card d={d} />}><button data-troop={d.id} aria-pressed={pick === d.id} aria-label={t(`troop.${d.id}`)} onClick={() => onPick(d.id)}><CircleMedallion size={NODE} on={pick === d.id} level={d.tier || undefined}><TroopBadge def={d} size={22} pips={false} /></CircleMedallion></button></Tip>
      </div>
    ))}
  </div>
);

/** Every road a recruit can take, with the man himself standing beside it. */
export const TroopTree: React.FC<{ culture: CultureId; q: string }> = ({ culture, q }) => {
  const { s, engine, studio } = useGame();
  const { main, rest } = useMemo(() => forest(culture), [culture]);
  const first = useMemo(() => Object.values(TROOPS).find((x) => x.culture === culture && x.archetype === 'shield' && x.tier === 4 && x.branch === 'common')?.id ?? main[0]?.spots[0]?.d.id, [culture]);
  const [pick, setPick] = useState(first);
  const d = TROOPS[pick]?.culture === culture ? TROOPS[pick] : TROOPS[first];
  const built = useRef(false);
  const cloth = s.kingdoms.find((k) => k.culture === culture)?.banner.primaryColor ?? CULTURES[culture].palette.clothTint;
  // The stage is lent for as long as the tree is open
  useEffect(() => { studio(true); return () => studio(false); }, []);
  useEffect(() => {
    if (!engine || !d) return;
    const look = { culture, clothColor: cloth, helmetStyle: helmStyle(troopForms(d).helm, d.helmetStyle), weaponKind: d.weaponKind, hasShield: d.hasShield, mounted: d.mounted, armorTier: Math.min(6, Math.max(1, d.tier)), forms: troopForms(d) };
    if (built.current) engine.updateStudio(look); else { built.current = true; engine.buildStudioScene(look); }
    engine.studioCamera('full', d.mounted ? 0.75 : 0.32);
  }, [engine, d?.id]);
  const hit = (x: TroopDef): boolean => !q.trim() || `${t(`troop.${x.id}`)} ${t(`arch.${x.archetype}`)}`.toLowerCase().includes(q.trim().toLowerCase());
  const kinds = [...new Map(main.flatMap((x) => x.spots).filter((x) => x.d.tier >= 3).sort((a, b) => b.d.tier - a.d.tier).map((x) => [x.d.archetype, x.d])).values()];
  return (
    <div className="relative isolate flex h-full min-h-0" data-tree-screen><div className="stage-warmth pointer-events-none absolute inset-0 -z-10" />
      <aside className="relative w-[34%] min-w-[220px] max-w-[440px] shrink-0" data-preview={d.id}>
        <Stage className="absolute inset-y-0 left-12 right-0 mb-14 mt-12 short:mb-11 short:mt-9" />
        <div className="absolute inset-x-0 top-1 flex justify-center px-2"><OrnateHeaderTab title={t(`troop.${d.id}`)} className="!min-w-0" /></div>
        <div className="solmar-scroll pointer-events-auto absolute bottom-2 left-2 top-14 flex flex-col gap-1.5 overflow-y-auto p-1 short:bottom-1 short:left-1 short:top-11" data-kinds>
          {kinds.map((x) => <button key={x.archetype} aria-label={t(`arch.${x.archetype}`)} title={t(`arch.${x.archetype}`)} onClick={() => setPick(x.id)} className={`medal h-10 w-10 shrink-0 short:h-9 short:w-9 ${d.archetype === x.archetype ? 'medal-on' : ''}`}><TroopBadge def={x} size={19} pips={false} /></button>)}
        </div>
        <div className="pointer-events-auto absolute bottom-2 left-1/2 -translate-x-1/2 short:bottom-1"><TurnButton /></div>
      </aside>
      <section className="hall solmar-scroll pointer-events-auto m-2 ml-0 min-w-0 flex-1 overflow-auto p-3 short:m-1 short:ml-0 short:p-2">
        <p className="mb-2 text-[11px] text-muted">{t('tree.pick')}</p>
        <div className="flex w-max items-start gap-5 short:gap-2">{main.map((x) => <Family key={x.spots[0].d.id} tree={x} pick={d.id} q={hit} onPick={setPick} />)}</div>
        {rest.length > 0 && <><Head className="mt-3">{t('tree.other')}</Head><div className="flex flex-wrap items-start gap-4">{rest.map((x) => <Family key={x.spots[0].d.id} tree={x} pick={d.id} q={hit} onPick={setPick} />)}</div></>}
      </section>
    </div>
  );
};
