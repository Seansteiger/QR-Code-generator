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
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Crosshair,
  Eye,
  EyeOff,
  QrCode,
  RotateCw,
  ShieldCheck,
} from 'lucide-react';
import {
  generateVoxelQrMatrix,
  SpecialMode,
  VoxelModule,
  VoxelQrMatrixData,
  VoxelTheme,
} from '@/lib/voxelQrGenerator';
import { CENTERPIECE_MODELS, VoxelPoint } from '@/lib/voxelModels';
import {
  createDioramaMaterials,
  DioramaMaterialSet,
} from '@/lib/dioramaTextures';
import {
  buildDioramaScenery,
  DioramaSceneryHandle,
} from '@/lib/dioramaScenery';

export type OpticalMode = 'diorama' | 'anamorphic';
export type VoxelBlockShape = 'cube' | 'rounded' | 'cylinder';
export type VoxelViewMode = 'iso' | 'scan';

export interface LiveScanStatus {
  verified: boolean;
  payload: string | null;
  tiltDeg: number;
  azimuthDeg: number;
  reason: string | null;
}

export interface VoxelQrCanvasHandle {
  snapToScanAngle: () => void;
  verifyCurrentFrame: () => LiveScanStatus;
  exportSnapshot: (
    format?: 'png' | 'jpeg',
    mode?: 'current' | 'iso' | 'scan'
  ) => Promise<void>;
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
  opticalMode?: OpticalMode;
  depthScale?: number;
  showScanHud?: boolean;
  onViewModeChange?: (mode: VoxelViewMode) => void;
  onAutoRotateChange?: (rotate: boolean) => void;
  onShowScanHudChange?: (show: boolean) => void;
  onScanStatusChange?: (status: LiveScanStatus) => void;
  onNotify?: (message: string, tone?: 'neutral' | 'success' | 'error') => void;
}

interface DarkModuleMeta {
  worldX: number;
  worldZ: number;
  offsetX: number;
  offsetZ: number;
  scaleX: number;
  scaleZ: number;
  baseHeight: number;
  dioramaHeight: number;
  anamorphicX: number;
  anamorphicY: number;
  anamorphicZ: number;
  anamorphicScaleXZ: number;
  anamorphicThickness: number;
  isFinder: boolean;
  isFinderRing: boolean;
  isFinderCenter: boolean;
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

const QUIET_ZONE = 4.4;
const SCAN_CROP_SIZE = 420;
const SCAN_INTERVAL_MS = 250;

export function getSweetSpotPosition(
  mode: OpticalMode,
  size: number
): THREE.Vector3 {
  const radius = (size + 9.2) * 1.85;
  const phi = THREE.MathUtils.degToRad(mode === 'anamorphic' ? 38 : 24);
  const theta = THREE.MathUtils.degToRad(mode === 'anamorphic' ? 24 : 16);
  return new THREE.Vector3().setFromSphericalCoords(radius, phi, theta);
}

function deterministicHash(row: number, col: number, seed = 1337): number {
  let h = (row * 374761393 + col * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  h = h ^ (h >> 16);
  return (h >>> 0) / 4294967295;
}

function createUnitVoxelGeometry(shape: VoxelBlockShape): THREE.BufferGeometry {
  if (shape === 'rounded') {
    return new RoundedBoxGeometry(1, 1, 1, 2, 0.14);
  }
  if (shape === 'cylinder') {
    return new THREE.CylinderGeometry(0.48, 0.48, 1, 16);
  }
  return new THREE.BoxGeometry(1, 1, 1);
}

function createDarkMaterialConfig(
  shape: VoxelBlockShape,
  materials: DioramaMaterialSet,
  opticalMode: OpticalMode
): THREE.Material | THREE.Material[] {
  if (shape === 'cube' || opticalMode === 'anamorphic') {
    return [
      materials.darkSideMaterial,
      materials.darkSideMaterial,
      materials.darkTopMaterial,
      materials.darkBottomMaterial,
      materials.darkSideMaterial,
      materials.darkSideMaterial,
    ];
  }
  if (shape === 'cylinder') {
    return [
      materials.darkSideMaterial,
      materials.darkTopMaterial,
      materials.darkBottomMaterial,
    ];
  }
  return materials.darkTopMaterial;
}

function disposeObject3D(
  root: THREE.Object3D,
  protectedMaterials?: Set<THREE.Material>
) {
  root.traverse((obj) => {
    const renderable = obj as THREE.Mesh | THREE.LineSegments;
    if (renderable.geometry) {
      renderable.geometry.dispose();
    }
    const mat = (obj as THREE.Mesh).material;
    if (mat) {
      if (Array.isArray(mat)) {
        mat.forEach((m) => {
          if (!protectedMaterials?.has(m)) {
            m.dispose();
          }
        });
      } else if (!protectedMaterials?.has(mat)) {
        mat.dispose();
      }
    }
  });
}

function clearGroup(
  group: THREE.Group,
  protectedMaterials?: Set<THREE.Material>
) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    disposeObject3D(child, protectedMaterials);
  }
}

function computeCameraAnglesDeg(
  camera: THREE.Camera,
  target: THREE.Vector3,
  scratchOffset: THREE.Vector3,
  scratchSpherical: THREE.Spherical
): { tiltDeg: number; azimuthDeg: number } {
  scratchOffset.copy(camera.position).sub(target);
  if (scratchOffset.lengthSq() < 1e-6) {
    return { tiltDeg: 0, azimuthDeg: 0 };
  }
  scratchSpherical.setFromVector3(scratchOffset);
  const tiltDeg =
    Math.round(THREE.MathUtils.radToDeg(scratchSpherical.phi) * 10) / 10;
  const azimuthDeg =
    Math.round(THREE.MathUtils.radToDeg(scratchSpherical.theta) * 10) / 10;
  return { tiltDeg, azimuthDeg };
}

