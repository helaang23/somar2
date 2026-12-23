import React, { useRef, useState } from 'react';
import { Crosshair, Flag, Shield, Sword, ArrowUp, Footprints } from 'lucide-react';
import type { InputManager } from '../../core/inputManager';
import type { AttackDir, GameSettings } from '../../data/types';

interface Props {
  input: InputManager;
  settings: GameSettings;
  onCycleCamera: () => void;
  onToggleCommand: () => void;
}

export const TouchControls: React.FC<Props> = ({ input, settings, onCycleCamera, onToggleCommand }) => {
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyCenterRef = useRef<{ x: number; y: number } | null>(null);
  const atkStartRef = useRef<{ x: number; y: number } | null>(null);

  const flip = settings.leftHanded;

  const onJoyDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    joyCenterRef.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  const onJoyMove = (e: React.PointerEvent) => {
    if (!joyCenterRef.current) return;
    const dx = e.clientX - joyCenterRef.current.x;
    const dy = e.clientY - joyCenterRef.current.y;
    const maxR = 44;
    const d = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, d);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    setJoyKnob({ x: kx, y: ky });
    input.touchMoveX = kx / maxR;
    input.touchMoveZ = -ky / maxR;
    input.touchSprint = d > maxR * 0.85;
  };

  const onJoyUp = () => {
    joyCenterRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    input.touchMoveX = 0;
    input.touchMoveZ = 0;
    input.touchSprint = false;
  };

  const onAtkDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    atkStartRef.current = { x: e.clientX, y: e.clientY };
    if (settings.simpleTapAttack) {
      input.triggerAttack('right');
    }
  };

  const onAtkUp = (e: React.PointerEvent) => {
    if (!atkStartRef.current) return;
    const dx = e.clientX - atkStartRef.current.x;
    const dy = e.clientY - atkStartRef.current.y;
    atkStartRef.current = null;
    if (!settings.simpleTapAttack || Math.hypot(dx, dy) > 16) {
      let dir: AttackDir = 'right';
      if (Math.abs(dx) > Math.abs(dy)) dir = dx > 0 ? 'right' : 'left';
      else dir = dy < 0 ? 'up' : 'down';
      input.triggerAttack(dir);
    }
    input.triggerRangedRelease();
  };

  const joyCfg = settings.hudElements.joystick || { x: 14, y: 18, scale: 1, opacity: 0.72 };
  const atkCfg = settings.hudElements.attack || { x: 14, y: 20, scale: 1.05, opacity: 0.85 };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none">
      {/* Dynamic Left Joystick */}
      <div
        className="absolute pointer-events-auto rounded-full border-2 border-[#C9A45C]/65 bg-[#16120E]/55 flex items-center justify-center"
        style={{
          width: 112 * joyCfg.scale,
          height: 112 * joyCfg.scale,
          opacity: joyCfg.opacity,
          bottom: `${joyCfg.y}%`,
          [flip ? 'right' : 'left']: '20px',
          touchAction: 'none',
        }}
        onPointerDown={onJoyDown}
        onPointerMove={onJoyMove}
        onPointerUp={onJoyUp}
        onPointerCancel={onJoyUp}
      >
        <div
          className="rounded-full border border-[#F0D088] bg-[#8A642D]/80"
          style={{
            width: 46 * joyCfg.scale,
            height: 46 * joyCfg.scale,
            transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
          }}
        />
      </div>

      {/* Right Action Cluster */}
      <div
        className="absolute pointer-events-auto flex flex-col items-center gap-2.5"
        style={{
          bottom: `${atkCfg.y - 6}%`,
          [flip ? 'left' : 'right']: '20px',
          opacity: atkCfg.opacity,
        }}
      >
        {/* Weapon Slot Arc */}
        <div className="flex gap-1.5">
          {[0, 1, 2, 3].map((slot) => (
            <button
              key={slot}
              onClick={() => input.triggerSlot(slot)}
              className="w-11 h-11 rounded-full bg-[#1C1611]/85 border border-[#8A6B39] text-[#F0E4CE] text-xs font-semibold flex items-center justify-center active:scale-95"
            >
              {slot + 1}
            </button>
          ))}
        </div>

        <div className="flex items-end gap-2.5">
          {/* Block Button */}
          <button
            onPointerDown={() => { input.touchBlocking = true; }}
            onPointerUp={() => { input.touchBlocking = false; }}
            onPointerCancel={() => { input.touchBlocking = false; }}
            className="w-16 h-16 rounded-full bg-[#243242]/85 border-2 border-[#C9A45C] text-[#F0E4CE] flex flex-col items-center justify-center active:scale-95"
            style={{ touchAction: 'none' }}
          >
            <Shield className="w-6 h-6" />
            <span className="text-[10px]">Block</span>
          </button>

          {/* Primary Dual-Mode Attack Button */}
          <button
            onPointerDown={onAtkDown}
            onPointerUp={onAtkUp}
            onPointerCancel={onAtkUp}
            className="w-20 h-20 rounded-full bg-[#7A351E]/90 border-2 border-[#EBC266] text-[#FFF6E6] flex flex-col items-center justify-center shadow-lg active:scale-95"
            style={{ touchAction: 'none', transform: `scale(${atkCfg.scale})` }}
          >
            <Sword className="w-7 h-7" />
            <span className="text-[10px] font-semibold">Attack</span>
          </button>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => input.triggerKick()}
            className="w-12 h-12 rounded-full bg-[#241A12]/85 border border-[#8A6B39] text-[#E0C088] flex items-center justify-center active:scale-95"
            title="Kick / Shield Bash"
          >
            <Footprints className="w-5 h-5" />
          </button>
          <button
            onClick={() => input.triggerJump()}
            className="w-12 h-12 rounded-full bg-[#241A12]/85 border border-[#8A6B39] text-[#E0C088] flex items-center justify-center active:scale-95"
            title="Jump"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <button
            onClick={onCycleCamera}
            className="w-12 h-12 rounded-full bg-[#241A12]/85 border border-[#8A6B39] text-[#E0C088] flex items-center justify-center active:scale-95"
            title="1P / 3P / Overhead Camera"
          >
            <Crosshair className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Bottom-center Tactical Command Slow-Mo Trigger */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-auto">
        <button
          onClick={onToggleCommand}
          className="btn-solmar px-5 py-3 rounded-full text-xs flex items-center gap-2 min-h-[48px]"
        >
          <Flag className="w-4 h-4 text-[#E0B866]" /> Orders
        </button>
      </div>
    </div>
  );
};
