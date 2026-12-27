import React, { useEffect, useId, useRef } from 'react';

export type OrbMouthMode = 'none' | 'smile' | 'talk' | 'happy';
export type OrbMood =
  | 'calm'
  | 'happy'
  | 'curious'
  | 'energetic'
  | 'alert'
  | 'angry'
  | 'question'
  | 'perplexed';
export type OrbHandPose = 'auto' | 'open' | 'grip' | 'point' | 'fist';

export interface OrbRotation {
  yaw: number;
  pitch: number;
  roll: number;
}

export interface OrbColorTheme {
  id?: string;
  name?: string;
  primary: string;
  glow?: string;
  tintMode?: 'pearl' | 'vivid';
}

export interface OrbMascotProps {
  /** Dimensione responsive CSS (es. 320, "100%", "18rem"). Default: "100%" */
  size?: number | string;
  /** Classi CSS aggiuntive per il wrapper */
  className?: string;
  /** Tema colore personalizzato della sfera e delle luci (mantiene identico l'aspetto 3D) */
  colorTheme?: OrbColorTheme;
  /** Stato emotivo: controlla occhi, espressione, altezza e spigolosità delle valli 3D */
  mood?: OrbMood;
  /** Modalità bocca animata nella visiera ('none' | 'smile' | 'talk' | 'happy'). Default: 'none' */
  mouth?: OrbMouthMode;
  /** Posa funzionale delle mani a 3 dita ('auto' | 'open' | 'grip' | 'point' | 'fist'). Default: 'auto' */
  handPose?: OrbHandPose;
  /** Velocità globale delle animazioni (1 = normale). Default: 1 */
  speed?: number;
  /** Rotazione 3D orizzontale attorno alla sfera in gradi (0..360). Default: 0 */
  yaw?: number;
  /** Inclinazione 3D verticale in gradi (-55..55). Default: 0 */
  pitch?: number;
  /** Rotazione sul piano 2D in gradi (0..360). Default: 0 */
  roll?: number;
  /** Abilita il trascinamento diretto con mouse/touch per ruotare liberamente di 360°. Default: false */
  interactive?: boolean;
  /** Callback chiamata durante il trascinamento interattivo */
  onRotateChange?: (rotation: OrbRotation) => void;
  /** Etichetta accessibile per screen reader */
  ariaLabel?: string;
}

