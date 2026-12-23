import * as THREE from 'three';
import { CULTURES } from '../data/cultures';
import type { BannerConfig, CultureDef, CultureId, SettlementDef, TroopDef, WeaponKind } from '../data/types';
import { createBannerTexture, type ProceduralTextureSet } from './textures';

const SKIN_TONES = [0xE6C3A4, 0xD2A684, 0xBA8864, 0x996B4C, 0x7A5138];
const HORSE_COATS = [0x4B3424, 0x262220, 0x6D4A30, 0x8F8578, 0x3A271A];

export interface ArticulatedSoldier {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cape: THREE.Mesh;
  weaponGroup: THREE.Group;
  shieldMesh?: THREE.Mesh;
  horseGroup?: THREE.Group;
  horseLegs?: THREE.Group[];
  horseTail?: THREE.Mesh;
  horseHeadGroup?: THREE.Group;
  shadowPlane: THREE.Mesh;
}

export function buildHumanoidRig(
  tex: ProceduralTextureSet,
  opts: {
    culture: CultureId;
    clothColor?: string;
    secondaryColor?: string;
    helmetStyle?: TroopDef['helmetStyle'];
    weaponKind?: WeaponKind;
    hasShield?: boolean;
    mounted?: boolean;
    skinToneIdx?: number;
    scale?: number;
    armorTier?: number; // 1..6
    beardStyle?: number;
    hairColor?: string;
    detailedPortrait?: boolean;
  }
): ArticulatedSoldier {
  const c = CULTURES[opts.culture];
  const clothHex = opts.clothColor || c.palette.clothTint;
  const trimHex = opts.secondaryColor || c.palette.secondary;
  const skinHex = SKIN_TONES[(opts.skinToneIdx ?? Math.floor(Math.random() * 4)) % SKIN_TONES.length];
  const tier = opts.armorTier ?? 3;

  // Strict material separation: NEVER tint skin, hair, or raw steel into faction colors
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.72, metalness: 0.0 });
  const clothMat = new THREE.MeshStandardMaterial({ color: clothHex, roughness: 0.88, metalness: 0.02 });
  const darkClothMat = new THREE.MeshStandardMaterial({ color: 0x2A2520, roughness: 0.9, metalness: 0.02 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.48, metalness: 0.45 });
  const steelMat = new THREE.MeshStandardMaterial({
    map: tex.steelMap,
    color: 0xD2D8DE,
    roughness: 0.22,
    metalness: 0.9,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    map: tex.steelMap,
    color: 0x626A72,
    roughness: 0.34,
    metalness: 0.86,
  });
  const mailMat = new THREE.MeshStandardMaterial({
    map: tier >= 4 ? tex.lamellarMap : tex.chainmailMap,
    bumpMap: tier >= 4 ? tex.lamellarBump : tex.chainmailBump,
    bumpScale: 0.04,
    roughness: tier >= 4 ? 0.32 : 0.4,
    metalness: 0.8,
  });
  const chainMat = new THREE.MeshStandardMaterial({
    map: tex.chainmailMap,
    bumpMap: tex.chainmailBump,
    bumpScale: 0.045,
    color: 0xB8BDC2,
    roughness: 0.44,
    metalness: 0.82,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    map: tex.leatherMap,
    bumpMap: tex.leatherBump,
    bumpScale: 0.025,
    roughness: 0.76,
    metalness: 0.04,
  });
  const laceRedMat = new THREE.MeshStandardMaterial({ color: 0x6E261B, roughness: 0.75 });
  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.oakMap,
    bumpMap: tex.oakBump,
    bumpScale: 0.025,
    roughness: 0.82,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: tex.brassMap,
    color: 0xE2BA64,
    roughness: 0.26,
    metalness: 0.88,
  });
  const furMat = new THREE.MeshStandardMaterial({ color: 0x5A4331, roughness: 0.96, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: opts.hairColor || 0x261B14, roughness: 0.92 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x16120F });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xD8D0C4 });

  const root = new THREE.Group();
  const s = opts.scale ?? 1;
  root.scale.setScalar(s);

  // Soft radial contact shadow grounded at y=0.025
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(opts.mounted ? 1.9 : 1.0, opts.mounted ? 2.6 : 1.0),
    new THREE.MeshBasicMaterial({ map: tex.contactShadow, transparent: true, depthWrite: false, opacity: 0.68 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Optional contoured articulated horse rig
  let horseGroup: THREE.Group | undefined;
  let horseLegs: THREE.Group[] | undefined;
  let horseTail: THREE.Mesh | undefined;
  let horseHeadGroup: THREE.Group | undefined;
  if (opts.mounted) {
    const horseRes = buildHorseRig(tex, clothHex, trimHex, tier >= 4, opts.skinToneIdx ?? 0);
    horseGroup = horseRes.group;
    horseLegs = horseRes.legs;
    horseTail = horseRes.tail;
    horseHeadGroup = horseRes.headGroup;
    root.add(horseGroup);
    bodyGroup.position.y = 0.94;
  }

  // Legs (articulated thighs + greaves + boots)
  const makeLeg = (xOff: number) => {
    const lg = new THREE.Group();
    lg.position.set(xOff, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.42, 8), tier >= 3 ? mailMat : darkClothMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    lg.add(thigh);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), tier >= 4 ? brassMat : leatherMat);
    knee.position.set(0, -0.42, 0.02);
    lg.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.4, 8), tier >= 4 ? steelMat : leatherMat);
    shin.position.y = -0.61;
    shin.castShadow = true;
    lg.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.21), leatherMat);
    boot.position.set(0, -0.78, 0.05);
    boot.castShadow = true;
    lg.add(boot);
    return lg;
  };
  const leftLeg = makeLeg(-0.125);
  const rightLeg = makeLeg(0.125);
  if (opts.mounted) {
    leftLeg.rotation.z = -0.44;
    leftLeg.rotation.x = 0.34;
    rightLeg.rotation.z = 0.44;
    rightLeg.rotation.x = 0.34;
  }
  bodyGroup.add(leftLeg, rightLeg);

  // Surcoat skirt / tassets
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.265, 0.42, 10), clothMat);
  skirt.position.y = 0.8;
  skirt.castShadow = true;
  bodyGroup.add(skirt);

  // Torso cuirass
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.175, 0.54, 10), tier >= 2 ? mailMat : clothMat);
  torso.position.y = 1.22;
  torso.scale.set(1.16, 1, 0.8);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Gilded lamellar breastplate overlay for Tier 4+ / Dialogue leaders
  if (tier >= 4 || opts.detailedPortrait) {
    const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.19, 0.38, 10, 1, false, -0.9, 1.8), tier >= 5 ? brassMat : steelMat);
    chestPlate.position.set(0, 1.24, 0.02);
    chestPlate.scale.set(1.14, 1, 0.86);
    chestPlate.castShadow = true;
    bodyGroup.add(chestPlate);

    // Red leather lamellar lacing stripes
    for (let i = -1; i <= 1; i++) {
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.36, 0.02), laceRedMat);
      lace.position.set(i * 0.11, 1.24, 0.185);
      bodyGroup.add(lace);
    }
  } else {
    const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.32), clothMat);
    tabard.position.set(0, 1.18, 0.02);
    tabard.castShadow = true;
    bodyGroup.add(tabard);
  }

  // Leather sword belt & brass buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 10), leatherMat);
  belt.position.y = 0.99;
  belt.scale.set(1.1, 1, 0.82);
  bodyGroup.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.078, 0.055), brassMat);
  buckle.position.set(0, 0.99, 0.175);
  bodyGroup.add(buckle);

  // Chest harness straps
  [-0.08, 0.08].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.46, 0.025), leatherMat);
    strap.position.set(sx, 1.26, 0.17);
    strap.rotation.z = sx > 0 ? 0.18 : -0.18;
    bodyGroup.add(strap);
  });

  // Layered Lamellar / Steel Pauldrons (matching Screenshot #1 leader silhouette!)
  [-0.29, 0.29].forEach((sx) => {
    const side = Math.sign(sx);
    if (tier >= 4 || opts.detailedPortrait) {
      for (let p = 0; p < 3; p++) {
        const plate = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.09, 0.28 - p * 0.02),
          tier >= 5 ? brassMat : steelMat
        );
        plate.position.set(sx + side * p * 0.03, 1.46 - p * 0.085, 0);
        plate.rotation.z = -side * (0.45 + p * 0.12);
        plate.castShadow = true;
        bodyGroup.add(plate);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.018, 0.285 - p * 0.02), laceRedMat);
        trim.position.set(sx + side * p * 0.03, 1.43 - p * 0.085, 0);
        trim.rotation.z = -side * (0.45 + p * 0.12);
        bodyGroup.add(trim);
      }
    } else {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.128, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), tier >= 3 ? steelMat : mailMat);
      pauldron.position.set(sx, 1.44, 0);
      pauldron.scale.set(1.06, 0.9, 1.12);
      pauldron.castShadow = true;
      bodyGroup.add(pauldron);
    }
  });

  // Flowing cloth cape with shoulder clasp
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.84, 0.032), clothMat);
  cape.position.set(0, 1.1, -0.2);
  cape.rotation.x = 0.14;
  cape.castShadow = true;
  bodyGroup.add(cape);
  const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 8), brassMat);
  clasp.rotation.x = Math.PI / 2;
  clasp.position.set(0, 1.46, 0.18);
  bodyGroup.add(clasp);

  // Slung wooden spear / quiver silhouette on back for authentic Bannerlord look
  if (opts.weaponKind === 'bow' || opts.weaponKind === 'crossbow') {
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.42, 7), leatherMat);
    quiver.position.set(-0.14, 1.32, -0.22);
    quiver.rotation.z = 0.45;
    bodyGroup.add(quiver);
  } else if (opts.detailedPortrait || tier >= 4) {
    const backShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.45, 6), woodMat);
    backShaft.position.set(-0.18, 1.55, -0.24);
    backShaft.rotation.z = 0.24;
    bodyGroup.add(backShaft);
  }

  // ==================== SCULPTED HEAD, FACE, BEARD & HELMET ====================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.63, 0);
  bodyGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.12, 8), skinMat);
  neck.position.y = -0.11;
  headGroup.add(neck);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 12), skinMat);
  cranium.scale.set(0.92, 1.09, 0.98);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Brow ridge & cheekbones
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.028, 0.045), skinMat);
  brow.position.set(0, 0.036, 0.098);
  headGroup.add(brow);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.052, 0.044), skinMat);
  nose.position.set(0, -0.002, 0.116);
  nose.rotation.x = -0.16;
  headGroup.add(nose);

  // Eyes (sclera + dark iris)
  [-0.038, 0.038].forEach((ex) => {
    const white = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.013, 0.008), eyeWhiteMat);
    white.position.set(ex, 0.016, 0.109);
    headGroup.add(white);
    const iris = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.012, 0.01), eyeMat);
    iris.position.set(ex, 0.016, 0.111);
    headGroup.add(iris);
  });

  // Beard & Mustache (prominent dark sculpted beard on detailed leaders / male warriors)
  const beard = opts.beardStyle ?? (opts.detailedPortrait ? 2 : opts.culture === 'volgrad' || opts.culture === 'skarheim' ? 1 : 0);
  if (beard >= 1) {
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.024, 0.032), hairMat);
    stache.position.set(0, -0.04, 0.106);
    headGroup.add(stache);
    const chinBeard = new THREE.Mesh(
      new THREE.ConeGeometry(beard >= 2 ? 0.072 : 0.06, beard >= 2 ? 0.16 : 0.11, 7),
      hairMat
    );
    chinBeard.rotation.x = Math.PI;
    chinBeard.position.set(0, beard >= 2 ? -0.11 : -0.085, 0.075);
    headGroup.add(chinBeard);
  }

  // Helmet shapes
  const hs = opts.helmetStyle ?? 'nasal';
  if (hs === 'none') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hairCap.position.y = 0.012;
    headGroup.add(hairCap);
  } else if (hs === 'hood') {
    const furRim = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.028, 7, 14), furMat);
    furRim.rotation.x = Math.PI / 2;
    furRim.position.y = 0.055;
    headGroup.add(furRim);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 10), clothMat);
    hood.position.set(0, 0.095, -0.01);
    hood.rotation.x = -0.14;
    headGroup.add(hood);
  } else if (hs === 'turban') {
    const turban = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.056, 8, 12), clothMat);
    turban.rotation.x = Math.PI / 2;
    turban.position.y = 0.065;
    headGroup.add(turban);
    const dome = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.19, 10), brassMat);
    dome.position.y = 0.14;
    headGroup.add(dome);
  } else if (hs === 'great') {
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.145, 0.26, 12), steelMat);
    bucket.position.y = 0.03;
    bucket.castShadow = true;
    headGroup.add(bucket);
    const visorBand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.034, 0.052), brassMat);
    visorBand.position.set(0, 0.03, 0.128);
    headGroup.add(visorBand);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.02), eyeMat);
    slit.position.set(0, 0.03, 0.15);
    headGroup.add(slit);
  } else {
    // Conical helm with dark steel patina + interlocking chainmail aventail (Screenshot #1!)
    const isConical = hs === 'conical' || hs === 'winged';
    const helm = new THREE.Mesh(
      isConical
        ? new THREE.ConeGeometry(0.136, 0.25, 12)
        : new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      opts.detailedPortrait ? darkSteelMat : steelMat
    );
    helm.position.y = isConical ? 0.125 : 0.025;
    helm.castShadow = true;
    headGroup.add(helm);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.016, 6, 14), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.028;
    headGroup.add(rim);

    // Chainmail Aventail curtain wrapping jaw, ears, and shoulders
    if (hs === 'conical' || opts.detailedPortrait || tier >= 3) {
      const aventail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.132, 0.165, 0.21, 14, 1, true, 0.55, Math.PI * 2 - 1.1),
        chainMat
      );
      aventail.position.set(0, -0.068, -0.008);
      aventail.material = chainMat.clone();
      (aventail.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      headGroup.add(aventail);
    }

    if (hs === 'nasal' || hs === 'spangen') {
      const nasal = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.1, 0.026), steelMat);
      nasal.position.set(0, -0.01, 0.138);
      headGroup.add(nasal);
    }
    if (hs === 'winged') {
      const plume = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.24), clothMat);
      plume.position.set(0, 0.21, -0.02);
      headGroup.add(plume);
    }
  }

  // Arms
  const makeArm = (xOff: number) => {
    const ag = new THREE.Group();
    ag.position.set(xOff, 1.4, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.34, 8), mailMat);
    upper.position.y = -0.17;
    upper.castShadow = true;
    ag.add(upper);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.3, 8), tier >= 4 ? steelMat : leatherMat);
    forearm.position.set(0, -0.44, 0.045);
    forearm.rotation.x = -0.3;
    forearm.castShadow = true;
    ag.add(forearm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), leatherMat);
    hand.position.set(0, -0.58, 0.11);
    ag.add(hand);
    return ag;
  };
  const leftArm = makeArm(-0.275);
  const rightArm = makeArm(0.275);
  bodyGroup.add(leftArm, rightArm);

  // Weapon attached to right hand
  const weaponGroup = buildWeaponMesh(opts.weaponKind ?? 'sword_1h', steelMat, brassMat, woodMat, leatherMat);
  weaponGroup.position.set(0, -0.56, 0.14);
  weaponGroup.rotation.x = 0.25;
  rightArm.add(weaponGroup);

  // Shield attached to left arm (faction tinted with bronze rim)
  let shieldMesh: THREE.Mesh | undefined;
  if (opts.hasShield !== false) {
    shieldMesh = new THREE.Mesh(
      opts.culture === 'skarheim'
        ? new THREE.CylinderGeometry(0.38, 0.38, 0.036, 16)
        : new THREE.BoxGeometry(0.52, 0.68, 0.04),
      clothMat
    );
    if (opts.culture === 'skarheim') shieldMesh.rotation.x = Math.PI / 2;
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), brassMat);
    boss.position.set(0, opts.culture === 'skarheim' ? 0.025 : 0, opts.culture === 'skarheim' ? 0 : 0.03);
    shieldMesh.add(boss);
    const rimMesh = new THREE.Mesh(
      opts.culture === 'skarheim'
        ? new THREE.TorusGeometry(0.38, 0.022, 6, 18)
        : new THREE.BoxGeometry(0.55, 0.71, 0.022),
      trimMat
    );
    if (opts.culture === 'skarheim') rimMesh.rotation.x = Math.PI / 2;
    else rimMesh.position.z = -0.015;
    shieldMesh.add(rimMesh);
    shieldMesh.position.set(-0.08, -0.34, 0.22);
    shieldMesh.castShadow = true;
    leftArm.add(shieldMesh);
  }

  return {
    root,
    bodyGroup,
    headGroup,
    rightArm,
    leftArm,
    leftLeg,
    rightLeg,
    cape,
    weaponGroup,
    shieldMesh,
    horseGroup,
    horseLegs,
    horseTail,
    horseHeadGroup,
    shadowPlane,
  };
}

