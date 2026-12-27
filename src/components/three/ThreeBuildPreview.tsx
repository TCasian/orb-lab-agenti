import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Eye, EyeOff, RotateCw } from 'lucide-react';
import type { BuiltObjectPart } from '../worldTypes';
import { buildThreePartsGroup } from './threeBuiltParts';
import {
  attachRoomEnvironment,
  createContactShadowTexture,
  createStudioRenderer,
  detectSoftwareGl,
  disposeObject3D,
} from './threeUtils';

type CameraPreset = 'iso' | 'front' | 'top' | 'side';

interface ThreeBuildPreviewProps {
  parts: BuiltObjectPart[];
  selectedPartIndex?: number | null;
  onSelectPartIndex?: (idx: number | null) => void;
  className?: string;
}

const PRESET_VIEWS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  iso: { pos: [2.1, 1.65, 2.35], target: [0, 0.58, 0], label: 'Prospettiva' },
  front: { pos: [0, 0.78, 2.85], target: [0, 0.58, 0], label: 'Fronte' },
  side: { pos: [2.85, 0.78, 0], target: [0, 0.58, 0], label: 'Lato' },
  top: { pos: [0.01, 3.25, 0.01], target: [0, 0.35, 0], label: 'Alto' },
};

export const ThreeBuildPreview: React.FC<ThreeBuildPreviewProps> = ({
  parts,
  selectedPartIndex = null,
  onSelectPartIndex,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [explode, setExplode] = useState(0);
  const [autoSpin, setAutoSpin] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [preset, setPreset] = useState<CameraPreset>('iso');

  const stateRef = useRef({
    parts,
    explode,
    autoSpin,
    wireframe,
    selectedPartIndex,
    onSelectPartIndex,
  });
  stateRef.current = { parts, explode, autoSpin, wireframe, selectedPartIndex, onSelectPartIndex };

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    modelHolder: THREE.Group;
    shadowTex: THREE.CanvasTexture;
    camTransition: { active: boolean; pos: THREE.Vector3; target: THREE.Vector3 };
    isSoftwareGl: boolean;
  } | null>(null);

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = createStudioRenderer(isSoftwareGl);
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 480);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070d1a');
    scene.fog = new THREE.Fog('#070d1a', 6, 16);

    const envTex = attachRoomEnvironment(renderer, scene);
    const shadowTex = createContactShadowTexture();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 640) / (container.clientHeight || 480),
      0.08,
      40
    );
    camera.position.set(...PRESET_VIEWS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...PRESET_VIEWS.iso.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.9;
    controls.maxDistance = 8.5;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    // 3-point warm/cool studio lighting
    const hemi = new THREE.HemisphereLight('#93c5fd', '#1e293b', 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 1.85);
    keyLight.position.set(3.5, 5.2, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.85);
    rimLight.position.set(-3.2, 2.8, -3.4);
    scene.add(rimLight);

    // Studio floor + subtle grid
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4.8, 48),
      new THREE.MeshStandardMaterial({
        color: '#0c1528',
        roughness: 0.82,
        metalness: 0.12,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(6.4, 24, '#334155', '#172238');
    grid.position.y = 0.003;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.polygonOffset = true;
      m.polygonOffsetFactor = -1;
      m.polygonOffsetUnits = -1;
    });
    scene.add(grid);

    const modelHolder = new THREE.Group();
    scene.add(modelHolder);

    const camTransition = {
      active: false,
      pos: new THREE.Vector3(...PRESET_VIEWS.iso.pos),
      target: new THREE.Vector3(...PRESET_VIEWS.iso.target),
    };

    controls.addEventListener('start', () => {
      camTransition.active = false;
      setAutoSpin(false);
    });

    sceneRefs.current = {
      scene,
      camera,
      controls,
      modelHolder,
      shadowTex,
      camTransition,
      isSoftwareGl,
    };

    // Raycast click to pick part in studio
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(modelHolder.children, true);
      const hitWithIdx = hits.find((h) => typeof h.object.userData.partIndex === 'number');
      stateRef.current.onSelectPartIndex?.(
        hitWithIdx ? (hitWithIdx.object.userData.partIndex as number) : null
      );
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize observer
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(100, container.clientWidth);
      const h = Math.max(100, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());

      if (stateRef.current.autoSpin && !isSoftwareGl) {
        modelHolder.rotation.y += dt * 0.45;
      }

      if (camTransition.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTransition.pos.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTransition.pos.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTransition.pos.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camTransition.target.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camTransition.target.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camTransition.target.z, 6, dt);
        if (camera.position.distanceTo(camTransition.pos) < 0.02) {
          camTransition.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposeObject3D(scene);
      envTex.dispose();
      shadowTex.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Rebuild model meshes whenever parts / explode / wireframe / selection change
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    while (refs.modelHolder.children.length > 0) {
      const child = refs.modelHolder.children[0];
      refs.modelHolder.remove(child);
      disposeObject3D(child);
    }

    const built = buildThreePartsGroup(parts, {
      explodeFactor: explode,
      activeGlow: true,
      withContactShadow: true,
      shadowTex: refs.shadowTex,
    });

    built.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if ('wireframe' in mat) {
        mat.wireframe = wireframe;
      }
      if (
        selectedPartIndex !== null &&
        typeof mesh.userData.partIndex === 'number' &&
        mesh.userData.partIndex === selectedPartIndex &&
        'emissive' in mat
      ) {
        mat.emissive.set('#fbbf24');
        mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 0.85);
      }
    });

    refs.modelHolder.add(built);
  }, [parts, explode, wireframe, selectedPartIndex]);

  const applyPreset = (key: CameraPreset) => {
    setPreset(key);
    setAutoSpin(false);
    const refs = sceneRefs.current;
    if (!refs) return;
    refs.modelHolder.rotation.y = 0;
    refs.camTransition.pos.set(...PRESET_VIEWS[key].pos);
    refs.camTransition.target.set(...PRESET_VIEWS[key].target);
    refs.camTransition.active = true;
  };

  return (
    <div className={`relative w-full h-full min-h-[260px] bg-fondo overflow-hidden select-none ${className}`.trim()}>
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-left subtle spec readout */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 text-xs text-slate-300 bg-piano/90 border border-slate-800 px-3 py-1.5 rounded-lg">
        <span className="font-semibold text-slate-100">Anteprima</span>
        <span className="text-slate-500">·</span>
        <span className="tabular-nums text-slate-400">{parts.length} parti</span>
        <span className="text-slate-500">·</span>
        <span className="text-slate-400">Trascina per girare, scorri per avvicinare</span>
      </div>

      {/* Collapsible Bottom Control Dock (zero viewport occlusion) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%]">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-piano/95 border border-slate-800 text-[11px] font-medium text-slate-300 hover:text-slate-50 cursor-pointer"
        >
          {dockOpen ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          <span>{dockOpen ? 'Nascondi controlli' : 'Mostra controlli'}</span>
        </button>

        {dockOpen && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-xl bg-piano/95 border border-slate-800 text-xs shadow-xl">
            <div className="flex items-center gap-1 bg-fondo p-0.5 rounded-lg border border-slate-800">
              {(Object.keys(PRESET_VIEWS) as CameraPreset[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => applyPreset(k)}
                  className={`px-2.5 py-1 rounded-md whitespace-nowrap cursor-pointer ${
                    preset === k ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-slate-50'
                  }`}
                >
                  {PRESET_VIEWS[k].label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 px-2 text-slate-300 whitespace-nowrap">
              <span>Esploso</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={explode}
                onChange={(e) => setExplode(Number(e.target.value))}
                className="w-20 accent-sky-400"
              />
            </label>

            <button
              type="button"
              onClick={() => setWireframe((w) => !w)}
              className={`px-2.5 py-1 rounded-lg border whitespace-nowrap cursor-pointer ${
                wireframe
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  : 'border-slate-700 text-slate-300 hover:text-slate-50'
              }`}
            >
              Fil di ferro
            </button>

            <button
              type="button"
              onClick={() => setAutoSpin((s) => !s)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border whitespace-nowrap cursor-pointer ${
                autoSpin
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                  : 'border-slate-700 text-slate-300 hover:text-slate-50'
              }`}
            >
              <RotateCw className="w-3 h-3" />
              <span>{autoSpin ? 'Ruota' : 'Fermo'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