interface DerivedOrbPalette {
  base0: string;
  base1: string;
  base2: string;
  base3: string;
  base4: string;
  base5: string;
  elec0: string;
  elec1: string;
  elec2: string;
  vol0: string;
  vol1: string;
  valley0: string;
  valley1: string;
  valley2: string;
  rim1: string;
  rim2: string;
  rim3: string;
  bottomGloss1: string;
  bottomGloss2: string;
  visorCavityEnd: string;
  visorRimEnd: string;
  dropGlow: string;
  eyeOuter: string;
  eyeMain: string;
  eyeCore: string;
  eyeFillDark: string;
  eyeIrisSoft: string;
  mouthFill: string;
  ridgeSecondary: string;
  nbStroke: string;
  nbCheck: string;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [56, 189, 248];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${toHex(r1 + (r2 - r1) * clamped)}${toHex(g1 + (g2 - g1) * clamped)}${toHex(b1 + (b2 - b1) * clamped)}`;
}

function deriveOrbPalette(colorTheme?: OrbColorTheme): DerivedOrbPalette {
  const primary = colorTheme?.primary || '#38bdf8';
  const glow = colorTheme?.glow || mixHex(primary, '#ffffff', 0.35);
  const vivid = colorTheme?.tintMode === 'vivid';

  if (!colorTheme || (primary.toLowerCase() === '#38bdf8' && !vivid)) {
    return {
      base0: '#ffffff',
      base1: '#f5f8ff',
      base2: '#e2eeff',
      base3: '#b8d9ff',
      base4: '#65b8ff',
      base5: '#9ee0ff',
      elec0: '#26a9ff',
      elec1: '#1e88ff',
      elec2: '#6ec8ff',
      vol0: '#94bfff',
      vol1: '#b9d6ff',
      valley0: '#38a6ff',
      valley1: '#2b84ff',
      valley2: '#60c8ff',
      rim1: '#e0f2fe',
      rim2: '#38bdf8',
      rim3: '#bae6fd',
      bottomGloss1: '#a5e3ff',
      bottomGloss2: '#38bdf8',
      visorCavityEnd: '#7dd3fc',
      visorRimEnd: '#e0f2fe',
      dropGlow: '#4db8ff',
      eyeOuter: '#00d8ff',
      eyeMain: '#38f3ff',
      eyeCore: '#ffffff',
      eyeFillDark: '#06283d',
      eyeIrisSoft: '#b6fbff',
      mouthFill: '#22e8ff',
      ridgeSecondary: '#e0f4ff',
      nbStroke: '#0ea5e9',
      nbCheck: '#06b6d4',
    };
  }

  return {
    base0: vivid ? mixHex('#ffffff', primary, 0.22) : '#ffffff',
    base1: vivid ? mixHex('#ffffff', primary, 0.42) : mixHex('#ffffff', primary, 0.08),
    base2: vivid ? mixHex('#ffffff', primary, 0.65) : mixHex('#ffffff', primary, 0.22),
    base3: vivid ? primary : mixHex('#ffffff', primary, 0.46),
    base4: vivid ? mixHex(primary, '#0f172a', 0.24) : mixHex(primary, '#ffffff', 0.14),
    base5: mixHex(primary, '#ffffff', vivid ? 0.18 : 0.36),
    elec0: mixHex(primary, '#0f172a', 0.1),
    elec1: mixHex(primary, '#0f172a', 0.26),
    elec2: mixHex(primary, '#ffffff', 0.28),
    vol0: mixHex(primary, '#cbd5e1', 0.32),
    vol1: mixHex(primary, '#ffffff', 0.45),
    valley0: mixHex(primary, '#ffffff', 0.08),
    valley1: mixHex(primary, '#0f172a', 0.16),
    valley2: mixHex(primary, '#ffffff', 0.24),
    rim1: mixHex('#ffffff', primary, 0.28),
    rim2: primary,
    rim3: mixHex('#ffffff', primary, 0.45),
    bottomGloss1: mixHex('#ffffff', glow, 0.55),
    bottomGloss2: primary,
    visorCavityEnd: mixHex('#ffffff', primary, 0.48),
    visorRimEnd: mixHex('#ffffff', glow, 0.25),
    dropGlow: glow,
    eyeOuter: primary,
    eyeMain: glow,
    eyeCore: '#ffffff',
    eyeFillDark: mixHex(primary, '#020617', 0.84),
    eyeIrisSoft: mixHex('#ffffff', glow, 0.35),
    mouthFill: glow,
    ridgeSecondary: mixHex('#ffffff', primary, 0.25),
    nbStroke: primary,
    nbCheck: mixHex(primary, '#ffffff', 0.12),
  };
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Vec2 {
  x: number;
  y: number;
}

interface MoodWaveConfig {
  depth: number;
  crestBoost: number;
  lobes: number;
  sharpness: number;
  waveSpeed: number;
  tension: number;
  motionScale: number;
  transverseAmp: number;
  transverseOpacity: number;
  transverseSpeed: number;
}

const MOOD_CONFIGS: Record<OrbMood, MoodWaveConfig> = {
  calm: {
    depth: 7.5,
    crestBoost: 3,
    lobes: 4,
    sharpness: 1.95,
    waveSpeed: 1.15,
    tension: 0.165,
    motionScale: 0.82,
    transverseAmp: 7,
    transverseOpacity: 0.3,
    transverseSpeed: 0.24,
  },
  happy: {
    depth: 13,
    crestBoost: 6,
    lobes: 5,
    sharpness: 1.22,
    waveSpeed: 1.85,
    tension: 0.155,
    motionScale: 1.0,
    transverseAmp: 12,
    transverseOpacity: 0.44,
    transverseSpeed: 0.34,
  },
  curious: {
    depth: 16,
    crestBoost: 8,
    lobes: 6,
    sharpness: 0.88,
    waveSpeed: 2.2,
    tension: 0.13,
    motionScale: 1.08,
    transverseAmp: 15,
    transverseOpacity: 0.52,
    transverseSpeed: 0.4,
  },
  energetic: {
    depth: 22.5,
    crestBoost: 13.5,
    lobes: 7,
    sharpness: 0.54,
    waveSpeed: 2.9,
    tension: 0.095,
    motionScale: 1.28,
    transverseAmp: 21,
    transverseOpacity: 0.68,
    transverseSpeed: 0.54,
  },
  alert: {
    depth: 26.5,
    crestBoost: 16.5,
    lobes: 8,
    sharpness: 0.36,
    waveSpeed: 3.45,
    tension: 0.07,
    motionScale: 1.4,
    transverseAmp: 25,
    transverseOpacity: 0.78,
    transverseSpeed: 0.66,
  },
  angry: {
    depth: 25,
    crestBoost: 15,
    lobes: 8,
    sharpness: 0.34,
    waveSpeed: 3.8,
    tension: 0.068,
    motionScale: 1.48,
    transverseAmp: 24,
    transverseOpacity: 0.76,
    transverseSpeed: 0.72,
  },
  question: {
    depth: 14,
    crestBoost: 7,
    lobes: 5,
    sharpness: 1.0,
    waveSpeed: 1.75,
    tension: 0.145,
    motionScale: 0.96,
    transverseAmp: 13,
    transverseOpacity: 0.46,
    transverseSpeed: 0.32,
  },
  perplexed: {
    depth: 15.5,
    crestBoost: 6.5,
    lobes: 6,
    sharpness: 0.82,
    waveSpeed: 1.45,
    tension: 0.125,
    motionScale: 0.86,
    transverseAmp: 14,
    transverseOpacity: 0.5,
    transverseSpeed: 0.28,
  },
};

interface PoseTargets {
  extThumb: number;
  extIndex: number;
  extOuter: number;
  spread: number;
  curlIn: number;
  orbitZ: number;
  indexLift: number;
}

const POSE_TARGETS: Record<Exclude<OrbHandPose, 'auto'>, PoseTargets> = {
  open: {
    extThumb: 32.5,
    extIndex: 37.2,
    extOuter: 32.0,
    spread: 0.68,
    curlIn: 0.0,
    orbitZ: 14,
    indexLift: 0,
  },
  grip: {
    extThumb: 28.5,
    extIndex: 31.5,
    extOuter: 28.0,
    spread: 0.56,
    curlIn: 4.5,
    orbitZ: 28,
    indexLift: 0.15,
  },
  point: {
    extThumb: 24.8,
    extIndex: 47.5,
    extOuter: 23.8,
    spread: 0.62,
    curlIn: 3.6,
    orbitZ: 24,
    indexLift: 1.0,
  },
  fist: {
    extThumb: 17.0,
    extIndex: 18.5,
    extOuter: 16.5,
    spread: 0.46,
    curlIn: 1.8,
    orbitZ: 16,
    indexLift: 0,
  },
};

const CX = 200;
const CY = 176;
const BASE_RADIUS = 106;
const POINT_COUNT = 56;
const TRANSVERSE_SEGMENTS = 28;

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function rotatePoint3D(p: Vec3, yawRad: number, pitchRad: number, rollRad: number): Vec3 {
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const x1 = p.x * cosY + p.z * sinY;
  const z1 = -p.x * sinY + p.z * cosY;
  const y1 = p.y;

  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);
  const y2 = y1 * cosP - z1 * sinP;
  const z2 = y1 * sinP + z1 * cosP;
  const x2 = x1;

  if (rollRad === 0) {
    return { x: x2, y: y2, z: z2 };
  }
  const cosR = Math.cos(rollRad);
  const sinR = Math.sin(rollRad);
  return {
    x: x2 * cosR - y2 * sinR,
    y: x2 * sinR + y2 * cosR,
    z: z2,
  };
}

function sphereToVec3(lon: number, lat: number, radius: number): Vec3 {
  const cosLat = Math.cos(lat);
  return {
    x: radius * cosLat * Math.sin(lon),
    y: -radius * Math.sin(lat),
    z: radius * cosLat * Math.cos(lon),
  };
}

function projectSpherePoint(
  lon: number,
  lat: number,
  radius: number,
  yawRad: number,
  pitchRad: number,
  rollRad: number
): { x: number; y: number; z: number } {
  const local = sphereToVec3(lon, lat, radius);
  const rot = rotatePoint3D(local, yawRad, pitchRad, rollRad);

  if (rot.z < 0) {
    const len2d = Math.hypot(rot.x, rot.y) || 1;
    return {
      x: CX + (rot.x / len2d) * radius,
      y: CY + (rot.y / len2d) * radius,
      z: rot.z,
    };
  }

  return {
    x: CX + rot.x,
    y: CY + rot.y,
    z: rot.z,
  };
}

const HAND_POINT_COUNT = 56;
const HAND_BASE_RADIUS = 22.0;

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function sdCapsule2D(px: number, py: number, ax: number, ay: number, bx: number, by: number, r: number): number {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const denom = bax * bax + bay * bay || 1;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / denom));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

interface MorphingHandResult {
  d: string;
  valleyPath: string;
  ridgePath: string;
  valleyOpacity: number;
  cx: number;
  cy: number;
  cz: number;
  scale: number;
  baseAngle: number;
  mirrorSign: number;
}

/**
 * Genera una mano-sfera staccata che si muove e ondeggia come la sfera madre:
 * le sue valli perimetrali si fondono fluidamente (tramite SDF metaball + spline Catmull-Rom)
 * in 3 dita arrotondate sempre ben leggibili.
 */
function buildMorphingOrbHand(
  side: 'left' | 'right',
  timeSec: number,
  cfg: MoodWaveConfig,
  poseState: PoseTargets,
  mood: OrbMood,
  yawRad: number,
  pitchRad: number,
  rollRad: number,
  gripAmt = 0
): MorphingHandResult {
  const s = side === 'left' ? -1 : 1;
  const phaseOffset = side === 'left' ? 0 : 1.55;
  const speedMul = mood === 'energetic' || mood === 'angry' ? 2.5 : mood === 'calm' ? 1.15 : 1.75;

  // Movimento fluttuante staccato coordinato con la sfera principale
  const floatY = Math.sin(timeSec * speedMul + phaseOffset) * 7.5;
  const floatX = Math.cos(timeSec * (speedMul * 0.72) + phaseOffset * 0.8) * 3.5;

  // In posa Presa la mano destra si sposta verso il bordo esterno dell'oggetto (regola prospettica)
  const gripHoldShiftY = side === 'right' ? gripAmt * 10 : 0;
  const gripHoldShiftX = side === 'right' ? gripAmt * 22 : 0;

  const localAnchor: Vec3 = {
    x: s * 160 + s * floatX + gripHoldShiftX,
    y: (side === 'left' ? -8 : mood === 'question' ? -16 : 10) + floatY + gripHoldShiftY,
    z: poseState.orbitZ,
  };

  const rot = rotatePoint3D(localAnchor, yawRad, pitchRad, rollRad);
  const hx = CX + rot.x;
  const hy = CY + rot.y;
  const depthScale = Math.max(0.84, Math.min(1.13, 1 + (rot.z / 380) * 0.22));

  // Orientamento leggibile: punta verso l'esterno e verso l'alto in base al lato su schermo,
  // ruotando dolcemente verso l'alto quando la mano passa davanti o dietro al centro
  const outwardBlend = Math.max(-1, Math.min(1, rot.x / 52));
  const fanBaseAngle = -Math.PI * 0.5 + outwardBlend * (Math.PI * 0.24) + rollRad;
  const mirrorSign = outwardBlend >= 0 ? 1 : -1;

  const baseR = HAND_BASE_RADIUS * depthScale;
  const fingerR = 6.7 * depthScale;
  const smoothK = (6.3 + Math.sin(timeSec * speedMul * 0.8 + phaseOffset) * 0.6) * depthScale;

  // Ondata organica sfalsata: le valli sbocciano e respirano tra le 3 dita
  const sprout0 = Math.sin(timeSec * speedMul * 1.15 + phaseOffset) * 2.9;
  const sprout1 = Math.sin(timeSec * speedMul * 1.15 + phaseOffset - 0.75) * 3.1;
  const sprout2 = Math.sin(timeSec * speedMul * 1.15 + phaseOffset - 1.5) * 2.9;

  const sway0 = Math.cos(timeSec * speedMul * 0.9 + phaseOffset) * 0.045;
  const sway1 = Math.cos(timeSec * speedMul * 0.9 + phaseOffset + 0.6) * 0.035;
  const sway2 = Math.cos(timeSec * speedMul * 0.9 + phaseOffset + 1.2) * 0.045;

  // Nella posa Indica la mano si ruota in diagonale: pollice interno, indice angolato in alto, nocca esterna piegata
  const liftBlend = poseState.indexLift;
  const angledPointIndex = -Math.PI * 0.5 + outwardBlend * 0.4 + rollRad;
  const defaultIndexAngle = fanBaseAngle - mirrorSign * poseState.spread * 0.05;
  const indexAngle =
    defaultIndexAngle * (1 - liftBlend) + angledPointIndex * liftBlend + sway1;

  const defaultThumbAngle = fanBaseAngle - mirrorSign * poseState.spread * 0.86;
  const pointThumbAngle = angledPointIndex - mirrorSign * 0.76;
  const thumbAngle =
    defaultThumbAngle * (1 - liftBlend) + pointThumbAngle * liftBlend + sway0;

  const defaultOuterAngle = fanBaseAngle + mirrorSign * poseState.spread * 0.78;
  const pointOuterAngle = angledPointIndex + mirrorSign * 0.84;
  const outerAngle =
    defaultOuterAngle * (1 - liftBlend) + pointOuterAngle * liftBlend + sway2;

  // In posa Presa sul lato destro il palmo dietro al bordo esterno del taccuino resta pulito e arrotondato
  const rightGripTuck = side === 'right' ? gripAmt : 0;
  const ext0 = (poseState.extThumb + sprout0) * (1 - rightGripTuck) + 17.5 * rightGripTuck;
  const ext1 = (poseState.extIndex + sprout1) * (1 - rightGripTuck) + 17.5 * rightGripTuck;
  const ext2 = (poseState.extOuter + sprout2) * (1 - rightGripTuck) + 18.0 * rightGripTuck;

  const fingers = [
    {
      // Dito 1: Pollice (lato interno/superiore)
      angle: thumbAngle,
      len: ext0 * depthScale,
      curlDir: mirrorSign,
    },
    {
      // Dito 2: Indice (angolato e allungato in Indica)
      angle: indexAngle,
      len: ext1 * depthScale,
      curlDir: -mirrorSign * 0.4,
    },
    {
      // Dito 3: Esterno / nocca chiusa in Indica
      angle: outerAngle,
      len: ext2 * depthScale,
      curlDir: -mirrorSign,
    },
  ].map((f) => {
    const ca = Math.cos(f.angle);
    const sa = Math.sin(f.angle);
    const tx = -sa;
    const ty = ca;
    const curlShift = poseState.curlIn * depthScale * f.curlDir;
    return {
      ax: ca * (baseR * 0.35),
      ay: sa * (baseR * 0.35),
      bx: ca * f.len + tx * curlShift,
      by: sa * f.len + ty * curlShift,
    };
  });

  // Onde e valli ambient sincronizzate col mood della sfera padre
  const ambientWaveAmp = Math.min(3.6, cfg.depth * 0.15) * depthScale;
  const ambientLobes = Math.max(4, Math.round(cfg.lobes - 1));
  const palmCos = Math.cos(fanBaseAngle);
  const palmSin = Math.sin(fanBaseAngle);

  const sdMorphingHand = (px: number, py: number, theta: number): number => {
    const p1 = (ambientLobes * theta) / 2 - timeSec * cfg.waveSpeed + phaseOffset;
    const w1 = Math.pow(Math.abs(Math.sin(p1)), cfg.sharpness);
    const p2 = (Math.max(3, ambientLobes - 1) * theta) / 2 + timeSec * (cfg.waveSpeed * 0.65);
    const w2 = Math.pow(Math.abs(Math.sin(p2)), Math.max(0.45, cfg.sharpness * 1.05));
    const waveMod = (0.68 * w1 + 0.32 * w2 - 0.5) * ambientWaveAmp;

    // Palmo leggermente più sottile sui lati (di poco) rispetto all'asse delle dita
    const alongPalm = px * palmCos + py * palmSin;
    const sidePalm = -px * palmSin + py * palmCos;
    let d = Math.hypot(alongPalm, sidePalm * 1.11) - (baseR + waveMod);
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i];
      const df = sdCapsule2D(px, py, f.ax, f.ay, f.bx, f.by, fingerR);
      d = smin(d, df, smoothK);
    }
    return d;
  };

  const pts: Vec2[] = new Array(HAND_POINT_COUNT);
  const maxR = (Math.max(poseState.extThumb, poseState.extIndex, poseState.extOuter) + 16) * depthScale;

  for (let i = 0; i < HAND_POINT_COUNT; i++) {
    const theta = (Math.PI * 2 * i) / HAND_POINT_COUNT;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    let lo = baseR * 0.45;
    let hi = maxR;
    for (let iter = 0; iter < 8; iter++) {
      const mid = (lo + hi) * 0.5;
      if (sdMorphingHand(cosT * mid, sinT * mid, theta) < 0) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const rFinal = (lo + hi) * 0.5;
    pts[i] = {
      x: hx + cosT * rFinal,
      y: hy + sinT * rFinal,
    };
  }

  const tension = Math.max(0.11, Math.min(0.175, cfg.tension + 0.015));
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < HAND_POINT_COUNT; i++) {
    const p0 = pts[(i - 1 + HAND_POINT_COUNT) % HAND_POINT_COUNT];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % HAND_POINT_COUNT];
    const p3 = pts[(i + 2) % HAND_POINT_COUNT];

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  d += ' Z';

  // Mini valle trasversale 3D sulla superficie della mano-sfera
  const progress = (timeSec * cfg.transverseSpeed + (side === 'left' ? 0.15 : 0.65)) % 1;
  const sPos = progress * 2.0 - 1.0;
  const fade = Math.pow(Math.cos((Math.max(-1, Math.min(1, sPos)) * Math.PI) / 2), 0.75);
  const valleyOpacity = cfg.transverseOpacity * 0.85 * fade;

  const vAngle = -0.38 * mirrorSign + rollRad;
  const cosV = Math.cos(vAngle);
  const sinV = Math.sin(vAngle);
  const nx = -sinV;
  const ny = cosV;
  const vSpan = baseR * 1.45;
  const vHalf = 4.2 * depthScale;

  const vTop: Vec2[] = [];
  const vBot: Vec2[] = [];
  const vRidge: Vec2[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = (i / 10) * 2 - 1;
    const along = u * vSpan;
    const bow = (1 - u * u) * (-sPos * 7.0 * depthScale);
    const ripple = Math.sin(u * Math.PI * 2 - timeSec * cfg.waveSpeed) * (2.4 * depthScale);
    const off = sPos * (baseR * 0.7) + bow + ripple;
    const bx = hx + cosV * along + nx * off;
    const by = hy + sinV * along + ny * off;
    vTop.push({ x: bx - nx * vHalf, y: by - ny * vHalf });
    vBot.push({ x: bx + nx * vHalf, y: by + ny * vHalf });
    vRidge.push({ x: bx - nx * (vHalf + 1.8), y: by - ny * (vHalf + 1.8) });
  }

  let valleyPath = `M ${vTop[0].x.toFixed(1)} ${vTop[0].y.toFixed(1)}`;
  for (let i = 1; i < vTop.length; i++) valleyPath += ` L ${vTop[i].x.toFixed(1)} ${vTop[i].y.toFixed(1)}`;
  for (let i = vBot.length - 1; i >= 0; i--) valleyPath += ` L ${vBot[i].x.toFixed(1)} ${vBot[i].y.toFixed(1)}`;
  valleyPath += ' Z';

  let ridgePath = `M ${vRidge[0].x.toFixed(1)} ${vRidge[0].y.toFixed(1)}`;
  for (let i = 1; i < vRidge.length; i++) ridgePath += ` L ${vRidge[i].x.toFixed(1)} ${vRidge[i].y.toFixed(1)}`;

  return {
    d,
    valleyPath,
    ridgePath,
    valleyOpacity,
    cx: hx,
    cy: hy,
    cz: rot.z,
    scale: depthScale,
    baseAngle: fanBaseAngle,
    mirrorSign,
  };
}

function buildUndulatingOrbPath(timeSec: number, cfg: MoodWaveConfig): string {
  const pts: Array<{ x: number; y: number }> = new Array(POINT_COUNT);

  for (let i = 0; i < POINT_COUNT; i++) {
    const theta = (Math.PI * 2 * i) / POINT_COUNT;

    const phase1 = (cfg.lobes * theta) / 2 - timeSec * cfg.waveSpeed;
    const wave1 = Math.pow(Math.abs(Math.sin(phase1)), cfg.sharpness);

    const lobes2 = Math.max(3, cfg.lobes - 2);
    const phase2 = (lobes2 * theta) / 2 + timeSec * (cfg.waveSpeed * 0.62) + 1.05;
    const wave2 = Math.pow(Math.abs(Math.sin(phase2)), Math.max(0.42, cfg.sharpness * 1.08));

    const swell = Math.sin(2 * theta - timeSec * 1.45) * (cfg.depth * 0.14);

    const combinedCrest = 0.72 * wave1 + 0.28 * wave2;
    const r = BASE_RADIUS + cfg.crestBoost - (1 - combinedCrest) * cfg.depth + swell;

    pts[i] = {
      x: CX + Math.cos(theta) * r,
      y: CY + Math.sin(theta) * r,
    };
  }

  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < POINT_COUNT; i++) {
    const p0 = pts[(i - 1 + POINT_COUNT) % POINT_COUNT];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % POINT_COUNT];
    const p3 = pts[(i + 2) % POINT_COUNT];

    const cp1x = p1.x + (p2.x - p0.x) * cfg.tension;
    const cp1y = p1.y + (p2.y - p0.y) * cfg.tension;
    const cp2x = p2.x - (p3.x - p1.x) * cfg.tension;
    const cp2y = p2.y - (p3.y - p1.y) * cfg.tension;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return `${d} Z`;
}

function buildTransverseValleyPaths(
  timeSec: number,
  cfg: MoodWaveConfig,
  bandIndex: number,
  angleRad: number
): { valleyPath: string; ridgePath: string; opacity: number } {
  const progress = (timeSec * cfg.transverseSpeed + bandIndex * 0.5) % 1;
  const s = progress * 2.1 - 1.05;

  const clamped = Math.max(-1, Math.min(1, s));
  const sphericalFade = Math.pow(Math.cos((clamped * Math.PI) / 2), 0.7);
  const opacity = cfg.transverseOpacity * sphericalFade;

  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const nx = -sinA;
  const ny = cosA;

  const span = BASE_RADIUS + cfg.crestBoost + 24;
  const sphereBend = -s * 28;
  const bandHalfThickness = 11 + cfg.depth * 0.35;

  const topPts: Array<{ x: number; y: number }> = [];
  const botPts: Array<{ x: number; y: number }> = [];
  const ridgePts: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= TRANSVERSE_SEGMENTS; i++) {
    const u = (i / TRANSVERSE_SEGMENTS) * 2 - 1;
    const along = u * span;
    const radialBow = (1 - u * u) * sphereBend;

    const ripplePhase =
      u * Math.PI * (cfg.lobes * 0.48) - timeSec * (cfg.waveSpeed * 0.85) + bandIndex * 1.7;
    const crestVal = Math.pow(Math.abs(Math.sin(ripplePhase)), cfg.sharpness);
    const rippleOffset = (0.5 - crestVal) * cfg.transverseAmp * (1 - 0.25 * u * u);

    const normalOffset = s * (BASE_RADIUS * 0.78) + radialBow + rippleOffset;
    const baseX = CX + cosA * along + nx * normalOffset;
    const baseY = CY + sinA * along + ny * normalOffset;

    const localHalf = bandHalfThickness * (0.55 + 0.45 * (1 - u * u * 0.6));

    topPts.push({ x: baseX - nx * localHalf, y: baseY - ny * localHalf });
    botPts.push({ x: baseX + nx * localHalf, y: baseY + ny * localHalf });
    ridgePts.push({ x: baseX - nx * (localHalf + 4.5), y: baseY - ny * (localHalf + 4.5) });
  }

  let valleyPath = `M ${topPts[0].x.toFixed(2)} ${topPts[0].y.toFixed(2)}`;
  for (let i = 1; i < topPts.length; i++) {
    valleyPath += ` L ${topPts[i].x.toFixed(2)} ${topPts[i].y.toFixed(2)}`;
  }
  for (let i = botPts.length - 1; i >= 0; i--) {
    valleyPath += ` L ${botPts[i].x.toFixed(2)} ${botPts[i].y.toFixed(2)}`;
  }
  valleyPath += ' Z';

  let ridgePath = `M ${ridgePts[0].x.toFixed(2)} ${ridgePts[0].y.toFixed(2)}`;
  for (let i = 1; i < ridgePts.length; i++) {
    ridgePath += ` L ${ridgePts[i].x.toFixed(2)} ${ridgePts[i].y.toFixed(2)}`;
  }

  return { valleyPath, ridgePath, opacity };
}

function projectSphericalCurve(
  points: Array<[number, number]>,
  radius: number,
  yawRad: number,
  pitchRad: number,
  rollRad: number,
  closed = false
): string {
  if (points.length === 0) return '';
  const projected = points.map(([lon, lat]) =>
    projectSpherePoint(lon, lat, radius, yawRad, pitchRad, rollRad)
  );
  let d = `M ${projected[0].x.toFixed(2)} ${projected[0].y.toFixed(2)}`;
  for (let i = 1; i < projected.length; i++) {
    d += ` L ${projected[i].x.toFixed(2)} ${projected[i].y.toFixed(2)}`;
  }
  return closed ? `${d} Z` : d;
}

function sampleQuadCurve3D(
  p0: [number, number],
  ctrl: [number, number],
  p1: [number, number],
  steps = 12
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    out.push([
      mt * mt * p0[0] + 2 * mt * t * ctrl[0] + t * t * p1[0],
      mt * mt * p0[1] + 2 * mt * t * ctrl[1] + t * t * p1[1],
    ]);
  }
  return out;
}

function sampleEllipse3D(
  centerLon: number,
  centerLat: number,
  rx: number,
  ry: number,
  steps = 20
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < steps; i++) {
    const a = (Math.PI * 2 * i) / steps;
    out.push([centerLon + Math.cos(a) * rx, centerLat + Math.sin(a) * ry]);
  }
  return out;
}

function sampleSquircleVisor3D(
  lonSpan: number,
  latSpan: number,
  latCenter: number,
  steps = 44
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const exp = 2 / 2.85;
  for (let i = 0; i < steps; i++) {
    const a = (Math.PI * 2 * i) / steps;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lon = lonSpan * Math.sign(ca) * Math.pow(Math.abs(ca), exp);
    const lat = latCenter + latSpan * Math.sign(sa) * Math.pow(Math.abs(sa), exp);
    out.push([lon, lat]);
  }
  return out;
}

/**
 * Mascotte 3D bianco-perlata in puro SVG vettoriale:
 * - Mani-sfera staccate 3D che ondeggiano come il corpo principale e trasformano fluidamente
 *   le proprie valli in 3 dita arrotondate sempre ben leggibili
 * - Transizioni fluide tra pose funzionali delle mani (open, grip, point, fist)
 * - Visiera, occhi e bocca proiettati in vero 3D sulla curvatura della sfera
 * - Valli perimetrali e trasversali 3D modulate dal mood e rotazione libera 360°
 */
export const OrbMascot: React.FC<OrbMascotProps> = ({
  size = '100%',
  className = '',
  colorTheme,
  mood = 'happy',
  mouth = 'none',
  handPose = 'auto',
  speed = 1,
  yaw = 0,
  pitch = 0,
  roll = 0,
  interactive = false,
  onRotateChange,
  ariaLabel = 'Mascotte sferica 3D animata bianco-perlata orientabile a 360 gradi',
}) => {
  const rawId = useId();
  const uid = rawId.replace(/:/g, '');
  const palette = deriveOrbPalette(colorTheme);

  const spherePathRef = useRef<SVGPathElement | null>(null);
  const valley1Ref = useRef<SVGPathElement | null>(null);
  const ridge1Ref = useRef<SVGPathElement | null>(null);
  const valley2Ref = useRef<SVGPathElement | null>(null);
  const ridge2Ref = useRef<SVGPathElement | null>(null);

  const visorOuterRef = useRef<SVGPathElement | null>(null);
  const visorInnerRef = useRef<SVGPathElement | null>(null);
  const visorClipPathRef = useRef<SVGPathElement | null>(null);
  const visorGlassRef = useRef<SVGPathElement | null>(null);
  const faceGroupRef = useRef<SVGGElement | null>(null);
  const eyesGroupRef = useRef<SVGGElement | null>(null);
  const mouthGroupRef = useRef<SVGGElement | null>(null);
  const backHandsGroupRef = useRef<SVGGElement | null>(null);
  const frontHandsGroupRef = useRef<SVGGElement | null>(null);
  const questionGroupRef = useRef<SVGGElement | null>(null);
  const leftHandClipPathRef = useRef<SVGPathElement | null>(null);
  const rightHandClipPathRef = useRef<SVGPathElement | null>(null);
  const leftHandGradRef = useRef<SVGRadialGradientElement | null>(null);
  const rightHandGradRef = useRef<SVGRadialGradientElement | null>(null);
  const leftHandElecRef = useRef<SVGRadialGradientElement | null>(null);
  const rightHandElecRef = useRef<SVGRadialGradientElement | null>(null);

  const propsRef = useRef({
    mood,
    mouth,
    handPose,
    speed,
    yaw,
    pitch,
    roll,
    palette,
  });

  useEffect(() => {
    propsRef.current = { mood, mouth, handPose, speed, yaw, pitch, roll, palette };
  }, [mood, mouth, handPose, speed, yaw, pitch, roll, palette]);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startYaw: number;
    startPitch: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startYaw: 0,
    startPitch: 0,
  });

  useEffect(() => {
    const pathEl = spherePathRef.current;
    if (!pathEl) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    const currentCfg: MoodWaveConfig = { ...MOOD_CONFIGS[propsRef.current.mood] };

    const initPoseKey: Exclude<OrbHandPose, 'auto'> =
      propsRef.current.handPose !== 'auto'
        ? propsRef.current.handPose
        : propsRef.current.mood === 'angry'
          ? 'fist'
          : propsRef.current.mood === 'question'
            ? 'point'
            : 'open';
    const currentPose: PoseTargets = { ...POSE_TARGETS[initPoseKey] };
    let gripAmount = initPoseKey === 'grip' ? 1 : 0;

    const renderFrame = (t: number, cfg: MoodWaveConfig, poseState: PoseTargets, gripAmt: number) => {
      const p = propsRef.current;
      const yawRad = (p.yaw * Math.PI) / 180;
      const pitchRad = (Math.max(-55, Math.min(55, p.pitch)) * Math.PI) / 180;
      const moodTiltRad =
        ((p.mood === 'question' ? 7 : p.mood === 'perplexed' ? -6 : p.mood === 'angry' ? -2 : 0) *
          Math.PI) /
        180;
      const rollRad = (p.roll * Math.PI) / 180 + moodTiltRad;

      // 1. Sfera ondeggiante + valli trasversali 3D
      pathEl.setAttribute('d', buildUndulatingOrbPath(t, cfg));

      const band1 = buildTransverseValleyPaths(t, cfg, 0, -0.42 + yawRad * 0.3);
      if (valley1Ref.current) {
        valley1Ref.current.setAttribute('d', band1.valleyPath);
        valley1Ref.current.setAttribute('opacity', band1.opacity.toFixed(3));
      }
      if (ridge1Ref.current) {
        ridge1Ref.current.setAttribute('d', band1.ridgePath);
        ridge1Ref.current.setAttribute('opacity', (band1.opacity * 0.95).toFixed(3));
      }

      const band2 = buildTransverseValleyPaths(t, cfg, 1, 0.34 - yawRad * 0.22);
      if (valley2Ref.current) {
        valley2Ref.current.setAttribute('d', band2.valleyPath);
        valley2Ref.current.setAttribute('opacity', (band2.opacity * 0.85).toFixed(3));
      }
      if (ridge2Ref.current) {
        ridge2Ref.current.setAttribute('d', band2.ridgePath);
        ridge2Ref.current.setAttribute('opacity', (band2.opacity * 0.8).toFixed(3));
      }

      // 2. Proiezione 3D della visiera sferica
      const visorCenter = rotatePoint3D(sphereToVec3(0, 0.14, BASE_RADIUS), yawRad, pitchRad, rollRad);
      const visorVisible = visorCenter.z > -42;

      if (faceGroupRef.current) {
        if (!visorVisible) {
          faceGroupRef.current.setAttribute('opacity', '0');
        } else {
          const fade = visorCenter.z >= 10 ? 1 : Math.max(0, (visorCenter.z + 42) / 52);
          faceGroupRef.current.setAttribute('opacity', fade.toFixed(3));

          const outerPts = sampleSquircleVisor3D(0.59, 0.33, 0.145, 44);
          const innerPts = sampleSquircleVisor3D(0.55, 0.305, 0.145, 44);
          const glassPts = sampleSquircleVisor3D(0.5, 0.15, 0.26, 24);

          const outerD = projectSphericalCurve(
            outerPts,
            BASE_RADIUS + 0.5,
            yawRad,
            pitchRad,
            rollRad,
            true
          );
          const innerD = projectSphericalCurve(
            innerPts,
            BASE_RADIUS - 5.5,
            yawRad,
            pitchRad,
            rollRad,
            true
          );
          const glassD = projectSphericalCurve(
            glassPts,
            BASE_RADIUS - 4.5,
            yawRad,
            pitchRad,
            rollRad,
            true
          );

          visorOuterRef.current?.setAttribute('d', outerD);
          visorInnerRef.current?.setAttribute('d', innerD);
          visorClipPathRef.current?.setAttribute('d', innerD);
          visorGlassRef.current?.setAttribute('d', glassD);

          // 3. Occhi 3D vivi proiettati sulla superficie curva della visiera
          const blinkCycle = (t * 0.92) % 6.4;
          const isBlink1 = blinkCycle > 2.5 && blinkCycle < 2.74;
          const isBlink2 = blinkCycle > 2.86 && blinkCycle < 3.08;
          const isBlink3 = blinkCycle > 5.45 && blinkCycle < 5.68;
          let blinkScale = 1;
          if (isBlink1 || isBlink3) {
            const localT = isBlink1 ? (blinkCycle - 2.5) / 0.24 : (blinkCycle - 5.45) / 0.23;
            blinkScale = 1 - Math.sin(localT * Math.PI) * 0.92;
          } else if (isBlink2) {
            const localT = (blinkCycle - 2.86) / 0.22;
            blinkScale = 1 - Math.sin(localT * Math.PI) * 0.88;
          }

          const glanceLon = Math.sin(t * 0.85) * 0.032 + Math.sin(t * 2.1) * 0.01;
          const glanceLat = Math.cos(t * 0.72) * 0.018;
          const eyeLatOffset = p.mouth !== 'none' ? 0.036 : 0;
          const eyeR = BASE_RADIUS - 5.2;

          const scaleEyePts = (pts: Array<[number, number]>, centerLat: number) =>
            pts.map(
              ([lon, lat]) =>
                [
                  lon + glanceLon,
                  centerLat + eyeLatOffset + (lat - centerLat) * blinkScale + glanceLat,
                ] as [number, number]
            );

          if (eyesGroupRef.current) {
            let eyesHtml = '';
            const cLat = 0.165;
            const pal = p.palette;

            if (p.mood === 'angry') {
              const leftBrow = scaleEyePts(
                sampleQuadCurve3D([-0.39, 0.28], [-0.24, 0.21], [-0.1, 0.15], 8),
                cLat
              );
              const rightBrow = scaleEyePts(
                sampleQuadCurve3D([0.39, 0.28], [0.24, 0.21], [0.1, 0.15], 8),
                cLat
              );
              const leftEye = scaleEyePts(
                sampleQuadCurve3D([-0.33, 0.12], [-0.23, 0.2], [-0.13, 0.11], 10),
                cLat
              );
              const rightEye = scaleEyePts(
                sampleQuadCurve3D([0.13, 0.11], [0.23, 0.2], [0.33, 0.12], 10),
                cLat
              );

              for (const curve of [leftBrow, rightBrow, leftEye, rightEye]) {
                const d = projectSphericalCurve(curve, eyeR, yawRad, pitchRad, rollRad, false);
                eyesHtml += `<path d="${d}" stroke="${pal.eyeOuter}" stroke-width="9" stroke-linecap="round" opacity="0.52" fill="none"/>`;
                eyesHtml += `<path d="${d}" stroke="${pal.eyeMain}" stroke-width="5.6" stroke-linecap="round" fill="none"/>`;
                eyesHtml += `<path d="${d}" stroke="${pal.eyeCore}" stroke-width="2.3" stroke-linecap="round" fill="none"/>`;
              }
            } else if (p.mood === 'question') {
              const leftArc = scaleEyePts(
                sampleQuadCurve3D([-0.35, 0.13], [-0.23, 0.27], [-0.11, 0.13], 12),
                cLat
              );
              const rightBrow = scaleEyePts(
                sampleQuadCurve3D([0.12, 0.3], [0.24, 0.38], [0.37, 0.29], 10),
                cLat
              );
              const rightRing = scaleEyePts(sampleEllipse3D(0.24, 0.17, 0.105, 0.105, 18), cLat);
              const rightCore = scaleEyePts(sampleEllipse3D(0.24, 0.17, 0.055, 0.055, 14), cLat);

              const dL = projectSphericalCurve(leftArc, eyeR, yawRad, pitchRad, rollRad, false);
              const dRB = projectSphericalCurve(rightBrow, eyeR, yawRad, pitchRad, rollRad, false);
              const dRR = projectSphericalCurve(rightRing, eyeR, yawRad, pitchRad, rollRad, true);
              const dRC = projectSphericalCurve(rightCore, eyeR, yawRad, pitchRad, rollRad, true);

              eyesHtml += `<path d="${dL}" stroke="${pal.eyeOuter}" stroke-width="9" stroke-linecap="round" opacity="0.52" fill="none"/>`;
              eyesHtml += `<path d="${dL}" stroke="${pal.eyeMain}" stroke-width="5.8" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dL}" stroke="${pal.eyeCore}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dRB}" stroke="${pal.eyeMain}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dRR}" fill="${pal.eyeFillDark}" stroke="${pal.eyeMain}" stroke-width="4.2"/>`;
              eyesHtml += `<path d="${dRC}" fill="${pal.eyeIrisSoft}"/>`;
            } else if (p.mood === 'perplexed') {
              const leftBrow = scaleEyePts(
                sampleQuadCurve3D([-0.36, 0.24], [-0.23, 0.2], [-0.11, 0.23], 8),
                cLat
              );
              const leftEye = scaleEyePts(
                sampleQuadCurve3D([-0.36, 0.13], [-0.23, 0.17], [-0.11, 0.12], 10),
                cLat
              );
              const rightBrow = scaleEyePts(
                sampleQuadCurve3D([0.11, 0.29], [0.24, 0.37], [0.37, 0.27], 10),
                cLat
              );
              const rightRing = scaleEyePts(sampleEllipse3D(0.24, 0.17, 0.1, 0.095, 18), cLat);
              const rightPupil = scaleEyePts(
                sampleEllipse3D(0.22 + Math.sin(t * 2.2) * 0.025, 0.17, 0.045, 0.045, 12),
                cLat
              );

              const dLB = projectSphericalCurve(leftBrow, eyeR, yawRad, pitchRad, rollRad, false);
              const dLE = projectSphericalCurve(leftEye, eyeR, yawRad, pitchRad, rollRad, false);
              const dRB = projectSphericalCurve(rightBrow, eyeR, yawRad, pitchRad, rollRad, false);
              const dRR = projectSphericalCurve(rightRing, eyeR, yawRad, pitchRad, rollRad, true);
              const dRP = projectSphericalCurve(rightPupil, eyeR, yawRad, pitchRad, rollRad, true);

              eyesHtml += `<path d="${dLB}" stroke="${pal.eyeMain}" stroke-width="3.2" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dLE}" stroke="${pal.eyeOuter}" stroke-width="8.5" stroke-linecap="round" opacity="0.5" fill="none"/>`;
              eyesHtml += `<path d="${dLE}" stroke="${pal.eyeMain}" stroke-width="5.4" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dLE}" stroke="${pal.eyeCore}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dRB}" stroke="${pal.eyeMain}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dRR}" fill="${pal.eyeFillDark}" stroke="${pal.eyeMain}" stroke-width="4.2"/>`;
              eyesHtml += `<path d="${dRP}" fill="${pal.eyeIrisSoft}"/>`;
            } else {
              const peak = p.mood === 'energetic' || p.mood === 'alert' ? 0.33 : 0.285;
              const leftArc = scaleEyePts(
                sampleQuadCurve3D([-0.36, 0.12], [-0.23, peak], [-0.1, 0.12], 12),
                cLat
              );
              const rightArc = scaleEyePts(
                sampleQuadCurve3D([0.1, 0.12], [0.23, peak], [0.36, 0.12], 12),
                cLat
              );

              const dL = projectSphericalCurve(leftArc, eyeR, yawRad, pitchRad, rollRad, false);
              const dR = projectSphericalCurve(rightArc, eyeR, yawRad, pitchRad, rollRad, false);

              const glintL = projectSpherePoint(
                -0.27 + glanceLon,
                cLat + eyeLatOffset + 0.07 * blinkScale + glanceLat,
                eyeR,
                yawRad,
                pitchRad,
                rollRad
              );
              const glintR = projectSpherePoint(
                0.19 + glanceLon,
                cLat + eyeLatOffset + 0.07 * blinkScale + glanceLat,
                eyeR,
                yawRad,
                pitchRad,
                rollRad
              );

              eyesHtml += `<path d="${dL}" stroke="${pal.eyeOuter}" stroke-width="9.5" stroke-linecap="round" opacity="0.54" fill="none"/>`;
              eyesHtml += `<path d="${dL}" stroke="${pal.eyeMain}" stroke-width="6.2" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dL}" stroke="${pal.eyeCore}" stroke-width="2.7" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dR}" stroke="${pal.eyeOuter}" stroke-width="9.5" stroke-linecap="round" opacity="0.54" fill="none"/>`;
              eyesHtml += `<path d="${dR}" stroke="${pal.eyeMain}" stroke-width="6.2" stroke-linecap="round" fill="none"/>`;
              eyesHtml += `<path d="${dR}" stroke="${pal.eyeCore}" stroke-width="2.7" stroke-linecap="round" fill="none"/>`;

              if (blinkScale > 0.45) {
                eyesHtml += `<circle cx="${glintL.x.toFixed(2)}" cy="${glintL.y.toFixed(2)}" r="2.1" fill="#ffffff" opacity="0.95"/>`;
                eyesHtml += `<circle cx="${glintR.x.toFixed(2)}" cy="${glintR.y.toFixed(2)}" r="2.1" fill="#ffffff" opacity="0.95"/>`;
              }
            }
            eyesGroupRef.current.innerHTML = eyesHtml;
          }

          // 4. Bocca ciano 3D proiettata dentro la visiera
          if (mouthGroupRef.current) {
            let mouthHtml = '';
            const mLat = -0.025;
            const pal = p.palette;
            if (p.mouth === 'smile') {
              const pts =
                p.mood === 'angry'
                  ? sampleQuadCurve3D([-0.14, mLat - 0.02], [0, mLat + 0.04], [0.14, mLat - 0.02], 12)
                  : p.mood === 'perplexed'
                    ? ([
                        [-0.14, mLat],
                        [-0.07, mLat + 0.025],
                        [0, mLat - 0.01],
                        [0.07, mLat + 0.02],
                        [0.14, mLat],
                      ] as Array<[number, number]>)
                    : sampleQuadCurve3D([-0.14, mLat + 0.02], [0, mLat - 0.06], [0.14, mLat + 0.02], 12);
              const d = projectSphericalCurve(pts, eyeR, yawRad, pitchRad, rollRad, false);
              mouthHtml += `<path d="${d}" stroke="${pal.eyeOuter}" stroke-width="6.5" stroke-linecap="round" opacity="0.5" fill="none"/>`;
              mouthHtml += `<path d="${d}" stroke="${pal.eyeMain}" stroke-width="3.8" stroke-linecap="round" fill="none"/>`;
              mouthHtml += `<path d="${d}" stroke="#ecfeff" stroke-width="1.6" stroke-linecap="round" fill="none"/>`;
            } else if (p.mouth === 'talk') {
              const openY =
                0.024 + Math.abs(Math.sin(t * 5.2)) * 0.042 + Math.abs(Math.cos(t * 3.1)) * 0.02;
              const openX = 0.11 + Math.sin(t * 4.1) * 0.025;
              const outerRing = sampleEllipse3D(0, mLat, openX, openY, 18);
              const innerRing = sampleEllipse3D(0, mLat, openX * 0.72, openY * 0.68, 14);
              const dOut = projectSphericalCurve(outerRing, eyeR, yawRad, pitchRad, rollRad, true);
              const dIn = projectSphericalCurve(innerRing, eyeR, yawRad, pitchRad, rollRad, true);
              mouthHtml += `<path d="${dOut}" fill="${pal.eyeFillDark}" stroke="${pal.eyeMain}" stroke-width="3"/>`;
              mouthHtml += `<path d="${dIn}" fill="${pal.eyeIrisSoft}" opacity="0.88"/>`;
            } else if (p.mouth === 'happy') {
              const topEdge = sampleQuadCurve3D([-0.15, mLat + 0.03], [0, mLat + 0.02], [0.15, mLat + 0.03], 10);
              const botEdge = sampleQuadCurve3D([0.15, mLat + 0.03], [0, mLat - 0.09], [-0.15, mLat + 0.03], 12);
              const dHappy = projectSphericalCurve([...topEdge, ...botEdge], eyeR, yawRad, pitchRad, rollRad, true);
              mouthHtml += `<path d="${dHappy}" fill="${pal.mouthFill}" stroke="#ecfeff" stroke-width="2" stroke-linejoin="round"/>`;
            }
            mouthGroupRef.current.innerHTML = mouthHtml;
          }
        }
      }

      // 5. Punto interrogativo 3D per mood 'question'
      if (questionGroupRef.current) {
        if (p.mood === 'question') {
          const qAnchor = rotatePoint3D(sphereToVec3(0.76, 0.68, BASE_RADIUS + 46), yawRad, pitchRad, rollRad);
          const qFloatY = Math.sin(t * 3.2) * 5;
          questionGroupRef.current.setAttribute(
            'transform',
            `translate(${(CX + qAnchor.x - 305).toFixed(2)}, ${(CY + qAnchor.y - 74 + qFloatY).toFixed(2)})`
          );
          questionGroupRef.current.setAttribute('opacity', '1');
        } else {
          questionGroupRef.current.setAttribute('opacity', '0');
        }
      }

      // 6. Mani-sfera staccate 3D più grandi con taccuino To-Do nitido in posa Presa
      const leftHand = buildMorphingOrbHand('left', t, cfg, poseState, p.mood, yawRad, pitchRad, rollRad, 0);
      const rightHand = buildMorphingOrbHand('right', t, cfg, poseState, p.mood, yawRad, pitchRad, rollRad, gripAmt);

      const renderTodoNotebook = (hand: MorphingHandResult, amount: number): string => {
        if (amount <= 0.015) return '';
        const ease = 1 - Math.pow(1 - Math.min(1, amount), 3);
        const sideSign = hand.mirrorSign;
        // Regola prospettica generale: l'oggetto si estende verso l'interno rispetto alla mano esterna
        // con lieve inclinazione verso l'osservatore, mentre le dita avvolgono il bordo esterno
        const tiltDeg = (p.roll + 7.5 * sideSign + Math.sin(t * 2.1) * 1.4).toFixed(2);
        const nbScale = (hand.scale * (0.55 + 0.45 * ease)).toFixed(3);
        const activePulseW = (20 + Math.sin(t * 4.2) * 5).toFixed(1);

        // Mano a destra (sideSign = +1): taccuino a sinistra della mano (-68..+4), dita sferiche morbide sul bordo DESTRO
        // Mano a sinistra (sideSign = -1): taccuino a destra della mano (-4..+68), dita sferiche morbide sul bordo SINISTRO
        const nbX = sideSign >= 0 ? -68 : -4;
        const nbY = -56;
        const bevelX = sideSign >= 0 ? -3.5 : 3.5;
        const contentOffset = sideSign >= 0 ? 15 : 21;

        // Costruisce una mano-presa sferica morbida e continua (senza bordi piatti o rettangoli):
        // un dorso curvo soffice sul bordo esterno da cui sbocciano 3 dita sferiche arrotondate
        const gx0 = sideSign >= 0 ? 7.5 : -7.5;
        const gy0 = -18.0;
        const b0 = Math.sin(t * 2.6) * 0.65;
        const b1 = Math.sin(t * 2.6 - 0.8) * 0.7;
        const b2 = Math.sin(t * 2.6 - 1.6) * 0.65;

        const gripCapsules = [
          // Dorso/nocca esterna morbida sferica leggermente più sottile sui lati
          { ax: sideSign * 2.2, ay: -15.5, bx: sideSign * 2.5, by: 15.0, r: 8.2 },
          // Dito superiore sferico
          { ax: sideSign * 1.5, ay: -15.8, bx: sideSign * -12.8, by: -15.0 + b0, r: 5.7 },
          // Dito centrale sferico
          { ax: sideSign * 2.0, ay: -0.4, bx: sideSign * -15.2, by: 0.2 + b1, r: 6.1 },
          // Dito inferiore sferico
          { ax: sideSign * 1.5, ay: 14.8, bx: sideSign * -12.4, by: 13.6 + b2, r: 5.8 },
        ];

        const sdGripFront = (px: number, py: number): number => {
          let d = sdCapsule2D(
            px,
            py,
            gripCapsules[0].ax,
            gripCapsules[0].ay,
            gripCapsules[0].bx,
            gripCapsules[0].by,
            gripCapsules[0].r
          );
          for (let i = 1; i < gripCapsules.length; i++) {
            const c = gripCapsules[i];
            d = smin(d, sdCapsule2D(px, py, c.ax, c.ay, c.bx, c.by, c.r), 3.8);
          }
          return d;
        };

        const gripPts: Vec2[] = new Array(48);
        for (let i = 0; i < 48; i++) {
          const th = (Math.PI * 2 * i) / 48;
          const ct = Math.cos(th);
          const st = Math.sin(th);
          let lo = 4;
          let hi = 34;
          for (let it = 0; it < 7; it++) {
            const mid = (lo + hi) * 0.5;
            if (sdGripFront(ct * mid, st * mid) < 0) lo = mid;
            else hi = mid;
          }
          const rf = (lo + hi) * 0.5;
          gripPts[i] = { x: gx0 + ct * rf, y: gy0 + st * rf };
        }

        let gripBlobD = `M ${gripPts[0].x.toFixed(2)} ${gripPts[0].y.toFixed(2)}`;
        for (let i = 0; i < 48; i++) {
          const p0 = gripPts[(i + 47) % 48];
          const p1 = gripPts[i];
          const p2 = gripPts[(i + 1) % 48];
          const p3 = gripPts[(i + 2) % 48];
          const cp1x = p1.x + (p2.x - p0.x) * 0.16;
          const cp1y = p1.y + (p2.y - p0.y) * 0.16;
          const cp2x = p2.x - (p3.x - p1.x) * 0.16;
          const cp2y = p2.y - (p3.y - p1.y) * 0.16;
          gripBlobD += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(
            2
          )}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
        }
        gripBlobD += ' Z';

        return `<g opacity="${ease.toFixed(3)}" transform="translate(${hand.cx.toFixed(2)}, ${hand.cy.toFixed(
          2
        )}) rotate(${tiltDeg}) scale(${nbScale})">
          <!-- Spessore 3D in prospettiva del blocco pagine e copertina -->
          <rect x="${nbX + bevelX}" y="${nbY + 3.5}" width="72" height="82" rx="9" fill="#0b182e" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="1.2" />

          <!-- Copertina rigida blu-ardesia con bordo luminoso azzurro cielo -->
          <rect x="${nbX}" y="${nbY}" width="72" height="82" rx="9" fill="#172f52" stroke="#7dd3fc" stroke-width="2.1" />

          <!-- Bordo spessore carta in prospettiva -->
          <rect x="${nbX + 7.5}" y="${nbY + 5.5}" width="57" height="72" rx="5.5" fill="#cbd5e1" />

          <!-- Pagina bianca nitida ad alto contrasto -->
          <rect x="${nbX + 8.5}" y="${nbY + 4.5}" width="56.5" height="71" rx="5.5" fill="#ffffff" />

          <!-- Spirale metallica sul dorso sinistro (sempre libera e leggibile) -->
          <g fill="none" stroke="#bae6fd" stroke-width="2.2" stroke-linecap="round">
            <path d="M ${nbX - 3} ${nbY + 15} C ${nbX + 2} ${nbY + 12}, ${nbX + 9} ${nbY + 14}, ${nbX + 9} ${nbY + 18}" />
            <path d="M ${nbX - 3} ${nbY + 30} C ${nbX + 2} ${nbY + 27}, ${nbX + 9} ${nbY + 29}, ${nbX + 9} ${nbY + 33}" />
            <path d="M ${nbX - 3} ${nbY + 45} C ${nbX + 2} ${nbY + 42}, ${nbX + 9} ${nbY + 44}, ${nbX + 9} ${nbY + 48}" />
            <path d="M ${nbX - 3} ${nbY + 60} C ${nbX + 2} ${nbY + 57}, ${nbX + 9} ${nbY + 59}, ${nbX + 9} ${nbY + 63}" />
          </g>
          <g fill="#0284c7">
            <circle cx="${nbX + 9.5}" cy="${nbY + 18}" r="1.7" />
            <circle cx="${nbX + 9.5}" cy="${nbY + 33}" r="1.7" />
            <circle cx="${nbX + 9.5}" cy="${nbY + 48}" r="1.7" />
            <circle cx="${nbX + 9.5}" cy="${nbY + 63}" r="1.7" />
          </g>

          <!-- Fascia intestazione TODO -->
          <rect x="${nbX + contentOffset}" y="${nbY + 10}" width="37" height="13" rx="3.5" fill="#e0f2fe" />
          <text x="${nbX + contentOffset + 18.5}" y="${nbY + 19.2}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="8.6" font-weight="800" letter-spacing="1" fill="#0369a1">TODO</text>

          <!-- Riga 1 completata -->
          <rect x="${nbX + contentOffset}" y="${nbY + 29}" width="9.5" height="9.5" rx="2.5" fill="#06b6d4" />
          <path d="M ${nbX + contentOffset + 2.3} ${nbY + 33.9} L ${nbX + contentOffset + 4.1} ${nbY + 35.8} L ${nbX + contentOffset + 7.4} ${nbY + 31.8}" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          <line x1="${nbX + contentOffset + 13}" y1="${nbY + 33.8}" x2="${nbX + contentOffset + 34}" y2="${nbY + 33.8}" stroke="#1e293b" stroke-width="2.5" stroke-linecap="round" />

          <!-- Riga 2 completata -->
          <rect x="${nbX + contentOffset}" y="${nbY + 44}" width="9.5" height="9.5" rx="2.5" fill="#06b6d4" />
          <path d="M ${nbX + contentOffset + 2.3} ${nbY + 48.9} L ${nbX + contentOffset + 4.1} ${nbY + 50.8} L ${nbX + contentOffset + 7.4} ${nbY + 46.8}" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          <line x1="${nbX + contentOffset + 13}" y1="${nbY + 48.8}" x2="${nbX + contentOffset + 31}" y2="${nbY + 48.8}" stroke="#1e293b" stroke-width="2.5" stroke-linecap="round" />

          <!-- Riga 3 in corso -->
          <rect x="${nbX + contentOffset}" y="${nbY + 59}" width="9.5" height="9.5" rx="2.5" fill="#ffffff" stroke="#0ea5e9" stroke-width="1.8" />
          <line x1="${nbX + contentOffset + 13}" y1="${nbY + 63.8}" x2="${(nbX + contentOffset + 13 + Number(activePulseW) * 0.85).toFixed(1)}" y2="${nbY + 63.8}" stroke="#0284c7" stroke-width="2.5" stroke-linecap="round" />

          <!-- Mano-presa sferica morbida con 3 dita arrotondate dal bordo esterno -->
          <g>
            <path d="${gripBlobD}" fill="#0f172a" opacity="0.18" transform="translate(${(
              sideSign * -2.0
            ).toFixed(1)}, 2.8)" />
            <path d="${gripBlobD}" fill="url(#gripFingerPearl-${uid})" />
            <path d="${gripBlobD}" fill="url(#gripHandElec-${uid})" />
            <path d="${gripBlobD}" fill="none" stroke="url(#sphereRim-${uid})" stroke-width="2.2" stroke-linejoin="round" />
            <!-- Riflessi morbidi sul dorso e sulle 3 punte sferiche -->
            <ellipse cx="${(gx0 + sideSign * 2.5).toFixed(1)}" cy="${(gy0 - 11).toFixed(1)}" rx="3.4" ry="8.5" fill="#ffffff" opacity="0.65" />
            <circle cx="${(gx0 + sideSign * -11.5).toFixed(1)}" cy="${(gy0 - 16.0 + b0).toFixed(1)}" r="2.1" fill="#ffffff" opacity="0.88" />
            <circle cx="${(gx0 + sideSign * -14.0).toFixed(1)}" cy="${(gy0 - 1.5 + b1).toFixed(1)}" r="2.3" fill="#ffffff" opacity="0.9" />
            <circle cx="${(gx0 + sideSign * -11.0).toFixed(1)}" cy="${(gy0 + 11.2 + b2).toFixed(1)}" r="2.1" fill="#ffffff" opacity="0.88" />
          </g>
        </g>`;
      };

      const renderOrbHand = (hand: MorphingHandResult, side: 'left' | 'right'): string => {
        const isLeft = side === 'left';
        const baseGradId = isLeft ? `leftHandBase-${uid}` : `rightHandBase-${uid}`;
        const elecGradId = isLeft ? `leftHandElec-${uid}` : `rightHandElec-${uid}`;
        const clipId = isLeft ? `leftHandClip-${uid}` : `rightHandClip-${uid}`;
        const clipPathEl = isLeft ? leftHandClipPathRef.current : rightHandClipPathRef.current;
        const baseGradEl = isLeft ? leftHandGradRef.current : rightHandGradRef.current;
        const elecGradEl = isLeft ? leftHandElecRef.current : rightHandElecRef.current;

        if (clipPathEl) {
          clipPathEl.setAttribute('d', hand.d);
        }
        if (baseGradEl) {
          baseGradEl.setAttribute('cx', (hand.cx - 4 * hand.scale).toFixed(1));
          baseGradEl.setAttribute('cy', (hand.cy - 12 * hand.scale).toFixed(1));
          baseGradEl.setAttribute('fx', (hand.cx - 9 * hand.scale).toFixed(1));
          baseGradEl.setAttribute('fy', (hand.cy - 17 * hand.scale).toFixed(1));
          baseGradEl.setAttribute('r', (48 * hand.scale).toFixed(1));
        }
        if (elecGradEl) {
          elecGradEl.setAttribute('cx', (hand.cx - 4 * hand.scale).toFixed(1));
          elecGradEl.setAttribute('cy', (hand.cy + 20 * hand.scale).toFixed(1));
          elecGradEl.setAttribute('r', (38 * hand.scale).toFixed(1));
        }

        const glossX = (hand.cx - 8.5 * hand.scale).toFixed(2);
        const glossY = (hand.cy - 11.5 * hand.scale).toFixed(2);
        const glossRx = (9.8 * hand.scale).toFixed(2);
        const glossRy = (4.5 * hand.scale).toFixed(2);
        const rimWidth = (2.8 * hand.scale).toFixed(2);
        const depthOpacity = hand.cz < -35 ? Math.max(0.86, 1 + (hand.cz + 35) / 420) : 1;
        const notebookHtml = side === 'right' ? renderTodoNotebook(hand, gripAmt) : '';

        return `<g opacity="${depthOpacity.toFixed(3)}">
          <path d="${hand.d}" fill="url(#${baseGradId})" />
          <g clip-path="url(#${clipId})">
            <path d="${hand.d}" fill="url(#${elecGradId})" />
            <path d="${hand.valleyPath}" opacity="${hand.valleyOpacity.toFixed(3)}" fill="url(#valleyShade-${uid})" filter="url(#softBlur-${uid})" />
            <path d="${hand.ridgePath}" opacity="${(hand.valleyOpacity * 0.9).toFixed(3)}" stroke="#ffffff" stroke-width="${(2.6 * hand.scale).toFixed(2)}" stroke-linecap="round" fill="none" filter="url(#softBlur-${uid})" />
            <ellipse cx="${glossX}" cy="${glossY}" rx="${glossRx}" ry="${glossRy}" transform="rotate(-28 ${glossX} ${glossY})" fill="#ffffff" opacity="0.82" />
            <path d="${hand.d}" fill="none" stroke="url(#sphereRim-${uid})" stroke-width="${rimWidth}" />
          </g>
          ${notebookHtml}
        </g>`;
      };

      const handItems = [
        { side: 'left' as const, hand: leftHand },
        { side: 'right' as const, hand: rightHand },
      ].sort((a, b) => a.hand.cz - b.hand.cz);

      let backHtml = '';
      let frontHtml = '';
      for (const item of handItems) {
        const html = renderOrbHand(item.hand, item.side);
        if (item.hand.cz >= 0) {
          frontHtml += html;
        } else {
          backHtml += html;
        }
      }

      if (backHandsGroupRef.current) {
        backHandsGroupRef.current.innerHTML = backHtml;
      }
      if (frontHandsGroupRef.current) {
        frontHandsGroupRef.current.innerHTML = frontHtml;
      }
    };

    if (prefersReducedMotion) {
      const cfg = MOOD_CONFIGS[propsRef.current.mood];
      renderFrame(
        0.25,
        { ...cfg, depth: cfg.depth * 0.55, crestBoost: cfg.crestBoost * 0.55 },
        currentPose,
        initPoseKey === 'grip' ? 1 : 0
      );
      return;
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      elapsed += dt * propsRef.current.speed;

      const targetCfg = MOOD_CONFIGS[propsRef.current.mood];
      const k = Math.min(1, dt * 4.5);

      currentCfg.depth += (targetCfg.depth - currentCfg.depth) * k;
      currentCfg.crestBoost += (targetCfg.crestBoost - currentCfg.crestBoost) * k;
      currentCfg.lobes += (targetCfg.lobes - currentCfg.lobes) * k;
      currentCfg.sharpness += (targetCfg.sharpness - currentCfg.sharpness) * k;
      currentCfg.waveSpeed += (targetCfg.waveSpeed - currentCfg.waveSpeed) * k;
      currentCfg.tension += (targetCfg.tension - currentCfg.tension) * k;
      currentCfg.transverseAmp += (targetCfg.transverseAmp - currentCfg.transverseAmp) * k;
      currentCfg.transverseOpacity += (targetCfg.transverseOpacity - currentCfg.transverseOpacity) * k;
      currentCfg.transverseSpeed += (targetCfg.transverseSpeed - currentCfg.transverseSpeed) * k;

      const targetPoseKey: Exclude<OrbHandPose, 'auto'> =
        propsRef.current.handPose !== 'auto'
          ? propsRef.current.handPose
          : propsRef.current.mood === 'angry'
            ? 'fist'
            : propsRef.current.mood === 'question'
              ? 'point'
              : 'open';
      const targetPose = POSE_TARGETS[targetPoseKey];
      const kp = Math.min(1, dt * 7.5);

      currentPose.extThumb += (targetPose.extThumb - currentPose.extThumb) * kp;
      currentPose.extIndex += (targetPose.extIndex - currentPose.extIndex) * kp;
      currentPose.extOuter += (targetPose.extOuter - currentPose.extOuter) * kp;
      currentPose.spread += (targetPose.spread - currentPose.spread) * kp;
      currentPose.curlIn += (targetPose.curlIn - currentPose.curlIn) * kp;
      currentPose.orbitZ += (targetPose.orbitZ - currentPose.orbitZ) * kp;
      currentPose.indexLift += (targetPose.indexLift - currentPose.indexLift) * kp;

      const targetGrip = targetPoseKey === 'grip' ? 1 : 0;
      gripAmount += (targetGrip - gripAmount) * Math.min(1, dt * 8.5);

      renderFrame(elapsed, currentCfg, currentPose, gripAmount);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [uid]);

  const cfg = MOOD_CONFIGS[mood];
  const effectiveSpeed = speed * cfg.motionScale;

  const floatDuration = `${(4.4 / effectiveSpeed).toFixed(2)}s`;
  const swayDuration = `${(5.6 / effectiveSpeed).toFixed(2)}s`;
  const jellyDuration = `${(3.5 / effectiveSpeed).toFixed(2)}s`;

  const resolvedSize = typeof size === 'number' ? `${size}px` : size;
  const initialOrbPath = buildUndulatingOrbPath(0, cfg);
  const initialBand1 = buildTransverseValleyPaths(0, cfg, 0, -0.42);
  const initialBand2 = buildTransverseValleyPaths(0, cfg, 1, 0.34);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !onRotateChange) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startYaw: yaw,
      startPitch: pitch,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !onRotateChange || !dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextYaw = normalizeDeg(Math.round(dragRef.current.startYaw + dx * 0.9));
    const nextPitch = Math.max(
      -55,
      Math.min(55, Math.round(dragRef.current.startPitch + dy * 0.5))
    );
    onRotateChange({ yaw: nextYaw, pitch: nextPitch, roll });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      className={`orb-mascot-root ${className}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{
        width: resolvedSize,
        maxWidth: '100%',
        aspectRatio: '492 / 396',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'transparent',
        userSelect: 'none',
        touchAction: interactive ? 'none' : 'auto',
        cursor: interactive ? 'grab' : 'default',
      }}
      role="img"
      aria-label={ariaLabel}
    >
      <style>{`
        .orb-${uid}-float {
          transform-box: view-box;
          animation: orb-float-${uid} ${floatDuration} cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
          will-change: transform;
        }

        .orb-${uid}-sway {
          transform-box: view-box;
          transform-origin: 200px 175px;
          animation: ${
            mood === 'angry'
              ? `orb-angry-shake-${uid} 0.42s ease-in-out infinite`
              : `orb-sway-${uid} ${swayDuration} ease-in-out infinite`
          };
          will-change: transform;
        }

        .orb-${uid}-jelly {
          transform-box: view-box;
          transform-origin: 200px 182px;
          animation: orb-jelly-${uid} ${jellyDuration} ease-in-out infinite;
          will-change: transform;
        }

        @keyframes orb-float-${uid} {
          0%   { transform: translate3d(0, 0px, 0); }
          48%  { transform: translate3d(0, -13px, 0); }
          100% { transform: translate3d(0, 0px, 0); }
        }

        @keyframes orb-sway-${uid} {
          0%   { transform: rotate(-2deg) translate3d(-1.5px, 0, 0); }
          34%  { transform: rotate(2.3deg) translate3d(2px, 0, 0); }
          68%  { transform: rotate(-1.1deg) translate3d(-0.8px, 0, 0); }
          100% { transform: rotate(-2deg) translate3d(-1.5px, 0, 0); }
        }

        @keyframes orb-angry-shake-${uid} {
          0%, 100% { transform: rotate(-1.8deg) translate3d(-2.5px, 0px, 0); }
          25%      { transform: rotate(1.6deg) translate3d(2.5px, -1.5px, 0); }
          50%      { transform: rotate(-1.4deg) translate3d(-2px, 1px, 0); }
          75%      { transform: rotate(1.8deg) translate3d(2px, -1px, 0); }
        }

        @keyframes orb-jelly-${uid} {
          0%   { transform: scale(1, 1); }
          25%  { transform: scale(1.022, 0.978); }
          52%  { transform: scale(0.982, 1.02); }
          78%  { transform: scale(1.014, 0.987); }
          100% { transform: scale(1, 1); }
        }

        @media (prefers-reduced-motion: reduce) {
          .orb-${uid}-float,
          .orb-${uid}-sway,
          .orb-${uid}-jelly {
            animation: none !important;
          }
        }
      `}</style>

      <svg
        viewBox="-44 -28 492 396"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          width: '100%',
          height: '100%',
          overflow: 'visible',
          background: 'transparent',
        }}
      >
        <defs>
          <path id={`sphereShape-${uid}`} ref={spherePathRef} d={initialOrbPath} />

          <clipPath id={`sphereClip-${uid}`}>
            <use href={`#sphereShape-${uid}`} />
          </clipPath>

          <clipPath id={`visorInnerClip-${uid}`}>
            <path ref={visorClipPathRef} d="" />
          </clipPath>

          <radialGradient id={`sphereBase-${uid}`} cx="47%" cy="32%" r="68%" fx="40%" fy="24%">
            <stop offset="0%" stopColor={palette.base0} />
            <stop offset="38%" stopColor={palette.base1} />
            <stop offset="62%" stopColor={palette.base2} />
            <stop offset="81%" stopColor={palette.base3} />
            <stop offset="93%" stopColor={palette.base4} />
            <stop offset="100%" stopColor={palette.base5} />
          </radialGradient>

          <radialGradient id={`sphereElectric-${uid}`} cx="42%" cy="88%" r="54%">
            <stop offset="0%" stopColor={palette.elec0} stopOpacity="0.95" />
            <stop offset="34%" stopColor={palette.elec1} stopOpacity="0.58" />
            <stop offset="64%" stopColor={palette.elec2} stopOpacity="0.18" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={`sphereVolume-${uid}`} cx="74%" cy="56%" r="56%">
            <stop offset="0%" stopColor={palette.vol0} stopOpacity="0.24" />
            <stop offset="55%" stopColor={palette.vol1} stopOpacity="0.08" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`valleyShade-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.valley0} stopOpacity="0.34" />
            <stop offset="50%" stopColor={palette.valley1} stopOpacity="0.48" />
            <stop offset="100%" stopColor={palette.valley2} stopOpacity="0.28" />
          </linearGradient>

          <linearGradient id={`sphereRim-${uid}`} x1="16%" y1="6%" x2="82%" y2="96%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
            <stop offset="36%" stopColor={palette.rim1} stopOpacity="0.68" />
            <stop offset="72%" stopColor={palette.rim2} stopOpacity="0.96" />
            <stop offset="100%" stopColor={palette.rim3} stopOpacity="0.92" />
          </linearGradient>

          <linearGradient id={`topGloss-${uid}`} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="65%" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`bottomLeftGloss-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="55%" stopColor={palette.bottomGloss1} stopOpacity="0.62" />
            <stop offset="100%" stopColor={palette.bottomGloss2} stopOpacity="0" />
          </linearGradient>

          <clipPath id={`leftHandClip-${uid}`}>
            <path ref={leftHandClipPathRef} d="" />
          </clipPath>

          <clipPath id={`rightHandClip-${uid}`}>
            <path ref={rightHandClipPathRef} d="" />
          </clipPath>

          {/* Gradienti 3D perlati delle mani-sfera staccate (identici alla sfera padre) */}
          <radialGradient
            ref={leftHandGradRef}
            id={`leftHandBase-${uid}`}
            gradientUnits="userSpaceOnUse"
            cx="48"
            cy="159"
            fx="44"
            fy="155"
            r="35"
          >
            <stop offset="0%" stopColor={palette.base0} />
            <stop offset="40%" stopColor={palette.base1} />
            <stop offset="68%" stopColor={palette.base2} />
            <stop offset="86%" stopColor={palette.base3} />
            <stop offset="100%" stopColor={palette.base4} />
          </radialGradient>

          <radialGradient
            ref={rightHandGradRef}
            id={`rightHandBase-${uid}`}
            gradientUnits="userSpaceOnUse"
            cx="346"
            cy="177"
            fx="342"
            fy="173"
            r="35"
          >
            <stop offset="0%" stopColor={palette.base0} />
            <stop offset="40%" stopColor={palette.base1} />
            <stop offset="68%" stopColor={palette.base2} />
            <stop offset="86%" stopColor={palette.base3} />
            <stop offset="100%" stopColor={palette.base4} />
          </radialGradient>

          <radialGradient
            ref={leftHandElecRef}
            id={`leftHandElec-${uid}`}
            gradientUnits="userSpaceOnUse"
            cx="48"
            cy="183"
            r="28"
          >
            <stop offset="0%" stopColor={palette.elec0} stopOpacity="0.9" />
            <stop offset="45%" stopColor={palette.elec1} stopOpacity="0.45" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>

          <radialGradient
            ref={rightHandElecRef}
            id={`rightHandElec-${uid}`}
            gradientUnits="userSpaceOnUse"
            cx="346"
            cy="201"
            r="28"
          >
            <stop offset="0%" stopColor={palette.elec0} stopOpacity="0.9" />
            <stop offset="45%" stopColor={palette.elec1} stopOpacity="0.45" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={`gripFingerPearl-${uid}`} cx="38%" cy="28%" r="74%">
            <stop offset="0%" stopColor={palette.base0} />
            <stop offset="44%" stopColor={palette.base1} />
            <stop offset="72%" stopColor={palette.base2} />
            <stop offset="90%" stopColor={palette.base3} />
            <stop offset="100%" stopColor={palette.base4} />
          </radialGradient>

          <radialGradient id={`gripHandElec-${uid}`} cx="44%" cy="88%" r="58%">
            <stop offset="0%" stopColor={palette.elec0} stopOpacity="0.86" />
            <stop offset="45%" stopColor={palette.elec1} stopOpacity="0.4" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`visorCavity-${uid}`} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="50%" stopColor="#1e293b" />
            <stop offset="100%" stopColor={palette.visorCavityEnd} />
          </linearGradient>

          <linearGradient id={`visorBg-${uid}`} x1="25%" y1="0%" x2="75%" y2="100%">
            <stop offset="0%" stopColor="#101a2e" />
            <stop offset="46%" stopColor="#070d1a" />
            <stop offset="100%" stopColor="#02050c" />
          </linearGradient>

          <linearGradient id={`visorRim-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#64748b" stopOpacity="0.65" />
            <stop offset="52%" stopColor="#cbd5e1" stopOpacity="0.32" />
            <stop offset="100%" stopColor={palette.visorRimEnd} stopOpacity="0.94" />
          </linearGradient>

          <linearGradient id={`visorGlass-${uid}`} x1="15%" y1="0%" x2="65%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="55%" stopColor={palette.rim3} stopOpacity="0.04" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <filter id={`softBlur-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.8" />
          </filter>

          <filter id={`valleyBlur-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4.5" />
          </filter>

          <filter id={`tightRimGlow-${uid}`} x="-12%" y="-12%" width="124%" height="124%">
            <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor={palette.dropGlow} floodOpacity="0.3" />
          </filter>

          <filter id={`cyanGlow-${uid}`} x="-70%" y="-70%" width="240%" height="240%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="3.8" result="blur1" />
            <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur2" />
            <feMerge>
              <feMergeNode in="blur2" />
              <feMergeNode in="blur1" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g className={`orb-${uid}-float`}>
          <g className={`orb-${uid}-sway`}>
            <g className={`orb-${uid}-jelly`} filter={`url(#tightRimGlow-${uid})`}>
              {/* Mani-sfera staccate 3D dietro la sfera */}
              <g ref={backHandsGroupRef} />

              {/* CORPO SFERICO 3D CON VALLI TRASVERSALI */}
              <g>
                <use href={`#sphereShape-${uid}`} fill={`url(#sphereBase-${uid})`} />

                <g clipPath={`url(#sphereClip-${uid})`}>
                  <use href={`#sphereShape-${uid}`} fill={`url(#sphereElectric-${uid})`} />
                  <use href={`#sphereShape-${uid}`} fill={`url(#sphereVolume-${uid})`} />

                  {/* Valli trasversali 3D */}
                  <path
                    ref={valley1Ref}
                    d={initialBand1.valleyPath}
                    opacity={initialBand1.opacity}
                    fill={`url(#valleyShade-${uid})`}
                    filter={`url(#valleyBlur-${uid})`}
                  />
                  <path
                    ref={ridge1Ref}
                    d={initialBand1.ridgePath}
                    opacity={initialBand1.opacity * 0.95}
                    stroke="#ffffff"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter={`url(#softBlur-${uid})`}
                  />

                  <path
                    ref={valley2Ref}
                    d={initialBand2.valleyPath}
                    opacity={initialBand2.opacity * 0.85}
                    fill={`url(#valleyShade-${uid})`}
                    filter={`url(#valleyBlur-${uid})`}
                  />
                  <path
                    ref={ridge2Ref}
                    d={initialBand2.ridgePath}
                    opacity={initialBand2.opacity * 0.8}
                    stroke={palette.ridgeSecondary}
                    strokeWidth="3.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter={`url(#softBlur-${uid})`}
                  />

                  {/* Riflessi lucidi della sfera */}
                  <path
                    d="M 124 122 C 144 90, 184 74, 222 79 C 232 80, 230 89, 217 91 C 181 95, 152 110, 135 132 C 129 140, 119 132, 124 122 Z"
                    fill={`url(#topGloss-${uid})`}
                    filter={`url(#softBlur-${uid})`}
                    opacity="0.86"
                  />
                  <path
                    d="M 242 86 C 266 96, 286 116, 294 140"
                    stroke="#ffffff"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                    opacity="0.88"
                  />
                  <path
                    d="M 106 188 C 111 218, 128 244, 156 260"
                    stroke={`url(#bottomLeftGloss-${uid})`}
                    strokeWidth="7"
                    strokeLinecap="round"
                    filter={`url(#softBlur-${uid})`}
                    opacity="0.9"
                  />

                  {/* VISIERA E VOLTO PROIETTATI IN VERO 3D SFERICO */}
                  <g ref={faceGroupRef}>
                    <path
                      ref={visorOuterRef}
                      d=""
                      fill={`url(#visorCavity-${uid})`}
                      stroke={`url(#visorRim-${uid})`}
                      strokeWidth="2.4"
                    />
                    <path
                      ref={visorInnerRef}
                      d=""
                      fill={`url(#visorBg-${uid})`}
                      stroke="#0f172a"
                      strokeWidth="1.2"
                    />
                    <g clipPath={`url(#visorInnerClip-${uid})`}>
                      <path ref={visorGlassRef} d="" fill={`url(#visorGlass-${uid})`} />
                      <g ref={eyesGroupRef} filter={`url(#cyanGlow-${uid})`} />
                      <g ref={mouthGroupRef} filter={`url(#cyanGlow-${uid})`} />
                    </g>
                  </g>

                  {/* Bordo perlaceo/elettrico dinamico che segue esattamente tutte le valli */}
                  <use
                    href={`#sphereShape-${uid}`}
                    fill="none"
                    stroke={`url(#sphereRim-${uid})`}
                    strokeWidth="3.6"
                  />
                </g>
              </g>

              {/* Mani-sfera staccate 3D davanti alla sfera */}
              <g ref={frontHandsGroupRef} />

              {/* Punto interrogativo luminoso fluttuante per mood 'question' */}
              <g ref={questionGroupRef} opacity={mood === 'question' ? 1 : 0} filter={`url(#cyanGlow-${uid})`}>
                <path
                  d="M 294 64 C 294 50, 316 48, 317 61 C 318 70, 305 72, 305 81"
                  stroke={palette.eyeMain}
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 294 64 C 294 50, 316 48, 317 61 C 318 70, 305 72, 305 81"
                  stroke="#ffffff"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <circle cx="305" cy="93" r="4" fill={palette.eyeMain} />
                <circle cx="305" cy="93" r="2" fill="#ffffff" />
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
};

export default OrbMascot;
