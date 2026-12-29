import React, { useState } from 'react';
import { Anchor, Crosshair, Flag, Shield, Swords } from 'lucide-react';
import type { BattleSnapshot, FormationType, OrderType, ProjectedMarker, SquadGroup } from '../../data/types';

interface Props {
  snap: BattleSnapshot;
  markers?: ProjectedMarker[];
  showTelemetry: boolean;
  onSelectSquad: (sq: SquadGroup) => void;
  onOrder: (order: OrderType) => void;
  onFormation: (form: FormationType) => void;
  onToggleSlowMo: () => void;
  onCycleCamera: () => void;
  onRetreat: () => void;
  onFinishBattle: () => void;
  onSailMode?: (m: 'furl' | 'half' | 'full' | 'oars') => void;
  onFireVolley?: () => void;
  /** On-screen touch controls own the lower corners, so the status panel moves to the top left. */
  touch?: boolean;
}

const SQUADS: { id: SquadGroup; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'infantry', label: 'Infantry' },
  { id: 'archers', label: 'Archers' },
  { id: 'cavalry', label: 'Cavalry' },
  { id: 'horse_archers', label: 'H-Archers' },
];

const FORMATIONS: FormationType[] = ['line', 'shield_wall', 'loose', 'circle', 'square', 'skein', 'column', 'scatter'];
const ORDERS: { id: OrderType; label: string }[] = [
  { id: 'charge', label: 'Charge' },
  { id: 'advance', label: 'Advance' },
  { id: 'follow', label: 'Follow' },
  { id: 'fallback', label: 'Fallback' },
  { id: 'stop', label: 'Hold' },
  { id: 'fire_at_will', label: 'Fire at Will' },
  { id: 'hold_fire', label: 'Hold Fire' },
  { id: 'delegate', label: 'Delegate AI' },
];

