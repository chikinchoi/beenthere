import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Bike,
  Car,
  Compass,
  Globe,
  Moon,
  Pause,
  Plane,
  Play,
  RotateCcw,
  Ship,
  Sparkles,
  Sun,
  Sunrise,
  Train,
} from 'lucide-react';
import {
  createAirplaneModel,
  createBicycleModel,
  createCarModel,
  createCatModel,
  createEarthTexture,
  createFerryModel,
  createOrizuruModel,
  createPumpkinModel,
  createShinkansenModel,
  latLngToVector3,
} from '../lib/threeModels';
import type { Trip } from '../types/travel';

type StageMode = 'diorama' | 'globe';
type LightingMode = 'day' | 'sunset' | 'night';

interface JourneyStage3DProps {
  trip: Trip;
  allTrips: Trip[];
  activeDay: number;
  onSelectDay: (dayNumber: number) => void;
  onFocusStopByNode?: (nodeId: string) => void;
}

interface CameraPreset {
  azimuth: number;
  polar: number;
  radius: number;
  target: [number, number, number];
}

const DIORAMA_DAY_CAMERAS: Record<number, CameraPreset> = {
  0: { azimuth: 0.42, polar: 1.02, radius: 13.8, target: [0, 0.3, 0] },
  1: { azimuth: 0.65, polar: 1.0, radius: 9.2, target: [-3.4, 0.6, 0.2] },
  2: { azimuth: 0.85, polar: 1.04, radius: 8.6, target: [-4.5, 0.4, 1.5] },
  3: { azimuth: 0.25, polar: 0.98, radius: 7.4, target: [-0.2, 0.65, -0.4] },
  4: { azimuth: -0.25, polar: 0.96, radius: 8.6, target: [3.2, 0.45, 0.5] },
  5: { azimuth: -0.55, polar: 0.95, radius: 7.6, target: [3.9, 0.45, 1.85] },
  6: { azimuth: 0.55, polar: 1.02, radius: 11.8, target: [-1.8, 0.7, -0.6] },
};

const LIGHTING_PALETTES: Record<
  LightingMode,
  {
    bgTop: string;
    fogColor: string;
    sunColor: string;
    sunIntensity: number;
    ambientColor: string;
    ambientIntensity: number;
    waterColor: string;
    sunPos: [number, number, number];
  }
> = {
  day: {
    bgTop: '#DCEBF5',
    fogColor: '#DCEBF5',
    sunColor: '#FFF9ED',
    sunIntensity: 1.85,
    ambientColor: '#C9DFEE',
    ambientIntensity: 0.95,
    waterColor: '#2B859C',
    sunPos: [10, 14, 8],
  },
  sunset: {
    bgTop: '#F4C9A4',
    fogColor: '#F3C09A',
    sunColor: '#FF9852',
    sunIntensity: 2.1,
    ambientColor: '#9E6E7D',
    ambientIntensity: 0.8,
    waterColor: '#295F7A',
    sunPos: [-12, 5.5, 9],
  },
  night: {
    bgTop: '#0F1B33',
    fogColor: '#0F1B33',
    sunColor: '#8FB8FF',
    sunIntensity: 0.95,
    ambientColor: '#2B3E66',
    ambientIntensity: 0.75,
    waterColor: '#13314A',
    sunPos: [6, 12, -8],
  },
};