export function buildWeaponMesh(
  kind: WeaponKind,
  steelMat: THREE.Material,
  brassMat: THREE.Material,
  woodMat: THREE.Material,
  leatherMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'bow') {
    const bowArc = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.024, 6, 18, Math.PI), woodMat);
    bowArc.rotation.z = -Math.PI / 2;
    bowArc.rotation.y = Math.PI / 2;
    bowArc.position.z = 0.14;
    g.add(bowArc);
    return g;
  }
  if (kind === 'crossbow') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.68), woodMat);
    stock.position.set(0, 0, 0.22);
    g.add(stock);
    const prod = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.032, 0.05), steelMat);
    prod.position.set(0, 0.02, 0.5);
    g.add(prod);
    return g;
  }
  if (kind === 'spear' || kind === 'lance' || kind === 'polearm_2h') {
    const len = kind === 'lance' ? 2.7 : kind === 'polearm_2h' ? 2.1 : 1.9;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, len, 6), woodMat);
    shaft.position.y = len * 0.35;
    shaft.castShadow = true;
    g.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.3, 4), steelMat);
    tip.position.y = len * 0.85 + 0.12;
    g.add(tip);
    return g;
  }
  if (kind === 'axe_1h' || kind === 'axe_2h') {
    const len = kind === 'axe_2h' ? 1.38 : 0.78;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, len, 6), woodMat);
    shaft.position.y = len * 0.42;
    g.add(shaft);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.024), steelMat);
    head.position.set(0.1, len * 0.78, 0);
    g.add(head);
    return g;
  }
  if (kind === 'mace_1h' || kind === 'mace_2h') {
    const len = kind === 'mace_2h' ? 1.15 : 0.68;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, len, 6), woodMat);
    shaft.position.y = len * 0.4;
    g.add(shaft);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), steelMat);
    head.position.y = len * 0.82;
    g.add(head);
    return g;
  }
  const bladeLen = kind === 'sword_2h' ? 1.2 : kind === 'sword_bastard' ? 1.02 : kind === 'dagger' ? 0.36 : 0.84;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.18, 6), leatherMat);
  g.add(grip);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), brassMat);
  pommel.position.y = -0.11;
  g.add(pommel);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.028, 0.044), brassMat);
  guard.position.y = 0.09;
  g.add(guard);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.056, bladeLen, 0.016), steelMat);
  blade.position.y = 0.09 + bladeLen / 2;
  blade.castShadow = true;
  g.add(blade);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.13, 4), steelMat);
  tip.scale.set(1, 1, 0.32);
  tip.position.y = 0.09 + bladeLen + 0.06;
  g.add(tip);
  return g;
}

