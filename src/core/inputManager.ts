import type { AttackDir, CameraMode, FormationType, OrderType, SquadGroup } from '../data/types';

export interface UnifiedInputState {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (forward positive)
  sprint: boolean;
  crouch: boolean;
  blocking: boolean;
  aiming: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
  /** Last direction the pointer was pushed: side of the next blow or guard. */
  stance: AttackDir;
  // Edge-triggered actions
  justAttackDir: AttackDir | null;
  justReleaseRanged: boolean;
  justJump: boolean;
  justKick: boolean;
  /** Steps through the carried weapons. */
  justCycleWeapon: number;
  justToggleGrip: boolean;
  justMount: boolean;
  justCycleCamera: boolean;
  justLock: boolean;
  justDrop: boolean;
  justSheathe: boolean;
  justNames: boolean;
  /** Hold to the end of the walk toggle: a slow, quiet pace. */
  walk: boolean;
  /** Adds the chosen division to the others instead of replacing them. */
  addSquad: boolean;
  justSlot: number | null; // 0..3
  justMenu: 'order' | 'formation' | null;
  /** Number pressed while a command menu is open. */
  justPick: number | null;
  justToggleFire: boolean;
  justDismountOrder: boolean;
  justSquad: SquadGroup | null;
  justOrder: OrderType | null;
  justFormation: FormationType | null;
  camRotate: number;
}

/** Where key presses go: the map and the battlefield share physical keys but not meanings. */
export type InputMode = 'none' | 'map' | 'walk' | 'battle';

const SQUAD_KEYS: Record<string, SquadGroup> = { Digit1: 'infantry', Digit2: 'archers', Digit3: 'cavalry', Digit4: 'horse_archers', Digit5: 'skirmishers', Digit6: 'guard', Digit7: 'left', Digit8: 'right', Digit0: 'all' };

export class InputManager {
  public keys = new Set<string>();
  public touchMoveX = 0;
  public touchMoveZ = 0;
  public touchBlocking = false;
  public touchAiming = false;
  public touchCrouch = false;
  public touchSprint = false;
  public walking = false;
  private lookX = 0;
  private lookY = 0;
  private mouseAttackDir: AttackDir = 'right';
  private mouseDown = false;
  private rightMouseDown = false;
  private pending: Partial<UnifiedInputState> = {};
  private mode: InputMode = 'none';
  /** Set by the battle HUD while its command menu is showing. */
  public menuOpen = false;

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;

  constructor() {
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onBlurBound = () => this.clearHeld();
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
  }

  public clearHeld(): void {
    this.keys.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchBlocking = false;
    this.touchAiming = false;
    this.touchSprint = false;
    this.touchCrouch = false;
  }