export function JourneyStage3D({
  trip,
  allTrips,
  activeDay,
  onSelectDay,
  onFocusStopByNode,
}: JourneyStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [stageMode, setStageMode] = useState<StageMode>(trip.hasSetoDiorama ? 'diorama' : 'globe');
  const [lighting, setLighting] = useState<LightingMode>('sunset');
  const [isPlayingTour, setIsPlayingTour] = useState(false);
  const [flightLegIndex, setFlightLegIndex] = useState(0);
  const [showFunnyCaptions, setShowFunnyCaptions] = useState(true);
  const [activeLandmarkTip, setActiveLandmarkTip] = useState<string | null>(null);

  // Sync stage mode when switching to a trip without Seto diorama
  useEffect(() => {
    if (!trip.hasSetoDiorama && stageMode === 'diorama') {
      setStageMode('globe');
    }
  }, [trip.id, trip.hasSetoDiorama, stageMode]);

  // Auto-advance 6-day tour movie when playing
  useEffect(() => {
    if (!isPlayingTour || trip.days.length === 0) return;
    const timer = window.setInterval(() => {
      onSelectDay(activeDay >= trip.days.length ? 1 : activeDay + 1);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [isPlayingTour, activeDay, trip.days.length, onSelectDay]);

  // Refs to allow live camera/lighting updates inside RAF loop without rebuilding WebGL
  const activeDayRef = useRef(activeDay);
  activeDayRef.current = activeDay;
  const lightingRef = useRef(lighting);
  lightingRef.current = lighting;
  const flightLegRef = useRef(flightLegIndex);
  flightLegRef.current = flightLegIndex;
  const resetSignalRef = useRef(0);

  const triggerResetCamera = () => {
    resetSignalRef.current += 1;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 460;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Orbit controller state (spherical coordinates)
    const orbit = {
      azimuth: stageMode === 'diorama' ? 0.42 : 0.6,
      polar: stageMode === 'diorama' ? 1.02 : 1.15,
      radius: stageMode === 'diorama' ? 13.8 : 7.6,
      target: new THREE.Vector3(0, 0.3, 0),
      goalAzimuth: stageMode === 'diorama' ? 0.42 : 0.6,
      goalPolar: stageMode === 'diorama' ? 1.02 : 1.15,
      goalRadius: stageMode === 'diorama' ? 13.8 : 7.6,
      goalTarget: new THREE.Vector3(0, 0.3, 0),
      dragging: false,
      lastX: 0,
      lastY: 0,
      userHasOrbited: false,
      lastDayApplied: -1,
      lastResetSeen: resetSignalRef.current,
    };

    // Lights
    const ambientLight = new THREE.AmbientLight('#C9DFEE', 0.95);
    scene.add(ambientLight);
    const hemiLight = new THREE.HemisphereLight('#FFF5E4', '#1E3A5F', 0.55);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight('#FFF9ED', 1.85);
    sunLight.position.set(10, 14, 8);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 40;
    sunLight.shadow.camera.left = -10;
    sunLight.shadow.camera.right = 10;
    sunLight.shadow.camera.top = 10;
    sunLight.shadow.camera.bottom = -10;
    scene.add(sunLight);

    const clickableTargets: { mesh: THREE.Object3D; nodeId: string; tip: string }[] = [];
    const cleanupDisposables: Array<{ dispose: () => void }> = [];

    // Helper: create floating soft clouds
    const cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#FFFDF8',
      roughness: 0.95,
      transparent: true,
      opacity: 0.82,
    });

    // Stars for night mode / globe
    const starGeo = new THREE.BufferGeometry();
    const starCount = 320;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 34 + Math.random() * 26;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 3;
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: '#FFF7E6', size: 0.16, transparent: true, opacity: 0.7 });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);
    cleanupDisposables.push(starGeo, starMat);

    // Mode-specific scene builders
    let updateScene: (elapsed: number, dt: number) => void = () => {};

    if (stageMode === 'diorama') {
      // =====================================================
      // MODE A: SETO INLAND SEA 3D LIVING MINIATURE DIORAMA
      // =====================================================

      // Animated Sea Base
      const waterGeo = new THREE.PlaneGeometry(24, 15, 42, 26);
      waterGeo.rotateX(-Math.PI / 2);
      const waterBaseY = Float32Array.from(
        Array.from({ length: waterGeo.attributes.position.count }, (_, idx) => waterGeo.attributes.position.getY(idx)),
      );
      const waterMat = new THREE.MeshStandardMaterial({
        color: '#2B859C',
        roughness: 0.28,
        metalness: 0.18,
        flatShading: true,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.receiveShadow = true;
      scene.add(waterMesh);
      cleanupDisposables.push(waterGeo, waterMat);

      // Wooden atlas plinth rim beneath the sea
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(24.4, 0.75, 15.4),
        new THREE.MeshStandardMaterial({ color: '#26344B', roughness: 0.7 }),
      );
      plinth.position.set(0, -0.45, 0);
      scene.add(plinth);

      // Stylized Landmasses (Hiroshima Mainland, Otake/Simose, Onomichi Hills, Okayama/Uno, Naoshima Island)
      const landMat = new THREE.MeshStandardMaterial({ color: '#6E9B6E', roughness: 0.85, flatShading: true });
      const hillMat = new THREE.MeshStandardMaterial({ color: '#517E56', roughness: 0.88, flatShading: true });
      const sandMat = new THREE.MeshStandardMaterial({ color: '#E8D9B5', roughness: 0.9 });

      const addIslandBlock = (
        x: number,
        z: number,
        rx: number,
        rz: number,
        h: number,
        mat: THREE.Material = landMat,
      ) => {
        const beach = new THREE.Mesh(new THREE.CylinderGeometry(rx * 1.07, rx * 1.12, 0.16, 12), sandMat);
        beach.scale.set(1, 1, rz / rx);
        beach.position.set(x, 0.06, z);
        beach.receiveShadow = true;
        scene.add(beach);

        const body = new THREE.Mesh(new THREE.CylinderGeometry(rx * 0.94, rx, h, 12), mat);
        body.scale.set(1, 1, rz / rx);
        body.position.set(x, h / 2 + 0.08, z);
        body.castShadow = true;
        body.receiveShadow = true;
        scene.add(body);
      };

      // Hiroshima & Airport mainland (West-North)
      addIslandBlock(-4.4, -0.6, 2.7, 2.1, 0.45);
      addIslandBlock(-2.0, -1.7, 1.9, 1.3, 0.65, hillMat); // HIJ Airport plateau
      // Otake / Simose Art Museum peninsula (Southwest)
      addIslandBlock(-5.6, 2.1, 1.35, 1.15, 0.35);
      // Onomichi Hills (Center)
      addIslandBlock(0.1, -0.6, 1.85, 1.45, 0.5);
      const senkojiHill = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.3, 8), hillMat);
      senkojiHill.position.set(0.15, 1.05, -1.05);
      senkojiHill.castShadow = true;
      scene.add(senkojiHill);
      // Okayama & Uno Port (Northeast)
      addIslandBlock(3.6, -1.65, 2.1, 1.45, 0.48);
      addIslandBlock(3.9, 0.05, 0.95, 0.72, 0.32); // Uno Port headland
      // Naoshima Art Island (Southeast)
      addIslandBlock(4.1, 2.45, 1.65, 1.35, 0.42);
      const naoshimaHill = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.62, 7), hillMat);
      naoshimaHill.position.set(4.5, 0.72, 2.75);
      scene.add(naoshimaHill);

      // Cute miniature trees scattered on hills
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#6B4E3D', roughness: 0.9 });
      const foliageMat = new THREE.MeshStandardMaterial({ color: '#3E6B48', roughness: 0.85, flatShading: true });
      const treeCoords: [number, number, number][] = [
        [-5.2, 0.55, -1.5], [-4.8, 0.55, -1.8], [-0.4, 0.85, -1.3], [0.7, 0.78, -1.1],
        [4.7, 0.55, 2.3], [3.5, 0.5, 2.9], [2.8, 0.55, -2.0], [-5.9, 0.45, 1.7],
      ];
      for (const [tx, ty, tz] of treeCoords) {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.18, 6), trunkMat);
        trunk.position.y = 0.09;
        const crown = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 6), foliageMat);
        crown.position.y = 0.28;
        crown.castShadow = true;
        tree.add(trunk, crown);
        tree.position.set(tx, ty, tz);
        scene.add(tree);
      }

      // === LANDMARK 1: Hiroshima Orizuru Tower + Animated Paper Crane ===
      const hiroshimaGroup = new THREE.Group();
      hiroshimaGroup.position.set(-4.0, 0.53, -0.2);
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.92, 0.46),
        new THREE.MeshStandardMaterial({ color: '#E8E3D9', roughness: 0.35 }),
      );
      tower.position.y = 0.46;
      tower.castShadow = true;
      const towerWoodDeck = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.1, 0.52),
        new THREE.MeshStandardMaterial({ color: '#C68B59', roughness: 0.65 }),
      );
      towerWoodDeck.position.y = 0.94;
      hiroshimaGroup.add(tower, towerWoodDeck);
      const crane = createOrizuruModel();
      crane.group.position.set(0, 1.38, 0);
      crane.group.scale.setScalar(0.88);
      hiroshimaGroup.add(crane.group);
      scene.add(hiroshimaGroup);
      clickableTargets.push({
        mesh: hiroshimaGroup,
        nodeId: 'hiroshima',
        tip: 'Hiroshima — Orizuru Tower, Okonomiyaki Mitchan & b hotel Neko Yard (HK$1,374.16)',
      });

      // === LANDMARK 2: Hiroshima Airport (HIJ) Runway ===
      const hijGroup = new THREE.Group();
      hijGroup.position.set(-2.0, 0.74, -1.7);
      const runway = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.04, 0.42),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 }),
      );
      runway.rotation.y = 0.15;
      hijGroup.add(runway);
      // Runway centerline dashes
      for (let i = -3; i <= 3; i++) {
        const dash = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.045, 0.04),
          new THREE.MeshBasicMaterial({ color: '#F8FAFC' }),
        );
        dash.position.set(i * 0.24, 0.01, -i * 0.036);
        dash.rotation.y = 0.15;
        hijGroup.add(dash);
      }
      const atcTower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 0.44, 8),
        new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.4 }),
      );
      atcTower.position.set(-0.55, 0.22, -0.35);
      hijGroup.add(atcTower);
      scene.add(hijGroup);
      clickableTargets.push({
        mesh: hijGroup,
        nodeId: 'hij',
        tip: 'HIJ Hiroshima Airport — HK Express UO flights (HK$6,644 total incl. seats)',
      });

      // === LANDMARK 3: Simose Art Museum Movable Colored Glass Cubes ===
      const simoseGroup = new THREE.Group();
      simoseGroup.position.set(-5.3, 0.43, 2.0);
      const pool = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 0.06, 0.85),
        new THREE.MeshStandardMaterial({ color: '#5CC4D6', roughness: 0.12, metalness: 0.45 }),
      );
      simoseGroup.add(pool);
      const cubeColors = ['#E63946', '#F4A261', '#2A9D8F', '#E9C46A', '#457B9D', '#D95D39'];
      cubeColors.forEach((hex, idx) => {
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.2, 0.18),
          new THREE.MeshStandardMaterial({ color: hex, roughness: 0.22, metalness: 0.15 }),
        );
        cube.position.set(-0.52 + idx * 0.21, 0.14, (idx % 2 === 0 ? -0.14 : 0.14));
        cube.castShadow = true;
        simoseGroup.add(cube);
      });
      scene.add(simoseGroup);
      clickableTargets.push({
        mesh: simoseGroup,
        nodeId: 'simose',
        tip: 'Day 2: 下瀨美術館 Simose Art Museum — Shigeru Ban’s floating colored glass galleries!',
      });

      // === LANDMARK 4: Onomichi Senkoji Ropeway + Cute Sitting Cat ===
      const onomichiGroup = new THREE.Group();
      onomichiGroup.position.set(0.15, 0.56, -0.55);
      // Cute Onomichi townhouses
      const houseColors = ['#FAF3E0', '#E8D5B7', '#D9A773'];
      for (let i = 0; i < 4; i++) {
        const house = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.22, 0.22),
          new THREE.MeshStandardMaterial({ color: houseColors[i % 3], roughness: 0.7 }),
        );
        house.position.set(-0.55 + i * 0.34, 0.11, 0.48);
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(0.2, 0.14, 4),
          new THREE.MeshStandardMaterial({ color: '#3B4252', roughness: 0.8 }),
        );
        roof.rotation.y = Math.PI / 4;
        roof.position.set(house.position.x, 0.28, house.position.z);
        onomichiGroup.add(house, roof);
      }
      // Ropeway cable + animated cable car
      const ropeStart = new THREE.Vector3(-0.35, 0.22, 0.45);
      const ropeEnd = new THREE.Vector3(0.0, 1.15, -0.45);
      const ropeGeo = new THREE.BufferGeometry().setFromPoints([ropeStart, ropeEnd]);
      const ropeLine = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: '#334155' }));
      onomichiGroup.add(ropeLine);
      cleanupDisposables.push(ropeGeo);

      const cableCar = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.14, 0.22),
        new THREE.MeshStandardMaterial({ color: '#E05A36', roughness: 0.35 }),
      );
      onomichiGroup.add(cableCar);

      // Cute Onomichi Cat perched on hillside!
      const cat = createCatModel();
      cat.group.position.set(0.58, 0.12, 0.15);
      cat.group.scale.setScalar(1.05);
      onomichiGroup.add(cat.group);

      scene.add(onomichiGroup);
      clickableTargets.push({
        mesh: onomichiGroup,
        nodeId: 'onomichi',
        tip: 'Day 3: Onomichi — Senkoji Ropeway, Cat Alley 🐈, ONOMICHI U2 & Lemonsea (HK$1,111)',
      });

      // === LANDMARK 5: Okayama Nissan Return + Red Gas Sign + Uno Port ===
      const okayamaGroup = new THREE.Group();
      okayamaGroup.position.set(3.55, 0.56, -1.55);
      const stationBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.34, 0.44),
        new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.4 }),
      );
      stationBox.position.y = 0.17;
      stationBox.castShadow = true;
      okayamaGroup.add(stationBox);
      // Red gas pump Easter egg!
      const pump = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.3, 0.14),
        new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.3 }),
      );
      pump.position.set(-0.62, 0.15, 0.15);
      okayamaGroup.add(pump);
      scene.add(okayamaGroup);
      clickableTargets.push({
        mesh: okayamaGroup,
        nodeId: 'okayama',
        tip: 'Day 4: Nissan Rent a Car Return (HK$2,925) — Filled RED Regular gas, NOT Green Diesel! ⛽',
      });

      // === LANDMARK 6: Naoshima Yellow Pumpkin + Red Pumpkin + Chichu Concrete ===
      const naoshimaGroup = new THREE.Group();
      naoshimaGroup.position.set(4.1, 0.5, 2.45);
      // Yellow Pumpkin on mini pier
      const jetty = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.08, 0.82),
        new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.8 }),
      );
      jetty.position.set(0.92, -0.25, 0.55);
      jetty.rotation.y = 0.5;
      naoshimaGroup.add(jetty);

      const yellowPumpkin = createPumpkinModel(true);
      yellowPumpkin.position.set(1.08, -0.22, 0.82);
      yellowPumpkin.scale.setScalar(1.05);
      naoshimaGroup.add(yellowPumpkin);

      const redPumpkin = createPumpkinModel(false);
      redPumpkin.position.set(-0.95, 0.02, -0.58);
      redPumpkin.scale.setScalar(0.85);
      naoshimaGroup.add(redPumpkin);

      // Chichu Art Museum geometric concrete triangle courtyard
      const chichuBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.48, 0.16, 3),
        new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.65 }),
      );
      chichuBase.position.set(-0.1, 0.12, 0.32);
      chichuBase.castShadow = true;
      naoshimaGroup.add(chichuBase);

      scene.add(naoshimaGroup);
      clickableTargets.push({
        mesh: naoshimaGroup,
        nodeId: 'naoshima',
        tip: 'Days 4–5: Naoshima — Yellow & Red Pumpkins 🎃, Chichu, Minamidera, Benesse & MY LODGE (HK$3,309)',
      });

      // === SCENIC ROAD & RAIL CURVES ===
      const driveCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.0, 0.57, -0.05),
        new THREE.Vector3(-5.1, 0.46, 1.55),
        new THREE.Vector3(-3.6, 0.57, -0.35),
        new THREE.Vector3(-1.8, 0.65, -0.75),
        new THREE.Vector3(0.15, 0.58, -0.05),
        new THREE.Vector3(1.85, 0.48, -0.9),
        new THREE.Vector3(3.2, 0.58, -1.45),
      ]);
      const roadGeo = new THREE.TubeGeometry(driveCurve, 64, 0.055, 6, false);
      const roadMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
      scene.add(new THREE.Mesh(roadGeo, roadMat));
      cleanupDisposables.push(roadGeo, roadMat);

      const railCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(3.4, 0.65, -1.85),
        new THREE.Vector3(1.1, 0.72, -1.95),
        new THREE.Vector3(-1.4, 0.75, -1.45),
        new THREE.Vector3(-3.7, 0.62, -0.55),
      ]);
      const railGeo = new THREE.TubeGeometry(railCurve, 44, 0.032, 6, false);
      const railMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.4, metalness: 0.6 });
      scene.add(new THREE.Mesh(railGeo, railMat));
      cleanupDisposables.push(railGeo, railMat);

      const ferryCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(3.75, 0.14, 0.65),
        new THREE.Vector3(3.55, 0.14, 1.28),
        new THREE.Vector3(3.35, 0.14, 1.85),
      ]);

      const bikeCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(3.3, 0.52, 2.05),
          new THREE.Vector3(4.15, 0.52, 1.75),
          new THREE.Vector3(4.95, 0.52, 2.35),
          new THREE.Vector3(4.55, 0.52, 3.08),
          new THREE.Vector3(3.55, 0.52, 2.95),
        ],
        true,
      );

      const flightArcCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-9.5, 4.4, 5.2),
        new THREE.Vector3(-6.2, 3.9, 1.8),
        new THREE.Vector3(-3.4, 2.2, -0.6),
        new THREE.Vector3(-2.0, 0.95, -1.7),
      ]);
      const arcPoints = flightArcCurve.getPoints(48);
      const arcLineGeo = new THREE.BufferGeometry().setFromPoints(arcPoints);
      const arcLineMat = new THREE.LineDashedMaterial({
        color: '#D95D39',
        dashSize: 0.28,
        gapSize: 0.16,
        transparent: true,
        opacity: 0.75,
      });
      const arcLine = new THREE.Line(arcLineGeo, arcLineMat);
      arcLine.computeLineDistances();
      scene.add(arcLine);
      cleanupDisposables.push(arcLineGeo, arcLineMat);

      // === 5 ANIMATED 3D VEHICLES ===
      const plane = createAirplaneModel('#7B3FE4');
      plane.group.scale.setScalar(0.85);
      scene.add(plane.group);

      const car = createCarModel('#D95D39');
      car.group.scale.setScalar(0.75);
      scene.add(car.group);

      const ferry = createFerryModel();
      ferry.group.scale.setScalar(0.78);
      scene.add(ferry.group);

      const bike = createBicycleModel();
      bike.group.scale.setScalar(0.85);
      scene.add(bike.group);

      const shinkansen = createShinkansenModel();
      shinkansen.scale.setScalar(0.76);
      scene.add(shinkansen);

      // Floating clouds
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Group();
        for (let j = 0; j < 3; j++) {
          const s = new THREE.Mesh(new THREE.SphereGeometry(0.32 + (j === 1 ? 0.14 : 0), 10, 8), cloudMat);
          s.position.set((j - 1) * 0.34, j === 1 ? 0.08 : 0, 0);
          puff.add(s);
        }
        puff.position.set(-7 + i * 2.9, 3.5 + (i % 3) * 0.45, -3.5 + (i % 2) * 5.8);
        cloudGroup.add(puff);
      }
      scene.add(cloudGroup);

      updateScene = (elapsed: number, dt: number) => {
        const pal = LIGHTING_PALETTES[lightingRef.current];
        scene.background = new THREE.Color(pal.bgTop);
        scene.fog = new THREE.FogExp2(pal.fogColor, 0.021);
        sunLight.color.set(pal.sunColor);
        sunLight.intensity = pal.sunIntensity;
        sunLight.position.set(...pal.sunPos);
        ambientLight.color.set(pal.ambientColor);
        ambientLight.intensity = pal.ambientIntensity;
        waterMat.color.set(pal.waterColor);
        stars.visible = lightingRef.current === 'night';

        // Animate ocean waves gently
        const pos = waterGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vz = pos.getZ(i);
          const wave = Math.sin(vx * 0.75 + elapsed * 1.45) * 0.05 + Math.cos(vz * 0.9 + elapsed * 1.1) * 0.04;
          pos.setY(i, waterBaseY[i] + wave);
        }
        pos.needsUpdate = true;
        waterGeo.computeVertexNormals();

        // Day-driven camera goal when day changes or reset triggered
        const currentDay = activeDayRef.current;
        if (orbit.lastDayApplied !== currentDay || orbit.lastResetSeen !== resetSignalRef.current) {
          const preset = DIORAMA_DAY_CAMERAS[currentDay] ?? DIORAMA_DAY_CAMERAS[0];
          orbit.goalAzimuth = preset.azimuth;
          orbit.goalPolar = preset.polar;
          orbit.goalRadius = preset.radius;
          orbit.goalTarget.set(...preset.target);
          orbit.lastDayApplied = currentDay;
          orbit.lastResetSeen = resetSignalRef.current;
          orbit.userHasOrbited = false;
        }

        // Subtle idle drift if user hasn't dragged
        if (!orbit.dragging && !orbit.userHasOrbited) {
          orbit.goalAzimuth += dt * 0.035;
        }

        // 1. Airplane flying in (Days 1–5) or taking off back to HKG (Day 6)
        const rawT = (elapsed * 0.14) % 1;
        const planeT = currentDay === 6 ? 1 - rawT : rawT;
        const planePos = flightArcCurve.getPointAt(planeT);
        const planeAhead = flightArcCurve.getPointAt(
          currentDay === 6 ? Math.max(0, planeT - 0.015) : Math.min(1, planeT + 0.015),
        );
        plane.group.position.copy(planePos);
        plane.group.lookAt(planeAhead);
        plane.group.rotateZ(Math.sin(elapsed * 2) * 0.08);
        const blink = Math.sin(elapsed * 7) > 0;
        plane.navLightLeft.visible = blink;
        plane.navLightRight.visible = blink;

        // 2. Nissan Kicks driving along coastal highway
        const carT = (elapsed * 0.085) % 1;
        const carPos = driveCurve.getPointAt(carT);
        const carNext = driveCurve.getPointAt((carT + 0.01) % 1);
        car.group.position.copy(carPos);
        car.group.lookAt(carNext);
        car.wheels.forEach((w) => {
          w.rotation.x += dt * 9;
        });

        // 3. Seto Ferry sailing back and forth between Uno Port & Naoshima
        const ferryPing = (Math.sin(elapsed * 0.55) + 1) * 0.5;
        const ferryPos = ferryCurve.getPointAt(ferryPing);
        const ferryDir = Math.cos(elapsed * 0.55) >= 0 ? 1 : -1;
        const ferryNext = ferryCurve.getPointAt(Math.min(1, Math.max(0, ferryPing + ferryDir * 0.02)));
        ferry.group.position.copy(ferryPos);
        ferry.group.position.y += Math.sin(elapsed * 3.1) * 0.035;
        ferry.group.lookAt(ferryNext);
        ferry.group.rotation.z += Math.sin(elapsed * 2.4) * 0.05;
        ferry.puffs.forEach((puff, idx) => {
          const cycle = (elapsed * 0.9 + idx * 0.25) % 1;
          puff.position.y = 0.55 + cycle * 0.45;
          puff.position.z = -0.2 - cycle * 0.26;
          puff.scale.setScalar(0.6 + cycle * 1.15);
          (puff.material as THREE.MeshStandardMaterial).opacity = (1 - cycle) * 0.72;
        });

        // 4. e-Bike zipping around Naoshima
        const bikeT = (elapsed * 0.16) % 1;
        const bikePos = bikeCurve.getPointAt(bikeT);
        const bikeNext = bikeCurve.getPointAt((bikeT + 0.01) % 1);
        bike.group.position.copy(bikePos);
        bike.group.lookAt(bikeNext);
        bike.wheels.forEach((w) => {
          w.rotation.x += dt * 11;
        });

        // 5. Shinkansen bullet train gliding back from Okayama → Hiroshima
        const railT = (elapsed * 0.22) % 1;
        const railPos = railCurve.getPointAt(railT);
        const railNext = railCurve.getPointAt(Math.min(1, railT + 0.02));
        shinkansen.position.copy(railPos);
        shinkansen.lookAt(railNext);

        // Animated Orizuru crane wings
        crane.group.position.y = 1.38 + Math.sin(elapsed * 2.6) * 0.08;
        crane.group.rotation.y = elapsed * 0.5;
        const flap = Math.sin(elapsed * 4.2) * 0.42;
        crane.leftWing.rotation.z = -flap;
        crane.rightWing.rotation.z = flap;

        // Animated Onomichi ropeway & cat tail!
        const ropeT = (Math.sin(elapsed * 0.8) + 1) * 0.5;
        cableCar.position.lerpVectors(ropeStart, ropeEnd, ropeT);
        cableCar.position.y -= 0.09;
        cat.tail.rotation.z = Math.sin(elapsed * 3.8) * 0.35;

        // Gentle pumpkin bob & cloud drift
        yellowPumpkin.rotation.y = Math.sin(elapsed * 0.7) * 0.18;
        cloudGroup.children.forEach((c, idx) => {
          c.position.x += dt * (0.14 + (idx % 2) * 0.06);
          if (c.position.x > 10.5) c.position.x = -10.5;
        });
      };
    } else {
      // =====================================================
      // MODE B: 3D FLIGHT GLOBE (HKG ↔ HIJ + ALL TRIPS!)
      // =====================================================
      const globeRadius = 2.65;
      const earthTex = createEarthTexture();
      cleanupDisposables.push(earthTex);

      const globeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(globeRadius, 64, 48),
        new THREE.MeshStandardMaterial({
          map: earthTex,
          roughness: 0.78,
          metalness: 0.06,
        }),
      );
      scene.add(globeMesh);

      // Soft atmospheric halo ring
      const atmoMesh = new THREE.Mesh(
        new THREE.SphereGeometry(globeRadius * 1.045, 48, 36),
        new THREE.MeshBasicMaterial({
          color: '#6BB8D9',
          transparent: true,
          opacity: 0.14,
          side: THREE.BackSide,
        }),
      );
      scene.add(atmoMesh);

      // Secondary arcs for other saved trips (if any)
      allTrips
        .filter((t) => t.id !== trip.id && t.flights.length > 0)
        .forEach((otherTrip) => {
          const leg = otherTrip.flights[0];
          const p1 = latLngToVector3(leg.from.lat, leg.from.lng, globeRadius + 0.02);
          const p2 = latLngToVector3(leg.to.lat, leg.to.lng, globeRadius + 0.02);
          const mid = p1.clone().add(p2).multiplyScalar(0.5).normalize().multiplyScalar(globeRadius + 0.55);
          const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
          const g = new THREE.BufferGeometry().setFromPoints(curve.getPoints(36));
          const m = new THREE.LineBasicMaterial({ color: '#94A3B8', transparent: true, opacity: 0.45 });
          scene.add(new THREE.Line(g, m));
          cleanupDisposables.push(g, m);
        });

      // Active trip primary flight leg
      const primaryLeg = trip.flights[0];
      const fromPos = primaryLeg
        ? latLngToVector3(primaryLeg.from.lat, primaryLeg.from.lng, globeRadius + 0.025)
        : latLngToVector3(22.308, 113.9185, globeRadius + 0.025);
      const toPos = primaryLeg
        ? latLngToVector3(primaryLeg.to.lat, primaryLeg.to.lng, globeRadius + 0.025)
        : latLngToVector3(34.4361, 132.9194, globeRadius + 0.025);

      const distBetween = fromPos.distanceTo(toPos);
      const arcLift = Math.min(1.35, Math.max(0.45, distBetween * 0.42));
      const midVec = fromPos
        .clone()
        .add(toPos)
        .multiplyScalar(0.5)
        .normalize()
        .multiplyScalar(globeRadius + arcLift);

      const flightCurve = new THREE.QuadraticBezierCurve3(fromPos, midVec, toPos);
      const tubeGeo = new THREE.TubeGeometry(flightCurve, 64, 0.022, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: '#D95D39',
        emissive: '#D95D39',
        emissiveIntensity: 0.45,
        roughness: 0.3,
      });
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));
      cleanupDisposables.push(tubeGeo, tubeMat);

      // Pulsing beacons at Origin & Destination
      const beaconGeo = new THREE.SphereGeometry(0.068, 14, 14);
      const fromBeacon = new THREE.Mesh(
        beaconGeo,
        new THREE.MeshBasicMaterial({ color: '#2A7B76' }),
      );
      fromBeacon.position.copy(fromPos);
      scene.add(fromBeacon);

      const toBeacon = new THREE.Mesh(
        beaconGeo,
        new THREE.MeshBasicMaterial({ color: '#F4C95D' }),
      );
      toBeacon.position.copy(toPos);
      scene.add(toBeacon);

      const pulseRingGeo = new THREE.RingGeometry(0.08, 0.125, 24);
      const pulseRingMat = new THREE.MeshBasicMaterial({
        color: '#F4C95D',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
      pulseRing.position.copy(toPos.clone().normalize().multiplyScalar(globeRadius + 0.03));
      pulseRing.lookAt(toPos.clone().multiplyScalar(2));
      scene.add(pulseRing);
      cleanupDisposables.push(beaconGeo, pulseRingGeo, pulseRingMat);

      // Detailed 3D Jet flying along the globe arc!
      const globePlane = createAirplaneModel('#7B3FE4');
      globePlane.group.scale.setScalar(0.32);
      scene.add(globePlane.group);

      // Frame camera directly over the midpoint of the flight arc (East Asia!)
      const focusDir = midVec.clone().normalize();
      const focusRadius = 5.45;
      const focusAz = Math.atan2(focusDir.x, focusDir.z);
      const focusPol = Math.acos(THREE.MathUtils.clamp(focusDir.y, -0.95, 0.95));
      orbit.azimuth = focusAz;
      orbit.polar = focusPol;
      orbit.radius = focusRadius;
      orbit.goalAzimuth = focusAz;
      orbit.goalPolar = focusPol;
      orbit.goalRadius = focusRadius;
      orbit.target.set(0, 0, 0);
      orbit.goalTarget.set(0, 0, 0);

      updateScene = (elapsed: number) => {
        scene.background = new THREE.Color('#0E1B2E');
        scene.fog = null;
        sunLight.color.set('#FFF8EB');
        sunLight.intensity = 1.9;
        sunLight.position.set(10, 8, 10);
        ambientLight.color.set('#9DC3E6');
        ambientLight.intensity = 0.88;
        stars.visible = true;

        if (orbit.lastResetSeen !== resetSignalRef.current) {
          orbit.goalAzimuth = focusAz;
          orbit.goalPolar = focusPol;
          orbit.goalRadius = focusRadius;
          orbit.goalTarget.set(0, 0, 0);
          orbit.lastResetSeen = resetSignalRef.current;
          orbit.userHasOrbited = false;
        }

        const isReturn = flightLegRef.current === 1;
        const rawT = (elapsed * 0.2) % 1;
        const t = isReturn ? 1 - rawT : rawT;
        const p = flightCurve.getPointAt(t);
        const aheadT = isReturn ? Math.max(0.001, t - 0.015) : Math.min(0.999, t + 0.015);
        const ahead = flightCurve.getPointAt(aheadT);

        globePlane.group.position.copy(p);
        const upVec = p.clone().normalize();
        globePlane.group.up.copy(upVec);
        globePlane.group.lookAt(ahead);

        const pulse = 1 + ((elapsed * 1.4) % 1) * 1.5;
        pulseRing.scale.setScalar(pulse);
        pulseRingMat.opacity = Math.max(0, 0.9 - ((elapsed * 1.4) % 1) * 0.9);
      };
    }

    // Pointer orbit + raycast click interaction
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      orbit.dragging = true;
      orbit.userHasOrbited = true;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!orbit.dragging) return;
      const dx = e.clientX - orbit.lastX;
      const dy = e.clientY - orbit.lastY;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      orbit.goalAzimuth -= dx * 0.0065;
      orbit.goalPolar = THREE.MathUtils.clamp(orbit.goalPolar - dy * 0.0055, 0.35, 1.42);
    };

    const onPointerUp = (e: PointerEvent) => {
      orbit.dragging = false;
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved < 6 && clickableTargets.length > 0) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        for (const item of clickableTargets) {
          const hits = raycaster.intersectObject(item.mesh, true);
          if (hits.length > 0) {
            setActiveLandmarkTip(item.tip);
            onFocusStopByNode?.(item.nodeId);
            break;
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.userHasOrbited = true;
      const minR = stageMode === 'diorama' ? 5.2 : 3.9;
      const maxR = stageMode === 'diorama' ? 19.5 : 10.5;
      orbit.goalRadius = THREE.MathUtils.clamp(orbit.goalRadius + e.deltaY * 0.008, minR, maxR);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Main Animation Loop
    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      updateScene(elapsed, dt);

      // Smooth damped orbit camera interpolation
      const damp = 1 - Math.exp(-dt * 5.2);
      orbit.azimuth += (orbit.goalAzimuth - orbit.azimuth) * damp;
      orbit.polar += (orbit.goalPolar - orbit.polar) * damp;
      orbit.radius += (orbit.goalRadius - orbit.radius) * damp;
      orbit.target.lerp(orbit.goalTarget, damp);

      camera.position.set(
        orbit.target.x + orbit.radius * Math.sin(orbit.polar) * Math.sin(orbit.azimuth),
        orbit.target.y + orbit.radius * Math.cos(orbit.polar),
        orbit.target.z + orbit.radius * Math.sin(orbit.polar) * Math.cos(orbit.azimuth),
      );
      camera.lookAt(orbit.target);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      cleanupDisposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [stageMode, trip.id, allTrips.length]);

  const currentDayObj = trip.days.find((d) => d.dayNumber === activeDay) ?? trip.days[0];
  const activeFlight = trip.flights[flightLegIndex] ?? trip.flights[0];

  return (
    <section className="stage-shell" aria-label="Interactive 3D Journey Stage">
      <div className="stage-toolbar">
        <div className="stage-mode-group" role="tablist" aria-label="3D Stage Mode">
          {trip.hasSetoDiorama && (
            <button
              id="btn-mode-diorama"
              type="button"
              role="tab"
              aria-selected={stageMode === 'diorama'}
              className={`seg-btn ${stageMode === 'diorama' ? 'active' : ''}`}
              onClick={() => setStageMode('diorama')}
            >
              <Compass size={15} />
              3D Seto Diorama
            </button>
          )}
          <button
            id="btn-mode-globe"
            type="button"
            role="tab"
            aria-selected={stageMode === 'globe'}
            className={`seg-btn ${stageMode === 'globe' ? 'active' : ''}`}
            onClick={() => setStageMode('globe')}
          >
            <Globe size={15} />
            3D Flight Globe
          </button>
        </div>

        <div className="stage-actions">
          {stageMode === 'diorama' ? (
            <>
              <button
                id="btn-play-tour"
                type="button"
                className={`tool-btn ${isPlayingTour ? 'is-accent' : ''}`}
                onClick={() => setIsPlayingTour((v) => !v)}
              >
                {isPlayingTour ? <Pause size={14} /> : <Play size={14} />}
                {isPlayingTour ? 'Pause Movie' : 'Play 6-Day Tour'}
              </button>
              <div className="light-pills" aria-label="3D Lighting">
                <button
                  type="button"
                  title="Daylight"
                  className={`icon-pill ${lighting === 'day' ? 'active' : ''}`}
                  onClick={() => setLighting('day')}
                >
                  <Sun size={14} />
                </button>
                <button
                  type="button"
                  title="Seto Golden Sunset"
                  className={`icon-pill ${lighting === 'sunset' ? 'active' : ''}`}
                  onClick={() => setLighting('sunset')}
                >
                  <Sunrise size={14} />
                </button>
                <button
                  type="button"
                  title="Starry Night"
                  className={`icon-pill ${lighting === 'night' ? 'active' : ''}`}
                  onClick={() => setLighting('night')}
                >
                  <Moon size={14} />
                </button>
              </div>
            </>
          ) : (
            trip.flights.length > 1 && (
              <div className="stage-mode-group">
                {trip.flights.map((leg, idx) => (
                  <button
                    key={leg.id}
                    type="button"
                    className={`seg-btn ${flightLegIndex === idx ? 'active' : ''}`}
                    onClick={() => setFlightLegIndex(idx)}
                  >
                    <Plane size={13} />
                    {leg.from.code} → {leg.to.code}
                  </button>
                ))}
              </div>
            )
          )}

          <button
            type="button"
            className={`tool-btn ${showFunnyCaptions ? 'is-soft-active' : ''}`}
            onClick={() => setShowFunnyCaptions((v) => !v)}
            title="Toggle playful trip captions"
          >
            <Sparkles size={14} />
            Notes
          </button>

          <button
            type="button"
            className="tool-btn"
            onClick={triggerResetCamera}
            title="Reset 3D camera"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      <div className="stage-viewport-wrap">
        <div ref={mountRef} className="stage-canvas-mount" />

        {/* Live Telemetry HUD (top-left) */}
        <div className="stage-hud-top">
          {stageMode === 'globe' && activeFlight ? (
            <div className="hud-card">
              <span className="hud-kicker">{activeFlight.airline}</span>
              <strong className="hud-route">
                {activeFlight.from.code} → {activeFlight.to.code}
              </strong>
              <span className="hud-meta">
                {activeFlight.date} · {activeFlight.departTime}–{activeFlight.arriveTime} ·{' '}
                {activeFlight.distanceKm.toLocaleString()} km
              </span>
            </div>
          ) : (
            <div className="hud-card">
              <span className="hud-kicker">
                {activeDay === 0 ? 'Full 6-Day Seto Loop' : `Day ${currentDayObj?.dayNumber} · ${currentDayObj?.date}`}
              </span>
              <strong className="hud-route">
                {activeDay === 0 ? trip.title : currentDayObj?.title}
              </strong>
              <span className="hud-meta">
                Drag to orbit · Scroll to zoom · Click 3D landmarks
              </span>
            </div>
          )}
        </div>

        {/* Active Vehicle Legend (top-right in Diorama mode) */}
        {stageMode === 'diorama' && (
          <div className="stage-vehicle-legend" aria-label="Animated 3D vehicles">
            <span><Plane size={12} /> Plane</span>
            <span><Car size={12} /> Kicks SUV</span>
            <span><Ship size={12} /> Ferry</span>
            <span><Bike size={12} /> e-Bike</span>
            <span><Train size={12} /> Shinkansen</span>
          </div>
        )}

        {/* Funny Caption / Clicked Landmark Toast (bottom-left) */}
        {showFunnyCaptions && (activeLandmarkTip || currentDayObj?.funnyCaption) && (
          <div className="stage-caption-bubble">
            <span className="caption-badge">
              {activeLandmarkTip ? '3D Landmark' : `Day ${currentDayObj?.dayNumber} Memory`}
            </span>
            <p>{activeLandmarkTip ?? currentDayObj?.funnyCaption}</p>
            {activeLandmarkTip && (
              <button
                type="button"
                className="caption-clear"
                onClick={() => setActiveLandmarkTip(null)}
              >
                ×
              </button>
            )}
          </div>
        )}
      </div>

      {/* Day Chapter Scrubber Bar (in Diorama Mode) */}
      {stageMode === 'diorama' && trip.days.length > 0 && (
        <div className="stage-day-strip">
          <button
            type="button"
            className={`day-chip ${activeDay === 0 ? 'active' : ''}`}
            onClick={() => {
              setIsPlayingTour(false);
              setActiveLandmarkTip(null);
              onSelectDay(0);
            }}
          >
            All Days
          </button>
          {trip.days.map((day) => (
            <button
              key={day.dayNumber}
              type="button"
              className={`day-chip ${activeDay === day.dayNumber ? 'active' : ''}`}
              onClick={() => {
                setIsPlayingTour(false);
                setActiveLandmarkTip(null);
                onSelectDay(day.dayNumber);
              }}
            >
              <span className="day-dot" style={{ background: day.color }} />
              <strong>D{day.dayNumber}</strong>
              <span className="day-chip-region">{day.region}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
