import { BookOpen, Heart, MapPin, Search } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { peopleOf, whereIs } from '../../core/dialogue';
import { RELATION_FOR_COURTSHIP, affinity, canCourt, clanLeaderOf, courtSteps, dowry } from '../../core/dynasty';
import { findItem } from '../../core/economy';
import { atWar, heroById, kingdomOf } from '../../core/gameState';
import { realmPower } from '../../core/kingdom';
import { POLICY_MAP } from '../../core/policies';
import { CULTURES, MINOR_CLANS } from '../../data/cultures';
import { HOUSE_WORDS, fullName, shortName } from '../../data/nameGenerator';
import { SHIP_LIST } from '../../data/naval';
import { RULER_CREED } from '../../i18n/court';
import { ITEMS } from '../../data/items';
import { TROOPS } from '../../data/troops';
import type { ChronicleKind, CultureId, NpcHero } from '../../data/types';
import { calculateUnitPower } from '../../game/combatMath';
import { house, msg, num, t } from '../../i18n/translations';
import { useGame } from '../game';
import { ItemTile } from '../ItemIcon';
import { BannerCrest, Bar, Btn, Empty, Head, NpcPortrait, RelationBar, Screen, Stat, Tab, Traits } from '../kit';
import { PlaceBanner, TroopBadge } from '../ui/Marks';
import { GuidePages } from './HelpDrawer';
import { ItemCard } from './InventoryScreen';
import { Effects, realmName } from './KingdomScreen';
import { ShipArt } from './TownScreens';

type View = 'guide' | 'nobles' | 'realms' | 'troops' | 'places' | 'items' | 'heraldry' | 'clans' | 'ships' | 'chronicle';
const VIEWS: View[] = ['guide', 'nobles', 'clans', 'realms', 'troops', 'places', 'items', 'ships', 'chronicle', 'heraldry'];
const PAGE = 60;
const KINDS: (ChronicleKind | 'all')[] = ['all', 'war', 'peace', 'siege', 'capture', 'battle', 'marriage', 'tournament', 'realm', 'death'];
type Filter = 'all' | 'unmarried' | 'ruler' | 'companion' | 'notable';
const CULTURE_IDS = Object.keys(CULTURES) as CultureId[];

