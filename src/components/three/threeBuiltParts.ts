import * as THREE from 'three';
import { conMateria } from '../isola/materia';
import type { BuiltObjectPart } from '../worldTypes';
import { createContactShadowTexture } from './threeUtils';

export const BUILT_LOCAL_TO_M = 0.016;

/**
 * Converts BuiltObjectPart[] (box, cylinder, sphere, cone, torus) into a grounded PBR THREE.Group.
 * Bottom-center sits flush at y = 0. Supports optional explodedFactor (0..1) for Build inspection.
 */
export function buildThreePartsGroup(
  parts: BuiltObjectPart[],
  opts?: {
    scale?: number;
    explodeFactor?: number;
    activeGlow?: boolean;
    withContactShadow?: boolean;
    shadowTex?: THREE.CanvasTexture;
  }
): THREE.Group {
  const s = opts?.scale ?? BUILT_LOCAL_TO_M;
  const explode = opts?.explodeFactor ?? 0;
  const activeGlow = opts?.activeGlow ?? true;
  const group = new THREE.Group();

  if (opts?.withContactShadow !== false) {
    const tex = opts?.shadowTex ?? createContactShadowTexture();
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.006;
    group.add(shadow);
  }

  parts.forEach((p, idx) => {
    const mat = conMateria(new THREE.MeshStandardMaterial({
      color: new THREE.Color(p.color || '#475569'),
      roughness: p.roughness ?? (p.emissive ? 0.22 : 0.55),
      metalness: p.metalness ?? (p.emissive ? 0.15 : 0.28),
      emissive: p.emissive ? new THREE.Color(p.color || '#38bdf8') : new THREE.Color('#000000'),
      emissiveIntensity: p.emissive ? (activeGlow ? 1.15 : 0.35) : 0,
    }), p.emissive ? 'liscio' : (p.metalness ?? 0.28) > 0.5 ? 'metallo' : 'intonaco');

    let mesh: THREE.Mesh;
    let cx = 0;
    let cy = 0;
    let cz = 0;

    if (p.shape === 'box') {
      const w = Math.max(0.02, Math.abs(p.x1 - p.x0) * s);
      const h = Math.max(0.02, Math.abs(p.y1 - p.y0) * s);
      const d = Math.max(0.02, Math.abs(p.z1 - p.z0) * s);
      cx = ((p.x0 + p.x1) * 0.5) * s;
      cy = ((p.y0 + p.y1) * 0.5) * s;
      cz = ((p.z0 + p.z1) * 0.5) * s;
      mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    } else if (p.shape === 'sphere') {
      const r = Math.max(0.02, p.r * s);
      cx = p.x * s;
      cy = p.y * s;
      cz = p.z * s;
      mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat);
    } else if (p.shape === 'cone') {
      const r = Math.max(0.02, p.r * s);
      const h = Math.max(0.03, p.h * s);
      cx = p.x * s;
      cy = p.y * s + h * 0.5;
      cz = p.z * s;
      mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, 20), mat);
    } else if (p.shape === 'torus') {
      const r = Math.max(0.04, p.r * s);
      const tube = Math.max(0.01, p.tube * s);
      cx = p.x * s;
      cy = p.y * s;
      cz = p.z * s;
      mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 14, 36), mat);
      mesh.rotation.x = Math.PI / 2 + ((p.tiltDeg ?? 0) * Math.PI) / 180;
    } else {
      const rTop = Math.max(0.012, p.rTop * s);
      const rBot = Math.max(0.015, p.rBot * s);
      const h = Math.max(0.03, p.h * s);
      const segs = Math.max(6, Math.min(28, p.steps ?? 16));
      cx = p.x * s;
      cy = p.y * s + h * 0.5;
      cz = p.z * s;
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
    }

    // Gentle exploded offset vertically & radially when inspecting in Build Studio
    const explodeLift = explode * idx * 0.085;
    mesh.position.set(cx * (1 + explode * 0.28), cy + explodeLift, cz * (1 + explode * 0.28));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.partIndex = idx;
    mesh.userData.partLabel = p.label ?? p.shape;
    if (p.emissive) mesh.userData.isEmissive = true;

    group.add(mesh);
  });

  return group;
}
