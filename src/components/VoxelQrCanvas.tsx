'use client';

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { gsap } from 'gsap';
import { Box, QrCode, RotateCcw, RotateCw } from 'lucide-react';
import {
  generateVoxelQrMatrix,
  SpecialMode,
  VoxelModule,
  VoxelTheme,
} from '@/lib/voxelQrGenerator';
import { CENTERPIECE_MODELS, VoxelPoint } from '@/lib/voxelModels';

export type VoxelBlockShape = 'cube' | 'rounded' | 'cylinder';
export type VoxelViewMode = 'iso' | 'scan';

export interface VoxelQrCanvasHandle {
  exportSnapshot: (format?: 'png' | 'jpeg', mode?: VoxelViewMode) => Promise<void>;
  startVideoRecording: (durationSec?: number) => Promise<void>;
  resetCamera: () => void;
}

export interface VoxelQrCanvasProps {
  text: string;
  theme: VoxelTheme;
  centerpieceId: string;
  blockShape: VoxelBlockShape;
  voxelHeight: number;
  viewMode: VoxelViewMode;
  autoRotate: boolean;
  onViewModeChange?: (mode: VoxelViewMode) => void;
  onAutoRotateChange?: (rotate: boolean) => void;
  onNotify?: (message: string, tone?: 'neutral' | 'success' | 'error') => void;
}

interface DarkModuleMeta {
  worldX: number;
  worldZ: number;
  baseHeight: number;
  isFinder: boolean;
  phase: number;
}

interface ParticleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  rot: number;
  rotSpeed: number;
  phase: number;
  color: THREE.Color;
  laneAxis?: 'x' | 'z';
  laneDir?: 1 | -1;
}

interface CloudCluster {
  mesh: THREE.Group;
  angle: number;
  radius: number;
  speed: number;
  baseY: number;
  bobPhase: number;
}

function createVoxelGeometry(shape: VoxelBlockShape): THREE.BufferGeometry {
  if (shape === 'rounded') {
    return new RoundedBoxGeometry(0.94, 1, 0.94, 2, 0.14);
  }
  if (shape === 'cylinder') {
    return new THREE.CylinderGeometry(0.45, 0.45, 1, 16);
  }
  return new THREE.BoxGeometry(0.94, 1, 0.94);
}

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

function clearGroup(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    disposeObject3D(child);
  }
}

