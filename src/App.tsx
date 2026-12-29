import React, { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from './core/audio';
import {
  advanceCampaignDay,
  buildQuickBattleSetup,
  computePartySpeed,
  createInitialHero,
  createNewCampaign,
  grantSkillXp,
} from './core/gameState';
import {
  deleteSaveSlot,
  hasAnySave,
  loadCampaignSlot,
  loadSettings,
  saveCampaignSlot,
  saveSettings,
} from './core/saveManager';
import { CULTURES, TROOPS } from './data/cultures';
import { WORKSHOP_TYPES } from './data/items';
import { getExonym } from './data/nameGenerator';
import type {
  ActiveBattleSetup,
  AttributeId,
  BannerConfig,
  BattleSnapshot,
  BattleType,
  CampaignState,
  CharacterAppearance,
  ClanRoleId,
  CultureId,
  DialogueState,
  EquipSlot,
  GameScreen,
  GameSettings,
  ItemDef,
  KingdomId,
  LoadoutType,
  SettlementDef,
  SkillId,
} from './data/types';
import { getCampaignBiome } from './data/world';
import { SolmarEngine } from './game/SolmarEngine';
import { ArenaScreen } from './components/screens/ArenaScreen';
import { BattleHUD } from './components/screens/BattleHUD';
import { CampaignHUD } from './components/screens/CampaignHUD';
import { CharacterCreation } from './components/screens/CharacterCreation';
import { CharacterScreen } from './components/screens/CharacterScreen';
import { DialogueModal } from './components/screens/DialogueModal';
import { EncyclopediaScreen } from './components/screens/EncyclopediaScreen';
import { ForgeScreen } from './components/screens/ForgeScreen';
import { InventoryScreen } from './components/screens/InventoryScreen';
import { KingdomScreen } from './components/screens/KingdomScreen';
import { MainMenu } from './components/screens/MainMenu';
import { PartyDrawer, QuestDrawer } from './components/screens/PartyQuestOverlays';
import { SettingsModal } from './components/screens/SettingsModal';
import { DebugDrawer } from './components/ui/DebugDrawer';
import { TouchControls } from './components/ui/TouchControls';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolmarEngine | null>(null);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [screen, setScreen] = useState<GameScreen>('menu');
  const [prevScreen, setPrevScreen] = useState<GameScreen>('menu');
  const [campaign, setCampaign] = useState<CampaignState | null>(null);
  const [battleSnap, setBattleSnap] = useState<BattleSnapshot | null>(null);
  const [dialogue, setDialogue] = useState<DialogueState | null>(null);
  const [showPartyDrawer, setShowPartyDrawer] = useState(false);
  const [showQuestDrawer, setShowQuestDrawer] = useState(false);
  const [arenaRound, setArenaRound] = useState(1);
  const [arenaBet, setArenaBet] = useState(0);
  const [arenaMode, setArenaMode] = useState<'town' | 'quick'>('quick');
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [perfStats, setPerfStats] = useState({ fps: 60, drawCalls: 0, activeUnits: 0, models: '', grassBlades: 0, cascades: 0 });
  const [saveExists, setSaveExists] = useState(() => hasAnySave());

  const campaignRef = useRef<CampaignState | null>(null);
  campaignRef.current = campaign;
  const screenRef = useRef<GameScreen>('menu');
  screenRef.current = screen;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Detect touch device
  useEffect(() => {
    const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    setIsTouchDevice(touch);
  }, []);

  // Initialize isolated Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    try {
      const eng = new SolmarEngine(mount, settings);
      engineRef.current = eng;

      eng.setCallbacks({
        onCampaignSettlementClick: (settlementId) => {
          const st = campaignRef.current;
          if (!st) return;
          const s = st.settlements.find((x) => x.id === settlementId);
          if (!s) return;
          const dist = Math.hypot(s.x - st.partyX, s.z - st.partyZ);
          if (dist < 14) {
            setCampaign({ ...st, currentSettlementId: s.id, partyTargetX: null, partyTargetZ: null, clock: { ...st.clock, speed: 0 } });
          } else {
            setCampaign({ ...st, partyTargetX: s.x, partyTargetZ: s.z, clock: { ...st.clock, speed: st.clock.speed === 0 ? 1 : st.clock.speed } });
            showToast(`Marching toward ${s.name}`);
          }
        },
        onCampaignMoveTarget: (x, z, onWater) => {
          const st = campaignRef.current;
          if (!st) return;
          if (onWater && !settings.warSailsNaval) {
            showToast('Enable War Sails Naval Expansion to sail across open sea.');
            return;
          }
          setCampaign({
            ...st,
            partyTargetX: x,
            partyTargetZ: z,
            partyOnShip: onWater,
            clock: { ...st.clock, speed: st.clock.speed === 0 ? 1 : st.clock.speed },
          });
        },
        onCampaignPartyEngage: (partyId) => {
          const st = campaignRef.current;
          if (!st) return;
          const p = st.mapParties.find((x) => x.id === partyId);
          if (!p) return;
          const setup: ActiveBattleSetup = {
            type: p.isNaval ? 'naval' : 'field',
            title: `Engage ${p.name}`,
            enemyName: p.name,
            enemyKingdom: p.kingdom || 'bandit',
            biome: getCampaignBiome(p.x, p.z),
            playerTroops: st.troops,
            enemyTroops: p.troops,
            shipType: st.currentShipType,
          };
          setScreen('battle');
          engineRef.current?.startBattleScene(setup, st.hero.culture, st.hero.banner);
        },
        onBattleSnapshot: (snap) => {
          setBattleSnap(snap);
        },
      });

      const statsInterval = window.setInterval(() => {
        if (engineRef.current) setPerfStats(engineRef.current.getStats());
      }, 600);

      return () => {
        window.clearInterval(statsInterval);
        eng.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL initialization failed.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync audio & renderer settings
  useEffect(() => {
    audio.setVolumes(settings.masterVolume, settings.sfxVolume, settings.musicVolume, settings.muted);
    engineRef.current?.updateSettings(settings);
    saveSettings(settings);
  }, [settings]);

  // Campaign simulation loop (movement, patrols, day clock)
  useEffect(() => {
    if (screen !== 'campaign' && screen !== 'town') return;
    const timer = window.setInterval(() => {
      const st = campaignRef.current;
      if (!st || st.clock.speed === 0 || st.currentSettlementId) return;

      const dt = 0.1 * st.clock.speed;
      let next: CampaignState = { ...st, clock: { ...st.clock } };

      // Move player party toward click target
      if (next.partyTargetX !== null && next.partyTargetZ !== null) {
        const dx = next.partyTargetX - next.partyX;
        const dz = next.partyTargetZ - next.partyZ;
        const d = Math.hypot(dx, dz);
        const step = next.partySpeed * dt * 1.4;
        if (d <= step) {
          next.partyX = next.partyTargetX;
          next.partyZ = next.partyTargetZ;
          next.partyTargetX = null;
          next.partyTargetZ = null;
        } else {
          next.partyX += (dx / d) * step;
          next.partyZ += (dz / d) * step;
        }
        next.partyOnShip = getCampaignBiome(next.partyX, next.partyZ) === 'sea';
      }

      // Gently patrol AI parties
      next.mapParties = next.mapParties.map((p) => {
        const ang = p.patrolAngle + dt * (p.isNaval ? 0.35 : 0.22);
        const spd = p.speed * dt * 0.45;
        const nx = p.x + Math.cos(ang) * spd;
        const nz = p.z + Math.sin(ang) * spd;
        return { ...p, patrolAngle: ang, vx: Math.cos(ang), vz: Math.sin(ang), x: nx, z: nz };
      });

      // Clock progression
      next.clock.hour += dt * 4.2;
      if (next.clock.hour >= 24) {
        next.clock.hour = 0;
        next = advanceCampaignDay(next);
        saveCampaignSlot(0, next);
      }

      next.partySpeed = computePartySpeed(next);
      setCampaign(next);
      engineRef.current?.syncCampaignState(next);
    }, 100);
    return () => window.clearInterval(timer);
  }, [screen]);

  // Keep engine synced whenever campaign changes while on campaign map
  useEffect(() => {
    if (screen === 'campaign' && campaign) {
      engineRef.current?.syncCampaignState(campaign);
    }
  }, [campaign, screen]);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const enterScreen = useCallback((target: GameScreen, stateOverride?: CampaignState | null) => {
    audio.playClick();
    setPrevScreen(screenRef.current);
    setScreen(target);
    setShowPartyDrawer(false);
    setShowQuestDrawer(false);
    const st = stateOverride ?? campaignRef.current;
    const eng = engineRef.current;
    if (!eng) return;

    if (target === 'menu') {
      eng.buildMenuScene();
    } else if (target === 'creation') {
      eng.buildStudioScene('aurelia', CULTURES.aurelia.palette.clothTint);
    } else if (target === 'inventory' || target === 'character') {
      eng.buildStudioScene(st?.hero.culture || 'aurelia', st?.hero.banner.primaryColor || '#7A2D2A');
    } else if (target === 'forge') {
      eng.buildForgeScene(1.0);
    } else if (target === 'campaign' && st) {
      eng.buildCampaignScene(st);
    }
  }, []);

  // Handlers
  const handleStartCreation = () => enterScreen('creation');

  const handleContinue = () => {
    const loaded = loadCampaignSlot(0) || loadCampaignSlot(1) || loadCampaignSlot(2) || loadCampaignSlot(3);
    if (!loaded) {
      showToast('No saved campaign found.');
      return;
    }
    setCampaign(loaded);
    enterScreen('campaign', loaded);
    showToast(`Resumed ${loaded.hero.name}'s campaign.`);
  };

  const handleCompleteCreation = (
    name: string,
    culture: CultureId,
    bgIds: string[],
    appearance: CharacterAppearance,
    banner: BannerConfig
  ) => {
    const hero = createInitialHero(name, culture, bgIds, appearance, banner);
    const fresh = createNewCampaign(hero);
    setCampaign(fresh);
    saveCampaignSlot(0, fresh);
    setSaveExists(true);
    enterScreen('campaign', fresh);
    showToast(`Welcome to Benua Solmar, ${hero.name}.`);
  };

  const handleJumpBattle = (type: BattleType) => {
    const st = campaignRef.current;
    const setup = buildQuickBattleSetup(type, st || undefined);
    setBattleSnap(null);
    setScreen('battle');
    engineRef.current?.startBattleScene(
      setup,
      st?.hero.culture || 'aurelia',
      st?.hero.banner || {
        pattern: 'sunburst',
        primaryColor: '#7A2D2A',
        secondaryColor: '#3C1614',
        emblem: 'sun',
        emblemColor: '#EBC266',
        motto: 'Sunsplit',
      }
    );
  };

  const handleFinishBattle = () => {
    const snap = battleSnap;
    const st = campaignRef.current;
    if (st && snap) {
      const next: CampaignState = { ...st, hero: { ...st.hero }, captives: [...st.captives], quests: st.quests.map((q) => ({ ...q })), logs: [...st.logs] };
      if (snap.outcome === 'victory') {
        next.hero.gold += snap.lootGold;
        next.hero.renown += snap.renownEarned;
        next.hero.influence += Math.round(snap.renownEarned * 0.5);
        grantSkillXp(next.hero, 'one_handed', snap.xpEarned + 40);
        grantSkillXp(next.hero, 'leadership', 28);
        if (snap.captivesTaken > 0) {
          next.captives.push({ troopId: 'bandit_looter', count: snap.captivesTaken, wounded: 0 });
        }
        if (snap.type === 'arena') {
          const pot = Math.round(arenaBet * 2.0);
          next.hero.gold += pot;
          if (arenaRound >= 4) {
            next.hero.gold += 1000;
            next.hero.renown += 35;
            next.inventory.push({ uid: `prize_${Date.now()}`, itemId: 'spathion_fine', count: 1 });
            next.quests.forEach((q) => { if (q.type === 'tournament') q.completed = true; });
            setArenaRound(1);
            showToast('Tournament Champion! +1,000d & Fine Solmar Spathion!');
          } else {
            setArenaRound((r) => r + 1);
            setCampaign(next);
            saveCampaignSlot(0, next);
            enterScreen('arena', next);
            return;
          }
        } else {
          next.quests.forEach((q) => {
            if (q.type === 'hideout' && !q.completed) {
              q.progress = q.goal;
              q.completed = true;
              next.hero.gold += q.rewardDenar;
              next.hero.renown += q.rewardRenown;
            }
          });
          next.logs.unshift({ day: next.clock.day, text: `Victory in ${snap.title}! Looted ${snap.lootGold} Denars.` });
        }
      } else {
        next.morale = Math.max(20, next.morale - 6);
        setArenaRound(1);
      }
      setCampaign(next);
      saveCampaignSlot(0, next);
      enterScreen('campaign', next);
    } else if (snap?.type === 'arena' && snap.outcome === 'victory' && arenaRound < 4) {
      setArenaRound((r) => r + 1);
      enterScreen('arena');
    } else {
      setArenaRound(1);
      enterScreen('menu');
    }
    setBattleSnap(null);
  };

  const handleOpenDialogue = (speakerName: string, speakerTitle: string, settlement: SettlementDef, isNoble = false) => {
    const st = campaignRef.current;
    if (!st) return;
    const owner = st.kingdoms.find((k) => k.id === settlement.ownerKingdom);
    const exonym = getExonym(settlement.originalCulture, st.hero.culture);
    const dlg: DialogueState = {
      speakerName,
      speakerTitle,
      culture: settlement.originalCulture,
      kingdom: settlement.ownerKingdom,
      relation: st.relations[settlement.ownerKingdom] ?? 6,
      isNoble,
      speech: `Well met, captain of the ${exonym}. ${settlement.name} stands firm beneath the banners of ${owner?.name || 'Solmar'}. What brings you before us?`,
      choices: [
        { id: 'greet', label: 'Offer respectful greetings (+Relation, +Charm XP)' },
        ...(isNoble ? [{ id: 'court', label: 'Speak of alliance & courtship', hint: 'Uses Charm & Traits' }] : []),
        { id: 'quest', label: 'Ask if any bandits or tasks trouble this region' },
        { id: 'leave', label: 'Take your leave' },
      ],
    };
    setDialogue(dlg);
    setScreen('dialogue');
    engineRef.current?.buildDialogueScene(settlement.originalCulture, owner?.banner.primaryColor);
  };

  const handleDialogueChoice = (choiceId: string) => {
    audio.playClick();
    const st = campaignRef.current;
    if (!st || !dialogue) return;
    if (choiceId === 'leave') {
      setDialogue(null);
      enterScreen('campaign', st);
      return;
    }
    const next: CampaignState = { ...st, hero: { ...st.hero }, relations: { ...st.relations }, quests: st.quests.map((q) => ({ ...q })) };
    if (choiceId === 'greet') {
      grantSkillXp(next.hero, 'charm', 35);
      next.relations[dialogue.kingdom] = (next.relations[dialogue.kingdom] ?? 0) + 3;
      next.quests.forEach((q) => { if (q.type === 'diplomacy') q.completed = true; });
      setDialogue({ ...dialogue, relation: next.relations[dialogue.kingdom], speech: 'Your courtesy honors our hall. Solmar remembers houses that keep their word.' });
    } else if (choiceId === 'court') {
      grantSkillXp(next.hero, 'charm', 50);
      next.hero.spouseId = dialogue.speakerName;
      next.relations[dialogue.kingdom] = (next.relations[dialogue.kingdom] ?? 0) + 12;
      next.logs.unshift({ day: next.clock.day, text: `Wedded alliance celebrated with ${dialogue.speakerName}!` });
      setDialogue({ ...dialogue, relation: next.relations[dialogue.kingdom], speech: 'Then let the bards sing across Solmar — our houses shall be bound together as one banner.' });
      audio.playVictoryFanfare();
    } else if (choiceId === 'quest') {
      setDialogue({ ...dialogue, speech: 'Raiders gather along the hills near Ferro Camp. Clear their warband and claim the bounty in my ledger.' });
    }
    setCampaign(next);
  };

  const showMobileControls = screen === 'battle' && (isTouchDevice || settings.forceMobileHud);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#161412]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* WebGL Error Fallback */}
      {webglError && (
        <div className="fixed inset-0 z-50 bg-[#161412] flex items-center justify-center p-6">
          <div className="bronze-frame-solid rounded p-6 max-w-md text-center space-y-3">
            <h2 className="font-serif-display text-xl text-[#E0B866]">Graphics Context Unavailable</h2>
            <p className="text-xs text-[#B8AA92]">{webglError}</p>
          </div>
        </div>
      )}

      {/* Main Menu */}
      {screen === 'menu' && (
        <MainMenu
          hasContinue={saveExists}
          onNewCampaign={handleStartCreation}
          onContinue={handleContinue}
          onQuickBattle={() => handleJumpBattle('field')}
          onQuickArena={() => { setArenaMode('quick'); setArenaRound(1); enterScreen('arena'); }}
          onOpenSettings={() => enterScreen('settings')}
        />
      )}

      {/* Character Creation */}
      {screen === 'creation' && (
        <CharacterCreation
          onCancel={() => enterScreen('menu')}
          onChangePreview={(culture, color) => engineRef.current?.buildStudioScene(culture, color)}
          onComplete={handleCompleteCreation}
        />
      )}

      {/* Campaign Map & Town UI */}
      {screen === 'campaign' && campaign && (
        <>
          <CampaignHUD
            state={campaign}
            warSailsNaval={settings.warSailsNaval}
            onSetSpeed={(spd) => setCampaign({ ...campaign, clock: { ...campaign.clock, speed: spd } })}
            onOpenScreen={(scr) => {
              if (scr === 'arena') { setArenaMode('town'); setArenaRound(1); }
              enterScreen(scr);
            }}
            onTogglePartyPanel={() => { setShowPartyDrawer((p) => !p); setShowQuestDrawer(false); }}
            onToggleQuestPanel={() => { setShowQuestDrawer((q) => !q); setShowPartyDrawer(false); }}
            onEnterSettlement={(id) => {
              audio.playClick();
              setCampaign({ ...campaign, currentSettlementId: id, clock: { ...campaign.clock, speed: 0 } });
            }}
            onLeaveSettlement={() => setCampaign({ ...campaign, currentSettlementId: null })}
            onRecruitTroop={(troopId, cost) => {
              audio.playCoin();
              const next = { ...campaign, hero: { ...campaign.hero, gold: campaign.hero.gold - cost }, troops: [...campaign.troops] };
              const ex = next.troops.find((t) => t.troopId === troopId);
              if (ex) ex.count += 1;
              else next.troops.push({ troopId, count: 1, wounded: 0 });
              setCampaign(next);
            }}
            onOpenDialogue={handleOpenDialogue}
            onRecruitCompanion={(cmpId) => {
              const cmp = campaign.companions.find((c) => c.id === cmpId);
              if (!cmp || campaign.hero.gold < cmp.cost) return;
              audio.playCoin();
              setCampaign({
                ...campaign,
                hero: { ...campaign.hero, gold: campaign.hero.gold - cmp.cost },
                companions: campaign.companions.map((c) => (c.id === cmpId ? { ...c, recruited: true } : c)),
              });
              showToast(`${cmp.name} joined your clan!`);
            }}
            onToggleShipMode={() => setCampaign({ ...campaign, partyOnShip: !campaign.partyOnShip })}
            onUpgradeShipyard={(sId) => {
              audio.playCoin();
              setCampaign({
                ...campaign,
                hero: { ...campaign.hero, gold: campaign.hero.gold - 1200 },
                settlements: campaign.settlements.map((s) => (s.id === sId ? { ...s, shipyardLevel: Math.min(3, s.shipyardLevel + 1) } : s)),
              });
              showToast('Shipyard expanded!');
            }}
            onEngageNearestBattle={(type) => handleJumpBattle(type)}
            onQuickSave={() => {
              saveCampaignSlot(0, campaign);
              setSaveExists(true);
              showToast('Campaign saved to Auto-Save slot.');
            }}
          />
          {showPartyDrawer && (
            <PartyDrawer
              state={campaign}
              onClose={() => setShowPartyDrawer(false)}
              onUpgradeTroop={(fromId, toId) => {
                const def = TROOPS[fromId];
                if (!def || campaign.hero.gold < def.upgradeCost) return;
                audio.playCoin();
                const troops = campaign.troops.map((t) => ({ ...t }));
                const src = troops.find((t) => t.troopId === fromId);
                if (!src || src.count <= 0) return;
                src.count -= 1;
                const dst = troops.find((t) => t.troopId === toId);
                if (dst) dst.count += 1;
                else troops.push({ troopId: toId, count: 1, wounded: 0 });
                setCampaign({
                  ...campaign,
                  hero: { ...campaign.hero, gold: campaign.hero.gold - def.upgradeCost },
                  troops: troops.filter((t) => t.count > 0),
                });
              }}
            />
          )}
          {showQuestDrawer && <QuestDrawer state={campaign} onClose={() => setShowQuestDrawer(false)} />}
        </>
      )}

      {/* Battle / Siege / Arena / Naval HUD */}
      {screen === 'battle' && battleSnap && (
        <>
          <BattleHUD
            snap={battleSnap}
            showTelemetry={settings.showTelemetry}
            onSelectSquad={(sq) => engineRef.current?.selectSquad(sq)}
            onOrder={(ord) => engineRef.current?.issueOrder(ord)}
            onFormation={(f) => engineRef.current?.issueFormation(f)}
            onToggleSlowMo={() => engineRef.current?.toggleSlowMo()}
            onCycleCamera={() => engineRef.current?.cycleBattleCamera()}
            onRetreat={() => engineRef.current?.retreatFromBattle()}
            onFinishBattle={handleFinishBattle}
            onSailMode={(m) => engineRef.current?.setSailMode(m)}
            onFireVolley={() => engineRef.current?.fireNavalVolley()}
            touch={showMobileControls}
          />
          {showMobileControls && engineRef.current && (
            <TouchControls
              input={engineRef.current.input}
              settings={settings}
              onCycleCamera={() => engineRef.current?.cycleBattleCamera()}
              onToggleCommand={() => engineRef.current?.toggleSlowMo()}
            />
          )}
        </>
      )}

      {/* Inventory & Equipment */}
      {screen === 'inventory' && campaign && (
        <InventoryScreen
          state={campaign}
          onClose={() => enterScreen('campaign', campaign)}
          onBuyItem={(itemId, price) => {
            audio.playCoin();
            const inv = [...campaign.inventory];
            const ex = inv.find((i) => i.itemId === itemId && !i.customItem);
            if (ex) ex.count += 1;
            else inv.push({ uid: `itm_${Date.now()}_${Math.random()}`, itemId, count: 1 });
            setCampaign({ ...campaign, hero: { ...campaign.hero, gold: campaign.hero.gold - price }, inventory: inv });
          }}
          onSellItem={(uid, price) => {
            audio.playCoin();
            const inv = campaign.inventory.map((i) => (i.uid === uid ? { ...i, count: i.count - 1 } : i)).filter((i) => i.count > 0);
            setCampaign({ ...campaign, hero: { ...campaign.hero, gold: campaign.hero.gold + price }, inventory: inv });
          }}
          onToggleLock={(uid) => {
            setCampaign({ ...campaign, inventory: campaign.inventory.map((i) => (i.uid === uid ? { ...i, locked: !i.locked } : i)) });
          }}
          onEquipItem={(itemId, slot: EquipSlot, loadout: LoadoutType) => {
            audio.playClick();
            const nextLoadouts = {
              ...campaign.hero.loadouts,
              [loadout]: { ...campaign.hero.loadouts[loadout], [slot]: itemId },
            };
            setCampaign({ ...campaign, hero: { ...campaign.hero, loadouts: nextLoadouts } });
          }}
          onChangeLoadout={(lo) => setCampaign({ ...campaign, hero: { ...campaign.hero, activeLoadout: lo } })}
        />
      )}

      {/* Character & Skills */}
      {screen === 'character' && campaign && (
        <CharacterScreen
          state={campaign}
          onAddAttribute={(attr: AttributeId) => {
            if (campaign.hero.attributePoints <= 0) return;
            audio.playClick();
            setCampaign({
              ...campaign,
              hero: {
                ...campaign.hero,
                attributePoints: campaign.hero.attributePoints - 1,
                attributes: { ...campaign.hero.attributes, [attr]: campaign.hero.attributes[attr] + 1 },
              },
            });
          }}
          onAddFocus={(skill: SkillId) => {
            if (campaign.hero.focusPoints <= 0) return;
            audio.playClick();
            setCampaign({
              ...campaign,
              hero: {
                ...campaign.hero,
                focusPoints: campaign.hero.focusPoints - 1,
                skills: {
                  ...campaign.hero.skills,
                  [skill]: { ...campaign.hero.skills[skill], focus: Math.min(5, campaign.hero.skills[skill].focus + 1) },
                },
              },
            });
          }}
          onUnlockPerk={(skill: SkillId, perkId: string) => {
            audio.playCoin();
            setCampaign({
              ...campaign,
              hero: {
                ...campaign.hero,
                skills: {
                  ...campaign.hero.skills,
                  [skill]: {
                    ...campaign.hero.skills[skill],
                    unlockedPerks: [...campaign.hero.skills[skill].unlockedPerks, perkId],
                  },
                },
              },
            });
            showToast('Perk unlocked!');
          }}
          onClose={() => enterScreen('campaign', campaign)}
        />
      )}

      {/* 3D Smithing Forge */}
      {screen === 'forge' && campaign && (
        <ForgeScreen
          state={campaign}
          onClose={() => enterScreen('campaign', campaign)}
          onScaleChange={(s) => engineRef.current?.setForgeWeaponScale(s)}
          onRefineCharcoal={() => {
            audio.playForgeHammer();
            const next = {
              ...campaign,
              hero: { ...campaign.hero, stamina: Math.max(0, campaign.hero.stamina - 8) },
              smithingMaterials: {
                ...campaign.smithingMaterials,
                oak: Math.max(0, campaign.smithingMaterials.oak - 1),
                charcoal: campaign.smithingMaterials.charcoal + 2,
              },
            };
            grantSkillXp(next.hero, 'smithing', 25);
            setCampaign(next);
          }}
          onSmeltOre={() => {
            audio.playForgeHammer();
            const next = {
              ...campaign,
              hero: { ...campaign.hero, stamina: Math.max(0, campaign.hero.stamina - 10) },
              smithingMaterials: {
                ...campaign.smithingMaterials,
                ore: Math.max(0, campaign.smithingMaterials.ore - 1),
                charcoal: Math.max(0, campaign.smithingMaterials.charcoal - 1),
                iron: campaign.smithingMaterials.iron + 2,
                steel: campaign.smithingMaterials.steel + 1,
              },
            };
            grantSkillXp(next.hero, 'smithing', 32);
            setCampaign(next);
          }}
          onForgeWeapon={(item: ItemDef, orderId?: string) => {
            audio.playForgeHammer();
            const next = {
              ...campaign,
              hero: { ...campaign.hero, stamina: Math.max(0, campaign.hero.stamina - 20) },
              inventory: [...campaign.inventory, { uid: `forged_${Date.now()}`, itemId: item.id, customItem: item, count: 1 }],
              smithingMaterials: {
                ...campaign.smithingMaterials,
                iron: Math.max(0, campaign.smithingMaterials.iron - 2),
                charcoal: Math.max(0, campaign.smithingMaterials.charcoal - 1),
              },
              smithingOrders: campaign.smithingOrders.map((o) => (o.id === orderId ? { ...o, completed: true } : o)),
            };
            if (orderId) {
              const ord = campaign.smithingOrders.find((o) => o.id === orderId);
              if (ord) next.hero.gold += ord.rewardDenar;
            }
            grantSkillXp(next.hero, 'smithing', 75);
            setCampaign(next);
            showToast(`Forged ${item.name}!`);
          }}
        />
      )}

      {/* Arena Tournament */}
      {screen === 'arena' && (
        <ArenaScreen
          heroGold={campaign?.hero.gold ?? 500}
          currentRound={arenaRound}
          settlementName={arenaMode === 'town' && campaign?.currentSettlementId ? (campaign.settlements.find((s) => s.id === campaign.currentSettlementId)?.name || 'Solmar') : 'Solmar Grand'}
          onClose={() => enterScreen(campaign ? 'campaign' : 'menu', campaign)}
          onStartRound={(bet) => {
            setArenaBet(bet);
            if (campaign) {
              setCampaign({ ...campaign, hero: { ...campaign.hero, gold: Math.max(0, campaign.hero.gold - bet) } });
            }
            const allyCount = arenaRound === 1 ? 3 : arenaRound === 2 ? 1 : 0;
            const enemyCount = arenaRound === 1 ? 4 : arenaRound === 2 ? 2 : 1;
            const setup: ActiveBattleSetup = {
              type: 'arena',
              title: `Arena Round ${arenaRound}`,
              enemyName: 'Arena Contenders',
              enemyKingdom: 'bandit',
              biome: 'desert',
              arenaRound,
              playerTroops: allyCount > 0 ? [{ troopId: 'aurelia_t2_inf', count: allyCount, wounded: 0 }] : [],
              enemyTroops: [{ troopId: arenaRound >= 3 ? 'aurelia_t4_vet' : 'bandit_mountain', count: enemyCount, wounded: 0 }],
            };
            setScreen('battle');
            engineRef.current?.startBattleScene(setup, campaign?.hero.culture || 'aurelia', campaign?.hero.banner || {
              pattern: 'sunburst', primaryColor: '#7A2D2A', secondaryColor: '#3B1916', emblem: 'sun', emblemColor: '#EBC266', motto: 'Glory',
            });
          }}
        />
      )}

      {/* 3D NPC Dialogue */}
      {screen === 'dialogue' && dialogue && campaign && (
        <DialogueModal
          dialogue={dialogue}
          banner={campaign.kingdoms.find((k) => k.id === dialogue.kingdom)?.banner || campaign.hero.banner}
          onChoice={handleDialogueChoice}
        />
      )}

      {/* Kingdom Dashboard */}
      {/* Encyclopedia Overlay */}
      {screen === 'encyclopedia' && campaign && (
        <EncyclopediaScreen
          state={campaign}
          onToggleFavorite={(id) => {
            const favs = campaign.favoriteEncyclopediaIds || [];
            const nextFavs = favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id];
            setCampaign({ ...campaign, favoriteEncyclopediaIds: nextFavs });
          }}
          onClose={() => enterScreen('campaign')}
        />
      )}

      {screen === 'kingdom' && campaign && (
        <KingdomScreen
          state={campaign}
          onClose={() => enterScreen('campaign', campaign)}
          onAssignRole={(cmpId, role: ClanRoleId | null) => {
            setCampaign({
              ...campaign,
              companions: campaign.companions.map((c) => (c.id === cmpId ? { ...c, role } : c.role === role ? { ...c, role: null } : c)),
            });
          }}
          onSpawnSubParty={(cmpId) => {
            const cmp = campaign.companions.find((c) => c.id === cmpId);
            if (!cmp) return;
            setCampaign({
              ...campaign,
              companions: campaign.companions.map((c) => (c.id === cmpId ? { ...c, leadingSubParty: true } : c)),
              mapParties: [
                ...campaign.mapParties,
                {
                  id: `sub_${cmp.id}`,
                  name: `${cmp.name}'s Warband`,
                  kind: 'companion',
                  x: campaign.partyX + 4,
                  z: campaign.partyZ + 4,
                  vx: 0, vz: 0, speed: 4.1, size: 18,
                  troops: [{ troopId: 'aurelia_t2_inf', count: 16, wounded: 0 }],
                  isNaval: false, leaderName: cmp.name, relation: 100, patrolAngle: 0,
                },
              ],
            });
            showToast(`${cmp.name} raised a clan sub-party!`);
          }}
          onBuyWorkshop={(settlementId, type) => {
            const spec = WORKSHOP_TYPES.find((w) => w.type === type)!;
            audio.playCoin();
            setCampaign({
              ...campaign,
              hero: { ...campaign.hero, gold: campaign.hero.gold - spec.cost },
              workshops: [...campaign.workshops, { id: `ws_${Date.now()}`, settlementId, type, name: spec.name, rawMaterial: spec.rawMaterial, dailyProfit: spec.baseProfit, cost: spec.cost }],
            });
            showToast(`Purchased ${spec.name}!`);
          }}
          onLaunchCaravan={(originId) => {
            const cost = campaign.hero.culture === 'qazari' ? 1400 : 2000;
            audio.playCoin();
            setCampaign({
              ...campaign,
              hero: { ...campaign.hero, gold: campaign.hero.gold - cost },
              caravans: [...campaign.caravans, { id: `cv_${Date.now()}`, leaderName: 'Solmar Master-Merchant', originSettlementId: originId, targetSettlementId: 'town_qazar', dailyProfit: 220, escortSize: 24, x: campaign.partyX, z: campaign.partyZ }],
            });
            showToast('Caravan departed on trade routes!');
          }}
          onVote={(voteId, optIdx) => {
            const v = campaign.councilVotes.find((x) => x.id === voteId);
            if (!v) return;
            audio.playCoin();
            setCampaign({
              ...campaign,
              hero: { ...campaign.hero, influence: campaign.hero.influence - v.costInfluence },
              councilVotes: campaign.councilVotes.map((cv) =>
                cv.id === voteId
                  ? {
                      ...cv,
                      resolved: true,
                      options: cv.options.map((o, i) => (i === optIdx ? { ...o, supportPct: Math.min(100, o.supportPct + 30) } : o)),
                    }
                  : cv
              ),
            });
            showToast('Council vote cast!');
          }}
          onDiplomacy={(targetKingdom: KingdomId, action) => {
            audio.playClick();
            const rels = { ...campaign.relations };
            let renown = campaign.hero.renown;
            if (action === 'war') rels[targetKingdom] = -40;
            else if (action === 'peace') rels[targetKingdom] = Math.max(0, (rels[targetKingdom] ?? 0) + 15);
            else if (action === 'mercenary') { rels[targetKingdom] = (rels[targetKingdom] ?? 0) + 10; showToast('Mercenary contract sealed!'); }
            else if (action === 'vassal') { rels[targetKingdom] = (rels[targetKingdom] ?? 0) + 20; showToast('Oath of vassalage sworn!'); }
            else if (action === 'exile') {
              rels[targetKingdom] = (rels[targetKingdom] ?? 0) - 35;
              renown = Math.max(0, renown - 15);
              showToast('Rival noble Exiled & Disgraced (-15 Renown, -35 Relation).');
            }
            setCampaign({ ...campaign, relations: rels, hero: { ...campaign.hero, renown } });
          }}
          onHireMinorClan={(clanId) => {
            audio.playCoin();
            setCampaign({
              ...campaign,
              minorClans: campaign.minorClans.map((m) => (m.id === clanId ? { ...m, hiredBy: 'player_kingdom' } : m)),
            });
            showToast('Mercenary clan sworn to your banner!');
          }}
          onFoundKingdom={() => {
            audio.playVictoryFanfare();
            showToast('Sovereign Kingdom of New Solmar proclaimed!');
          }}
          onRansomCaptives={() => {
            const count = campaign.captives.reduce((s, c) => s + c.count, 0);
            const payout = count * 45;
            audio.playCoin();
            setCampaign({ ...campaign, captives: [], hero: { ...campaign.hero, gold: campaign.hero.gold + payout } });
            showToast(`Ransomed ${count} captives for ${payout} Denars!`);
          }}
          onRetireSuccession={() => {
            audio.playClick();
            const heir = campaign.hero.children[0];
            showToast(heir ? `Banner passed to ${heir.name}!` : 'No adult heir yet — continue building your dynasty.');
          }}
        />
      )}

      {/* Settings Modal */}
      {screen === 'settings' && (
        <SettingsModal
          settings={settings}
          hasActiveCampaign={!!campaign}
          onUpdate={updateSettings}
          onSaveSlot={(slot) => {
            if (campaign) {
              saveCampaignSlot(slot, campaign);
              setSaveExists(true);
              showToast(`Saved to Slot ${slot}.`);
            }
          }}
          onLoadSlot={(slot) => {
            const loaded = loadCampaignSlot(slot);
            if (loaded) {
              setCampaign(loaded);
              enterScreen('campaign', loaded);
              showToast(`Loaded Slot ${slot}.`);
            }
          }}
          onDeleteSlot={(slot) => {
            deleteSaveSlot(slot);
            setSaveExists(hasAnySave());
          }}
          onClose={() => enterScreen(prevScreen === 'settings' ? 'menu' : prevScreen, campaign)}
        />
      )}

      {/* Collapsible Top-Right Debug Drawer */}
      <DebugDrawer
        fps={perfStats.fps}
        drawCalls={perfStats.drawCalls}
        activeUnits={perfStats.activeUnits}
        models={perfStats.models}
        grassBlades={perfStats.grassBlades}
        cascades={perfStats.cascades}
        settings={settings}
        onUpdateSettings={updateSettings}
        onGrantResources={() => {
          if (!campaign) return;
          audio.playCoin();
          const troops = [...campaign.troops];
          const ex = troops.find((t) => t.troopId === 'aurelia_t3_legion');
          if (ex) ex.count += 10;
          else troops.push({ troopId: 'aurelia_t3_legion', count: 10, wounded: 0 });
          setCampaign({
            ...campaign,
            hero: { ...campaign.hero, gold: campaign.hero.gold + 5000, influence: campaign.hero.influence + 50 },
            troops,
          });
          showToast('Granted +5,000 Denar, +50 Influence, +10 Legionaries.');
        }}
        onJumpBattle={handleJumpBattle}
      />

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bronze-frame px-4 py-2 rounded text-xs font-serif-display text-[#F6DC92] pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