// Detailed First-Person Weapon Viewmodel (matching Screenshot #2 crossbow foreground!)
export function buildFirstPersonViewmodel(
  tex: ProceduralTextureSet,
  kind: 'crossbow' | 'bow' | 'sword'
): THREE.Group {
  const vm = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.oakMap, bumpMap: tex.oakBump, bumpScale: 0.035, color: 0x7A4B2A, roughness: 0.72 });
  const darkWood = new THREE.MeshStandardMaterial({ map: tex.oakMap, color: 0x3D2616, roughness: 0.82 });
  const steelMat = new THREE.MeshStandardMaterial({ map: tex.steelMap, color: 0xD2D8DE, roughness: 0.24, metalness: 0.9 });
  const leatherMat = new THREE.MeshStandardMaterial({ map: tex.leatherMap, color: 0x2B2420, roughness: 0.58, metalness: 0.1 });
  const brassMat = new THREE.MeshStandardMaterial({ map: tex.brassMap, roughness: 0.28, metalness: 0.86 });

  if (kind === 'crossbow') {
    // Detailed stock + bolt channel
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.085, 0.78), woodMat);
    stock.position.set(0, -0.02, -0.1);
    vm.add(stock);
    const groove = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.015, 0.62), darkWood);
    groove.position.set(0, 0.028, -0.16);
    vm.add(groove);
    // Loaded bolt + steel broadhead
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.52, 6), woodMat);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(0, 0.042, -0.2);
    vm.add(bolt);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.065, 4), steelMat);
    head.rotation.x = -Math.PI / 2;
    head.position.set(0, 0.042, -0.48);
    vm.add(head);
    // Wide curved wooden/steel prod bow limbs
    const prodL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.042, 0.068), woodMat);
    prodL.position.set(-0.2, 0.0, -0.46);
    prodL.rotation.y = 0.22;
    vm.add(prodL);
    const prodR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.042, 0.068), woodMat);
    prodR.position.set(0.2, 0.0, -0.46);
    prodR.rotation.y = -0.22;
    vm.add(prodR);
    // Brass binding collar
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.08), brassMat);
    collar.position.set(0, -0.01, -0.44);
    vm.add(collar);
    // Taut bowstring
    const strL = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.48, 4), darkWood);
    strL.position.set(-0.2, 0.032, -0.24);
    strL.rotation.z = Math.PI / 2;
    strL.rotation.y = -0.62;
    vm.add(strL);
    const strR = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.48, 4), darkWood);
    strR.position.set(0.2, 0.032, -0.24);
    strR.rotation.z = Math.PI / 2;
    strR.rotation.y = 0.62;
    vm.add(strR);
    // Gloved right hand & forearm cradling stock
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.56, 10), leatherMat);
    forearm.rotation.z = 1.25;
    forearm.rotation.y = -0.35;
    forearm.position.set(0.22, -0.14, 0.08);
    vm.add(forearm);
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.095, 0.15), leatherMat);
    glove.position.set(0.05, -0.08, 0.08);
    vm.add(glove);
  } else {
    // 1P Sword & gloved hand
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.22, 8), leatherMat);
    grip.position.set(0.24, -0.22, -0.22);
    grip.rotation.set(0.35, 0, 0.25);
    vm.add(grip);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.048), brassMat);
    guard.position.set(0.21, -0.12, -0.26);
    guard.rotation.set(0.35, 0, 0.25);
    vm.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.92, 0.014), steelMat);
    blade.position.set(0.1, 0.3, -0.44);
    blade.rotation.set(0.35, 0, 0.25);
    vm.add(blade);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), leatherMat);
    hand.position.set(0.25, -0.22, -0.2);
    vm.add(hand);
  }

  return vm;
}

