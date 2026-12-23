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
  // Edge-triggered actions
  justAttackDir: AttackDir | null;
  justReleaseRanged: boolean;
  justJump: boolean;
  justKick: boolean;
  justToggleWeaponMode: boolean;
  justMount: boolean;
  justCycleCamera: boolean;
  justLockOn: boolean;
  justSlot: number | null; // 0..3
  justCommandWheel: boolean;
  justSquad: SquadGroup | null;
  justOrder: OrderType | null;
  justFormation: FormationType | null;
  justToggleBanners: boolean;
  camRotate: number; // Q/E for campaign map
  mapSpeedRequest: 0 | 1 | 2 | null;
}

export class InputManager {
  public keys = new Set<string>();
  public touchMoveX = 0;
  public touchMoveZ = 0;
  public touchBlocking = false;
  public touchAiming = false;
  public touchCrouch = false;
  public touchSprint = false;
  private lookX = 0;
  private lookY = 0;
  private mouseAttackDir: AttackDir = 'right';
  private mouseDown = false;
  private rightMouseDown = false;
  private pending: Partial<UnifiedInputState> = {};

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
    this.pending.justAttackDir = dir;
  }

  public triggerRangedRelease(): void {
    this.pending.justReleaseRanged = true;
  }

  public triggerJump(): void { this.pending.justJump = true; }
  public triggerKick(): void { this.pending.justKick = true; }
  public triggerWeaponMode(): void { this.pending.justToggleWeaponMode = true; }
  public triggerMount(): void { this.pending.justMount = true; }
  public triggerCycleCamera(): void { this.pending.justCycleCamera = true; }
  public triggerLockOn(): void { this.pending.justLockOn = true; }
  public triggerSlot(slot: number): void { this.pending.justSlot = slot; }
  public triggerCommandWheel(): void { this.pending.justCommandWheel = true; }
  public triggerSquad(squad: SquadGroup): void { this.pending.justSquad = squad; }
  public triggerOrder(order: OrderType): void { this.pending.justOrder = order; }
  public triggerFormation(form: FormationType): void { this.pending.justFormation = form; }

  private handleKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    const wasDown = this.keys.has(code);
    this.keys.add(code);

    if (wasDown) return;

    switch (code) {
      case 'Space':
        this.pending.justJump = true;
        this.pending.mapSpeedRequest = 0;
        break;
      case 'KeyE':
        this.pending.justKick = true;
        break;
      case 'KeyX':
        this.pending.justToggleWeaponMode = true;
        break;
      case 'KeyF':
        this.pending.justMount = true;
        break;
      case 'KeyR':
        this.pending.justCycleCamera = true;
        break;
      case 'KeyZ':
        this.touchCrouch = !this.touchCrouch;
        break;
      case 'AltLeft':
      case 'AltRight':
        e.preventDefault();
        this.pending.justToggleBanners = true;
        break;
      case 'Digit1':
        this.pending.justSlot = 0;
        this.pending.justSquad = 'infantry';
        this.pending.mapSpeedRequest = 0;
        break;
      case 'Digit2':
        this.pending.justSlot = 1;
        this.pending.justSquad = 'archers';
        this.pending.mapSpeedRequest = 1;
        break;
      case 'Digit3':
        this.pending.justSlot = 2;
        this.pending.justSquad = 'cavalry';
        this.pending.mapSpeedRequest = 2;
        break;
      case 'Digit4':
        this.pending.justSlot = 3;
        this.pending.justSquad = 'horse_archers';
        break;
      case 'Digit0':
        this.pending.justSquad = 'all';
        break;
      case 'F1':
        e.preventDefault();
        this.pending.justOrder = 'charge';
        break;
      case 'F2':
        e.preventDefault();
        this.pending.justFormation = 'shield_wall';
        break;
      case 'F3':
        e.preventDefault();
        this.pending.justCommandWheel = true;
        break;
      case 'F4':
        e.preventDefault();
        this.pending.justOrder = 'fire_at_will';
        break;
      case 'F5':
        e.preventDefault();
        this.pending.justOrder = 'follow';
        break;
      case 'F6':
        e.preventDefault();
        this.pending.justOrder = 'delegate';
        break;
      case 'F7':
        e.preventDefault();
        this.pending.justOrder = 'fallback';
        break;
      default:
        break;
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

    let camRotate = 0;
    if (this.keys.has('KeyQ')) camRotate -= 1;
    if (this.keys.has('KeyE')) camRotate += 1;

    const state: UnifiedInputState = {
      moveX,
      moveZ,
      sprint: this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      crouch: this.touchCrouch,
      blocking: this.rightMouseDown || this.touchBlocking,
      aiming: this.mouseDown || this.touchAiming,
      lookDeltaX: this.lookX,
      lookDeltaY: this.lookY,
      justAttackDir: this.pending.justAttackDir ?? null,
      justReleaseRanged: !!this.pending.justReleaseRanged,
      justJump: !!this.pending.justJump,
      justKick: !!this.pending.justKick,
      justToggleWeaponMode: !!this.pending.justToggleWeaponMode,
      justMount: !!this.pending.justMount,
      justCycleCamera: !!this.pending.justCycleCamera,
      justLockOn: !!this.pending.justLockOn,
      justSlot: this.pending.justSlot ?? null,
      justCommandWheel: !!this.pending.justCommandWheel,
      justSquad: this.pending.justSquad ?? null,
      justOrder: this.pending.justOrder ?? null,
      justFormation: this.pending.justFormation ?? null,
      justToggleBanners: !!this.pending.justToggleBanners,
      camRotate,
      mapSpeedRequest: this.pending.mapSpeedRequest ?? null,
    };

    this.lookX = 0;
    this.lookY = 0;
    this.pending = {};
    return state;
  }

  public getCurrentAttackStance(): AttackDir {
    return this.mouseAttackDir;
  }
}

export function cycleCameraMode(mode: CameraMode): CameraMode {
  if (mode === '3p') return '1p';
  if (mode === '1p') return 'overhead';
  return '3p';
}