  public addLookDelta(dx: number, dy: number): void {
    this.lookX += dx;
    this.lookY += dy;
    // Update 4-dir attack stance from mouse/drag direction
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 4) {
      this.mouseAttackDir = dx > 0 ? 'right' : 'left';
    } else if (Math.abs(dy) > 4) {
      this.mouseAttackDir = dy < 0 ? 'up' : 'down';
    }
  }

  public setMouseAttack(down: boolean): void {
    if (down && !this.mouseDown) {
      this.pending.justAttackDir = this.mouseAttackDir;
    } else if (!down && this.mouseDown) {
      this.pending.justReleaseRanged = true;
    }
    this.mouseDown = down;
  }

  public setRightBlock(down: boolean): void {
    this.rightMouseDown = down;
  }

  public triggerAttack(dir: AttackDir): void {
    this.mouseAttackDir = dir;
    this.pending.justAttackDir = dir;
  }

  public triggerRangedRelease(): void {
    this.pending.justReleaseRanged = true;
  }

  public triggerJump(): void { this.pending.justJump = true; }
  public triggerKick(): void { this.pending.justKick = true; }
  public triggerCycleWeapon(step = 1): void { this.pending.justCycleWeapon = step; }
  public triggerGrip(): void { this.pending.justToggleGrip = true; }
  public triggerLock(): void { this.pending.justLock = true; }
  public triggerDrop(): void { this.pending.justDrop = true; }
  public triggerSheathe(): void { this.pending.justSheathe = true; }
  public triggerNames(): void { this.pending.justNames = true; }
  public triggerMount(): void { this.pending.justMount = true; }
  public triggerCycleCamera(): void { this.pending.justCycleCamera = true; }
  public triggerSlot(slot: number): void { this.pending.justSlot = slot; }
  public triggerMenu(m: 'order' | 'formation'): void { this.pending.justMenu = m; }
  public triggerSquad(squad: SquadGroup): void { this.pending.justSquad = squad; }
  public triggerOrder(order: OrderType): void { this.pending.justOrder = order; }
  public triggerFormation(form: FormationType): void { this.pending.justFormation = form; }
  public triggerFire(): void { this.pending.justToggleFire = true; }
  public triggerDismount(): void { this.pending.justDismountOrder = true; }

  public setMode(mode: InputMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.menuOpen = false;
    this.pending = {};
    this.clearHeld();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.mode === 'none') return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const code = e.code;
    const wasDown = this.keys.has(code);
    this.keys.add(code);
    if (this.mode === 'walk' && (code === 'Space' || code === 'Tab' || code.startsWith('Arrow'))) e.preventDefault();
    if (this.mode !== 'battle') return;
    if (/^F[1-4]$/.test(code) || code === 'Space' || code === 'Tab' || code.startsWith('Alt')) e.preventDefault();
    if (wasDown) return;
    const p = this.pending;
    if (this.menuOpen && /^Digit[1-9]$/.test(code)) {
      if (!e.ctrlKey && !e.shiftKey) { p.justPick = Number(code.slice(5)) - 1; return; }
    }
    if (SQUAD_KEYS[code]) { p.justSquad = SQUAD_KEYS[code]; p.addSquad = e.ctrlKey || e.shiftKey; if (e.ctrlKey) e.preventDefault(); }
    switch (code) {
      case 'Space': p.justJump = true; break;
      case 'KeyE': p.justKick = true; break;
      case 'KeyQ': p.justCycleWeapon = 1; break;
      case 'KeyX': p.justToggleGrip = true; break;
      case 'KeyG': p.justDrop = true; break;
      case 'KeyH': p.justSheathe = true; break;
      case 'KeyT': p.justLock = true; break;
      case 'AltLeft': case 'AltRight': p.justNames = true; break;
      case 'CapsLock': this.walking = !this.walking; break;
      case 'KeyF': p.justMount = true; break;
      case 'KeyR': p.justCycleCamera = true; break;
      case 'KeyZ': this.touchCrouch = !this.touchCrouch; break;
      case 'F1': p.justMenu = 'order'; break;
      case 'F2': p.justMenu = 'formation'; break;
      case 'F3': p.justToggleFire = true; break;
      case 'F4': p.justDismountOrder = true; break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  public consume(): UnifiedInputState {
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const p = this.pending;
    const state: UnifiedInputState = {
      moveX, moveZ,
      sprint: this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      crouch: this.touchCrouch,
      blocking: this.rightMouseDown || this.touchBlocking,
      aiming: this.mouseDown || this.touchAiming,
      lookDeltaX: this.lookX, lookDeltaY: this.lookY, stance: this.mouseAttackDir,
      justAttackDir: p.justAttackDir ?? null, justReleaseRanged: !!p.justReleaseRanged, justJump: !!p.justJump, justKick: !!p.justKick,
      justCycleWeapon: p.justCycleWeapon ?? 0, justToggleGrip: !!p.justToggleGrip, justMount: !!p.justMount, justCycleCamera: !!p.justCycleCamera, justSlot: p.justSlot ?? null,
      justMenu: p.justMenu ?? null, justPick: p.justPick ?? null, justToggleFire: !!p.justToggleFire, justDismountOrder: !!p.justDismountOrder,
      justSquad: p.justSquad ?? null, justOrder: p.justOrder ?? null, justFormation: p.justFormation ?? null,
      justLock: !!p.justLock, justDrop: !!p.justDrop, justSheathe: !!p.justSheathe, justNames: !!p.justNames, walk: this.walking, addSquad: !!p.addSquad,
      camRotate: this.mode === 'map' ? moveX : 0,
    };

    this.lookX = 0;
    this.lookY = 0;
    this.pending = {};
    return state;
  }

  public setStance(dir: AttackDir): void {
    this.mouseAttackDir = dir;
  }
}

export function cycleCameraMode(mode: CameraMode): CameraMode {
  if (mode === '3p') return '1p';
  if (mode === '1p') return 'overhead';
  return '3p';
}