export function buildHorseRig(
  tex: ProceduralTextureSet,
  clothColor: string,
  trimColor: string,
  barded = false,
  coatSeed = 0
): { group: THREE.Group; legs: THREE.Group[]; tail: THREE.Mesh; headGroup: THREE.Group } {
  const group = new THREE.Group();
  const coatHex = HORSE_COATS[Math.abs(coatSeed) % HORSE_COATS.length];
  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.72, metalness: 0.04 });
  const maneMat = new THREE.MeshStandardMaterial({ color: 0x1A130E, roughness: 0.94 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xDED8CE, roughness: 0.85 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x201C18, roughness: 0.65 });
  const clothMat = new THREE.MeshStandardMaterial({ color: clothColor, roughness: 0.86 });
  const steelMat = new THREE.MeshStandardMaterial({ map: tex.chainmailMap, roughness: 0.36, metalness: 0.76 });
  const leatherMat = new THREE.MeshStandardMaterial({ map: tex.leatherMap, color: 0x4A2E1B, roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ map: tex.brassMap, color: trimColor, roughness: 0.34, metalness: 0.7 });

  // Muscular barrel (chest + waist + croup haunches)
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), coatMat);
  chest.scale.set(0.95, 1.02, 1.15);
  chest.position.set(0, 1.06, 0.42);
  chest.castShadow = true;
  group.add(chest);

  const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.92, 12), coatMat);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, 1.02, 0.0);
  belly.castShadow = true;
  group.add(belly);

  const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), coatMat);
  haunch.scale.set(0.96, 1.0, 1.15);
  haunch.position.set(0, 1.05, -0.44);
  haunch.castShadow = true;
  group.add(haunch);

  // Saddle blanket / barding + sculpted leather saddle + stirrups
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.78), barded ? steelMat : clothMat);
  blanket.position.set(0, 1.12, -0.02);
  group.add(blanket);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.44), leatherMat);
  saddle.position.set(0, 1.34, -0.02);
  group.add(saddle);
  const cantle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), leatherMat);
  cantle.position.set(0, 1.44, -0.2);
  group.add(cantle);
  const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), leatherMat);
  pommel.position.set(0, 1.42, 0.16);
  group.add(pommel);

  // Arched Neck + Head + Ears + Bridle + Reins (matching Screenshot #4!)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.78, 10), coatMat);
  neck.position.set(0, 1.42, 0.68);
  neck.rotation.x = 0.48;
  neck.castShadow = true;
  group.add(neck);

  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.58, 0.12), maneMat);
  mane.position.set(0, 1.54, 0.58);
  mane.rotation.x = 0.46;
  group.add(mane);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.72, 0.96);
  headGroup.rotation.x = 0.42;
  group.add(headGroup);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.36), coatMat);
  skull.castShadow = true;
  headGroup.add(skull);
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.105, 0.26, 8), coatMat);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, -0.02, 0.24);
  headGroup.add(muzzle);

  // Ears
  [-0.075, 0.075].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 5), coatMat);
    ear.position.set(ex, 0.16, -0.08);
    ear.rotation.x = -0.25;
    headGroup.add(ear);
  });

  // Leather bridle & cheek straps
  const noseband = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.015, 6, 12), leatherMat);
  noseband.position.set(0, -0.01, 0.24);
  headGroup.add(noseband);
  const headstall = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.025, 0.38), leatherMat);
  headstall.position.set(0, 0.03, 0.06);
  headGroup.add(headstall);

  // Reins sweeping back to saddle pommel
  [-0.14, 0.14].forEach((rx) => {
    const rein = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.028, 0.94), leatherMat);
    rein.position.set(rx, 1.46, 0.62);
    rein.rotation.x = 0.22;
    group.add(rein);
  });

  // Breastplate harness strap
  const breastStrap = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 6, 14, Math.PI), leatherMat);
  breastStrap.position.set(0, 1.08, 0.48);
  breastStrap.rotation.x = -0.35;
  group.add(breastStrap);

  if (barded) {
    const chanfron = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.28), brassMat);
    chanfron.position.set(0, 0.02, 0.14);
    headGroup.add(chanfron);
  }

  // Flowing tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.72, 7), maneMat);
  tail.position.set(0, 0.88, -0.84);
  tail.rotation.x = -0.32;
  group.add(tail);

  // 4 Articulated Legs with knee/fetlock/hoof pivots
  const legs: THREE.Group[] = [];
  const legPos: [number, number, boolean][] = [
    [-0.21, 0.48, true], [0.21, 0.48, true], [-0.22, -0.48, false], [0.22, -0.48, false],
  ];
  legPos.forEach(([lx, lz, isFront], idx) => {
    const legRoot = new THREE.Group();
    legRoot.position.set(lx, 0.92, lz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(isFront ? 0.072 : 0.088, 0.056, 0.48, 7), coatMat);
    upper.position.y = -0.24;
    upper.castShadow = true;
    legRoot.add(upper);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.42, 7), idx >= 2 ? sockMat : coatMat);
    lower.position.y = -0.66;
    lower.castShadow = true;
    legRoot.add(lower);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 7), hoofMat);
    hoof.position.y = -0.88;
    legRoot.add(hoof);
    group.add(legRoot);
    legs.push(legRoot);
  });

  return { group, legs, tail, headGroup };
}