export const VoxelQrCanvas = forwardRef<VoxelQrCanvasHandle, VoxelQrCanvasProps>(
  function VoxelQrCanvas(
    {
      text,
      theme,
      centerpieceId,
      blockShape,
      voxelHeight,
      viewMode,
      autoRotate,
      onViewModeChange,
      onAutoRotateChange,
      onNotify,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [webglError, setWebglError] = useState<string | null>(null);
    const [isRecording, setIsRecording] = useState(false);

    // Refs synced with props for zero stale closures in GSAP ticker
    const themeRef = useRef<VoxelTheme>(theme);
    const viewModeRef = useRef<VoxelViewMode>(viewMode);
    const voxelHeightRef = useRef<number>(voxelHeight);
    const autoRotateRef = useRef<boolean>(autoRotate);
    const centerpieceIdRef = useRef<string>(centerpieceId);
    const matrixSizeRef = useRef<number>(25);

    // Dynamic scene object refs
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);

    const worldGroupRef = useRef<THREE.Group | null>(null);
    const platterGroupRef = useRef<THREE.Group | null>(null);
    const qrGroupRef = useRef<THREE.Group | null>(null);
    const centerpieceGroupRef = useRef<THREE.Group | null>(null);
    const envGroupRef = useRef<THREE.Group | null>(null);
    const particleGroupRef = useRef<THREE.Group | null>(null);

    // Special-mode animated element refs
    const windmillBladeGroupRef = useRef<THREE.Group | null>(null);
    const terrariumDomeRef = useRef<THREE.Mesh | null>(null);
    const tonearmPivotRef = useRef<THREE.Group | null>(null);
    const lunarEarthRef = useRef<THREE.Mesh | null>(null);
    const dungeonKnightRef = useRef<THREE.Group | null>(null);
    const torchLightsRef = useRef<THREE.PointLight[]>([]);
    const torchFlamesRef = useRef<THREE.Mesh[]>([]);
    const cloudsRef = useRef<CloudCluster[]>([]);

    // InstancedMesh refs & metadata for zero-GC updates
    const darkMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const darkMetaRef = useRef<DarkModuleMeta[]>([]);
    const particleMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const particleStatesRef = useRef<ParticleState[]>([]);

    // Animation state refs
    const scanFlattenRef = useRef<{ value: number }>({ value: viewMode === 'scan' ? 1 : 0 });
    const heightDirtyRef = useRef<boolean>(true);
    const isRecordingRef = useRef<boolean>(false);
    const reducedMotionRef = useRef<boolean>(false);

    // Single reusable scratch objects outside per-frame loop (zero GC churn)
    const animDummyRef = useRef<THREE.Object3D>(new THREE.Object3D());
    const tempColorRef = useRef<THREE.Color>(new THREE.Color());

    // Keep prop refs up-to-date
    useEffect(() => {
      themeRef.current = theme;
    }, [theme]);

    useEffect(() => {
      viewModeRef.current = viewMode;
    }, [viewMode]);

    useEffect(() => {
      voxelHeightRef.current = voxelHeight;
      heightDirtyRef.current = true;
    }, [voxelHeight]);

    useEffect(() => {
      autoRotateRef.current = autoRotate;
    }, [autoRotate]);

    useEffect(() => {
      centerpieceIdRef.current = centerpieceId;
    }, [centerpieceId]);

    // Initialize Three.js Scene + Single GSAP Ticker + ResizeObserver
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      reducedMotionRef.current = motionQuery.matches;
      const handleMotionChange = (e: MediaQueryListEvent) => {
        reducedMotionRef.current = e.matches;
      };
      motionQuery.addEventListener('change', handleMotionChange);

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: window.devicePixelRatio <= 1.5,
          alpha: false,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglError('WebGL is unavailable in this browser.');
        motionQuery.removeEventListener('change', handleMotionChange);
        return;
      }

      const initWidth = Math.max(container.clientWidth, 320);
      const initHeight = Math.max(container.clientHeight, 320);

      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(initWidth, initHeight);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.domElement.className = 'block w-full h-full outline-none';

      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(themeRef.current.backgroundColor);
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(36, initWidth / initHeight, 0.1, 220);
      const initialSize = matrixSizeRef.current;
      camera.position.set(initialSize * 0.85, initialSize * 0.92, initialSize * 0.92);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI * 0.48;
      controls.minDistance = 12;
      controls.maxDistance = 85;
      controls.target.set(0, 0, 0);
      controls.update();
      controlsRef.current = controls;

      // Studio lighting setup
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
      scene.add(ambientLight);

      const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.55);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
      keyLight.position.set(18, 30, 16);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 85;
      const d = 24;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x94a3b8, 0.5);
      rimLight.position.set(-20, 14, -18);
      scene.add(rimLight);

      // Hierarchical groups
      const worldGroup = new THREE.Group();
      scene.add(worldGroup);
      worldGroupRef.current = worldGroup;

      const platterGroup = new THREE.Group();
      worldGroup.add(platterGroup);
      platterGroupRef.current = platterGroup;

      const qrGroup = new THREE.Group();
      platterGroup.add(qrGroup);
      qrGroupRef.current = qrGroup;

      const centerpieceGroup = new THREE.Group();
      platterGroup.add(centerpieceGroup);
      centerpieceGroupRef.current = centerpieceGroup;

      const envGroup = new THREE.Group();
      worldGroup.add(envGroup);
      envGroupRef.current = envGroup;

      const particleGroup = new THREE.Group();
      worldGroup.add(particleGroup);
      particleGroupRef.current = particleGroup;

      // ResizeObserver on containerRef
      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const width = Math.max(Math.floor(entry.contentRect.width), 1);
        const height = Math.max(Math.floor(entry.contentRect.height), 1);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
      });
      resizeObserver.observe(container);

      // Unified GSAP ticker render loop (zero stale closures via refs)
      let elapsed = 0;
      const renderTick = (_time: number, deltaTimeMs: number) => {
        const delta = Math.min(deltaTimeMs / 1000, 0.05);
        elapsed += delta;

        const currentTheme = themeRef.current;
        const currentMode = viewModeRef.current;
        const currentHeight = voxelHeightRef.current;
        const specialMode = currentTheme.specialMode;
        const animDummy = animDummyRef.current;
        const size = matrixSizeRef.current;
        const reduceMotion = reducedMotionRef.current;

        // 1. Auto-rotate camera in 3D view (not in scan view, and pause manual orbit conflict during recording)
        if (!isRecordingRef.current) {
          controls.autoRotate =
            autoRotateRef.current &&
            currentMode === 'iso' &&
            specialMode !== 'vinyl' &&
            !reduceMotion;
          controls.autoRotateSpeed = 1.6;
        } else {
          controls.autoRotate = false;
        }
        controls.update();

        // 2. Vinyl turntable spin (only in 3D iso mode)
        if (platterGroupRef.current && specialMode === 'vinyl' && currentMode === 'iso' && !reduceMotion) {
          platterGroupRef.current.rotation.y += delta * 0.45;
        }

        // 3. Sky-island floating bob + drifting clouds + spinning windmill blades
        if (specialMode === 'sky-island' && !reduceMotion) {
          if (windmillBladeGroupRef.current) {
            windmillBladeGroupRef.current.rotation.z -= delta * 1.5;
          }
          const clouds = cloudsRef.current;
          for (let i = 0; i < clouds.length; i++) {
            const c = clouds[i];
            c.angle += delta * c.speed;
            c.mesh.position.x = Math.cos(c.angle) * c.radius;
            c.mesh.position.z = Math.sin(c.angle) * c.radius;
            c.mesh.position.y = c.baseY + Math.sin(elapsed * 1.1 + c.bobPhase) * 0.25;
            c.mesh.rotation.y = -c.angle;
          }
        }

        // 4. Dungeon wandering knight + flickering torches
        if (specialMode === 'dungeon' && !reduceMotion) {
          if (dungeonKnightRef.current) {
            const patrolRadius = size * 0.5 + 1.15;
            const speed = 0.42;
            const t = (elapsed * speed) % 4;
            const seg = Math.floor(t);
            const frac = t - seg;
            const bob = Math.abs(Math.sin(elapsed * 8)) * 0.09;
            let kx = 0;
            let kz = 0;
            let rotY = 0;
            if (seg === 0) {
              kx = THREE.MathUtils.lerp(-patrolRadius, patrolRadius, frac);
              kz = patrolRadius;
              rotY = Math.PI * 0.5;
            } else if (seg === 1) {
              kx = patrolRadius;
              kz = THREE.MathUtils.lerp(patrolRadius, -patrolRadius, frac);
              rotY = Math.PI;
            } else if (seg === 2) {
              kx = THREE.MathUtils.lerp(patrolRadius, -patrolRadius, frac);
              kz = -patrolRadius;
              rotY = -Math.PI * 0.5;
            } else {
              kx = -patrolRadius;
              kz = THREE.MathUtils.lerp(-patrolRadius, patrolRadius, frac);
              rotY = 0;
            }
            dungeonKnightRef.current.position.set(kx, 0.05 + bob, kz);
            dungeonKnightRef.current.rotation.y = rotY;
          }

          const lights = torchLightsRef.current;
          const flames = torchFlamesRef.current;
          for (let i = 0; i < lights.length; i++) {
            const flicker = 0.82 + Math.sin(elapsed * 14 + i * 2.1) * 0.14 + Math.cos(elapsed * 23 + i) * 0.08;
            lights[i].intensity = 2.4 * flicker;
            if (flames[i]) {
              flames[i].scale.set(1, flicker * 1.1, 1);
            }
          }
        }

        // 5. Lunar rotating distant Earth
        if (specialMode === 'lunar' && lunarEarthRef.current && !reduceMotion) {
          lunarEarthRef.current.rotation.y += delta * 0.18;
        }

        // 6. Dark module height updates (Equalizer pulsing, voxelHeight scaling, scan mode flattening)
        const darkMesh = darkMeshRef.current;
        const darkMeta = darkMetaRef.current;
        const flatten = scanFlattenRef.current.value;
        const needsDynamicEqualizer =
          specialMode === 'equalizer' && currentMode === 'iso' && flatten < 0.99 && !reduceMotion;

        if (darkMesh && (needsDynamicEqualizer || heightDirtyRef.current || (flatten > 0.001 && flatten < 0.999))) {
          const heightScale = currentHeight / 0.65;
          const flatTargetHeight = 0.26;

          for (let i = 0; i < darkMeta.length; i++) {
            const m = darkMeta[i];
            let targetIsoHeight = m.isFinder ? m.baseHeight : m.baseHeight * heightScale;

            if (specialMode === 'equalizer' && !m.isFinder && !reduceMotion) {
              const wave =
                0.55 +
                0.55 *
                  Math.sin(elapsed * 3.4 + m.phase) *
                  Math.cos(elapsed * 1.9 - m.worldZ * 0.25);
              targetIsoHeight = Math.max(0.24, targetIsoHeight * (0.45 + wave * 0.95));
            }

            const finalHeight = THREE.MathUtils.lerp(
              targetIsoHeight,
              flatTargetHeight,
              flatten
            );

            animDummy.position.set(m.worldX, finalHeight * 0.5, m.worldZ);
            animDummy.rotation.set(0, 0, 0);
            animDummy.scale.set(1, finalHeight, 1);
            animDummy.updateMatrix();
            darkMesh.setMatrixAt(i, animDummy.matrix);
          }

          darkMesh.instanceMatrix.needsUpdate = true;
          if (!needsDynamicEqualizer) {
            heightDirtyRef.current = false;
          }
        }

        // 7. Particle systems (traffic, steam, sakura, snow, stars, embers)
        const pMesh = particleMeshRef.current;
        const pStates = particleStatesRef.current;
        if (pMesh && pStates.length > 0 && !reduceMotion) {
          const bound = size * 0.56 + 1.8;
          const mugOffsetX =
            specialMode === 'cafe' && centerpieceGroupRef.current
              ? centerpieceGroupRef.current.position.x
              : 0;

          for (let i = 0; i < pStates.length; i++) {
            const p = pStates[i];
            if (currentTheme.particleType === 'traffic') {
              if (p.laneAxis === 'x') {
                p.x += p.vx * delta;
                if (p.x > bound) p.x = -bound;
                if (p.x < -bound) p.x = bound;
              } else {
                p.z += p.vz * delta;
                if (p.z > bound) p.z = -bound;
                if (p.z < -bound) p.z = bound;
              }
              animDummy.position.set(p.x, p.y, p.z);
              animDummy.rotation.set(0, 0, 0);
              animDummy.scale.set(
                p.laneAxis === 'x' ? 0.65 : 0.2,
                0.16,
                p.laneAxis === 'z' ? 0.65 : 0.2
              );
            } else if (currentTheme.particleType === 'steam') {
              p.y += p.vy * delta;
              p.phase += delta * 2.2;
              if (p.y > 6.2) {
                p.y = 1.65;
                p.x = (Math.random() - 0.5) * 0.65;
                p.z = (Math.random() - 0.5) * 0.65;
              }
              const life = (p.y - 1.65) / 4.55;
              const s = p.scale * (0.65 + Math.sin(life * Math.PI) * 0.9);
              animDummy.position.set(
                mugOffsetX + p.x + Math.sin(p.phase) * 0.18,
                p.y,
                p.z + Math.cos(p.phase * 0.8) * 0.15
              );
              animDummy.rotation.set(elapsed * 0.4, elapsed * 0.5, 0);
              animDummy.scale.set(s, s, s);
            } else if (currentTheme.particleType === 'sakura') {
              p.y -= p.vy * delta;
              p.phase += delta * 1.6;
              p.x += Math.sin(p.phase) * 0.55 * delta;
              p.z += Math.cos(p.phase * 0.9) * 0.45 * delta;
              p.rot += p.rotSpeed * delta;
              if (p.y < 0.2) {
                p.y = 9 + Math.random() * 4;
                p.x = (Math.random() - 0.5) * size * 1.1;
                p.z = (Math.random() - 0.5) * size * 1.1;
              }
              animDummy.position.set(p.x, p.y, p.z);
              animDummy.rotation.set(p.rot, p.rot * 0.7, p.rot * 0.5);
              animDummy.scale.set(p.scale * 1.3, p.scale * 0.35, p.scale);
            } else if (currentTheme.particleType === 'snow') {
              p.y -= p.vy * delta;
              p.phase += delta * 1.4;
              p.x += Math.sin(p.phase) * 0.35 * delta;
              if (p.y < 0.15) {
                p.y = 10 + Math.random() * 4;
                p.x = (Math.random() - 0.5) * size * 1.15;
                p.z = (Math.random() - 0.5) * size * 1.15;
              }
              animDummy.position.set(p.x, p.y, p.z);
              animDummy.rotation.set(0, 0, 0);
              animDummy.scale.set(p.scale, p.scale, p.scale);
            } else if (currentTheme.particleType === 'embers') {
              p.y += p.vy * delta;
              p.phase += delta * 3.1;
              p.x += Math.sin(p.phase) * 0.4 * delta;
              if (p.y > 8.5) {
                p.y = 0.4;
                p.x = (Math.random() - 0.5) * size * 0.9;
                p.z = (Math.random() - 0.5) * size * 0.9;
              }
              const emberScale = p.scale * (1 - (p.y / 8.5) * 0.65);
              animDummy.position.set(p.x, p.y, p.z);
              animDummy.rotation.set(elapsed, elapsed * 0.7, 0);
              animDummy.scale.set(emberScale, emberScale, emberScale);
            } else if (currentTheme.particleType === 'stars') {
              p.phase += delta * 1.8;
              const twinkle = p.scale * (0.65 + 0.45 * Math.sin(p.phase));
              animDummy.position.set(p.x, p.y, p.z);
              animDummy.rotation.set(0, 0, 0);
              animDummy.scale.set(twinkle, twinkle, twinkle);
            }

            animDummy.updateMatrix();
            pMesh.setMatrixAt(i, animDummy.matrix);
          }
          pMesh.instanceMatrix.needsUpdate = true;
        }

        renderer.render(scene, camera);
      };

      gsap.ticker.add(renderTick);

      return () => {
        gsap.ticker.remove(renderTick);
        motionQuery.removeEventListener('change', handleMotionChange);
        resizeObserver.disconnect();
        controls.dispose();
        disposeObject3D(scene);
        renderer.dispose();
        rendererRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
        controlsRef.current = null;
      };
    }, []);

    // Rebuild QR matrix, centerpiece, environment props, and particle pool
    useEffect(() => {
      const scene = sceneRef.current;
      const qrGroup = qrGroupRef.current;
      const centerpieceGroup = centerpieceGroupRef.current;
      const envGroup = envGroupRef.current;
      const particleGroup = particleGroupRef.current;
      const platterGroup = platterGroupRef.current;

      if (!scene || !qrGroup || !centerpieceGroup || !envGroup || !particleGroup || !platterGroup) {
        return;
      }

      // Reset platter rotation smoothly when switching away from vinyl
      if (theme.specialMode !== 'vinyl') {
        gsap.killTweensOf(platterGroup.rotation);
        platterGroup.rotation.set(0, 0, 0);
      }

      // Smoothly transition scene background color
      const bgTarget = new THREE.Color(theme.backgroundColor);
      if (scene.background instanceof THREE.Color) {
        gsap.to(scene.background, {
          r: bgTarget.r,
          g: bgTarget.g,
          b: bgTarget.b,
          duration: 0.45,
          ease: 'power2.out',
        });
      } else {
        scene.background = bgTarget;
      }

      // 1. Generate QR matrix
      const matrixData = generateVoxelQrMatrix(text, theme, {
        clearCenterForModel: centerpieceId !== 'none',
        moduleHeight: voxelHeightRef.current,
      });
      const size = matrixData.size;
      matrixSizeRef.current = size;

      // Clear previous meshes
      clearGroup(qrGroup);
      clearGroup(centerpieceGroup);
      clearGroup(envGroup);
      clearGroup(particleGroup);

      windmillBladeGroupRef.current = null;
      terrariumDomeRef.current = null;
      tonearmPivotRef.current = null;
      lunarEarthRef.current = null;
      dungeonKnightRef.current = null;
      torchLightsRef.current = [];
      torchFlamesRef.current = [];
      cloudsRef.current = [];
      darkMeshRef.current = null;
      darkMetaRef.current = [];
      particleMeshRef.current = null;
      particleStatesRef.current = [];

      // 2. Build Pedestal & Quiet Zone Plate
      const quietSize = size + 3.6;
      const pedestalSize = size + 5.2;

      if (theme.specialMode === 'vinyl') {
        // Walnut turntable deck + circular vinyl platter
        const deckGeo = new THREE.BoxGeometry(pedestalSize + 2.4, 1.35, pedestalSize + 1.2);
        const deckMat = new THREE.MeshStandardMaterial({
          color: theme.pedestalColor,
          roughness: 0.55,
          metalness: 0.15,
        });
        const deckMesh = new THREE.Mesh(deckGeo, deckMat);
        deckMesh.position.set(0.7, -1.05, 0);
        deckMesh.receiveShadow = true;
        envGroup.add(deckMesh);

        const platterRadius = (size + 4.2) * 0.56;
        const platterRimGeo = new THREE.CylinderGeometry(platterRadius, platterRadius + 0.2, 0.42, 48);
        const platterRimMat = new THREE.MeshStandardMaterial({
          color: '#27272a',
          roughness: 0.35,
          metalness: 0.7,
        });
        const platterRim = new THREE.Mesh(platterRimGeo, platterRimMat);
        platterRim.position.set(0, -0.26, 0);
        platterRim.receiveShadow = true;
        qrGroup.add(platterRim);

        // Quiet-zone square mat on platter for crisp QR scanning
        const quietGeo = new THREE.BoxGeometry(quietSize, 0.12, quietSize);
        const quietMat = new THREE.MeshStandardMaterial({
          color: theme.lightVoxelColor,
          roughness: 0.8,
        });
        const quietMesh = new THREE.Mesh(quietGeo, quietMat);
        quietMesh.position.set(0, -0.04, 0);
        quietMesh.receiveShadow = true;
        qrGroup.add(quietMesh);
      } else {
        // Quiet-zone surface right beneath QR modules for scan reliability
        const quietGeo = new THREE.BoxGeometry(quietSize, 0.22, quietSize);
        const quietMat = new THREE.MeshStandardMaterial({
          color: theme.lightVoxelColor,
          roughness: 0.78,
          metalness: 0.04,
        });
        const quietMesh = new THREE.Mesh(quietGeo, quietMat);
        quietMesh.position.set(0, -0.11, 0);
        quietMesh.receiveShadow = true;
        qrGroup.add(quietMesh);

        // Main architectural pedestal base
        const baseGeo = new THREE.BoxGeometry(pedestalSize, 1.1, pedestalSize);
        const baseMat = new THREE.MeshStandardMaterial({
          color: theme.pedestalColor,
          roughness: 0.65,
          metalness: 0.12,
        });
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.position.set(0, -0.76, 0);
        baseMesh.receiveShadow = true;
        baseMesh.castShadow = true;
        qrGroup.add(baseMesh);

        // Pedestal edge accent trim
        const trimGeo = new THREE.BoxGeometry(pedestalSize + 0.24, 0.18, pedestalSize + 0.24);
        const trimMat = new THREE.MeshStandardMaterial({
          color: theme.pedestalEdgeColor,
          roughness: 0.45,
          metalness: 0.35,
        });
        const trimMesh = new THREE.Mesh(trimGeo, trimMat);
        trimMesh.position.set(0, -0.28, 0);
        qrGroup.add(trimMesh);
      }

      // 3. Build InstancedMesh for Light & Dark QR Modules
      const darkModules: VoxelModule[] = [];
      const lightModules: VoxelModule[] = [];

      for (const m of matrixData.modules) {
        if (m.isDark) {
          darkModules.push(m);
        } else {
          lightModules.push(m);
        }
      }

      const unitGeo = createVoxelGeometry(blockShape);
      const dummy = animDummyRef.current;
      const colorTmp = tempColorRef.current;

      // Light tile instances
      if (lightModules.length > 0) {
        const lightMat = new THREE.MeshStandardMaterial({
          color: theme.lightVoxelColor,
          roughness: 0.72,
          metalness: 0.05,
        });
        const lightMesh = new THREE.InstancedMesh(unitGeo, lightMat, lightModules.length);
        lightMesh.receiveShadow = true;
        for (let i = 0; i < lightModules.length; i++) {
          const m = lightModules[i];
          dummy.position.set(m.worldX, m.height * 0.5, m.worldZ);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, m.height, 1);
          dummy.updateMatrix();
          lightMesh.setMatrixAt(i, dummy.matrix);
        }
        lightMesh.instanceMatrix.needsUpdate = true;
        qrGroup.add(lightMesh);
      }

      // Dark voxel instances (with per-instance color for finder center highlights)
      if (darkModules.length > 0) {
        const darkMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: theme.specialMode === 'origami' ? 0.85 : 0.45,
          metalness: theme.specialMode === 'metropolis' || theme.specialMode === 'lunar' ? 0.28 : 0.08,
        });
        const darkMesh = new THREE.InstancedMesh(unitGeo, darkMat, darkModules.length);
        darkMesh.castShadow = true;
        darkMesh.receiveShadow = true;

        const meta: DarkModuleMeta[] = [];
        for (let i = 0; i < darkModules.length; i++) {
          const m = darkModules[i];
          colorTmp.set(m.color);
          darkMesh.setColorAt(i, colorTmp);

          meta.push({
            worldX: m.worldX,
            worldZ: m.worldZ,
            baseHeight: m.height,
            isFinder: m.isFinder,
            phase: m.col * 0.55 + m.row * 0.25,
          });

          dummy.position.set(m.worldX, m.height * 0.5, m.worldZ);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, m.height, 1);
          dummy.updateMatrix();
          darkMesh.setMatrixAt(i, dummy.matrix);
        }
        darkMesh.instanceMatrix.needsUpdate = true;
        if (darkMesh.instanceColor) {
          darkMesh.instanceColor.needsUpdate = true;
        }
        qrGroup.add(darkMesh);
        darkMeshRef.current = darkMesh;
        darkMetaRef.current = meta;
        heightDirtyRef.current = true;
      }

      // 4. Build Voxel Centerpiece Model
      const builderFn = CENTERPIECE_MODELS[centerpieceId];
      const modelPoints: VoxelPoint[] = builderFn ? builderFn() : [];

      if (modelPoints.length > 0) {
        let staticPoints = modelPoints;
        let bladePoints: VoxelPoint[] = [];

        // Extract rotor blades for sky-windmill so they spin cleanly around the hub
        if (centerpieceId === 'sky-windmill') {
          staticPoints = modelPoints.filter((p) => p.z < 0.7);
          bladePoints = modelPoints.filter((p) => p.z >= 0.7);
        }

        const cpGeo = createVoxelGeometry(blockShape);
        const cpMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.42,
          metalness: 0.12,
        });

        if (staticPoints.length > 0) {
          const cpMesh = new THREE.InstancedMesh(cpGeo, cpMat, staticPoints.length);
          cpMesh.castShadow = true;
          cpMesh.receiveShadow = true;
          for (let i = 0; i < staticPoints.length; i++) {
            const pt = staticPoints[i];
            const s = pt.scale ?? 0.26;
            dummy.position.set(pt.x, pt.y, pt.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(s, s, s);
            dummy.updateMatrix();
            cpMesh.setMatrixAt(i, dummy.matrix);
            colorTmp.set(pt.color);
            cpMesh.setColorAt(i, colorTmp);
          }
          cpMesh.instanceMatrix.needsUpdate = true;
          if (cpMesh.instanceColor) cpMesh.instanceColor.needsUpdate = true;
          centerpieceGroup.add(cpMesh);
        }

        if (bladePoints.length > 0) {
          const bladeGroup = new THREE.Group();
          const hubY = 1.625;
          const hubZ = 0.75;
          bladeGroup.position.set(0, hubY, hubZ);

          const bladeMesh = new THREE.InstancedMesh(cpGeo, cpMat.clone(), bladePoints.length);
          bladeMesh.castShadow = true;
          for (let i = 0; i < bladePoints.length; i++) {
            const pt = bladePoints[i];
            const s = pt.scale ?? 0.25;
            dummy.position.set(pt.x, pt.y - hubY, 0);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(s, s, s);
            dummy.updateMatrix();
            bladeMesh.setMatrixAt(i, dummy.matrix);
            colorTmp.set(pt.color);
            bladeMesh.setColorAt(i, colorTmp);
          }
          bladeMesh.instanceMatrix.needsUpdate = true;
          if (bladeMesh.instanceColor) bladeMesh.instanceColor.needsUpdate = true;
          bladeGroup.add(bladeMesh);
          centerpieceGroup.add(bladeGroup);
          windmillBladeGroupRef.current = bladeGroup;
        }
      }

      // 5. Build Special Environment Elements for All 10 Worlds
      buildWorldEnvironment(
        theme.specialMode,
        size,
        theme,
        envGroup,
        {
          terrariumDomeRef,
          tonearmPivotRef,
          lunarEarthRef,
          dungeonKnightRef,
          torchLightsRef,
          torchFlamesRef,
          cloudsRef,
        }
      );

      // 6. Build Particle Pool
      buildParticles(
        theme,
        size,
        particleGroup,
        particleMeshRef,
        particleStatesRef
      );

      // Apply current scan mode transforms immediately on rebuild
      applyScanModeVisuals(viewModeRef.current, theme.specialMode, size, {
        scanFlattenRef,
        heightDirtyRef,
        centerpieceGroupRef,
        terrariumDomeRef,
        tonearmPivotRef,
        platterGroupRef,
        immediate: true,
      });
    }, [text, theme, centerpieceId, blockShape]);

    // Smooth GSAP transitions when switching between 'iso' and 'scan' viewMode
    useEffect(() => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const size = matrixSizeRef.current;
      const specialMode = themeRef.current.specialMode;

      applyScanModeVisuals(viewMode, specialMode, size, {
        scanFlattenRef,
        heightDirtyRef,
        centerpieceGroupRef,
        terrariumDomeRef,
        tonearmPivotRef,
        platterGroupRef,
        immediate: false,
      });

      if (!camera || !controls) return;

      if (viewMode === 'scan') {
        controls.enableRotate = false;
        gsap.to(camera.position, {
          x: 0,
          y: size * 1.48,
          z: 0.01,
          duration: 0.75,
          ease: 'power3.inOut',
          onUpdate: () => controls.update(),
        });
        gsap.to(controls.target, {
          x: 0,
          y: 0,
          z: 0,
          duration: 0.65,
          ease: 'power3.inOut',
        });
      } else {
        controls.enableRotate = true;
        gsap.to(camera.position, {
          x: size * 0.85,
          y: size * 0.92,
          z: size * 0.92,
          duration: 0.8,
          ease: 'power3.out',
          onUpdate: () => controls.update(),
        });
        gsap.to(controls.target, {
          x: 0,
          y: 0,
          z: 0,
          duration: 0.65,
          ease: 'power3.out',
        });
      }
    }, [viewMode]);

    // Expose Imperative Handle: exportSnapshot, startVideoRecording, resetCamera
    useImperativeHandle(ref, () => ({
      resetCamera: () => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        const size = matrixSizeRef.current;
        if (!camera || !controls) return;

        const isScan = viewModeRef.current === 'scan';
        gsap.to(camera.position, {
          x: isScan ? 0 : size * 0.85,
          y: isScan ? size * 1.48 : size * 0.92,
          z: isScan ? 0.01 : size * 0.92,
          duration: 0.65,
          ease: 'power3.out',
          onUpdate: () => controls.update(),
        });
        gsap.to(controls.target, {
          x: 0,
          y: 0,
          z: 0,
          duration: 0.55,
          ease: 'power3.out',
        });
      },

      exportSnapshot: async (format = 'png', mode) => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!renderer || !scene || !camera || !controls) {
          onNotify?.('3D renderer is not ready yet.', 'error');
          return;
        }

        const size = matrixSizeRef.current;
        const targetMode = mode ?? viewModeRef.current;
        const prevCamPos = camera.position.clone();
        const prevTarget = controls.target.clone();
        const prevFlatten = scanFlattenRef.current.value;
        const prevMode = viewModeRef.current;

        const cpGroup = centerpieceGroupRef.current;
        const prevCpPos = cpGroup ? cpGroup.position.clone() : null;
        const prevCpScale = cpGroup ? cpGroup.scale.clone() : null;
        const dome = terrariumDomeRef.current;
        const prevDomeY = dome ? dome.position.y : 0;
        const platter = platterGroupRef.current;
        const prevPlatterRotY = platter ? platter.rotation.y : 0;
        const tonearm = tonearmPivotRef.current;
        const prevTonearmRot = tonearm ? tonearm.rotation.clone() : null;

        try {
          if (targetMode === 'scan' && prevMode !== 'scan') {
            camera.position.set(0, size * 1.48, 0.01);
            controls.target.set(0, 0, 0);
            camera.lookAt(0, 0, 0);
            controls.update();

            scanFlattenRef.current.value = 1;
            applyDarkModulesImmediate(
              darkMeshRef.current,
              darkMetaRef.current,
              animDummyRef.current,
              0.26
            );

            if (platter) platter.rotation.y = 0;
            if (dome) dome.position.y = 14;
            if (tonearm) tonearm.rotation.set(0, -0.48, 0.36);
            if (cpGroup && themeRef.current.specialMode === 'cafe') {
              cpGroup.position.x = size * 0.64;
            }
            if (cpGroup && themeRef.current.specialMode === 'origami') {
              cpGroup.scale.set(1.22, 0.06, 1.22);
              cpGroup.position.y = 0.02;
            }
          }

          renderer.render(scene, camera);
          const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
          const dataUrl = renderer.domElement.toDataURL(mime, 0.96);

          const link = document.createElement('a');
          link.download =
            targetMode === 'scan'
              ? `genqr-flat-${themeRef.current.id}.${format}`
              : `genqr-3d-${themeRef.current.id}.${format}`;
          link.href = dataUrl;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);

          onNotify?.(
            targetMode === 'scan'
              ? 'Downloaded flat scannable PNG.'
              : 'Downloaded 3D view PNG.',
            'success'
          );
        } finally {
          // Restore previous scene state cleanly
          if (targetMode === 'scan' && prevMode !== 'scan') {
            camera.position.copy(prevCamPos);
            controls.target.copy(prevTarget);
            controls.update();
            scanFlattenRef.current.value = prevFlatten;
            heightDirtyRef.current = true;
            if (platter) platter.rotation.y = prevPlatterRotY;
            if (dome) dome.position.y = prevDomeY;
            if (tonearm && prevTonearmRot) tonearm.rotation.copy(prevTonearmRot);
            if (cpGroup && prevCpPos && prevCpScale) {
              cpGroup.position.copy(prevCpPos);
              cpGroup.scale.copy(prevCpScale);
            }
            renderer.render(scene, camera);
          }
        }
      },

      startVideoRecording: async (durationSec = 6) => {
        if (isRecordingRef.current) return;
        const renderer = rendererRef.current;
        const worldGroup = worldGroupRef.current;
        if (!renderer || !worldGroup) {
          onNotify?.('3D renderer is not ready yet.', 'error');
          return;
        }

        const canvas = renderer.domElement;
        if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
          onNotify?.('Video recording is not supported in this browser.', 'error');
          return;
        }

        const mimeCandidates = [
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm',
        ];
        const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
        if (!mimeType) {
          onNotify?.('WebM video recording is not supported in this browser.', 'error');
          return;
        }

        isRecordingRef.current = true;
        setIsRecording(true);
        onNotify?.(`Recording 360° turntable (${durationSec}s)...`, 'neutral');

        const stream = canvas.captureStream(30);
        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 4_000_000,
        });
        const chunks: BlobPart[] = [];

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            chunks.push(e.data);
          }
        };

        const startRotY = worldGroup.rotation.y;

        await new Promise<void>((resolve) => {
          recorder.onstop = () => {
            const blob = new Blob(chunks, { type: mimeType });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `genqr-3d-${themeRef.current.id}.webm`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            worldGroup.rotation.y = startRotY;
            isRecordingRef.current = false;
            setIsRecording(false);
            onNotify?.('360° turntable video saved.', 'success');
            resolve();
          };

          recorder.start(100);
          gsap.to(worldGroup.rotation, {
            y: startRotY + Math.PI * 2,
            duration: durationSec,
            ease: 'none',
            onComplete: () => {
              if (recorder.state === 'recording') {
                recorder.stop();
              }
            },
          });
        });
      },
    }));

    return (
      <div className="relative w-full h-full min-h-[420px] sm:min-h-[500px] overflow-hidden bg-[#09090b]">
        <div ref={containerRef} className="w-full h-full" />

        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center bg-[#09090b] text-[#fafafa]">
            <p className="text-sm text-[#a1a1aa]">{webglError}</p>
          </div>
        )}

        {/* Top-left: Scan view / 3D view toggle */}
        <div className="absolute top-3.5 left-3.5 z-10 flex items-center gap-1 rounded-xl p-1 bg-[#111114]/80 backdrop-blur-md border border-white/12">
          <button
            type="button"
            onClick={() => onViewModeChange?.('iso')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-[transform,background-color,color] duration-150 active:scale-[0.98] cursor-pointer ${
              viewMode === 'iso'
                ? 'bg-white text-[#09090b]'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Box className="size-3.5" />
            <span>3D view</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange?.('scan')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-[transform,background-color,color] duration-150 active:scale-[0.98] cursor-pointer ${
              viewMode === 'scan'
                ? 'bg-white text-[#09090b]'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            <QrCode className="size-3.5" />
            <span>Scan view</span>
          </button>
        </div>

        {/* Top-right: Auto-rotate & Reset view */}
        <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAutoRotateChange?.(!autoRotate)}
            aria-pressed={autoRotate}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium backdrop-blur-md border transition-[transform,background-color,color] duration-150 active:scale-[0.98] cursor-pointer ${
              autoRotate
                ? 'bg-white text-[#09090b] border-white/20'
                : 'bg-[#111114]/80 text-[#a1a1aa] hover:text-white border-white/12'
            }`}
          >
            <RotateCw className={`size-3.5 ${autoRotate && viewMode === 'iso' ? 'animate-spin' : ''}`} style={{ animationDuration: '6s' }} />
            <span className="hidden sm:inline">Auto-rotate</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const camera = cameraRef.current;
              const controls = controlsRef.current;
              const size = matrixSizeRef.current;
              if (!camera || !controls) return;
              const isScan = viewModeRef.current === 'scan';
              gsap.to(camera.position, {
                x: isScan ? 0 : size * 0.85,
                y: isScan ? size * 1.48 : size * 0.92,
                z: isScan ? 0.01 : size * 0.92,
                duration: 0.65,
                ease: 'power3.out',
                onUpdate: () => controls.update(),
              });
              gsap.to(controls.target, {
                x: 0,
                y: 0,
                z: 0,
                duration: 0.55,
                ease: 'power3.out',
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium bg-[#111114]/80 text-[#a1a1aa] hover:text-white backdrop-blur-md border border-white/12 transition-[transform,background-color,color] duration-150 active:scale-[0.98] cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            <span className="hidden sm:inline">Reset view</span>
          </button>
        </div>

        {/* Bottom-left: Subtle monochrome interaction / recording indicator */}
        <div className="pointer-events-none absolute bottom-3.5 left-3.5 z-10 flex items-center gap-2">
          <div className="rounded-lg px-2.5 py-1 text-[11px] font-medium bg-[#111114]/75 text-[#d4d4d8] backdrop-blur-md border border-white/10">
            {isRecording
              ? 'Recording 360° video...'
              : viewMode === 'scan'
                ? 'Top-down scan alignment'
                : 'Drag to orbit · Scroll to zoom'}
          </div>
        </div>
      </div>
    );
  }
);

function applyDarkModulesImmediate(
  darkMesh: THREE.InstancedMesh | null,
  darkMeta: DarkModuleMeta[],
  dummy: THREE.Object3D,
  targetHeight: number
) {
  if (!darkMesh || darkMeta.length === 0) return;
  for (let i = 0; i < darkMeta.length; i++) {
    const m = darkMeta[i];
    dummy.position.set(m.worldX, targetHeight * 0.5, m.worldZ);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, targetHeight, 1);
    dummy.updateMatrix();
    darkMesh.setMatrixAt(i, dummy.matrix);
  }
  darkMesh.instanceMatrix.needsUpdate = true;
}

function applyScanModeVisuals(
  mode: VoxelViewMode,
  specialMode: SpecialMode,
  size: number,
  refs: {
    scanFlattenRef: React.MutableRefObject<{ value: number }>;
    heightDirtyRef: React.MutableRefObject<boolean>;
    centerpieceGroupRef: React.MutableRefObject<THREE.Group | null>;
    terrariumDomeRef: React.MutableRefObject<THREE.Mesh | null>;
    tonearmPivotRef: React.MutableRefObject<THREE.Group | null>;
    platterGroupRef: React.MutableRefObject<THREE.Group | null>;
    immediate: boolean;
  }
) {
  const isScan = mode === 'scan';
  const dur = refs.immediate ? 0 : 0.6;

  // Flatten dark modules in scan mode (including equalizer bars)
  gsap.killTweensOf(refs.scanFlattenRef.current);
  if (refs.immediate) {
    refs.scanFlattenRef.current.value = isScan ? 1 : 0;
    refs.heightDirtyRef.current = true;
  } else {
    gsap.to(refs.scanFlattenRef.current, {
      value: isScan ? 1 : 0,
      duration: dur,
      ease: 'power2.inOut',
      onUpdate: () => {
        refs.heightDirtyRef.current = true;
      },
    });
  }

  // Cafe: coffee mug slides aside in scan mode
  const cpGroup = refs.centerpieceGroupRef.current;
  if (cpGroup) {
    gsap.killTweensOf(cpGroup.position);
    gsap.killTweensOf(cpGroup.scale);

    if (specialMode === 'cafe') {
      const targetX = isScan ? size * 0.64 : 0;
      if (refs.immediate) {
        cpGroup.position.x = targetX;
      } else {
        gsap.to(cpGroup.position, { x: targetX, duration: dur, ease: 'power3.out' });
      }
    } else if (specialMode === 'origami') {
      // Origami: crane flattens into a folded paper sheet in scan mode
      if (refs.immediate) {
        cpGroup.scale.set(isScan ? 1.22 : 1, isScan ? 0.06 : 1, isScan ? 1.22 : 1);
        cpGroup.position.y = isScan ? 0.02 : 0;
      } else {
        gsap.to(cpGroup.scale, {
          x: isScan ? 1.22 : 1,
          y: isScan ? 0.06 : 1,
          z: isScan ? 1.22 : 1,
          duration: dur,
          ease: 'power3.inOut',
        });
        gsap.to(cpGroup.position, {
          y: isScan ? 0.02 : 0,
          duration: dur,
          ease: 'power3.inOut',
        });
      }
    } else {
      cpGroup.position.set(0, 0, 0);
      cpGroup.scale.set(1, 1, 1);
    }
  }

  // Terrarium: translucent faceted dome lifts up in scan mode
  const dome = refs.terrariumDomeRef.current;
  if (dome) {
    gsap.killTweensOf(dome.position);
    const mat = dome.material as THREE.MeshPhysicalMaterial;
    gsap.killTweensOf(mat);
    if (refs.immediate) {
      dome.position.y = isScan ? 14 : 0;
      mat.opacity = isScan ? 0 : 0.2;
    } else {
      gsap.to(dome.position, {
        y: isScan ? 14 : 0,
        duration: 0.7,
        ease: 'power3.inOut',
      });
      gsap.to(mat, {
        opacity: isScan ? 0 : 0.2,
        duration: 0.5,
        ease: 'power2.out',
      });
    }
  }

  // Vinyl: align platter rotation back to 0 and lift tonearm in scan mode
  const platter = refs.platterGroupRef.current;
  if (platter && specialMode === 'vinyl' && isScan) {
    gsap.killTweensOf(platter.rotation);
    const currentY = platter.rotation.y % (Math.PI * 2);
    platter.rotation.y = currentY > Math.PI ? currentY - Math.PI * 2 : currentY;
    if (refs.immediate) {
      platter.rotation.y = 0;
    } else {
      gsap.to(platter.rotation, {
        y: 0,
        duration: 0.65,
        ease: 'power3.out',
      });
    }
  }

  const tonearm = refs.tonearmPivotRef.current;
  if (tonearm) {
    gsap.killTweensOf(tonearm.rotation);
    if (refs.immediate) {
      tonearm.rotation.set(0, isScan ? -0.48 : 0.14, isScan ? 0.36 : 0);
    } else {
      gsap.to(tonearm.rotation, {
        y: isScan ? -0.48 : 0.14,
        z: isScan ? 0.36 : 0,
        duration: 0.55,
        ease: 'power2.inOut',
      });
    }
  }
}

function buildWorldEnvironment(
  specialMode: SpecialMode,
  size: number,
  theme: VoxelTheme,
  envGroup: THREE.Group,
  refs: {
    terrariumDomeRef: React.MutableRefObject<THREE.Mesh | null>;
    tonearmPivotRef: React.MutableRefObject<THREE.Group | null>;
    lunarEarthRef: React.MutableRefObject<THREE.Mesh | null>;
    dungeonKnightRef: React.MutableRefObject<THREE.Group | null>;
    torchLightsRef: React.MutableRefObject<THREE.PointLight[]>;
    torchFlamesRef: React.MutableRefObject<THREE.Mesh[]>;
    cloudsRef: React.MutableRefObject<CloudCluster[]>;
  }
) {
  const halfExtent = size * 0.5 + 2.6;

  if (specialMode === 'metropolis') {
    // Glowing avenue perimeter rails
    const railMat = new THREE.MeshStandardMaterial({
      color: theme.accentGlowColor,
      emissive: theme.accentGlowColor,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const rLen = size + 5.2;
    const positions: [number, number, number, number, number][] = [
      [0, -0.18, rLen * 0.5, rLen, 0.12],
      [0, -0.18, -rLen * 0.5, rLen, 0.12],
      [rLen * 0.5, -0.18, 0, 0.12, rLen],
      [-rLen * 0.5, -0.18, 0, 0.12, rLen],
    ];
    for (const [x, y, z, w, d] of positions) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), railMat);
      m.position.set(x, y, z);
      envGroup.add(m);
    }
  }

  if (specialMode === 'sky-island') {
    // Floating inverted rock cone underneath the island
    const coneHeight = size * 0.48;
    const coneRadius = (size + 4.8) * 0.68;
    const coneGeo = new THREE.ConeGeometry(coneRadius, coneHeight, 7);
    const coneMat = new THREE.MeshStandardMaterial({
      color: '#57534e',
      roughness: 0.9,
      flatShading: true,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.rotation.x = Math.PI;
    cone.rotation.y = Math.PI * 0.25;
    cone.position.set(0, -1.3 - coneHeight * 0.5, 0);
    cone.castShadow = true;
    envGroup.add(cone);

    // Drifting low-poly voxel clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.9,
    });
    const cloudCount = 5;
    for (let i = 0; i < cloudCount; i++) {
      const cluster = new THREE.Group();
      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(1.6 + (p % 2) * 0.9, 0.85, 1.4),
          cloudMat
        );
        box.position.set((p - 1) * 1.1, (p % 2) * 0.35, (p % 2) * 0.3);
        cluster.add(box);
      }
      const angle = (i / cloudCount) * Math.PI * 2;
      const radius = halfExtent + 3.2 + (i % 2) * 2.4;
      const baseY = -2.2 - (i % 3) * 1.4;
      cluster.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
      envGroup.add(cluster);
      refs.cloudsRef.current.push({
        mesh: cluster,
        angle,
        radius,
        speed: 0.14 + (i % 3) * 0.04,
        baseY,
        bobPhase: i * 1.3,
      });
    }
  }

  if (specialMode === 'dungeon') {
    // 4 Corner flickering torches
    const cornerOffset = size * 0.5 + 2.2;
    const corners: [number, number][] = [
      [-cornerOffset, -cornerOffset],
      [cornerOffset, -cornerOffset],
      [-cornerOffset, cornerOffset],
      [cornerOffset, cornerOffset],
    ];
    const postMat = new THREE.MeshStandardMaterial({ color: '#3f2e4d', roughness: 0.8 });
    const flameMat = new THREE.MeshBasicMaterial({ color: '#fb923c' });

    for (const [cx, cz] of corners) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.8, 0.45), postMat);
      post.position.set(cx, 0.65, cz);
      envGroup.add(post);

      const flame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.5, 0.38), flameMat);
      flame.position.set(cx, 1.75, cz);
      envGroup.add(flame);
      refs.torchFlamesRef.current.push(flame);

      const light = new THREE.PointLight('#f97316', 2.4, 16, 1.6);
      light.position.set(cx, 2.2, cz);
      envGroup.add(light);
      refs.torchLightsRef.current.push(light);
    }

    // Wandering perimeter patrol knight
    const knight = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.45, roughness: 0.35 });
    const plumeMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.6 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.5, roughness: 0.3 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.4), steelMat);
    body.position.y = 0.45;
    knight.add(body);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), steelMat);
    head.position.y = 1.02;
    knight.add(head);

    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.42), plumeMat);
    plume.position.set(0, 1.35, -0.05);
    knight.add(plume);

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.42), goldMat);
    shield.position.set(-0.35, 0.5, 0.08);
    knight.add(shield);

    knight.castShadow = true;
    envGroup.add(knight);
    refs.dungeonKnightRef.current = knight;
  }

  if (specialMode === 'zen') {
    // Minimalist corner river stones
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#57534e',
      roughness: 0.85,
      flatShading: true,
    });
    const stoneCoords: [number, number, number][] = [
      [halfExtent - 0.5, halfExtent - 0.5, 0.55],
      [-halfExtent + 0.5, halfExtent - 0.4, 0.42],
      [halfExtent - 0.6, -halfExtent + 0.6, 0.48],
    ];
    for (const [sx, sz, rad] of stoneCoords) {
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), stoneMat);
      stone.scale.set(1.2, 0.65, 1);
      stone.position.set(sx, 0.14, sz);
      envGroup.add(stone);
    }
  }

  if (specialMode === 'terrarium') {
    // Translucent faceted glass dome that lifts up in scan mode
    const domeRadius = (size + 4.4) * 0.68;
    const domeGeo = new THREE.CylinderGeometry(domeRadius * 0.52, domeRadius, size * 0.46, 6, 1, false);
    const domeMat = new THREE.MeshPhysicalMaterial({
      color: '#a7f3d0',
      transparent: true,
      opacity: 0.2,
      roughness: 0.12,
      metalness: 0.05,
      transmission: 0.15,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.set(0, 0, 0);
    // Shift geometry up so pivot sits cleanly at pedestal rim
    domeGeo.translate(0, (size * 0.46) * 0.5 - 0.1, 0);

    // Subtle glass frame wireframe edges
    const edges = new THREE.EdgesGeometry(domeGeo);
    const lineMat = new THREE.LineBasicMaterial({
      color: '#6ee7b7',
      transparent: true,
      opacity: 0.45,
    });
    const wireframe = new THREE.LineSegments(edges, lineMat);
    dome.add(wireframe);

    envGroup.add(dome);
    refs.terrariumDomeRef.current = dome;
  }

  if (specialMode === 'vinyl') {
    // Articulated tonearm assembly mounted at back-right of walnut deck
    const armPivot = new THREE.Group();
    const deckRightX = (size + 5.2) * 0.5 + 0.8;
    const deckBackZ = -(size + 5.2) * 0.42;
    armPivot.position.set(deckRightX, 0.3, deckBackZ);

    const metalMat = new THREE.MeshStandardMaterial({
      color: '#e4e4e7',
      metalness: 0.75,
      roughness: 0.25,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#18181b',
      metalness: 0.2,
      roughness: 0.5,
    });

    // Pivot gimbal tower
    const baseCylinder = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 0.85, 24), darkMat);
    baseCylinder.position.set(deckRightX, -0.15, deckBackZ);
    envGroup.add(baseCylinder);

    // Counterweight
    const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.8, 20), metalMat);
    weight.rotation.x = Math.PI * 0.5;
    weight.position.set(0, 0.1, -1.3);
    armPivot.add(weight);

    // Tonearm wand extending forward & angled inward
    const armLen = size * 0.52;
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, armLen, 12), metalMat);
    wand.rotation.x = Math.PI * 0.5;
    wand.position.set(-0.35, 0.1, armLen * 0.5 - 0.8);
    wand.rotation.z = 0.08;
    armPivot.add(wand);

    // Headshell & cartridge
    const headshell = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 1.05), darkMat);
    headshell.position.set(-0.65, 0.02, armLen - 0.7);
    armPivot.add(headshell);

    envGroup.add(armPivot);
    refs.tonearmPivotRef.current = armPivot;
  }

  if (specialMode === 'lunar') {
    // Rotating distant Earth in upper-back sky
    const earthGroup = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 20, 16),
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.65,
        metalness: 0.1,
        flatShading: true,
      })
    );
    // Add stylized voxel continents on Earth
    const landMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      roughness: 0.8,
      flatShading: true,
    });
    const patches: [number, number, number, number][] = [
      [1.2, 0.9, 1.9, 1.1],
      [-1.5, -0.4, 1.7, 1.0],
      [0.4, -1.3, -1.8, 1.2],
      [-1.1, 1.2, -1.6, 0.95],
    ];
    for (const [px, py, pz, s] of patches) {
      const patch = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), landMat);
      patch.position.set(px, py, pz);
      earthGroup.add(patch);
    }

    earthGroup.position.set(-size * 0.62, size * 0.52, -size * 0.72);
    envGroup.add(earthGroup);
    refs.lunarEarthRef.current = earthGroup;
  }
}

function buildParticles(
  theme: VoxelTheme,
  size: number,
  particleGroup: THREE.Group,
  particleMeshRef: React.MutableRefObject<THREE.InstancedMesh | null>,
  particleStatesRef: React.MutableRefObject<ParticleState[]>
) {
  if (theme.particleType === 'none') return;

  const count =
    theme.particleType === 'stars'
      ? 110
      : theme.particleType === 'traffic'
        ? 28
        : theme.particleType === 'snow' || theme.particleType === 'sakura'
          ? 64
          : 36;

  const geo =
    theme.particleType === 'stars'
      ? new THREE.OctahedronGeometry(0.18, 0)
      : new THREE.BoxGeometry(1, 1, 1);

  const isTransparent = theme.particleType === 'steam';
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: isTransparent,
    opacity: isTransparent ? 0.52 : 0.92,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const states: ParticleState[] = [];
  const bound = size * 0.56 + 1.8;

  for (let i = 0; i < count; i++) {
    const color = new THREE.Color('#ffffff');
    let state: ParticleState;

    if (theme.particleType === 'traffic') {
      const axis = i % 2 === 0 ? 'x' : 'z';
      const dir = i % 4 < 2 ? 1 : -1;
      const laneOffset = dir === 1 ? bound - 0.35 : -bound + 0.35;
      color.set(dir === 1 ? '#22d3ee' : '#ec4899');
      state = {
        x: axis === 'x' ? (Math.random() * 2 - 1) * bound : laneOffset,
        y: -0.02,
        z: axis === 'z' ? (Math.random() * 2 - 1) * bound : laneOffset,
        vx: axis === 'x' ? dir * (4.5 + Math.random() * 3.5) : 0,
        vy: 0,
        vz: axis === 'z' ? dir * (4.5 + Math.random() * 3.5) : 0,
        scale: 0.35,
        rot: 0,
        rotSpeed: 0,
        phase: Math.random() * Math.PI * 2,
        color,
        laneAxis: axis,
        laneDir: dir,
      };
    } else if (theme.particleType === 'steam') {
      color.set('#f5f5f4');
      state = {
        x: (Math.random() - 0.5) * 0.65,
        y: 1.65 + Math.random() * 4.2,
        z: (Math.random() - 0.5) * 0.65,
        vx: 0,
        vy: 0.9 + Math.random() * 0.6,
        vz: 0,
        scale: 0.24 + Math.random() * 0.2,
        rot: 0,
        rotSpeed: 0.5,
        phase: Math.random() * Math.PI * 2,
        color,
      };
    } else if (theme.particleType === 'sakura') {
      color.set(i % 2 === 0 ? '#fbcfe8' : '#f472b6');
      state = {
        x: (Math.random() - 0.5) * size * 1.1,
        y: 1 + Math.random() * 10,
        z: (Math.random() - 0.5) * size * 1.1,
        vx: 0,
        vy: 0.85 + Math.random() * 0.65,
        vz: 0,
        scale: 0.22 + Math.random() * 0.14,
        rot: Math.random() * Math.PI,
        rotSpeed: 1.2 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2,
        color,
      };
    } else if (theme.particleType === 'snow') {
      color.set('#f8fafc');
      state = {
        x: (Math.random() - 0.5) * size * 1.15,
        y: 0.5 + Math.random() * 12,
        z: (Math.random() - 0.5) * size * 1.15,
        vx: 0,
        vy: 1.1 + Math.random() * 0.9,
        vz: 0,
        scale: 0.16 + Math.random() * 0.14,
        rot: 0,
        rotSpeed: 0,
        phase: Math.random() * Math.PI * 2,
        color,
      };
    } else if (theme.particleType === 'embers') {
      color.set(i % 2 === 0 ? '#fb923c' : '#facc15');
      state = {
        x: (Math.random() - 0.5) * size * 0.9,
        y: 0.4 + Math.random() * 7.5,
        z: (Math.random() - 0.5) * size * 0.9,
        vx: 0,
        vy: 1.4 + Math.random() * 1.1,
        vz: 0,
        scale: 0.16 + Math.random() * 0.12,
        rot: 0,
        rotSpeed: 1.5,
        phase: Math.random() * Math.PI * 2,
        color,
      };
    } else {
      // stars
      const r = size * 1.2 + Math.random() * 22;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.45;
      color.set(i % 5 === 0 ? '#93c5fd' : '#f8fafc');
      state = {
        x: r * Math.sin(phi) * Math.cos(theta),
        y: 4 + r * Math.cos(phi) * 0.6,
        z: r * Math.sin(phi) * Math.sin(theta),
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0.55 + Math.random() * 0.95,
        rot: 0,
        rotSpeed: 0,
        phase: Math.random() * Math.PI * 2,
        color,
      };
    }

    mesh.setColorAt(i, color);
    states.push(state);
  }

  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  particleGroup.add(mesh);
  particleMeshRef.current = mesh;
  particleStatesRef.current = states;
}