export const BattleHUD: React.FC<Props> = ({
  snap,
  markers = [],
  showTelemetry,
  onSelectSquad,
  onOrder,
  onFormation,
  onToggleSlowMo,
  onCycleCamera,
  onRetreat,
  onFinishBattle,
  onSailMode,
  onFireVolley,
  touch = false,
}) => {
  const [cmdOpen, setCmdOpen] = useState(false);

  const totalForce = Math.max(1, snap.allyTotal + snap.enemyTotal);
  const allyPct = (snap.allyTotal / totalForce) * 100;
  const spreadPx = Math.round(14 + (snap.rangedSpread ?? 0.4) * 34);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 overflow-hidden">
      {/* Screen-Projected Floating Circular Cream-Gold Squad Emblems (Refs #2 & #7) */}
      <div className="fixed inset-0 pointer-events-none z-0">
        {markers.map((m) => {
          if (!m.visible || m.kind !== 'squad') return null;
          const isEnemy = !!m.isEnemy;
          return (
            <div
              key={m.id}
              className="fixed -translate-x-1/2 -translate-y-full w-8 h-8 rounded-full flex flex-col items-center justify-center border text-[9px] font-bold tabular-nums"
              style={{
                left: `${m.x}px`,
                top: `${m.y}px`,
                backgroundColor: isEnemy ? 'rgba(130, 56, 52, 0.56)' : 'rgba(220, 200, 160, 0.52)',
                borderColor: isEnemy ? 'rgba(232, 130, 120, 0.85)' : 'rgba(255, 244, 214, 0.85)',
                color: isEnemy ? '#FFEAE6' : '#241B12',
              }}
            >
              <span>{m.count}</span>
            </div>
          );
        })}
      </div>

      {/* Shrinking Circular Ranged Reticle (Ref #2) + 4-Dir Melee Indicator */}
      {snap.isDrawingRanged && !snap.playerDown && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FFF6DE]/90 pointer-events-none transition-all duration-75"
          style={{ width: `${spreadPx}px`, height: `${spreadPx}px` }}
        />
      )}
      {!snap.isDrawingRanged && !snap.playerDown && snap.attackDir && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 pointer-events-none flex items-center justify-center">
          <div className="w-1.5 h-1.5 rounded-full bg-[#FFF6DE]/70" />
          <div
            className={`absolute w-2.5 h-2.5 border-[#F2C36B] ${
              snap.attackDir === 'up' ? 'top-0 border-t-2 border-l-2 rotate-45' :
              snap.attackDir === 'down' ? 'bottom-0 border-b-2 border-r-2 rotate-45' :
              snap.attackDir === 'left' ? 'left-0 border-l-2 border-b-2 rotate-45' :
              'right-0 border-r-2 border-t-2 rotate-45'
            }`}
          />
        </div>
      )}

      {/* Top Center Balance Bar + Curved Parchment Commander Order Scroll (Ref #7) */}
      <div className="relative z-10 flex flex-col items-center gap-1.5 w-full">
        <div className="w-72 md:w-96 flex items-center gap-2">
          <span className="text-[11px] font-bold text-[#9AD474] tabular-nums w-10 text-right">{snap.allyTotal}</span>
          <div className="flex-1 h-2.5 bg-[#3A1E1C] border border-[#8A6B39] rounded-sm overflow-hidden flex">
            <div className="h-full bg-[#6FA352] transition-all duration-200" style={{ width: `${allyPct}%` }} />
            <div className="h-full bg-[#B84A44] flex-1" />
          </div>
          <span className="text-[11px] font-bold text-[#E68278] tabular-nums w-10">{snap.enemyTotal}</span>
        </div>

        {/* Parchment Commander Order Scroll */}
        <div className="parchment-scroll px-5 py-1 rounded-sm flex items-center gap-2.5 text-[11px] font-serif-display font-semibold tracking-wide max-w-lg">
          <span className="w-5 h-5 rounded-full bg-[#4A3620] border border-[#C9A45C] flex items-center justify-center text-[9px] text-[#FFF0C2] shrink-0">
            {(snap.commanderName || 'C').slice(0, 1)}
          </span>
          <span className="truncate">
            {snap.commanderOrderText || `${snap.selectedSquad.toUpperCase()} — ${snap.currentOrder.replace('_', ' ')}`}
          </span>
        </div>

        <div className="text-[10px] text-[#E6D6B8] bg-[#16120E]/75 border border-[#5B4728]/70 px-2.5 py-0.5 rounded tabular-nums">
          Wave {snap.activeWaveNum || 1} · Cap {snap.maxActiveCap || snap.activeUnitCount} · Reserves {snap.allyReserve}/{snap.enemyReserve}
          {snap.isCouchedLance && <span className="text-[#F6DC92] font-bold ml-2">COUCHED LANCE</span>}
        </div>

        {snap.gateHp !== undefined && snap.gateMaxHp !== undefined && (
          <div className="bronze-frame px-3 py-1 rounded text-[11px] flex items-center gap-2 tabular-nums">
            <Shield className="w-3.5 h-3.5 text-[#E09A42]" />
            <span>Timber Gate: {snap.gateHp}/{snap.gateMaxHp}</span>
          </div>
        )}
        {snap.enemyShipHp !== undefined && snap.playerShipHp !== undefined && (
          <div className="bronze-frame px-3 py-1 rounded text-[11px] flex items-center gap-3 tabular-nums">
            <span className="text-[#6FA352]">Your Hull: {snap.playerShipHp}</span>
            <span className="text-[#C8655B]">Enemy Hull: {snap.enemyShipHp}</span>
            <span>Speed: {snap.shipSpeedPct}%</span>
          </div>
        )}
      </div>

      {/* Top-Right Translucent Green/Red Combat Feed */}
      <div className="fixed top-14 right-3 flex flex-col items-end gap-1 w-64 z-10">
        {snap.killFeed.map((kf) => (
          <div
            key={kf.id}
            className={`px-2.5 py-1 rounded text-[10px] flex items-center gap-1.5 border ${
              kf.side === 'ally'
                ? 'bg-[#2C3F22]/88 border-[#6FA352]/70 text-[#EBF6E2]'
                : 'bg-[#46211F]/88 border-[#B84A44]/70 text-[#FBE9E7]'
            }`}
          >
            <Swords className="w-3 h-3 shrink-0" />
            <span className="truncate">{kf.attacker} → {kf.victim} ({kf.outcome})</span>
          </div>
        ))}
      </div>

      {/* Tactical Command Wheel / Slow-Mo Overlay */}
      {(cmdOpen || snap.slowMo) && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bronze-frame-solid rounded p-4 w-[92vw] max-w-lg pointer-events-auto space-y-3 z-40">
          <div className="flex justify-between items-center border-b border-[#5B4728] pb-2">
            <h3 className="font-serif-display text-sm text-[#E0B866]">Tactical Command (0.15x Slow Motion)</h3>
            <button onClick={() => { setCmdOpen(false); if (snap.slowMo) onToggleSlowMo(); }} className="text-xs text-[#B8AA92] hover:text-[#F0E4CE] cursor-pointer">
              Close
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SQUADS.map((sq) => (
              <button
                key={sq.id}
                onClick={() => onSelectSquad(sq.id)}
                className={`px-2.5 py-1.5 rounded text-xs border cursor-pointer ${
                  snap.selectedSquad === sq.id ? 'bg-[#7D4F18] border-[#E0B866] text-[#FFF6E6]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                }`}
              >
                {sq.label}
              </button>
            ))}
          </div>
          <div>
            <div className="text-[11px] text-[#C9A45C] mb-1">Orders</div>
            <div className="grid grid-cols-4 gap-1.5">
              {ORDERS.map((o) => (
                <button key={o.id} onClick={() => onOrder(o.id)} className="btn-solmar py-1.5 px-2 rounded text-[11px] cursor-pointer">
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#C9A45C] mb-1">Formations</div>
            <div className="grid grid-cols-4 gap-1.5">
              {FORMATIONS.map((f) => (
                <button
                  key={f}
                  onClick={() => onFormation(f)}
                  className={`py-1 px-2 rounded text-[11px] capitalize border cursor-pointer ${
                    snap.currentFormation === f ? 'bg-[#5A3E1D] border-[#E0B866] text-[#FFF6E6]' : 'bg-[#1A140F] border-[#5B4728] text-[#B8AA92]'
                  }`}
                >
                  {f.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Row: Left Telemetry Log | Center Damage Stack & Target Name | Right Ornate Portrait + Bars */}
      <div className="relative z-10 flex items-end justify-between gap-2 w-full">
        {/* Bottom-Left Telemetry */}
        <div className="flex flex-col gap-1 max-w-xs">
          {showTelemetry && !touch && snap.telemetry.map((t) => (
            <div
              key={t.id}
              className={`px-2 py-0.5 rounded text-[10px] bg-[#16120E]/75 border border-[#5B4728]/50 ${
                t.tone === 'positive' ? 'text-[#89C268]' :
                t.tone === 'negative' ? 'text-[#E07970]' :
                t.tone === 'gold' ? 'text-[#EBC266]' : 'text-[#D6C8AE]'
              }`}
            >
              {t.text}
            </div>
          ))}

          <div className="flex flex-wrap gap-1.5 pointer-events-auto pt-1">
            {!touch && (
              <>
                <button onClick={() => { setCmdOpen((c) => !c); onToggleSlowMo(); }} className="btn-solmar px-2.5 py-1.5 rounded text-[11px] flex items-center gap-1 cursor-pointer">
                  <Flag className="w-3.5 h-3.5 text-[#E0B866]" /> Orders
                </button>
                <button onClick={onCycleCamera} className="btn-solmar px-2.5 py-1.5 rounded text-[11px] flex items-center gap-1 cursor-pointer">
                  <Crosshair className="w-3.5 h-3.5" /> {snap.cameraMode.toUpperCase()}
                </button>
              </>
            )}
            <button onClick={onRetreat} className="btn-solmar px-2.5 py-1.5 rounded text-[11px] cursor-pointer">
              Retreat
            </button>
            {snap.type === 'naval' && onSailMode && onFireVolley && (
              <>
                {(['furl', 'oars', 'half', 'full'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => onSailMode(m)}
                    className={`px-2 py-1 rounded text-[10px] capitalize border cursor-pointer ${
                      snap.shipSailMode === m ? 'bg-[#3C5870] border-[#8CC0E8]' : 'bg-[#1A140F] border-[#5B4728]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
                <button onClick={onFireVolley} className="btn-solmar-primary px-2.5 py-1 rounded text-[10px] flex items-center gap-1 cursor-pointer">
                  <Anchor className="w-3 h-3" /> Volley
                </button>
              </>
            )}
          </div>
        </div>

        {/* Bottom-Center Damage Delivered Stack + Target Name (Refs #2 & #7) */}
        <div className={`hidden sm:flex flex-col items-center gap-0.5 pointer-events-none ${touch ? 'fixed bottom-[68px] left-1/2 -translate-x-1/2' : 'pb-1'}`}>
          {(snap.damagePopups || []).slice(-3).map((dp) => (
            <div
              key={dp.id}
              className={`text-xs font-serif-display font-bold tabular-nums drop-shadow ${
                dp.isHead ? 'text-[#F6DC92]' : dp.isMount ? 'text-[#D8A86E]' : 'text-[#F2E8D2]'
              }`}
            >
              {dp.amount} {dp.label}
            </div>
          ))}
          {snap.targetName && (
            <div className="text-xs font-serif-display text-[#F6EEDB] bg-[#16120E]/68 border border-[#8A6D3F]/60 px-3 py-0.5 rounded mt-1">
              {snap.targetName}
              {snap.targetDistance !== undefined && (
                <span className="text-[10px] text-[#C9A45C] ml-1.5 tabular-nums">{snap.targetDistance.toFixed(1)}m</span>
              )}
            </div>
          )}
        </div>

        {/* Bottom-Right Ornate Circular Portrait + Curved HP/Mount/Shield Bars + Ammo */}
        <div className={`bronze-frame rounded p-2 flex items-center gap-2.5 text-[11px] tabular-nums bg-[#17120D]/88 ${touch ? 'fixed top-9 left-3' : ''}`}>
          <div className="space-y-1 w-36">
            <div>
              <div className="flex justify-between text-[10px] text-[#F0E4CE]">
                <span>{snap.playerDown ? snap.spectatingName.slice(0, 12) : 'HP'}</span>
                <span>{Math.round(snap.playerHp)}/{snap.playerMaxHp}</span>
              </div>
              <div className="h-2 bg-[#1A140F] border border-[#5B4728] rounded-sm overflow-hidden">
                <div className="h-full bg-[#B84A44]" style={{ width: `${Math.max(0, (snap.playerHp / Math.max(1, snap.playerMaxHp)) * 100)}%` }} />
              </div>
            </div>

            {snap.isMounted && (
              <div>
                <div className="h-1.5 bg-[#1A140F] border border-[#5B4728] rounded-sm overflow-hidden">
                  <div className="h-full bg-[#C9A45C]" style={{ width: `${Math.max(0, (snap.mountHp / Math.max(1, snap.mountMaxHp)) * 100)}%` }} />
                </div>
              </div>
            )}

            <div className="flex justify-between text-[10px] text-[#D6C8AE] pt-0.5 border-t border-[#5B4728]/60">
              <span className="truncate max-w-[82px]">{snap.activeWeaponName}</span>
              <span className="font-bold text-[#F2E0BA]">
                {snap.shieldMaxHp > 0 ? `Shd ${Math.round(snap.shieldHp)}` : snap.ammo}
              </span>
            </div>
          </div>

          <div className="w-11 h-11 rounded-full border-2 border-[#C9A45C] bg-[#362619] flex items-center justify-center font-serif-display text-sm text-[#F2E0BA] shrink-0">
            {snap.isBlocking ? <Shield className="w-5 h-5 text-[#EBC266]" /> : (snap.commanderName || 'H').slice(0, 1)}
          </div>
        </div>
      </div>

      {/* Post-Battle Victory / Defeat / Retreat Modal */}
      {snap.outcome !== 'ongoing' && (
        <div className="fixed inset-0 bg-[#140F0B]/78 z-50 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bronze-frame-solid rounded p-6 max-w-md w-full text-center space-y-4">
            <h2 className={`font-serif-display text-3xl font-bold ${
              snap.outcome === 'victory' ? 'text-[#EBC266]' : snap.outcome === 'retreat' ? 'text-[#C9A45C]' : 'text-[#C8655B]'
            }`}>
              {snap.outcome === 'victory' ? 'Victory!' : snap.outcome === 'retreat' ? 'Orderly Retreat' : 'Defeated'}
            </h2>
            <div className="grid grid-cols-2 gap-2 text-xs bronze-inset p-3 rounded tabular-nums">
              <div className="text-[#B8AA92]">Knocked Out By You</div><div className="text-[#F0E4CE] font-semibold">{snap.playerKills}</div>
              <div className="text-[#B8AA92]">Captives Secured</div><div className="text-[#F0E4CE] font-semibold">{snap.captivesTaken}</div>
              <div className="text-[#B8AA92]">Denars Looted</div><div className="text-[#E0B866] font-semibold">+{snap.lootGold}</div>
              <div className="text-[#B8AA92]">Renown Earned</div><div className="text-[#6FA352] font-semibold">+{snap.renownEarned}</div>
              <div className="text-[#B8AA92]">Combat XP</div><div className="text-[#C9A45C] font-semibold">+{snap.xpEarned}</div>
            </div>
            <button onClick={onFinishBattle} className="btn-solmar-primary w-full py-3 rounded text-sm font-semibold cursor-pointer">
              Continue Campaign
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