export function buildShipMesh(
  tex: ProceduralTextureSet,
  shipType: CultureDef['shipType'],
  bannerColor = '#7A2D2A'
): THREE.Group {
  const g = new THREE.Group();
  const oakMat = new THREE.MeshStandardMaterial({ map: tex.oakMap, bumpMap: tex.oakBump, bumpScale: 0.04, roughness: 0.8 });
  const darkWood = new THREE.MeshStandardMaterial({ map: tex.oakMap, color: 0x3A2718, roughness: 0.85 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xE6DAC2, roughness: 0.88, side: THREE.DoubleSide });
  const accentMat = new THREE.MeshStandardMaterial({ color: bannerColor, roughness: 0.78, side: THREE.DoubleSide });
  const brassMat = new THREE.MeshStandardMaterial({ map: tex.brassMap, roughness: 0.3, metalness: 0.82 });

  const isWide = shipType === 'roundship';
  const hullLen = shipType === 'drakkar' ? 11.5 : shipType === 'dromon' ? 12.0 : 9.6;
  const hullW = isWide ? 4.2 : shipType === 'drakkar' ? 2.8 : 3.2;

  const hull = new THREE.Mesh(new THREE.BoxGeometry(hullW, 1.4, hullLen), oakMat);
  hull.position.y = 0.6;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  const prow = new THREE.Mesh(new THREE.ConeGeometry(hullW * 0.56, 3.2, 4), darkWood);
  prow.rotation.x = Math.PI / 2;
  prow.rotation.z = Math.PI / 4;
  prow.position.set(0, 0.85, hullLen / 2 + 1.2);
  g.add(prow);
  const ram = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.8, 6), brassMat);
  ram.rotation.x = Math.PI / 2;
  ram.position.set(0, 0.35, hullLen / 2 + 2.4);
  g.add(ram);

  [-hullW / 2, hullW / 2].forEach((sx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.65, hullLen * 0.9), darkWood);
    rail.position.set(sx, 1.45, 0);
    g.add(rail);
    if (shipType === 'drakkar' || shipType === 'dromon') {
      for (let i = -3; i <= 3; i++) {
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 10), i % 2 === 0 ? accentMat : brassMat);
        sh.rotation.z = Math.PI / 2;
        sh.position.set(sx + Math.sign(sx) * 0.12, 1.48, i * 1.15);
        g.add(sh);
      }
    }
  });

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 8.2, 8), darkWood);
  mast.position.set(0, 4.8, 0.4);
  mast.castShadow = true;
  g.add(mast);

  if (shipType === 'ghurab') {
    const lateen = new THREE.Mesh(new THREE.ConeGeometry(3.4, 6.2, 3), sailMat);
    lateen.scale.set(0.15, 1, 1);
    lateen.position.set(0, 5.4, 0.6);
    lateen.rotation.x = 0.25;
    g.add(lateen);
  } else {
    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.4, 6), darkWood);
    yard.rotation.z = Math.PI / 2;
    yard.position.set(0, 7.2, 0.7);
    g.add(yard);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 4.4), sailMat);
    sail.position.set(0, 5.0, 0.75);
    sail.castShadow = true;
    g.add(sail);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(5.02, 0.85), accentMat);
    stripe.position.set(0, 5.0, 0.77);
    g.add(stripe);
  }

  return g;
}