export const EncyclopediaScreen: React.FC = () => {
  const g = useGame();
  const { s, arg } = g;
  const [head, sub] = (arg ?? '').split(':');
  const [tab, setTab] = useState<View>(VIEWS.includes(head as View) ? (head as View) : head === 'hero' ? 'nobles' : 'nobles');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>(sub === 'unmarried' ? 'unmarried' : 'all');
  const [culture, setCulture] = useState<CultureId | 'all'>('all');
  const [pick, setPick] = useState<string | null>(head === 'hero' ? sub : null);
  const [shown, setShown] = useState(PAGE);
  const [kind, setKind] = useState<ChronicleKind | 'all'>('all');
  const [mine, setMine] = useState(false);
  const find = findItem(s);
  const hit = (...x: string[]): boolean => !q.trim() || x.some((v) => v.toLowerCase().includes(q.trim().toLowerCase()));
  const byCulture = (c: string): boolean => culture === 'all' || c === culture;
  const people = useMemo(() => s.heroes.filter((h) => h.id !== s.hero.id && h.role !== 'bandit' && byCulture(h.culture) && hit(h.name, t(`culture.${h.culture}`)) && (filter === 'all' || (filter === 'unmarried' ? canCourt({ ...s, hero: { ...s.hero, spouseId: null } }, h) && h.role !== 'notable' : filter === 'ruler' ? h.role === 'ruler' : h.role === filter))).sort((a, b) => Number(b.role === 'ruler') - Number(a.role === 'ruler') || b.relation - a.relation), [s, q, filter, culture]);
  const troops = Object.values(TROOPS).filter((x) => byCulture(x.culture) && hit(t(`troop.${x.id}`), t(`arch.${x.archetype}`)));
  const places = s.settlements.filter((f) => byCulture(f.originalCulture) && hit(f.name));
  const items = Object.values(ITEMS).filter((i) => (culture === 'all' || i.culture === culture) && hit(t(`item.${i.id}`)));
  const swap = (v: View): void => { setTab(v); setPick(null); setQ(''); setShown(PAGE); };
  const clans = [...s.nobleClans.map((c) => ({ id: c.id, name: house(c.name), culture: c.culture, sub: realmName(s, c.kingdom), noble: c })), ...s.minorClans.map((m) => ({ id: m.id, name: m.name, culture: MINOR_CLANS.find((x) => x.id === m.id)!.culture, sub: t(`minor.${m.id}`), noble: undefined }))].filter((c) => byCulture(c.culture) && hit(c.name, c.sub));
  const ships = SHIP_LIST.filter((x) => byCulture(x.culture) && hit(t(`ship.${x.id}`)));
  const cl = tab === 'clans' ? clans.find((x) => x.id === pick) ?? clans[0] : undefined;
  const sh = tab === 'ships' ? ships.find((x) => x.id === pick) ?? ships[0] : undefined;
  const count = { nobles: people.length, troops: troops.length, places: places.length, items: items.length, clans: clans.length, ships: ships.length }[tab as 'nobles'] ?? 0;
  const chips = tab !== 'guide' && tab !== 'heraldry' && tab !== 'realms' && tab !== 'chronicle';
  const row = 'plate plate-hover flex w-full items-center gap-2 rounded p-1.5 text-left';
  const h = tab === 'nobles' ? people.find((x) => x.id === pick) ?? (pick ? heroById(s, pick) : undefined) ?? people[0] : undefined;
  const tr = tab === 'troops' ? TROOPS[pick ?? ''] ?? troops[0] : undefined;
  const f = tab === 'places' ? places.find((x) => x.id === pick) ?? places[0] : undefined;
  const it = tab === 'items' ? find(pick ?? '') ?? items[0] : undefined;
  const k = tab === 'realms' ? s.kingdoms.find((x) => x.id === pick) ?? s.kingdoms[0] : undefined;
  return (
    <Screen title={t('nav.encyclopedia')} topic="encyclopedia" icon={<BookOpen size={20} className="text-[#E0B866]" />} tabs={VIEWS.map((x) => <Tab key={x} id={x} on={tab === x} onClick={() => swap(x)}>{t(`ency.${x}`)}</Tab>)}
      right={chips ? <label className="bronze-inset flex h-8 w-40 items-center gap-1.5 rounded px-2 short:w-28"><Search size={13} /><input data-search aria-label={t('ency.search')} placeholder={t('ency.search')} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent text-xs outline-none" /></label> : undefined}>
      {tab === 'guide' ? <GuidePages start={head === 'guide' ? sub : undefined} /> : tab === 'chronicle' ? (
        <div className="flex h-full flex-col p-3 short:p-2"><div className="mb-2 flex shrink-0 flex-wrap gap-1">{KINDS.map((x) => <button key={x} data-kind={x} aria-pressed={kind === x} onClick={() => setKind(x)} className={`plate plate-hover min-h-7 rounded px-2 text-[11px] ${kind === x ? 'plate-on' : ''}`}>{t(`chron.${x}`)}</button>)}<label className="ml-auto flex items-center gap-1.5 text-[11px]"><input type="checkbox" className="h-4 w-4 accent-[#C9A45C]" checked={mine} onChange={(e) => setMine(e.target.checked)} />{t('chron.mine')}</label></div>
          <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto" data-chronicle>{s.chronicle.filter((e) => (kind === 'all' || e.kind === kind) && (!mine || e.mine)).slice(0, 200).map((e) => <div key={e.id} className={`flex gap-3 border-b border-[#7A6035]/40 px-2 py-1.5 text-xs ${e.mine ? 'text-[#F6E2B2]' : ''}`}><span className="w-32 shrink-0 text-[11px] tabular-nums text-[#B8AA92]">{t('chron.date', { d: e.day, season: `@season.${e.season}`, y: String(e.year) })}</span><b className="w-20 shrink-0 text-[11px] text-[#C9A45C]">{t(`chron.${e.kind}`)}</b><span>{msg(e.msg)}</span></div>)}{!s.chronicle.some((e) => (kind === 'all' || e.kind === kind) && (!mine || e.mine)) && <p className="p-3 text-xs">{t('chron.none')}</p>}</div></div>
      ) : tab === 'heraldry' ? (
        <div className="solmar-scroll h-full overflow-y-auto p-4 short:p-2"><div className="mx-auto max-w-5xl">
          <Head>{t('ency.realms')}</Head><div className="mb-4 flex flex-wrap gap-4">{s.kingdoms.map((x) => <button key={x.id} className="w-24 text-center" onClick={() => { setTab('realms'); setPick(x.id); }}><BannerCrest banner={x.banner} width={66} height={86} className="mx-auto" /><span className="clamp2 mt-1 text-[11px]">{realmName(s, x.id)}</span></button>)}<div className="w-24 text-center"><BannerCrest banner={s.hero.banner} width={66} height={86} className="mx-auto" /><span className="clamp2 mt-1 text-[11px] text-[#FFE39A]">{s.clanName}</span></div></div>
          <Head>{t('ency.badges')}</Head><div className="mb-4 grid grid-cols-6 gap-2 sm:grid-cols-12">{CULTURE_IDS.slice(0, 1).flatMap((c) => Object.values(TROOPS).filter((x) => x.culture === c)).map((x) => <div key={x.id} className="text-center" title={t(`troop.${x.id}`)}><TroopBadge def={x} size={38} /><div className="text-[10px] text-[#B8AA92]">T{x.tier}</div></div>)}</div>
          <Head>{t('ency.places')}</Head><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{s.settlements.filter((x) => x.type !== 'village').map((x) => <button key={x.id} onClick={() => { setTab('places'); setPick(x.id); }} className="relative h-20 overflow-hidden rounded border border-[#7A6035]"><PlaceBanner f={x} className="h-full w-full" /><b className="shade absolute bottom-1 left-1.5 text-xs">{x.name}</b></button>)}</div>
        </div></div>
      ) : (
        <div className="grid h-full grid-cols-[minmax(230px,34%)_1fr] short:grid-cols-[minmax(200px,38%)_1fr]">
          <div className="flex min-h-0 flex-col border-r border-[#7A6035]">
            {tab === 'nobles' && <div className="flex shrink-0 flex-wrap gap-1 p-2 pb-0 short:p-1">{(['all', 'unmarried', 'ruler', 'companion', 'notable'] as Filter[]).map((x) => <button key={x} data-filter={x} aria-pressed={filter === x} onClick={() => { setFilter(x); setPick(null); }} className={`plate plate-hover min-h-7 rounded px-2 text-[11px] ${filter === x ? 'plate-on' : ''}`}>{x === 'unmarried' && <Heart size={10} className="mr-1 inline text-[#E98F84]" />}{t(`ency.f.${x}`)}</button>)}</div>}
            {chips && <div className="solmar-scroll flex shrink-0 gap-1 overflow-x-auto p-2 short:p-1">{(['all', ...CULTURE_IDS] as const).map((c) => <button key={c} aria-pressed={culture === c} onClick={() => setCulture(c)} className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] ${culture === c ? 'plate-on' : 'text-[#B8AA92]'}`}>{t(c === 'all' ? 'ency.f.all' : `culture.${c}`)}</button>)}</div>}
            <div className="solmar-scroll min-h-0 flex-1 overflow-y-auto p-2 short:p-1" data-list>
              {tab === 'nobles' && people.slice(0, shown).map((x) => <button key={x.id} data-person={x.id} onClick={() => setPick(x.id)} className={`${row} mb-1 ${h?.id === x.id ? 'plate-on' : ''}`}><NpcPortrait h={x} w={34} /><span className="min-w-0 flex-1"><b className="trunc block text-xs">{x.name}</b><span className="trunc block text-[11px] text-[#B8AA92]">{t(`person.${x.role}`)} · {t('ui.years', { n: x.age })}</span></span><b className={`text-[11px] tabular-nums ${x.relation >= 0 ? 'num-up' : 'num-down'}`}>{x.relation}</b></button>)}
              {tab === 'realms' && s.kingdoms.map((x) => <button key={x.id} onClick={() => setPick(x.id)} className={`${row} mb-1 ${k?.id === x.id ? 'plate-on' : ''}`}><BannerCrest banner={x.banner} width={24} height={31} /><b className="trunc text-xs">{realmName(s, x.id)}</b></button>)}
              {tab === 'clans' && clans.slice(0, shown).map((x) => <button key={x.id} data-clan={x.id} onClick={() => setPick(x.id)} className={`${row} mb-1 ${cl?.id === x.id ? 'plate-on' : ''}`}><i className="h-8 w-1.5 shrink-0 rounded" style={{ background: x.noble?.color ?? '#8A6B39' }} /><span className="min-w-0"><b className="trunc block text-xs">{x.name}</b><span className="trunc block text-[11px] text-[#B8AA92]">{x.sub}</span></span></button>)}
              {tab === 'ships' && ships.map((x) => <button key={x.id} data-ship={x.id} onClick={() => setPick(x.id)} className={`${row} mb-1 ${sh?.id === x.id ? 'plate-on' : ''}`}><b className="trunc flex-1 text-xs">{t(`ship.${x.id}`)}</b><span className="text-[11px] text-[#B8AA92]">{t(`shipcls.${x.cls}`)}</span></button>)}
              {tab === 'troops' && troops.slice(0, shown).map((x) => <button key={x.id} onClick={() => setPick(x.id)} className={`${row} mb-1 ${tr?.id === x.id ? 'plate-on' : ''}`}><TroopBadge def={x} size={26} /><b className="trunc flex-1 text-xs">{t(`troop.${x.id}`)}</b><span className="text-[11px]">{t('ui.tier', { n: x.tier })}</span></button>)}
              {tab === 'places' && places.slice(0, shown).map((x) => <button key={x.id} onClick={() => setPick(x.id)} className={`${row} mb-1 ${f?.id === x.id ? 'plate-on' : ''}`}><PlaceBanner f={x} className="h-8 w-12 rounded" /><span className="min-w-0"><b className="trunc block text-xs">{x.name}</b><span className="text-[11px] text-[#B8AA92]">{t(`place.${x.type}`)}</span></span></button>)}
              {tab === 'items' && <div className="grid grid-cols-[repeat(auto-fill,minmax(50px,1fr))] gap-1.5">{items.slice(0, shown * 2).map((x) => <button key={x.id} aria-label={t(`item.${x.id}`)} title={t(`item.${x.id}`)} onClick={() => setPick(x.id)} className={it?.id === x.id ? 'rounded ring-2 ring-[#E0B866]' : ''}><ItemTile item={x} size={46} /></button>)}</div>}
              {((tab === 'nobles' && !people.length) || (tab === 'troops' && !troops.length) || (tab === 'places' && !places.length) || (tab === 'items' && !items.length) || (tab === 'clans' && !clans.length) || (tab === 'ships' && !ships.length)) && <p className="p-3 text-xs">{t('ency.none')}</p>}
              {count > (tab === 'items' ? shown * 2 : shown) && <Btn small className="mt-1 w-full" data-more onClick={() => setShown(shown + PAGE)}>{t('ency.more', { n: count - (tab === 'items' ? shown * 2 : shown) })}</Btn>}
            </div>
          </div>
          <div className="solmar-scroll min-h-0 overflow-y-auto p-4 short:p-2" data-detail>
            {h && <Person h={h} onPick={setPick} />}
            {tab === 'nobles' && !h && <Empty title={t('ency.none')} body={t('ency.none.d')} />}
            {cl && <div data-clan-page><h2 className="font-serif-display text-lg font-bold text-[#F2D9A2]">{cl.name}</h2><p className="text-xs text-[#CDBFA5]">{cl.sub} · {t(`culture.${cl.culture}`)}</p>{HOUSE_WORDS[`words.${cl.id}`] && <p className="font-serif-display mt-1 text-sm italic text-[#E8C88A]">“{t(`words.${cl.id}`)}”</p>}
              {cl.noble ? <><div className="plate my-3 max-w-md rounded p-3"><Stat k={t('clan.standing')} v={t('ui.tier', { n: cl.noble.tier })} /><Stat k={t('hud.influence')} v={num(cl.noble.influence)} /><Stat k={t('king.fiefs')} v={cl.noble.fiefIds.length} /><Stat k={t('ency.relation')} v={heroById(s, cl.noble.leaderId)?.relation ?? cl.noble.relation} /></div><Head>{t('ency.house')}</Head><div className="flex flex-wrap gap-2">{s.heroes.filter((x) => x.clanId === cl.id && !x.fallen).map((x) => <button key={x.id} className="plate plate-hover flex items-center gap-2 rounded p-1.5 text-left text-xs" onClick={() => { swap('nobles'); setPick(x.id); }}><NpcPortrait h={x} w={36} crest={false} /><span><b className="block">{shortName(s, x)}</b><span className="text-[11px] text-[#B8AA92]">{t('ui.years', { n: x.age })}</span></span></button>)}</div><Head className="mt-3">{t('clan.fiefs')}</Head><div className="flex flex-wrap gap-1.5">{s.settlements.filter((x) => cl.noble!.fiefIds.includes(x.id)).map((x) => <button key={x.id} className="plate plate-hover rounded px-2 py-1 text-xs" onClick={() => { swap('places'); setPick(x.id); }}>{x.name}</button>)}{!cl.noble.fiefIds.length && <span className="text-xs">—</span>}</div></>
                : <p className="plate mt-3 max-w-md rounded p-3 text-xs">{(() => { const m = s.minorClans.find((x) => x.id === cl.id)!; return m.hiredBy ? t('ency.hired', { realm: realmName(s, m.hiredBy) }) : t('ency.forHire', { n: m.feePerDay * 10 }); })()}</p>}</div>}
            {sh && <div data-ship-page><h2 className="font-serif-display text-lg font-bold text-[#F2D9A2]">{t(`ship.${sh.id}`)}</h2><p className="text-xs text-[#CDBFA5]">{t(`culture.${sh.culture}`)} · {t(`shipcls.${sh.cls}`)}{sh.loot ? ` · ${t('ency.lootOnly')}` : ''}</p><div className="max-w-xs"><ShipArt id={sh.model} /></div><p className="mb-2 max-w-lg text-xs leading-relaxed">{t(`ship.${sh.id}.d`)}</p><div className="plate max-w-sm rounded p-3"><Stat k={t('port.hull')} v={num(sh.hull)} /><Stat k={t('st.speed')} v={num(sh.speed, 1)} /><Stat k={t('port.crew')} v={num(sh.crew)} /><Stat k={t('port.cargo')} v={num(sh.cargo)} /><Stat k={t('siege.ballista')} v={sh.ballista} /><Stat k={t('market.value')} v={num(sh.price)} /></div></div>}
            {k && <><div className="mb-3 flex gap-4"><BannerCrest banner={k.banner} width={90} height={117} className="shrink-0" /><div><h2 className="font-serif-display text-lg font-bold text-[#F2D9A2]">{realmName(s, k.id)}</h2><p className="mt-1 text-xs leading-relaxed text-[#CDBFA5]">{t(k.id === 'player_kingdom' ? 'lore.player' : `lore.${k.id}`)}</p>{RULER_CREED[k.id] && <p className="font-serif-display mt-1.5 text-[13px] italic text-[#E8C88A]">“{t(`creed.${k.id}`)}”</p>}</div></div>
              <div className="plate mb-3 max-w-md rounded p-3"><Stat k={t('king.power')} v={num(realmPower(s, k.id))} /><Stat k={t('king.fiefs')} v={s.settlements.filter((x) => x.ownerKingdom === k.id && x.type !== 'village').length} /><Stat k={t('ency.wars')} v={k.atWarWith.map((x) => realmName(s, x)).join(', ') || '—'} /></div>
              <Head>{t('king.houses')}</Head><div className="mb-3 flex flex-wrap gap-2">{s.nobleClans.filter((c) => c.kingdom === k.id).map((c) => { const l = heroById(s, c.leaderId); return l && <button key={c.id} className="plate plate-hover flex items-center gap-2 rounded p-1.5 text-left" onClick={() => { setTab('nobles'); setFilter('all'); setPick(l.id); }}><NpcPortrait h={l} w={38} /><span className="text-xs"><b className="block">{house(c.name)}</b>{l.name}</span></button>; })}</div>
              <Head>{t('king.policies')}</Head>{k.policies.length ? k.policies.map((p) => POLICY_MAP[p] && <div key={p} className="plate mb-1 rounded p-2"><b className="text-xs">{t(`policy.${p}`)}</b><Effects p={POLICY_MAP[p]} /></div>) : <p className="text-xs">—</p>}</>}
            {tr && <><div className="mb-3 flex items-center gap-4"><TroopBadge def={tr} size={76} /><div><h2 className="font-serif-display text-lg font-bold text-[#F2D9A2]">{t(`troop.${tr.id}`)}</h2><p className="text-xs text-[#CDBFA5]">{t(`arch.${tr.archetype}`)} · {t(`culture.${tr.culture}`)} · {t('ui.tier', { n: tr.tier })}</p></div></div>
              <div className="plate max-w-sm rounded p-3">{([['st.hp', tr.hp, 160], ['st.armor', tr.armor, 80], ['st.skill', tr.skill, 280]] as [string, number, number][]).map(([a, v, m]) => <div key={a} className="mb-1.5"><Stat k={t(a)} v={v} /><Bar v={v} max={m} label={t(a)} /></div>)}<Stat k={t('party.power')} v={num(calculateUnitPower(tr), 1)} /><Stat k={t('party.wage')} v={tr.wage} /></div>
              {tr.upgradeTo.length > 0 && <><Head className="mt-3">{t('ency.upgrades')}</Head><div className="flex flex-wrap gap-2">{tr.upgradeTo.map((x) => <button key={x} onClick={() => setPick(x)} className="plate plate-hover flex items-center gap-2 rounded p-2 text-xs"><TroopBadge def={TROOPS[x]} size={28} />{t(`troop.${x}`)}</button>)}</div></>}</>}
            {f && <><div className="relative mb-3 h-32 overflow-hidden rounded border border-[#7A6035] short:h-20"><PlaceBanner f={f} className="h-full w-full" /><h2 className="font-serif-display shade absolute bottom-1.5 left-3 text-xl font-bold">{f.name}</h2></div>
              {f.formerNames.length > 0 && <p className="mb-2 text-xs text-[#CDBFA5]" data-former>{t('ency.former', { names: f.formerNames.join(', ') })}</p>}
              <div className="plate max-w-md rounded p-3"><Stat k={t('ency.owner')} v={realmName(s, f.ownerKingdom)} /><Stat k={t('fief.prosperity')} v={num(f.prosperity)} />{f.type !== 'village' && <><Stat k={t('fief.garrison')} v={num(f.garrison)} /><Stat k={t('fief.militia')} v={num(f.militia)} /></>}<Stat k={t('ency.goods')} v={f.localGoods.map((x) => t(`item.${x}`)).join(', ') || '—'} /><Stat k={t('ency.atWar')} v={t(atWar(s, s.hero.kingdom, f.ownerKingdom) ? 'king.war' : 'king.peace')} /></div>
              <Btn className="mt-3" onClick={() => { g.act((d) => { d.partyTargetX = f.x; d.partyTargetZ = f.z; d.clock.speed = 1; }); g.open(null); }}><MapPin size={14} />{t('quests.go', { place: f.name })}</Btn>
              {[...f.notables.map((n) => heroById(s, n.id)), ...peopleOf(s, f)].filter((x): x is NpcHero => !!x).length > 0 && <><Head className="mt-3">{t('ency.people')}</Head><div className="flex flex-wrap gap-2">{[...f.notables.map((n) => heroById(s, n.id)), ...peopleOf(s, f)].filter((x): x is NpcHero => !!x).map((x) => <button key={x.id} title={x.name} onClick={() => { setTab('nobles'); setFilter('all'); setPick(x.id); }}><NpcPortrait h={x} w={44} /></button>)}</div></>}</>}
            {it && <div className="flex flex-wrap items-start gap-5"><ItemTile item={it} size={120} /><div className="plate rounded p-3 text-xs"><ItemCard it={it} /></div></div>}
          </div>
        </div>
      )}
    </Screen>
  );
};

const Person: React.FC<{ h: NpcHero; onPick: (id: string) => void }> = ({ h, onPick }) => {
  const g = useGame();
  const { s } = g;
  const clan = s.nobleClans.find((c) => c.id === h.clanId);
  const lead = clanLeaderOf(s, h);
  const courting = canCourt(s, h) || s.hero.spouseId === h.id;
  const party = s.mapParties.find((p) => p.heroId === h.id);
  const place = s.settlements.find((f) => f.notables.some((n) => n.id === h.id)) ?? s.settlements.find((f) => peopleOf(s, f).some((x) => x.id === h.id)) ?? s.settlements.find((f) => f.id === kingdomOf(s, h.kingdom)?.homeSettlementId);
  const goal = party ?? place;
  const like = affinity(s, h);
  const kin = clan ? s.heroes.filter((x) => x.clanId === clan.id && x.id !== h.id && !x.fallen) : [];
  const held = clan ? s.settlements.filter((f) => clan.fiefIds.includes(f.id)) : [];
  return (
    <>
      <div className="mb-3 flex gap-4"><NpcPortrait h={h} w={132} /><div className="min-w-0 flex-1"><h2 className="font-serif-display text-lg font-bold leading-tight text-[#F2D9A2]">{msg(fullName(s, h))}</h2><p className="text-xs text-[#CDBFA5]">{t(`person.${h.role}`)} · {t(`culture.${h.culture}`)} · {t('ui.years', { n: h.age })}</p>{clan && <p className="text-xs">{HOUSE_WORDS[`words.${clan.id}`] && <i className="block text-[#E8C88A]">“{t(`words.${clan.id}`)}”</i>}{house(clan.name)}{h.kingdom ? ` · ${realmName(s, h.kingdom)}` : ''}</p>}<p className="mt-1 text-xs text-[#E8C88A]"><MapPin size={12} className="mr-1 inline" />{msg(whereIs(s, h))}</p><div className="my-2 max-w-60"><div className="text-[11px]">{t('ency.relation')} {h.relation}</div><RelationBar v={h.relation} /></div><Traits traits={h.traits} all />
        <div className="mt-2 flex flex-wrap gap-1.5">{goal && !h.fallen && !h.captiveOf && <Btn small data-find={h.id} onClick={() => { g.act((d) => { d.partyTargetX = goal.x; d.partyTargetZ = goal.z; d.clock.speed = 1; }); g.open(null); }}>{t('ency.travel')}</Btn>}<span className="self-center text-[11px]">{t(h.married ? 'ency.married' : 'ency.single')}</span></div></div></div>
      {courting && (
        <section className="parch max-w-xl rounded p-3" data-court-steps>
          <b className="font-serif-display flex items-center gap-1.5 text-sm"><Heart size={14} />{t('court.title')}</b>
          <ol className="mt-1.5 grid gap-1 text-xs">{courtSteps(s, h).map((x) => <li key={x.key} className="flex items-center gap-2"><b className={x.done ? 'text-[#3E6B26]' : 'text-[#8E2F28]'}>{x.done ? '✔' : '○'}</b><span className="flex-1">{t(`court.${x.key}`, { n: x.goal })}</span><span className="tabular-nums">{x.key === 'relation' ? `${x.value}/+${RELATION_FOR_COURTSHIP}` : x.key === 'tier' ? `${x.value}/1` : x.key === 'approval' ? lead?.name ?? '—' : ''}</span></li>)}</ol>
          <p className="mt-2 text-xs">{t('court.match', { m: `@court.match${Math.sign(like)}`, n: dowry(s, h) })}</p>
          <p className="mt-1 text-[11px]">{t('court.next')}</p>
        </section>
      )}
      {clan && kin.length > 0 && <section className="mt-4 max-w-2xl"><Head>{t('ency.house')}</Head><div className="flex flex-wrap gap-2">{kin.map((x) => <button key={x.id} data-kin={x.id} onClick={() => onPick(x.id)} className="plate plate-hover flex items-center gap-2 rounded p-1.5 pr-3 text-left text-xs"><NpcPortrait h={x} w={36} crest={false} /><span><b className="block">{x.name}</b><span className="text-[11px] text-[#B8AA92]">{t(`person.${x.role}`)} · {x.age}</span></span></button>)}</div></section>}
      {held.length > 0 && <section className="mt-4 max-w-2xl"><Head>{t('clan.fiefs')}</Head><div className="flex flex-wrap gap-1.5">{held.map((f) => <span key={f.id} className="plate rounded px-2 py-1 text-xs">{f.name} · {t(`place.${f.type}`)}</span>)}</div></section>}
    </>
  );
};