function drawScanLockHud(
  hudCanvas: HTMLCanvasElement,
  location: {
    topLeftCorner: { x: number; y: number };
    topRightCorner: { x: number; y: number };
    bottomRightCorner: { x: number; y: number };
    bottomLeftCorner: { x: number; y: number };
  } | null
) {
  const rect = hudCanvas.getBoundingClientRect();
  const cssW = Math.max(1, Math.floor(rect.width));
  const cssH = Math.max(1, Math.floor(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);

  if (hudCanvas.width !== targetW || hudCanvas.height !== targetH) {
    hudCanvas.width = targetW;
    hudCanvas.height = targetH;
  }

  const ctx = hudCanvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  if (!location) return;

  const cssCrop = Math.min(cssW, cssH);
  const offsetX = (cssW - cssCrop) * 0.5;
  const offsetY = (cssH - cssCrop) * 0.5;

  const mapPt = (pt: { x: number; y: number }) => ({
    x: offsetX + (pt.x / SCAN_CROP_SIZE) * cssCrop,
    y: offsetY + (pt.y / SCAN_CROP_SIZE) * cssCrop,
  });

  const tl = mapPt(location.topLeftCorner);
  const tr = mapPt(location.topRightCorner);
  const br = mapPt(location.bottomRightCorner);
  const bl = mapPt(location.bottomLeftCorner);
  const corners = [tl, tr, br, bl];

  // Subtle emerald perspective quad fill and outline
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(16, 185, 129, 0.06)';
  ctx.fill();

  ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.shadowColor = 'rgba(16, 185, 129, 0.65)';
  ctx.shadowBlur = 10;
  ctx.stroke();

  // Crisp corner lock reticles along perspective edges
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2.75;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(52, 211, 153, 0.85)';
  ctx.shadowBlur = 12;

  for (let i = 0; i < 4; i++) {
    const curr = corners[i];
    const prev = corners[(i + 3) % 4];
    const next = corners[(i + 1) % 4];

    const vPrevX = prev.x - curr.x;
    const vPrevY = prev.y - curr.y;
    const lenPrev = Math.hypot(vPrevX, vPrevY) || 1;
    const armPrev = Math.min(18, lenPrev * 0.22);

    const vNextX = next.x - curr.x;
    const vNextY = next.y - curr.y;
    const lenNext = Math.hypot(vNextX, vNextY) || 1;
    const armNext = Math.min(18, lenNext * 0.22);

    ctx.beginPath();
    ctx.moveTo(
      curr.x + (vPrevX / lenPrev) * armPrev,
      curr.y + (vPrevY / lenPrev) * armPrev
    );
    ctx.lineTo(curr.x, curr.y);
    ctx.lineTo(
      curr.x + (vNextX / lenNext) * armNext,
      curr.y + (vNextY / lenNext) * armNext
    );
    ctx.stroke();
  }
  ctx.restore();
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
      opticalMode = 'diorama',
      depthScale = 0.85,
      showScanHud = true,
      onViewModeChange,
      onAutoRotateChange,
      onShowScanHudChange,
      onScanStatusChange,
      onNotify,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const hudCanvasRef = useRef<HTMLCanvasElement>(null);
    const offscreenScanCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const offscreenScanCtxRef = useRef<CanvasRenderingContext2D | null>(null);

    const [webglError, setWebglError] = useState<string | null>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [localShowHud, setLocalShowHud] = useState(showScanHud);
    const [scanStatus, setScanStatus] = useState<LiveScanStatus>({
      verified: false,
      payload: null,
      tiltDeg: 24,
      azimuthDeg: 16,
      reason: null,
    });

    // Sync external showScanHud prop
    useEffect(() => {
      setLocalShowHud(showScanHud);
    }, [showScanHud]);

    // Refs synced with props for zero stale closures in GSAP ticker
    const themeRef = useRef<VoxelTheme>(theme);
    const viewModeRef = useRef<VoxelViewMode>(viewMode);
    const opticalModeRef = useRef<OpticalMode>(opticalMode);
    const voxelHeightRef = useRef<number>(voxelHeight);
    const depthScaleRef = useRef<number>(depthScale);
    const autoRotateRef = useRef<boolean>(autoRotate);
    const centerpieceIdRef = useRef<string>(centerpieceId);
    const showScanHudRef = useRef<boolean>(localShowHud);
    const matrixSizeRef = useRef<number>(25);
    const matrixDataRef = useRef<VoxelQrMatrixData | null>(null);

    const onScanStatusChangeRef = useRef(onScanStatusChange);
    onScanStatusChangeRef.current = onScanStatusChange;

    // Dynamic scene object refs
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const keyLightRef = useRef<THREE.DirectionalLight | null>(null);

    const worldGroupRef = useRef<THREE.Group | null>(null);
    const platterGroupRef = useRef<THREE.Group | null>(null);
    const terraceGroupRef = useRef<THREE.Group | null>(null);
    const qrGroupRef = useRef<THREE.Group | null>(null);
    const centerpieceGroupRef = useRef<THREE.Group | null>(null);
    const envGroupRef = useRef<THREE.Group | null>(null);
    const particleGroupRef = useRef<THREE.Group | null>(null);

    // Diorama materials & scenery handles
    const dioramaMaterialsRef = useRef<DioramaMaterialSet | null>(null);
    const protectedMaterialsRef = useRef<Set<THREE.Material>>(new Set());
    const dioramaSceneryRef = useRef<DioramaSceneryHandle | null>(null);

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
    const anamorphicExtrasGroupRef = useRef<THREE.Group | null>(null);
    const dioramaCrownsGroupRef = useRef<THREE.Group | null>(null);
    const particleMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const particleStatesRef = useRef<ParticleState[]>([]);

    // Animation state refs
    const scanFlattenRef = useRef<{ value: number }>({
      value: viewMode === 'scan' ? 1 : 0,
    });
    const heightDirtyRef = useRef<boolean>(true);
    const isRecordingRef = useRef<boolean>(false);
    const reducedMotionRef = useRef<boolean>(false);
    const hasPositionedInitialCameraRef = useRef<boolean>(false);
    const lastScanTimeRef = useRef<number>(0);
    const lastReportedStatusRef = useRef<LiveScanStatus | null>(null);

    // Single reusable scratch objects outside per-frame loop (zero GC churn)
    const animDummyRef = useRef<THREE.Object3D>(new THREE.Object3D());
    const tempColorRef = useRef<THREE.Color>(new THREE.Color());
    const scratchOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3());
    const scratchSphericalRef = useRef<THREE.Spherical>(new THREE.Spherical());

    // Keep prop refs up-to-date
    useEffect(() => {
      themeRef.current = theme;
    }, [theme]);

    useEffect(() => {
      viewModeRef.current = viewMode;
    }, [viewMode]);

    useEffect(() => {
      opticalModeRef.current = opticalMode;
    }, [opticalMode]);

    useEffect(() => {
      voxelHeightRef.current = voxelHeight;
      heightDirtyRef.current = true;
    }, [voxelHeight]);

    useEffect(() => {
      depthScaleRef.current = depthScale;
      heightDirtyRef.current = true;
    }, [depthScale]);

    useEffect(() => {
      autoRotateRef.current = autoRotate;
    }, [autoRotate]);

    useEffect(() => {
      centerpieceIdRef.current = centerpieceId;
    }, [centerpieceId]);

    useEffect(() => {
      showScanHudRef.current = localShowHud;
      if (!localShowHud && hudCanvasRef.current) {
        drawScanLockHud(hudCanvasRef.current, null);
      }
    }, [localShowHud]);

    // Real-time jsQR verification helper
    const runQrVerification = (shouldUpdateHud: boolean): LiveScanStatus => {
      const renderer = rendererRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;

      if (!renderer || !camera || !controls) {
        return {
          verified: false,
          payload: null,
          tiltDeg: opticalModeRef.current === 'anamorphic' ? 38 : 24,
          azimuthDeg: opticalModeRef.current === 'anamorphic' ? 24 : 16,
          reason: 'Renderer initializing',
        };
      }

      if (!offscreenScanCanvasRef.current) {
        const c = document.createElement('canvas');
        c.width = SCAN_CROP_SIZE;
        c.height = SCAN_CROP_SIZE;
        offscreenScanCanvasRef.current = c;
        offscreenScanCtxRef.current = c.getContext('2d', {
          willReadFrequently: true,
        });
      }

      const offCtx = offscreenScanCtxRef.current;
      const { tiltDeg, azimuthDeg } = computeCameraAnglesDeg(
        camera,
        controls.target,
        scratchOffsetRef.current,
        scratchSphericalRef.current
      );

      if (!offCtx) {
        return {
          verified: false,
          payload: null,
          tiltDeg,
          azimuthDeg,
          reason: '2D scan buffer unavailable',
        };
      }

      const domCanvas = renderer.domElement;
      const srcW = domCanvas.width;
      const srcH = domCanvas.height;
      const srcCrop = Math.max(1, Math.min(srcW, srcH));
      const sx = Math.max(0, (srcW - srcCrop) * 0.5);
      const sy = Math.max(0, (srcH - srcCrop) * 0.5);

      offCtx.clearRect(0, 0, SCAN_CROP_SIZE, SCAN_CROP_SIZE);
      offCtx.drawImage(
        domCanvas,
        sx,
        sy,
        srcCrop,
        srcCrop,
        0,
        0,
        SCAN_CROP_SIZE,
        SCAN_CROP_SIZE
      );
      const imgData = offCtx.getImageData(0, 0, SCAN_CROP_SIZE, SCAN_CROP_SIZE);
      const decoded = jsQR(imgData.data, SCAN_CROP_SIZE, SCAN_CROP_SIZE, {
        inversionAttempts: 'dontInvert',
      });

      let status: LiveScanStatus;
      if (decoded) {
        status = {
          verified: true,
          payload: decoded.data,
          tiltDeg,
          azimuthDeg,
          reason: null,
        };
        if (shouldUpdateHud && hudCanvasRef.current) {
          drawScanLockHud(
            hudCanvasRef.current,
            showScanHudRef.current ? decoded.location : null
          );
        }
      } else {
        if (shouldUpdateHud && hudCanvasRef.current) {
          drawScanLockHud(hudCanvasRef.current, null);
        }
        let reason: string;
        if (
          opticalModeRef.current === 'anamorphic' &&
          viewModeRef.current === 'iso'
        ) {
          const dPhi = Math.abs(tiltDeg - 38);
          const dTheta = Math.abs(azimuthDeg - 24);
          reason =
            dPhi > 3.5 || dTheta > 4.5
              ? 'Anamorphic misalignment'
              : 'Anamorphic framing occluded';
        } else if (tiltDeg > 40) {
          reason = 'Extreme tilt';
        } else if (depthScaleRef.current > 1.25) {
          reason = 'High relief self-occlusion';
        } else if (centerpieceIdRef.current !== 'none') {
          reason = 'Centerpiece occluding modules';
        } else {
          reason = 'Angle outside scan lock';
        }

        status = {
          verified: false,
          payload: null,
          tiltDeg,
          azimuthDeg,
          reason,
        };
      }

      const prev = lastReportedStatusRef.current;
      if (
        !prev ||
        prev.verified !== status.verified ||
        prev.payload !== status.payload ||
        prev.reason !== status.reason ||
        Math.abs(prev.tiltDeg - status.tiltDeg) >= 0.5 ||
        Math.abs(prev.azimuthDeg - status.azimuthDeg) >= 0.5
      ) {
        lastReportedStatusRef.current = status;
        setScanStatus(status);
        onScanStatusChangeRef.current?.(status);
      }

      return status;
    };

    const runQrVerificationRef = useRef(runQrVerification);
    runQrVerificationRef.current = runQrVerification;

    const glideToSweetSpot = (
      mode: OpticalMode,
      size: number,
      immediate = false
    ) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;

      const targetPos = getSweetSpotPosition(mode, size);
      gsap.killTweensOf(camera.position);
      gsap.killTweensOf(controls.target);

      controls.enableRotate = true;

      if (immediate) {
        camera.position.copy(targetPos);
        controls.target.set(0, 0, 0);
        camera.lookAt(0, 0, 0);
        controls.update();
        return;
      }

      gsap.to(camera.position, {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        duration: 0.78,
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
    };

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
      renderer.toneMappingExposure = 1.02;
      renderer.domElement.className = 'block w-full h-full outline-none';

      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(themeRef.current.backgroundColor);
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(
        36,
        initWidth / initHeight,
        0.1,
        280
      );
      const initialSize = matrixSizeRef.current;
      const initialSweetSpot = getSweetSpotPosition(
        opticalModeRef.current,
        initialSize
      );
      camera.position.copy(initialSweetSpot);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI * 0.48;
      controls.minDistance = 12;
      controls.maxDistance = 140;
      controls.target.set(0, 0, 0);
      controls.update();
      controlsRef.current = controls;

      // Calibrated shadow-safe lighting
      const ambientLight = new THREE.AmbientLight(0xffffff, 1.05);
      scene.add(ambientLight);

      const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe8e8ec, 0.85);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffdf8, 0.85);
      keyLight.position.set(16, 36, 14);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 110;
      const d = 26;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.radius = 2.5;
      keyLight.shadow.bias = -0.0004;
      scene.add(keyLight);
      keyLightRef.current = keyLight;

      // Hierarchical groups
      const worldGroup = new THREE.Group();
      scene.add(worldGroup);
      worldGroupRef.current = worldGroup;

      const platterGroup = new THREE.Group();
      worldGroup.add(platterGroup);
      platterGroupRef.current = platterGroup;

      const terraceGroup = new THREE.Group();
      platterGroup.add(terraceGroup);
      terraceGroupRef.current = terraceGroup;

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
        renderer.render(scene, camera);
        if (hudCanvasRef.current && !showScanHudRef.current) {
          drawScanLockHud(hudCanvasRef.current, null);
        }
      });
      resizeObserver.observe(container);

      // Unified GSAP ticker render loop (zero stale closures via refs)
      let elapsed = 0;
      const renderTick = (_time: number, deltaTimeMs: number) => {
        const delta = Math.min(deltaTimeMs / 1000, 0.05);
        elapsed += delta;

        const currentTheme = themeRef.current;
        const currentMode = viewModeRef.current;
        const currentOpticalMode = opticalModeRef.current;
        const specialMode = currentTheme.specialMode;
        const animDummy = animDummyRef.current;
        const size = matrixSizeRef.current;
        const reduceMotion = reducedMotionRef.current;

        // 1. Auto-rotate camera in 3D view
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
        if (
          platterGroupRef.current &&
          specialMode === 'vinyl' &&
          currentMode === 'iso' &&
          !reduceMotion
        ) {
          platterGroupRef.current.rotation.y += delta * 0.45;
        }

        // 3. Diorama scenery update
        if (dioramaSceneryRef.current) {
          dioramaSceneryRef.current.update(elapsed, delta, reduceMotion);
        }

        // 4. Sky-island spinning windmill blades & clouds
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
            c.mesh.position.y =
              c.baseY + Math.sin(elapsed * 1.1 + c.bobPhase) * 0.25;
            c.mesh.rotation.y = -c.angle;
          }
        }

        // 5. Dungeon wandering knight + flickering torches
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
            const flicker =
              0.82 +
              Math.sin(elapsed * 14 + i * 2.1) * 0.14 +
              Math.cos(elapsed * 23 + i) * 0.08;
            lights[i].intensity = 2.4 * flicker;
            if (flames[i]) {
              flames[i].scale.set(1, flicker * 1.1, 1);
            }
          }
        }

        // 6. Lunar rotating distant Earth
        if (specialMode === 'lunar' && lunarEarthRef.current && !reduceMotion) {
          lunarEarthRef.current.rotation.y += delta * 0.18;
        }

        // 7. Dark module matrix updates (Equalizer pulsing, scan flattening, anamorphic flatten)
        const darkMesh = darkMeshRef.current;
        const darkMeta = darkMetaRef.current;
        const flatten = scanFlattenRef.current.value;
        const needsDynamicEqualizer =
          specialMode === 'equalizer' &&
          currentOpticalMode === 'diorama' &&
          currentMode === 'iso' &&
          flatten < 0.99 &&
          !reduceMotion;

        if (
          darkMesh &&
          (needsDynamicEqualizer ||
            heightDirtyRef.current ||
            (flatten > 0.001 && flatten < 0.999))
        ) {
          const flatTargetHeight = 0.24;

          for (let i = 0; i < darkMeta.length; i++) {
            const m = darkMeta[i];
            if (currentOpticalMode === 'anamorphic') {
              const targetX = THREE.MathUtils.lerp(
                m.anamorphicX,
                m.worldX,
                flatten
              );
              const targetY = THREE.MathUtils.lerp(
                m.anamorphicY - m.anamorphicThickness * 0.5,
                flatTargetHeight * 0.5,
                flatten
              );
              const targetZ = THREE.MathUtils.lerp(
                m.anamorphicZ,
                m.worldZ,
                flatten
              );
              const targetSX = THREE.MathUtils.lerp(
                m.anamorphicScaleXZ,
                0.94,
                flatten
              );
              const targetSY = THREE.MathUtils.lerp(
                m.anamorphicThickness,
                flatTargetHeight,
                flatten
              );
              animDummy.position.set(targetX, targetY, targetZ);
              animDummy.rotation.set(0, 0, 0);
              animDummy.scale.set(targetSX, targetSY, targetSX);
            } else {
              let targetIsoHeight = m.dioramaHeight;
              if (specialMode === 'equalizer' && !m.isFinder && !reduceMotion) {
                const wave =
                  0.55 +
                  0.55 *
                    Math.sin(elapsed * 3.4 + m.phase) *
                    Math.cos(elapsed * 1.9 - m.worldZ * 0.25);
                targetIsoHeight = Math.max(
                  0.24,
                  targetIsoHeight * (0.45 + wave * 0.95)
                );
              }

              const finalHeight = THREE.MathUtils.lerp(
                targetIsoHeight,
                flatTargetHeight,
                flatten
              );
              animDummy.position.set(
                m.worldX + m.offsetX,
                finalHeight * 0.5,
                m.worldZ + m.offsetZ
              );
              animDummy.rotation.set(0, 0, 0);
              animDummy.scale.set(m.scaleX, finalHeight, m.scaleZ);
            }
            animDummy.updateMatrix();
            darkMesh.setMatrixAt(i, animDummy.matrix);
          }

          darkMesh.instanceMatrix.needsUpdate = true;

          // Fade/flatten auxiliary architectural crowns & anamorphic undersides when entering 2D Flat scan mode
          if (anamorphicExtrasGroupRef.current) {
            anamorphicExtrasGroupRef.current.visible = flatten < 0.85;
            anamorphicExtrasGroupRef.current.scale.set(
              1,
              Math.max(0.001, 1 - flatten),
              1
            );
          }
          if (dioramaCrownsGroupRef.current) {
            dioramaCrownsGroupRef.current.visible = flatten < 0.75;
            dioramaCrownsGroupRef.current.scale.set(
              1,
              Math.max(0.001, 1 - flatten),
              1
            );
          }

          if (!needsDynamicEqualizer) {
            heightDirtyRef.current = false;
          }
        }

        // 8. Particle systems
        const pMesh = particleMeshRef.current;
        const pStates = particleStatesRef.current;
        if (pMesh && pStates.length > 0 && !reduceMotion) {
          const bound = size * 0.56 + QUIET_ZONE;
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
                p.x = (Math.random() - 0.5) * (size + QUIET_ZONE * 1.6);
                p.z = (Math.random() - 0.5) * (size + QUIET_ZONE * 1.6);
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
                p.x = (Math.random() - 0.5) * (size + QUIET_ZONE * 1.6);
                p.z = (Math.random() - 0.5) * (size + QUIET_ZONE * 1.6);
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

        // 9. Real-time jsQR optical loop every 250ms
        const now = performance.now();
        if (
          !isRecordingRef.current &&
          now - lastScanTimeRef.current >= SCAN_INTERVAL_MS
        ) {
          lastScanTimeRef.current = now;
          runQrVerificationRef.current(true);
        }
      };

      gsap.ticker.add(renderTick);

      return () => {
        gsap.ticker.remove(renderTick);
        motionQuery.removeEventListener('change', handleMotionChange);
        resizeObserver.disconnect();
        controls.dispose();
        if (dioramaSceneryRef.current) {
          dioramaSceneryRef.current.dispose();
          dioramaSceneryRef.current = null;
        }
        disposeObject3D(scene, protectedMaterialsRef.current);
        if (dioramaMaterialsRef.current) {
          dioramaMaterialsRef.current.dispose();
          dioramaMaterialsRef.current = null;
        }
        protectedMaterialsRef.current.clear();
        renderer.dispose();
        rendererRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
        controlsRef.current = null;
      };
    }, []);

    // Rebuild QR matrix data, diorama materials, terrace, centerpiece, scenery & particles
    useEffect(() => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const terraceGroup = terraceGroupRef.current;
      const centerpieceGroup = centerpieceGroupRef.current;
      const envGroup = envGroupRef.current;
      const particleGroup = particleGroupRef.current;
      const platterGroup = platterGroupRef.current;

      if (
        !renderer ||
        !scene ||
        !terraceGroup ||
        !centerpieceGroup ||
        !envGroup ||
        !particleGroup ||
        !platterGroup
      ) {
        return;
      }

      if (theme.specialMode !== 'vinyl') {
        gsap.killTweensOf(platterGroup.rotation);
        platterGroup.rotation.set(0, 0, 0);
      }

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

      // 1. Generate QR matrix (never clear center when centerpieceId === 'none')
      const matrixData = generateVoxelQrMatrix(text, theme, {
        clearCenterForModel: centerpieceId !== 'none',
        moduleHeight: voxelHeightRef.current,
      });
      matrixDataRef.current = matrixData;
      const size = matrixData.size;
      const prevSize = matrixSizeRef.current;
      matrixSizeRef.current = size;

      // Keep shadow bounds and maxDistance calibrated to QR size
      if (keyLightRef.current) {
        const shadowBound = (size + QUIET_ZONE * 2 + 8) * 0.55;
        keyLightRef.current.shadow.camera.left = -shadowBound;
        keyLightRef.current.shadow.camera.right = shadowBound;
        keyLightRef.current.shadow.camera.top = shadowBound;
        keyLightRef.current.shadow.camera.bottom = -shadowBound;
        keyLightRef.current.shadow.camera.updateProjectionMatrix();
      }
      if (controlsRef.current) {
        controlsRef.current.maxDistance = Math.max(120, (size + 12) * 3);
      }

      // Dispose previous scenery & materials safely
      if (dioramaSceneryRef.current) {
        envGroup.remove(dioramaSceneryRef.current.group);
        dioramaSceneryRef.current.dispose();
        dioramaSceneryRef.current = null;
      }

      clearGroup(terraceGroup, protectedMaterialsRef.current);
      clearGroup(centerpieceGroup, protectedMaterialsRef.current);
      clearGroup(envGroup, protectedMaterialsRef.current);
      clearGroup(particleGroup, protectedMaterialsRef.current);

      if (dioramaMaterialsRef.current) {
        dioramaMaterialsRef.current.dispose();
        dioramaMaterialsRef.current = null;
      }
      protectedMaterialsRef.current.clear();

      windmillBladeGroupRef.current = null;
      terrariumDomeRef.current = null;
      tonearmPivotRef.current = null;
      lunarEarthRef.current = null;
      dungeonKnightRef.current = null;
      torchLightsRef.current = [];
      torchFlamesRef.current = [];
      cloudsRef.current = [];
      particleMeshRef.current = null;
      particleStatesRef.current = [];

      // 2. Create calibrated diorama material set
      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
      const materials = createDioramaMaterials(theme, maxAnisotropy);
      materials.groundMaterial.roughness = Math.max(
        materials.groundMaterial.roughness,
        0.96
      );
      materials.groundMaterial.metalness = Math.min(
        materials.groundMaterial.metalness,
        0.02
      );
      dioramaMaterialsRef.current = materials;
      protectedMaterialsRef.current = new Set([
        materials.groundMaterial,
        materials.darkTopMaterial,
        materials.darkSideMaterial,
        materials.darkBottomMaterial,
        materials.crownMaterial,
      ]);

      // 3. Unbroken bright matte Quiet Zone terrace (4.4 modules) at y = 0 + plinth underneath (y < -0.02)
      const terraceWidth = size + QUIET_ZONE * 2;
      const plinthWidth = terraceWidth + 1.4;

      if (theme.specialMode === 'vinyl') {
        const deckGeo = new THREE.BoxGeometry(
          plinthWidth + 2.4,
          1.35,
          plinthWidth + 1.2
        );
        const deckMat = new THREE.MeshStandardMaterial({
          color: theme.pedestalColor,
          roughness: 0.55,
          metalness: 0.15,
        });
        const deckMesh = new THREE.Mesh(deckGeo, deckMat);
        deckMesh.position.set(0.7, -1.08, 0);
        deckMesh.receiveShadow = true;
        envGroup.add(deckMesh);

        const platterRadius = (terraceWidth + 1.0) * 0.54;
        const platterRimGeo = new THREE.CylinderGeometry(
          platterRadius,
          platterRadius + 0.2,
          0.38,
          48
        );
        const platterRimMat = new THREE.MeshStandardMaterial({
          color: '#27272a',
          roughness: 0.35,
          metalness: 0.7,
        });
        const platterRim = new THREE.Mesh(platterRimGeo, platterRimMat);
        platterRim.position.set(0, -0.34, 0);
        platterRim.receiveShadow = true;
        terraceGroup.add(platterRim);
      } else {
        const baseGeo = new THREE.BoxGeometry(plinthWidth, 1.0, plinthWidth);
        const baseMat = new THREE.MeshStandardMaterial({
          color: theme.pedestalColor,
          roughness: 0.65,
          metalness: 0.12,
        });
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.position.set(0, -0.72, 0);
        baseMesh.receiveShadow = true;
        baseMesh.castShadow = true;
        terraceGroup.add(baseMesh);

        const trimGeo = new THREE.BoxGeometry(
          plinthWidth + 0.24,
          0.16,
          plinthWidth + 0.24
        );
        const trimMat = new THREE.MeshStandardMaterial({
          color: theme.pedestalEdgeColor,
          roughness: 0.45,
          metalness: 0.35,
        });
        const trimMesh = new THREE.Mesh(trimGeo, trimMat);
        trimMesh.position.set(0, -0.26, 0);
        terraceGroup.add(trimMesh);
      }

      // Unbroken Quiet Zone terrace plate whose top face sits cleanly at y = 0
      const terraceGeo = new THREE.BoxGeometry(terraceWidth, 0.2, terraceWidth);
      const terraceMesh = new THREE.Mesh(terraceGeo, materials.groundMaterial);
      terraceMesh.position.set(0, -0.1, 0);
      terraceMesh.receiveShadow = true;
      terraceGroup.add(terraceMesh);

      // 4. Build Voxel Centerpiece Model (only when centerpieceId !== 'none')
      const builderFn = CENTERPIECE_MODELS[centerpieceId];
      const modelPoints: VoxelPoint[] = builderFn ? builderFn() : [];
      const dummy = animDummyRef.current;
      const colorTmp = tempColorRef.current;

      if (modelPoints.length > 0) {
        let staticPoints = modelPoints;
        let bladePoints: VoxelPoint[] = [];

        if (centerpieceId === 'sky-windmill') {
          staticPoints = modelPoints.filter((p) => p.z < 0.7);
          bladePoints = modelPoints.filter((p) => p.z >= 0.7);
        }

        const cpGeo = createUnitVoxelGeometry(blockShape);
        const cpMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.42,
          metalness: 0.12,
        });

        if (staticPoints.length > 0) {
          const cpMesh = new THREE.InstancedMesh(
            cpGeo,
            cpMat,
            staticPoints.length
          );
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

          const bladeMesh = new THREE.InstancedMesh(
            cpGeo,
            cpMat.clone(),
            bladePoints.length
          );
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

      // 5. Outer Diorama Scenery (kyoto-zen, aegean-cliffside, solarpunk-citadel)
      const scenery = buildDioramaScenery(theme, size, QUIET_ZONE);
      if (scenery) {
        envGroup.add(scenery.group);
        dioramaSceneryRef.current = scenery;
      }

      // 6. Legacy world environments
      buildWorldEnvironment(theme.specialMode, size, theme, envGroup, {
        terrariumDomeRef,
        tonearmPivotRef,
        lunarEarthRef,
        dungeonKnightRef,
        torchLightsRef,
        torchFlamesRef,
        cloudsRef,
      });

      // 7. Particle pool
      buildParticles(
        theme,
        size,
        particleGroup,
        particleMeshRef,
        particleStatesRef
      );

      // Snap initial camera on first build or if QR matrix version size changed
      if (
        !hasPositionedInitialCameraRef.current ||
        prevSize !== size
      ) {
        hasPositionedInitialCameraRef.current = true;
        if (viewModeRef.current === 'iso') {
          glideToSweetSpot(opticalModeRef.current, size, prevSize === size);
        }
      }
    }, [text, theme, centerpieceId, blockShape]);

    // Rebuild dark QR modules, architectural crowns, lanterns, and anamorphic frustums
    useEffect(() => {
      const qrGroup = qrGroupRef.current;
      const materials = dioramaMaterialsRef.current;
      const matrixData = matrixDataRef.current;
      if (!qrGroup || !materials || !matrixData) return;

      clearGroup(qrGroup, protectedMaterialsRef.current);
      darkMeshRef.current = null;
      darkMetaRef.current = [];
      anamorphicExtrasGroupRef.current = null;
      dioramaCrownsGroupRef.current = null;

      const size = matrixData.size;
      const darkModules: VoxelModule[] = [];
      for (const m of matrixData.modules) {
        if (m.isDark) darkModules.push(m);
      }

      if (darkModules.length === 0) return;

      const clampedDepth = THREE.MathUtils.clamp(depthScale, 0.25, 1.8);
      const effectiveShape: VoxelBlockShape =
        opticalMode === 'anamorphic' ? 'cube' : blockShape;
      const unitGeo = createUnitVoxelGeometry(effectiveShape);
      const darkMatConfig = createDarkMaterialConfig(
        effectiveShape,
        materials,
        opticalMode
      );

      const darkMesh = new THREE.InstancedMesh(
        unitGeo,
        darkMatConfig,
        darkModules.length
      );
      darkMesh.castShadow = true;
      darkMesh.receiveShadow = true;

      const anamorphicCam = getSweetSpotPosition('anamorphic', size);
      const anamorphicScaleFactor = THREE.MathUtils.clamp(
        clampedDepth,
        0.25,
        1.4
      );
      const depthNorm = (clampedDepth - 0.25) / 1.55;
      const interiorDepthMult = THREE.MathUtils.lerp(0.45, 1.15, depthNorm);

      const dummy = animDummyRef.current;
      const meta: DarkModuleMeta[] = [];

      const frustumPositions: number[] = [];
      const frustumNormals: number[] = [];
      const tetherPositions: number[] = [];
      const denseClusterTops: { x: number; y: number; z: number }[] = [];
      const lanternPlacements: {
        x: number;
        y: number;
        z: number;
        rotY: number;
      }[] = [];

      const anamorphicTiers = [0.085, 0.135, 0.185, 0.235];

      for (let i = 0; i < darkModules.length; i++) {
        const m = darkModules[i];

        // Neighbor-connected stretching (1.005 on connected axes, 0.94 on exposed edges)
        const xMin = m.neighbors.left ? -0.5025 : -0.47;
        const xMax = m.neighbors.right ? 0.5025 : 0.47;
        const zMin = m.neighbors.up ? -0.5025 : -0.47;
        const zMax = m.neighbors.down ? 0.5025 : 0.47;
        const scaleX = xMax - xMin;
        const scaleZ = zMax - zMin;
        const offsetX = (xMin + xMax) * 0.5;
        const offsetZ = (zMin + zMax) * 0.5;

        // Diorama height calibrated for zero self-occlusion at 24° tilt
        let dioramaHeight: number;
        if (m.isFinderRing) {
          dioramaHeight = THREE.MathUtils.clamp(
            0.42 * clampedDepth,
            0.18,
            0.85
          );
        } else if (m.isFinderCenter) {
          dioramaHeight = THREE.MathUtils.clamp(
            0.46 * clampedDepth,
            0.2,
            0.9
          );
        } else if (theme.category === 'diorama') {
          dioramaHeight = THREE.MathUtils.clamp(
            (0.36 + (m.height - 0.5) * 0.55) * clampedDepth,
            0.18,
            1.35
          );
        } else {
          dioramaHeight = THREE.MathUtils.clamp(
            m.height * clampedDepth,
            0.18,
            1.95
          );
        }

        // Anamorphic projective placement
        let anamorphicH: number;
        if (m.isFinderRing) {
          anamorphicH = 0.11 * anamorphicCam.y * anamorphicScaleFactor;
        } else if (m.isFinderCenter) {
          anamorphicH = 0.145 * anamorphicCam.y * anamorphicScaleFactor;
        } else {
          const clusterSeed = deterministicHash(
            Math.floor(m.row / 2),
            Math.floor(m.col / 2),
            311
          );
          const tierIdx = Math.min(
            3,
            Math.floor(clusterSeed * 4)
          );
          const rawH =
            anamorphicTiers[tierIdx] * anamorphicCam.y * interiorDepthMult;
          anamorphicH = THREE.MathUtils.clamp(
            rawH,
            0.04 * anamorphicCam.y,
            0.255 * anamorphicCam.y
          );
        }

        const t = anamorphicH / anamorphicCam.y;
        const s = 1 - t;
        const px = s * m.worldX + t * anamorphicCam.x;
        const pz = s * m.worldZ + t * anamorphicCam.z;
        const slabThickness = 0.22 * s;
        const scaleXZ = s * 0.98;

        meta.push({
          worldX: m.worldX,
          worldZ: m.worldZ,
          offsetX,
          offsetZ,
          scaleX,
          scaleZ,
          baseHeight: m.height,
          dioramaHeight,
          anamorphicX: px,
          anamorphicY: anamorphicH,
          anamorphicZ: pz,
          anamorphicScaleXZ: scaleXZ,
          anamorphicThickness: slabThickness,
          isFinder: m.isFinder,
          isFinderRing: m.isFinderRing,
          isFinderCenter: m.isFinderCenter,
          phase: m.col * 0.55 + m.row * 0.25,
        });

        if (opticalMode === 'anamorphic') {
          dummy.position.set(px, anamorphicH - slabThickness * 0.5, pz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(scaleXZ, slabThickness, scaleXZ);
          dummy.updateMatrix();
          darkMesh.setMatrixAt(i, dummy.matrix);

          // Tapered sculptural underside strictly inside projection cone
          const tJoin = Math.max(
            0,
            (anamorphicH - slabThickness) / anamorphicCam.y
          );
          const u = Math.max(0, t - 0.055);
          if (tJoin > u + 0.004) {
            const topY = tJoin * anamorphicCam.y;
            const topCx = (1 - tJoin) * m.worldX + tJoin * anamorphicCam.x;
            const topCz = (1 - tJoin) * m.worldZ + tJoin * anamorphicCam.z;
            const topHalf = (1 - tJoin) * 0.45;

            const botY = u * anamorphicCam.y;
            const botCx = (1 - u) * m.worldX + u * anamorphicCam.x;
            const botCz = (1 - u) * m.worldZ + u * anamorphicCam.z;
            const botHalf = (1 - u) * 0.42 * 0.5;

            appendTaperedFrustum(
              frustumPositions,
              frustumNormals,
              topCx,
              topY,
              topCz,
              topHalf,
              botCx,
              botY,
              botCz,
              botHalf
            );
          }

          // Translucent ray tethers on ~12% of interior floating modules
          if (!m.isFinder && deterministicHash(m.row, m.col, 777) < 0.12) {
            tetherPositions.push(
              px,
              anamorphicH - slabThickness,
              pz,
              m.worldX,
              0,
              m.worldZ
            );
          }
        } else {
          dummy.position.set(
            m.worldX + offsetX,
            dioramaHeight * 0.5,
            m.worldZ + offsetZ
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(scaleX, dioramaHeight, scaleZ);
          dummy.updateMatrix();
          darkMesh.setMatrixAt(i, dummy.matrix);

          if (m.neighborCount === 4 && !m.isFinder) {
            denseClusterTops.push({
              x: m.worldX,
              y: dioramaHeight,
              z: m.worldZ,
            });
          } else if (
            !m.isFinder &&
            m.neighborCount <= 2 &&
            dioramaHeight >= 0.4 &&
            deterministicHash(m.row, m.col, 421) < 0.28
          ) {
            // Strictly inset wall lantern on exposed +Z or +X facade
            if (!m.neighbors.down) {
              lanternPlacements.push({
                x: m.worldX + offsetX,
                y: dioramaHeight * 0.54,
                z: m.worldZ + 0.466,
                rotY: 0,
              });
            } else if (!m.neighbors.right) {
              lanternPlacements.push({
                x: m.worldX + 0.466,
                y: dioramaHeight * 0.54,
                z: m.worldZ + offsetZ,
                rotY: Math.PI * 0.5,
              });
            }
          }
        }
      }

      darkMesh.instanceMatrix.needsUpdate = true;
      qrGroup.add(darkMesh);
      darkMeshRef.current = darkMesh;
      darkMetaRef.current = meta;
      heightDirtyRef.current = true;

      if (opticalMode === 'anamorphic') {
        const extrasGroup = new THREE.Group();

        if (frustumPositions.length > 0) {
          const frustumGeo = new THREE.BufferGeometry();
          frustumGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(frustumPositions, 3)
          );
          frustumGeo.setAttribute(
            'normal',
            new THREE.Float32BufferAttribute(frustumNormals, 3)
          );
          const frustumMesh = new THREE.Mesh(
            frustumGeo,
            materials.darkSideMaterial
          );
          frustumMesh.castShadow = true;
          frustumMesh.receiveShadow = true;
          extrasGroup.add(frustumMesh);
        }

        if (tetherPositions.length > 0) {
          const tetherGeo = new THREE.BufferGeometry();
          tetherGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(tetherPositions, 3)
          );
          const tetherMat = new THREE.LineBasicMaterial({
            color: theme.accentGlowColor,
            transparent: true,
            opacity: 0.14,
          });
          const tethers = new THREE.LineSegments(tetherGeo, tetherMat);
          extrasGroup.add(tethers);
        }

        qrGroup.add(extrasGroup);
        anamorphicExtrasGroupRef.current = extrasGroup;
      } else {
        const crownsGroup = buildDioramaCrownsAndLanterns(
          theme,
          size,
          darkModules,
          clampedDepth,
          denseClusterTops,
          lanternPlacements,
          materials,
          dummy
        );
        qrGroup.add(crownsGroup);
        dioramaCrownsGroupRef.current = crownsGroup;
      }

      // Apply current scan flatten immediately
      applyScanModeVisuals(viewModeRef.current, theme.specialMode, size, {
        scanFlattenRef,
        heightDirtyRef,
        centerpieceGroupRef,
        terrariumDomeRef,
        tonearmPivotRef,
        platterGroupRef,
        immediate: true,
      });

      // Run synchronous check after matrix rebuild
      requestAnimationFrame(() => {
        if (rendererRef.current && sceneRef.current && cameraRef.current) {
          rendererRef.current.render(sceneRef.current, cameraRef.current);
          runQrVerificationRef.current(true);
        }
      });
    }, [text, theme, centerpieceId, blockShape, opticalMode, depthScale]);

    // Snap smoothly to active mode's verified sweet spot whenever opticalMode changes
    useEffect(() => {
      if (viewModeRef.current === 'scan') {
        onViewModeChange?.('iso');
      }
      glideToSweetSpot(opticalMode, matrixSizeRef.current, false);
    }, [opticalMode, onViewModeChange]);

    // Smooth GSAP transitions when switching between 'iso' and 'scan' (2D Flat) viewMode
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
        gsap.killTweensOf(camera.position);
        gsap.killTweensOf(controls.target);
        controls.enableRotate = false;
        gsap.to(camera.position, {
          x: 0,
          y: size * 1.62,
          z: 0.01,
          duration: 0.72,
          ease: 'power3.inOut',
          onUpdate: () => controls.update(),
        });
        gsap.to(controls.target, {
          x: 0,
          y: 0,
          z: 0,
          duration: 0.62,
          ease: 'power3.inOut',
        });
      } else {
        glideToSweetSpot(opticalModeRef.current, size, false);
      }
    }, [viewMode]);

    // Expose Imperative Handle
    useImperativeHandle(ref, () => ({
      snapToScanAngle: () => {
        if (viewModeRef.current === 'scan') {
          onViewModeChange?.('iso');
        }
        glideToSweetSpot(opticalModeRef.current, matrixSizeRef.current, false);
      },

      resetCamera: () => {
        if (viewModeRef.current === 'scan') {
          const camera = cameraRef.current;
          const controls = controlsRef.current;
          const size = matrixSizeRef.current;
          if (!camera || !controls) return;
          gsap.to(camera.position, {
            x: 0,
            y: size * 1.62,
            z: 0.01,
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
        } else {
          glideToSweetSpot(
            opticalModeRef.current,
            matrixSizeRef.current,
            false
          );
        }
      },

      verifyCurrentFrame: (): LiveScanStatus => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (renderer && scene && camera) {
          renderer.render(scene, camera);
        }
        return runQrVerificationRef.current(true);
      },

      exportSnapshot: async (format = 'png', mode = 'current') => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!renderer || !scene || !camera || !controls) {
          onNotify?.('3D renderer is not ready yet.', 'error');
          return;
        }

        const size = matrixSizeRef.current;
        const targetMode = mode ?? 'current';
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

        let needsRestore = false;

        try {
          if (targetMode === 'scan' && prevMode !== 'scan') {
            needsRestore = true;
            camera.position.set(0, size * 1.62, 0.01);
            controls.target.set(0, 0, 0);
            camera.lookAt(0, 0, 0);
            controls.update();

            scanFlattenRef.current.value = 1;
            applyDarkModulesImmediate(
              darkMeshRef.current,
              darkMetaRef.current,
              animDummyRef.current,
              opticalModeRef.current,
              1
            );
            if (anamorphicExtrasGroupRef.current) {
              anamorphicExtrasGroupRef.current.visible = false;
            }
            if (dioramaCrownsGroupRef.current) {
              dioramaCrownsGroupRef.current.visible = false;
            }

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
          } else if (targetMode === 'iso' && prevMode === 'scan') {
            needsRestore = true;
            const sweetSpot = getSweetSpotPosition(
              opticalModeRef.current,
              size
            );
            camera.position.copy(sweetSpot);
            controls.target.set(0, 0, 0);
            camera.lookAt(0, 0, 0);
            controls.update();

            scanFlattenRef.current.value = 0;
            applyDarkModulesImmediate(
              darkMeshRef.current,
              darkMetaRef.current,
              animDummyRef.current,
              opticalModeRef.current,
              0
            );
            if (anamorphicExtrasGroupRef.current) {
              anamorphicExtrasGroupRef.current.visible = true;
              anamorphicExtrasGroupRef.current.scale.set(1, 1, 1);
            }
            if (dioramaCrownsGroupRef.current) {
              dioramaCrownsGroupRef.current.visible = true;
              dioramaCrownsGroupRef.current.scale.set(1, 1, 1);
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
          if (needsRestore) {
            camera.position.copy(prevCamPos);
            controls.target.copy(prevTarget);
            controls.update();
            scanFlattenRef.current.value = prevFlatten;
            heightDirtyRef.current = true;
            if (platter) platter.rotation.y = prevPlatterRotY;
            if (dome) dome.position.y = prevDomeY;
            if (tonearm && prevTonearmRot)
              tonearm.rotation.copy(prevTonearmRot);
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
        if (
          typeof canvas.captureStream !== 'function' ||
          typeof MediaRecorder === 'undefined'
        ) {
          onNotify?.(
            'Video recording is not supported in this browser.',
            'error'
          );
          return;
        }

        const mimeCandidates = [
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm',
        ];
        const mimeType = mimeCandidates.find((m) =>
          MediaRecorder.isTypeSupported(m)
        );
        if (!mimeType) {
          onNotify?.(
            'WebM video recording is not supported in this browser.',
            'error'
          );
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

    const handleToggleHud = () => {
      const next = !localShowHud;
      setLocalShowHud(next);
      onShowScanHudChange?.(next);
    };

    const handleSnapClick = () => {
      if (viewModeRef.current === 'scan') {
        onViewModeChange?.('iso');
      }
      glideToSweetSpot(opticalModeRef.current, matrixSizeRef.current, false);
    };

    const truncatedPayload =
      scanStatus.payload && scanStatus.payload.length > 24
        ? `${scanStatus.payload.slice(0, 22)}...`
        : scanStatus.payload;

    return (
      <div className="relative w-full h-full min-h-[420px] sm:min-h-[500px] overflow-hidden bg-[#09090b]">
        <div ref={containerRef} className="w-full h-full" />

        {/* Real-time Scan Lock HUD Overlay */}
        <canvas
          ref={hudCanvasRef}
          className="pointer-events-none absolute inset-0 w-full h-full z-10"
        />

        {webglError && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-6 text-center bg-[#09090b] text-[#fafafa]">
            <p className="text-sm text-[#a1a1aa]">{webglError}</p>
          </div>
        )}

        {/* Top-left: Floating Live Status Badge */}
        <div className="absolute top-3.5 left-3.5 z-20 max-w-[calc(100%-1.75rem)]">
          {scanStatus.verified ? (
            <div className="inline-flex max-w-full items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium bg-emerald-950/80 text-emerald-300 backdrop-blur-md border border-emerald-400/30 shadow-sm">
              <ShieldCheck className="size-3.5 shrink-0 text-emerald-400" />
              <span className="truncate tabular-nums">
                LIVE 3D SCAN: VERIFIED · {scanStatus.tiltDeg.toFixed(0)}°
                {truncatedPayload ? ` · ${truncatedPayload}` : ''}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSnapClick}
              title="Click to snap back to verified 3D scan angle"
              className="inline-flex max-w-full items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium bg-amber-950/85 text-amber-200 hover:bg-amber-900/90 backdrop-blur-md border border-amber-400/35 shadow-sm transition-colors duration-150 active:scale-[0.98] cursor-pointer text-left"
            >
              <AlertTriangle className="size-3.5 shrink-0 text-amber-400" />
              <span className="truncate">
                UNSCANNABLE · {scanStatus.reason ?? 'Outside scan lock'}
              </span>
            </button>
          )}
        </div>

        {/* Bottom-right: Monochrome Canvas Controls */}
        <div className="absolute bottom-3.5 right-3.5 z-20 flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={handleSnapClick}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium bg-[#111114]/80 text-[#fafafa] hover:bg-[#18181b] backdrop-blur-md border border-white/15 transition-[transform,background-color] duration-150 active:scale-[0.98] cursor-pointer"
          >
            <Crosshair className="size-3.5" />
            <span className="hidden sm:inline">Snap to 3D angle</span>
          </button>

          <button
            type="button"
            onClick={handleToggleHud}
            aria-pressed={localShowHud}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium backdrop-blur-md border transition-[transform,background-color,color] duration-150 active:scale-[0.98] cursor-pointer ${
              localShowHud
                ? 'bg-white text-[#09090b] border-white/20'
                : 'bg-[#111114]/80 text-[#a1a1aa] hover:text-white border-white/12'
            }`}
          >
            {localShowHud ? (
              <Eye className="size-3.5" />
            ) : (
              <EyeOff className="size-3.5" />
            )}
            <span className="hidden md:inline">Scan HUD</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onViewModeChange?.(viewMode === 'scan' ? 'iso' : 'scan')
            }
            aria-pressed={viewMode === 'scan'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium backdrop-blur-md border transition-[transform,background-color,color] duration-150 active:scale-[0.98] cursor-pointer ${
              viewMode === 'scan'
                ? 'bg-white text-[#09090b] border-white/20'
                : 'bg-[#111114]/80 text-[#a1a1aa] hover:text-white border-white/12'
            }`}
          >
            <QrCode className="size-3.5" />
            <span className="hidden sm:inline">2D Flat</span>
          </button>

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
            <RotateCw
              className={`size-3.5 ${
                autoRotate && viewMode === 'iso' ? 'animate-spin' : ''
              }`}
              style={{ animationDuration: '6s' }}
            />
            <span className="hidden md:inline">Auto-rotate</span>
          </button>
        </div>

        {/* Bottom-left: Compact monochrome telemetry indicator */}
        <div className="pointer-events-none absolute bottom-3.5 left-3.5 z-20 flex items-center">
          <div className="rounded-lg px-2.5 py-1 text-[11px] font-medium bg-[#111114]/75 text-[#d4d4d8] backdrop-blur-md border border-white/10 tabular-nums whitespace-nowrap">
            {isRecording
              ? 'Recording 360°...'
              : viewMode === 'scan'
                ? '2D Flat'
                : `${
                    opticalMode === 'anamorphic'
                      ? 'Anamorphic 38°'
                      : 'Diorama 24°'
                  } · ${scanStatus.tiltDeg.toFixed(0)}°`}
          </div>
        </div>
      </div>
    );
  }
);

function appendTaperedFrustum(
  positions: number[],
  normals: number[],
  tx: number,
  ty: number,
  tz: number,
  th: number,
  bx: number,
  by: number,
  bz: number,
  bh: number
) {
  // Top 4 corners (CCW looking from +Y)
  const t0 = [tx - th, ty, tz - th];
  const t1 = [tx + th, ty, tz - th];
  const t2 = [tx + th, ty, tz + th];
  const t3 = [tx - th, ty, tz + th];

  // Bottom 4 corners
  const b0 = [bx - bh, by, bz - bh];
  const b1 = [bx + bh, by, bz - bh];
  const b2 = [bx + bh, by, bz + bh];
  const b3 = [bx - bh, by, bz + bh];

  const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    // Triangle 1: a, b, c
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    // Triangle 2: a, c, d
    positions.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);

    for (let k = 0; k < 6; k++) {
      normals.push(nx, ny, nz);
    }
  };

  // 4 outward-facing side quads (CCW from outside)
  pushQuad(t0, b0, b1, t1); // North (-Z)
  pushQuad(t1, b1, b2, t2); // East (+X)
  pushQuad(t2, b2, b3, t3); // South (+Z)
  pushQuad(t3, b3, b0, t0); // West (-X)
}

function buildDioramaCrownsAndLanterns(
  theme: VoxelTheme,
  size: number,
  darkModules: VoxelModule[],
  depthScale: number,
  denseClusterTops: { x: number; y: number; z: number }[],
  lanternPlacements: { x: number; y: number; z: number; rotY: number }[],
  materials: DioramaMaterialSet,
  dummy: THREE.Object3D
): THREE.Group {
  const group = new THREE.Group();

  // 1. Locate centroids of the three 3x3 finder centers
  const buckets: { sumX: number; sumZ: number; maxY: number; count: number }[] =
    [
      { sumX: 0, sumZ: 0, maxY: 0, count: 0 }, // Top-Left
      { sumX: 0, sumZ: 0, maxY: 0, count: 0 }, // Top-Right
      { sumX: 0, sumZ: 0, maxY: 0, count: 0 }, // Bottom-Left
    ];

  for (const m of darkModules) {
    if (!m.isFinderCenter) continue;
    const h = THREE.MathUtils.clamp(0.46 * depthScale, 0.2, 0.9);
    const bucketIdx =
      m.row < 7 && m.col < 7 ? 0 : m.row < 7 && m.col >= size - 7 ? 1 : 2;
    const b = buckets[bucketIdx];
    b.sumX += m.worldX;
    b.sumZ += m.worldZ;
    b.maxY = Math.max(b.maxY, h);
    b.count += 1;
  }

  const accentMat =
    theme.specialMode === 'solarpunk-citadel'
      ? new THREE.MeshStandardMaterial({
          color: theme.accentGlowColor,
          emissive: theme.accentGlowColor,
          emissiveIntensity: 0.6,
          roughness: 0.3,
        })
      : null;

  for (const b of buckets) {
    if (b.count === 0) continue;
    const cx = b.sumX / b.count;
    const cz = b.sumZ / b.count;
    const baseY = b.maxY;

    const crown = new THREE.Group();
    crown.position.set(cx, baseY, cz);
    crown.scale.y = depthScale;

    if (theme.specialMode === 'kyoto-zen') {
      // Low-profile, ultra-matte dark 2-tier kawara pagoda roof inside the 3x3 finder core
      const tier1 = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.1, 2.5),
        materials.crownMaterial
      );
      tier1.position.y = 0.05;
      tier1.castShadow = true;
      crown.add(tier1);

      const tier2 = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.12, 1.85),
        materials.darkTopMaterial
      );
      tier2.position.y = 0.15;
      tier2.castShadow = true;
      crown.add(tier2);

      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 0.24, 4),
        materials.crownMaterial
      );
      cap.rotation.y = Math.PI * 0.25;
      cap.position.y = 0.28;
      cap.castShadow = true;
      crown.add(cap);
    } else if (theme.specialMode === 'aegean-cliffside') {
      // Sleek low-profile matte cobalt Cycladic dome on a thin matte cobalt base ring
      const baseRing = new THREE.Mesh(
        new THREE.CylinderGeometry(1.18, 1.22, 0.04, 20),
        materials.crownMaterial
      );
      baseRing.position.y = 0.02;
      baseRing.castShadow = true;
      crown.add(baseRing);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(
          1.15,
          20,
          12,
          0,
          Math.PI * 2,
          0,
          Math.PI * 0.5
        ),
        materials.crownMaterial
      );
      dome.scale.set(1, 0.28, 1);
      dome.position.y = 0.002;
      dome.castShadow = true;
      crown.add(dome);
    } else if (theme.specialMode === 'solarpunk-citadel') {
      // Sleek matte obsidian stepped pad; cyan accent sits strictly under the overhang
      if (accentMat) {
        const sideTrim = new THREE.Mesh(
          new THREE.BoxGeometry(2.34, 0.03, 2.34),
          accentMat
        );
        sideTrim.position.y = 0.015;
        crown.add(sideTrim);
      }

      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.1, 2.5),
        materials.crownMaterial
      );
      pad.position.y = 0.07;
      pad.castShadow = true;
      crown.add(pad);

      const hexCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 0.85, 0.16, 6),
        materials.crownMaterial
      );
      hexCap.position.y = 0.2;
      hexCap.castShadow = true;
      crown.add(hexCap);
    } else {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(2.35, 0.12, 2.35),
        materials.crownMaterial
      );
      cap.position.y = 0.06;
      cap.castShadow = true;
      crown.add(cap);
    }

    group.add(crown);
  }

  // 2. Dense interior cluster architectural rooftop caps (neighborCount === 4)
  if (denseClusterTops.length > 0) {
    const capGeo = new THREE.BoxGeometry(0.76, 0.12, 0.76);
    const capMesh = new THREE.InstancedMesh(
      capGeo,
      materials.crownMaterial,
      denseClusterTops.length
    );
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    for (let i = 0; i < denseClusterTops.length; i++) {
      const t = denseClusterTops[i];
      dummy.position.set(t.x, t.y + 0.06, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      capMesh.setMatrixAt(i, dummy.matrix);
    }
    capMesh.instanceMatrix.needsUpdate = true;
    group.add(capMesh);
  }

  // 3. Strictly inset warm glowing wall lanterns on sparse exposed side walls
  if (lanternPlacements.length > 0) {
    const lanternColor =
      theme.specialMode === 'solarpunk-citadel'
        ? '#22d3ee'
        : theme.specialMode === 'aegean-cliffside'
          ? '#fde68a'
          : '#fbbf24';
    const lanternGeo = new THREE.BoxGeometry(0.085, 0.13, 0.032);
    const lanternMat = new THREE.MeshStandardMaterial({
      color: lanternColor,
      emissive: lanternColor,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });
    const lanternMesh = new THREE.InstancedMesh(
      lanternGeo,
      lanternMat,
      lanternPlacements.length
    );
    for (let i = 0; i < lanternPlacements.length; i++) {
      const l = lanternPlacements[i];
      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(0, l.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lanternMesh.setMatrixAt(i, dummy.matrix);
    }
    lanternMesh.instanceMatrix.needsUpdate = true;
    group.add(lanternMesh);
  }

  return group;
}

function applyDarkModulesImmediate(
  darkMesh: THREE.InstancedMesh | null,
  darkMeta: DarkModuleMeta[],
  dummy: THREE.Object3D,
  opticalMode: OpticalMode,
  flatten: number
) {
  if (!darkMesh || darkMeta.length === 0) return;
  const flatHeight = 0.24;
  for (let i = 0; i < darkMeta.length; i++) {
    const m = darkMeta[i];
    if (opticalMode === 'anamorphic') {
      const x = THREE.MathUtils.lerp(m.anamorphicX, m.worldX, flatten);
      const y = THREE.MathUtils.lerp(
        m.anamorphicY - m.anamorphicThickness * 0.5,
        flatHeight * 0.5,
        flatten
      );
      const z = THREE.MathUtils.lerp(m.anamorphicZ, m.worldZ, flatten);
      const sx = THREE.MathUtils.lerp(m.anamorphicScaleXZ, 0.94, flatten);
      const sy = THREE.MathUtils.lerp(
        m.anamorphicThickness,
        flatHeight,
        flatten
      );
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sx, sy, sx);
    } else {
      const h = THREE.MathUtils.lerp(m.dioramaHeight, flatHeight, flatten);
      dummy.position.set(m.worldX + m.offsetX, h * 0.5, m.worldZ + m.offsetZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(m.scaleX, h, m.scaleZ);
    }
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

  const cpGroup = refs.centerpieceGroupRef.current;
  if (cpGroup) {
    gsap.killTweensOf(cpGroup.position);
    gsap.killTweensOf(cpGroup.scale);

    if (specialMode === 'cafe') {
      const targetX = isScan ? size * 0.64 : 0;
      if (refs.immediate) {
        cpGroup.position.x = targetX;
      } else {
        gsap.to(cpGroup.position, {
          x: targetX,
          duration: dur,
          ease: 'power3.out',
        });
      }
    } else if (specialMode === 'origami') {
      if (refs.immediate) {
        cpGroup.scale.set(
          isScan ? 1.22 : 1,
          isScan ? 0.06 : 1,
          isScan ? 1.22 : 1
        );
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

  const platter = refs.platterGroupRef.current;
  if (platter && specialMode === 'vinyl' && isScan) {
    gsap.killTweensOf(platter.rotation);
    const currentY = platter.rotation.y % (Math.PI * 2);
    platter.rotation.y =
      currentY > Math.PI ? currentY - Math.PI * 2 : currentY;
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
  const halfExtent = size * 0.5 + QUIET_ZONE;

  if (specialMode === 'metropolis') {
    const railMat = new THREE.MeshStandardMaterial({
      color: theme.accentGlowColor,
      emissive: theme.accentGlowColor,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const rLen = size + QUIET_ZONE * 2 + 1.4;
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
    const coneHeight = size * 0.48;
    const coneRadius = (size + QUIET_ZONE * 2) * 0.68;
    const coneGeo = new THREE.ConeGeometry(coneRadius, coneHeight, 7);
    const coneMat = new THREE.MeshStandardMaterial({
      color: '#57534e',
      roughness: 0.9,
      flatShading: true,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.rotation.x = Math.PI;
    cone.rotation.y = Math.PI * 0.25;
    cone.position.set(0, -1.25 - coneHeight * 0.5, 0);
    cone.castShadow = true;
    envGroup.add(cone);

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
      cluster.position.set(
        Math.cos(angle) * radius,
        baseY,
        Math.sin(angle) * radius
      );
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
    const cornerOffset = halfExtent + 0.55;
    const corners: [number, number][] = [
      [-cornerOffset, -cornerOffset],
      [cornerOffset, -cornerOffset],
      [-cornerOffset, cornerOffset],
      [cornerOffset, cornerOffset],
    ];
    const postMat = new THREE.MeshStandardMaterial({
      color: '#3f2e4d',
      roughness: 0.8,
    });
    const flameMat = new THREE.MeshBasicMaterial({ color: '#fb923c' });

    for (const [cx, cz] of corners) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 1.8, 0.45),
        postMat
      );
      post.position.set(cx, 0.65, cz);
      envGroup.add(post);

      const flame = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.5, 0.38),
        flameMat
      );
      flame.position.set(cx, 1.75, cz);
      envGroup.add(flame);
      refs.torchFlamesRef.current.push(flame);

      const light = new THREE.PointLight('#f97316', 2.4, 16, 1.6);
      light.position.set(cx, 2.2, cz);
      envGroup.add(light);
      refs.torchLightsRef.current.push(light);
    }

    const knight = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      metalness: 0.45,
      roughness: 0.35,
    });
    const plumeMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.6,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      metalness: 0.5,
      roughness: 0.3,
    });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.65, 0.4),
      steelMat
    );
    body.position.y = 0.45;
    knight.add(body);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.48, 0.48),
      steelMat
    );
    head.position.y = 1.02;
    knight.add(head);

    const plume = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.28, 0.42),
      plumeMat
    );
    plume.position.set(0, 1.35, -0.05);
    knight.add(plume);

    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.5, 0.42),
      goldMat
    );
    shield.position.set(-0.35, 0.5, 0.08);
    knight.add(shield);

    knight.castShadow = true;
    envGroup.add(knight);
    refs.dungeonKnightRef.current = knight;
  }

  if (specialMode === 'zen') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#57534e',
      roughness: 0.85,
      flatShading: true,
    });
    const stoneCoords: [number, number, number][] = [
      [halfExtent - 0.8, halfExtent - 0.8, 0.55],
      [-halfExtent + 0.8, halfExtent - 0.7, 0.42],
      [halfExtent - 0.9, -halfExtent + 0.9, 0.48],
    ];
    for (const [sx, sz, rad] of stoneCoords) {
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(rad, 0),
        stoneMat
      );
      stone.scale.set(1.2, 0.65, 1);
      stone.position.set(sx, 0.14, sz);
      envGroup.add(stone);
    }
  }

  if (specialMode === 'terrarium') {
    const domeRadius = (size + QUIET_ZONE * 2) * 0.62;
    const domeGeo = new THREE.CylinderGeometry(
      domeRadius * 0.52,
      domeRadius,
      size * 0.46,
      6,
      1,
      false
    );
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
    domeGeo.translate(0, size * 0.46 * 0.5 - 0.1, 0);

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
    const armPivot = new THREE.Group();
    const deckRightX = (size + QUIET_ZONE * 2) * 0.5 + 1.4;
    const deckBackZ = -(size + QUIET_ZONE * 2) * 0.42;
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

    const baseCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.25, 0.85, 24),
      darkMat
    );
    baseCylinder.position.set(deckRightX, -0.15, deckBackZ);
    envGroup.add(baseCylinder);

    const weight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.8, 20),
      metalMat
    );
    weight.rotation.x = Math.PI * 0.5;
    weight.position.set(0, 0.1, -1.3);
    armPivot.add(weight);

    const armLen = size * 0.52;
    const wand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, armLen, 12),
      metalMat
    );
    wand.rotation.x = Math.PI * 0.5;
    wand.position.set(-0.35, 0.1, armLen * 0.5 - 0.8);
    wand.rotation.z = 0.08;
    armPivot.add(wand);

    const headshell = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.28, 1.05),
      darkMat
    );
    headshell.position.set(-0.65, 0.02, armLen - 0.7);
    armPivot.add(headshell);

    envGroup.add(armPivot);
    refs.tonearmPivotRef.current = armPivot;
  }

  if (specialMode === 'lunar') {
    const earthGroup = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 20, 16),
      new THREE.MeshStandardMaterial({
        color: '#2563eb',
        roughness: 0.65,
        metalness: 0.1,
        flatShading: true,
      })
    );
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
      const patch = new THREE.Mesh(
        new THREE.IcosahedronGeometry(s, 0),
        landMat
      );
      patch.position.set(px, py, pz);
      earthGroup.add(patch);
    }

    earthGroup.position.set(-size * 0.72, size * 0.58, -size * 0.82);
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
  const bound = size * 0.56 + QUIET_ZONE;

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
        x: (Math.random() - 0.5) * (size + QUIET_ZONE * 1.6),
        y: 1 + Math.random() * 10,
        z: (Math.random() - 0.5) * (size + QUIET_ZONE * 1.6),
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
        x: (Math.random() - 0.5) * (size + QUIET_ZONE * 1.6),
        y: 0.5 + Math.random() * 12,
        z: (Math.random() - 0.5) * (size + QUIET_ZONE * 1.6),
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