// Upgraded Coastal Port & Town miniatures matching Screenshot #6!
export function buildSettlementMiniature(
  tex: ProceduralTextureSet,
  settlement: SettlementDef,
  banner: BannerConfig
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: settlement.biome === 'desert' ? tex.sandstoneMap : tex.stoneMap,
    bumpMap: tex.stoneBump,
    bumpScale: 0.05,
    roughness: 0.86,
  });
  const roofTerracotta = new THREE.MeshStandardMaterial({
    color: settlement.biome === 'snow' ? 0x6A7A86 : settlement.biome === 'desert' ? 0xC6A26E : 0x8F4C36,
    roughness: 0.82,
  });
  const roofBanner = new THREE.MeshStandardMaterial({
    color: settlement.biome === 'snow' ? 0x586672 : banner.primaryColor,
    roughness: 0.78,
  });
  const oakMat = new THREE.MeshStandardMaterial({ map: tex.oakMap, roughness: 0.84 });

  const isCastle = settlement.type === 'castle';
  const isPort = settlement.type === 'port';
  const scale = isCastle ? 0.78 : isPort ? 1.15 : 1.05;

  // Thick stone perimeter curtain walls
  const wallR = 3.2 * scale;
  const wallThick = 0.75 * scale;
  const wallH = (isCastle ? 2.1 : 1.9) * scale;
  [
    [0, -wallR, wallR * 2, wallThick],
    [0, wallR, wallR * 2, wallThick],
    [-wallR, 0, wallThick, wallR * 2],
    [wallR, 0, wallThick, wallR * 2],
  ].forEach(([wx, wz, ww, wd]) => {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, wd), stoneMat);
    seg.position.set(wx, wallH * 0.5, wz);
    seg.castShadow = true;
    seg.receiveShadow = true;
    g.add(seg);
  });

  // 4 Corner Bastion Towers + Gatehouse
  [[-wallR, -wallR], [wallR, -wallR], [-wallR, wallR], [wallR, wallR]].forEach(([tx, tz]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.8 * scale, 0.92 * scale, 3.2 * scale, 8), stoneMat);
    tower.position.set(tx, 1.6 * scale, tz);
    tower.castShadow = true;
    g.add(tower);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.0 * scale, 1.1 * scale, 8), isCastle ? roofBanner : roofTerracotta);
    cap.position.set(tx, 3.7 * scale, tz);
    g.add(cap);
  });

  // Dense inner town houses for Towns & Ports (matching Screenshot #6's lively rooftops!)
  if (!isCastle) {
    const houseCoords = [
      [-1.3, -1.2], [1.4, -1.1], [-1.5, 1.2], [1.3, 1.3],
      [-0.2, -1.7], [0.2, 1.7], [-1.9, 0.0], [1.9, -0.1],
    ];
    houseCoords.forEach(([hx, hz], idx) => {
      const h = (0.9 + (idx % 3) * 0.32) * scale;
      const w = (1.1 + (idx % 2) * 0.35) * scale;
      const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.95 * scale), stoneMat);
      house.position.set(hx * scale, h * 0.5, hz * scale);
      house.rotation.y = (idx * 0.7) % Math.PI;
      house.castShadow = true;
      g.add(house);
      const r = new THREE.Mesh(new THREE.ConeGeometry(w * 0.72, 0.75 * scale, 4), idx % 3 === 0 ? roofBanner : roofTerracotta);
      r.position.set(hx * scale, h + 0.34 * scale, hz * scale);
      r.rotation.y = house.rotation.y + Math.PI / 4;
      g.add(r);
    });
  }

  // Central Keep Citadel
  const keep = new THREE.Mesh(new THREE.BoxGeometry(2.1 * scale, 4.1 * scale, 2.1 * scale), stoneMat);
  keep.position.y = 2.05 * scale;
  keep.castShadow = true;
  g.add(keep);
  const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(1.75 * scale, 1.25 * scale, 4), roofBanner);
  keepRoof.position.y = 4.65 * scale;
  keepRoof.rotation.y = Math.PI / 4;
  g.add(keepRoof);

  // Coastal Port wooden dock pier + moored bobbing boats!
  if (isPort) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.32, 5.4), oakMat);
    pier.position.set(0, 0.25, wallR + 2.7);
    g.add(pier);
    [-1.4, 1.5].forEach((bx, bi) => {
      const boat = new THREE.Group();
      const bHull = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.38, 1.75), oakMat);
      boat.add(bHull);
      const bMast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.35, 5), oakMat);
      bMast.position.y = 0.72;
      boat.add(bMast);
      boat.position.set(bx, 0.1, wallR + 3.0 + bi * 1.1);
      boat.rotation.y = bi === 0 ? 0.25 : -0.18;
      boat.name = `mooredBoat_${bi}`;
      g.add(boat);
    });
  }

  // Subtle pole banner (actual rectangular clickable Bannerlord nameplate is screen-projected in HUD)
  const poleH = isCastle ? 6.6 : 7.8;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, poleH, 6), oakMat);
  pole.position.y = poleH / 2;
  g.add(pole);
  const bannerTex = createBannerTexture(banner);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 2.0),
    new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.85, side: THREE.DoubleSide })
  );
  flag.position.set(0.68, poleH - 0.9, 0);
  flag.name = 'floatingBanner';
  g.add(flag);

  return g;
}

// Upgraded beveled smithing preview supporting Sword, Axe, Mace, Polearm, Javelin!
export function buildSmithyWeaponPreview(
  tex: ProceduralTextureSet,
  scaleMult = 1,
  weaponType: 'sword' | 'axe' | 'mace' | 'polearm' | 'javelin' = 'sword'
): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshPhysicalMaterial({
    map: tex.steelMap,
    color: 0xE8EEF4,
    roughness: 0.13,
    metalness: 0.96,
    clearcoat: 0.42,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    map: tex.brassMap,
    color: 0xE2BA64,
    roughness: 0.22,
    metalness: 0.92,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    map: tex.leatherMap,
    bumpMap: tex.leatherBump,
    bumpScale: 0.025,
    roughness: 0.72,
  });
  const oakMat = new THREE.MeshStandardMaterial({ map: tex.oakMap, roughness: 0.8 });

  if (weaponType === 'axe') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 2.6, 12), oakMat);
    shaft.position.y = 0.0;
    g.add(shaft);
    const axeShape = new THREE.Shape();
    axeShape.moveTo(0, -0.35);
    axeShape.lineTo(0.75, -0.62);
    axeShape.quadraticCurveTo(0.95, 0, 0.75, 0.55);
    axeShape.lineTo(0, 0.25);
    axeShape.closePath();
    const headGeo = new THREE.ExtrudeGeometry(axeShape, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2 });
    const head = new THREE.Mesh(headGeo, steelMat);
    head.position.set(0.04, 0.85, -0.02);
    g.add(head);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 12), brassMat);
    cap.position.y = -1.32;
    g.add(cap);
  } else if (weaponType === 'mace') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 2.1, 12), oakMat);
    g.add(shaft);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), steelMat);
    core.position.y = 0.92;
    g.add(core);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const flange = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 0.18), steelMat);
      flange.position.set(Math.cos(a) * 0.2, 0.92, Math.sin(a) * 0.2);
      flange.rotation.y = -a;
      g.add(flange);
    }
  } else if (weaponType === 'polearm' || weaponType === 'javelin') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, weaponType === 'polearm' ? 3.2 : 2.3, 10), oakMat);
    shaft.position.y = -0.2;
    g.add(shaft);
    const shape = new THREE.Shape();
    shape.moveTo(-0.08, 0);
    shape.lineTo(0.09, 0);
    shape.lineTo(0.14, 0.72);
    shape.lineTo(0, 1.05);
    shape.lineTo(-0.06, 0.65);
    shape.closePath();
    const headGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.014, bevelSegments: 2 });
    const head = new THREE.Mesh(headGeo, steelMat);
    head.position.set(0, weaponType === 'polearm' ? 1.15 : 0.75, -0.016);
    g.add(head);
  } else {
    // Gleaming flared beveled notched great-sword (Screenshot #3 silhouette!)
    const shape = new THREE.Shape();
    shape.moveTo(-0.09, 0);
    shape.lineTo(0.09, 0);
    shape.lineTo(0.115, 1.65);
    shape.lineTo(0.18, 1.88);
    shape.lineTo(0.09, 2.02);
    shape.lineTo(0.13, 2.24);
    shape.lineTo(0, 2.48);
    shape.lineTo(-0.08, 2.08);
    shape.lineTo(-0.085, 0);
    shape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.position.y = 0.86;
    g.add(blade);

    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.036, 1.62, 0.088), new THREE.MeshStandardMaterial({ color: 0x7A8490, metalness: 0.92, roughness: 0.3 }));
    fuller.position.y = 0.62;
    g.add(fuller);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.095, 0.13), brassMat);
    guard.position.y = -0.36;
    g.add(guard);
    [-0.38, 0.38].forEach((gx) => {
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), brassMat);
      fin.position.set(gx, -0.36, 0);
      g.add(fin);
    });

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.58, 12), leatherMat);
    grip.position.y = -0.7;
    g.add(grip);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), brassMat);
    pommel.position.y = -1.04;
    g.add(pommel);
  }

  g.scale.setScalar(scaleMult);
  return g;
}
