import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Moon, RotateCcw, Sun, Sunrise } from 'lucide-react';
import {
  createAirplaneModel,
  createBicycleModel,
  createCarModel,
  createCatModel,
  createEarthTexture,
  createFerryModel,
  createOrizuruModel,
  createPumpkinModel,
  latLngToVector3,
} from '../lib/threeModels';
import type { Trip } from '../types/travel';

type LightingMode = 'day' | 'sunset' | 'night';

interface HighlightStage3DProps {
  trip: Trip;
  pageId: 'overview' | number; // 'overview' or dayNumber 1..N
}

const DAY_SPOT_TITLES: Record<number, { label: string; sub: string }> = {
  1: { label: '廣島紙鶴塔 · Orizuru Tower', sub: 'Hiroshima' },
  2: { label: '下瀨美術館 · Simose Art Museum', sub: 'Otake' },
  3: { label: '貓之細道 · Senkoji & Cat Alley', sub: 'Onomichi' },
  4: { label: '宮浦港 · Seto Ferry & Red Pumpkin', sub: 'Naoshima' },
  5: { label: '南瓜碼頭 · Yellow Pumpkin & Chichu', sub: 'Naoshima' },
  6: { label: 'HIJ → HKG · Flight Home', sub: 'HK Express' },
};

const LIGHTS: Record<
  LightingMode,
  { bg: string; sun: string; sunI: number; amb: string; ambI: number; pos: [number, number, number] }
> = {
  day: { bg: '#DCEBF5', sun: '#FFFDF7', sunI: 1.9, amb: '#CBE0F0', ambI: 0.95, pos: [6, 10, 7] },
  sunset: { bg: '#F2C6A0', sun: '#FF9B57', sunI: 2.1, amb: '#9E7382', ambI: 0.85, pos: [-8, 5, 6] },
  night: { bg: '#101C34', sun: '#94BCFF', sunI: 1.05, amb: '#2F436E', ambI: 0.8, pos: [5, 9, -6] },
};

export function HighlightStage3D({ trip, pageId }: HighlightStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [lighting, setLighting] = useState<LightingMode>(pageId === 'overview' ? 'night' : 'sunset');
  const lightingRef = useRef(lighting);
  lightingRef.current = lighting;
  const resetRef = useRef(0);

  useEffect(() => {
    setLighting(pageId === 'overview' ? 'night' : 'sunset');
  }, [pageId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 340;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 120);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight('#CBE0F0', 0.95);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight('#FFF5E4', '#1E3A5F', 0.55);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#FFF9ED', 1.9);
    sun.position.set(6, 10, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    const disposables: Array<{ dispose: () => void }> = [];
    const orbit = {
      az: 0.55,
      pol: 1.06,
      r: pageId === 'overview' ? 5.9 : 5.6,
      target: new THREE.Vector3(0, 0.65, 0),
      gAz: 0.55,
      gPol: 1.06,
      gR: pageId === 'overview' ? 5.9 : 5.6,
      dragging: false,
      lx: 0,
      ly: 0,
      userMoved: false,
      lastReset: resetRef.current,
    };

    // Helper circular diorama pedestal
    const addPedestal = (topColor = '#79A676', rimColor = '#24344D', waterRing = false) => {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(2.35, 2.48, 0.34, 40),
        new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.72 }),
      );
      base.position.y = -0.2;
      base.receiveShadow = true;
      scene.add(base);

      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(2.22, 2.26, 0.14, 40),
        new THREE.MeshStandardMaterial({
          color: waterRing ? '#2C879E' : topColor,
          roughness: waterRing ? 0.2 : 0.85,
          metalness: waterRing ? 0.25 : 0,
        }),
      );
      top.position.y = 0.02;
      top.receiveShadow = true;
      scene.add(top);
      return top;
    };

    let tick: (t: number, dt: number) => void = () => {};

    if (pageId === 'overview' || !trip.hasSetoDiorama) {
      // === OVERVIEW / CUSTOM TRIP: 3D FLIGHT GLOBE ===
      const R = 2.05;
      const earthTex = createEarthTexture();
      disposables.push(earthTex);

      const globe = new THREE.Mesh(
        new THREE.SphereGeometry(R, 64, 48),
        new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.76, metalness: 0.08 }),
      );
      scene.add(globe);

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(R * 1.05, 48, 36),
        new THREE.MeshBasicMaterial({
          color: '#73BEE0',
          transparent: true,
          opacity: 0.15,
          side: THREE.BackSide,
        }),
      );
      scene.add(halo);

      const leg = trip.flights[0];
      const fromV = leg
        ? latLngToVector3(leg.from.lat, leg.from.lng, R + 0.02)
        : latLngToVector3(22.308, 113.9185, R + 0.02);
      const toV = leg
        ? latLngToVector3(leg.to.lat, leg.to.lng, R + 0.02)
        : latLngToVector3(34.4361, 132.9194, R + 0.02);

      const lift = Math.min(1.05, Math.max(0.4, fromV.distanceTo(toV) * 0.44));
      const midV = fromV.clone().add(toV).multiplyScalar(0.5).normalize().multiplyScalar(R + lift);
      const curve = new THREE.QuadraticBezierCurve3(fromV, midV, toV);

      const arcGeo = new THREE.TubeGeometry(curve, 56, 0.02, 8, false);
      const arcMat = new THREE.MeshStandardMaterial({
        color: '#D95D39',
        emissive: '#D95D39',
        emissiveIntensity: 0.45,
      });
      scene.add(new THREE.Mesh(arcGeo, arcMat));
      disposables.push(arcGeo, arcMat);

      for (const [pos, col] of [
        [fromV, '#2A7B76'],
        [toV, '#F4C95D'],
      ] as const) {
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.065, 14, 14),
          new THREE.MeshBasicMaterial({ color: col }),
        );
        dot.position.copy(pos);
        scene.add(dot);
      }

      const jet = createAirplaneModel('#7B3FE4');
      jet.group.scale.setScalar(0.32);
      scene.add(jet.group);

      const focusDir = midV.clone().normalize();
      orbit.az = Math.atan2(focusDir.x, focusDir.z);
      orbit.pol = Math.acos(THREE.MathUtils.clamp(focusDir.y, -0.95, 0.95));
      orbit.gAz = orbit.az;
      orbit.gPol = orbit.pol;
      orbit.target.set(0, 0, 0);

      tick = (t) => {
        scene.background = new THREE.Color('#0E1B2E');
        const u = (t * 0.22) % 1;
        const p = curve.getPointAt(u);
        const nxt = curve.getPointAt(Math.min(0.999, u + 0.02));
        jet.group.position.copy(p);
        jet.group.up.copy(p.clone().normalize());
        jet.group.lookAt(nxt);
      };
    } else if (pageId === 1) {
      // === DAY 1 HIGHLIGHT: HIROSHIMA ORIZURU TOWER + FLAPPING PAPER CRANE + PLANE ===
      addPedestal('#7EA478', '#22324A');

      // Stylized Orizuru Glass & Cedar Tower
      const towerBase = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 1.85, 1.15),
        new THREE.MeshStandardMaterial({ color: '#EDF2F7', roughness: 0.28, metalness: 0.12 }),
      );
      towerBase.position.set(0, 1.0, 0);
      towerBase.castShadow = true;
      scene.add(towerBase);

      // Cedar slatted rooftop observation deck
      const woodMat = new THREE.MeshStandardMaterial({ color: '#C68B59', roughness: 0.65 });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.16, 1.32), woodMat);
      deck.position.set(0, 1.98, 0);
      deck.castShadow = true;
      scene.add(deck);

      // Glass wall of cranes accent
      const craneWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 1.45, 0.85),
        new THREE.MeshStandardMaterial({
          color: '#F4A261',
          emissive: '#E76F51',
          emissiveIntensity: 0.2,
          roughness: 0.3,
        }),
      );
      craneWall.position.set(0.56, 1.0, 0);
      scene.add(craneWall);

      // Giant Golden Origami Crane soaring above the roof!
      const crane = createOrizuruModel();
      crane.group.scale.setScalar(1.65);
      crane.group.position.set(0, 2.75, 0);
      scene.add(crane.group);

      // Mini circling HK Express Plane
      const plane = createAirplaneModel('#7B3FE4');
      plane.group.scale.setScalar(0.52);
      scene.add(plane.group);

      orbit.target.set(0, 1.25, 0);
      orbit.r = 6.2;
      orbit.gR = 6.2;

      tick = (t) => {
        crane.group.position.y = 2.72 + Math.sin(t * 2.4) * 0.14;
        crane.group.rotation.y = t * 0.45;
        const flap = Math.sin(t * 4.2) * 0.45;
        crane.leftWing.rotation.z = -flap;
        crane.rightWing.rotation.z = flap;

        const a = t * 0.65;
        plane.group.position.set(Math.cos(a) * 1.95, 2.35 + Math.sin(t * 1.6) * 0.12, Math.sin(a) * 1.95);
        plane.group.lookAt(
          Math.cos(a + 0.1) * 1.95,
          2.35 + Math.sin(t * 1.6) * 0.12,
          Math.sin(a + 0.1) * 1.95,
        );
      };
    } else if (pageId === 2) {
      // === DAY 2 HIGHLIGHT: SIMOSE ART MUSEUM COLORED FLOATING CUBES + NISSAN KICKS ===
      addPedestal('#2C879E', '#22324A', true);

      // Mirror reflection basin
      const basin = new THREE.Mesh(
        new THREE.BoxGeometry(3.15, 0.1, 1.75),
        new THREE.MeshStandardMaterial({ color: '#63CADB', roughness: 0.08, metalness: 0.45 }),
      );
      basin.position.set(0, 0.12, -0.15);
      basin.receiveShadow = true;
      scene.add(basin);

      // Iconic Shigeru Ban Movable Colored Glass Galleries!
      const palette = ['#E63946', '#F4A261', '#2A9D8F', '#E9C46A', '#3B82F6', '#D95D39', '#8AB17D', '#E76F51'];
      const cubes: THREE.Mesh[] = [];
      palette.forEach((hex, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(0.52, 0.52, 0.52),
          new THREE.MeshStandardMaterial({ color: hex, roughness: 0.18, metalness: 0.12 }),
        );
        cube.position.set(-1.02 + col * 0.68, 0.46, -0.52 + row * 0.72);
        cube.castShadow = true;
        scene.add(cube);
        cubes.push(cube);
      });

      // Road strip + Nissan Kicks e-POWER driving past!
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.08, 0.62),
        new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 }),
      );
      road.position.set(0, 0.12, 1.25);
      scene.add(road);

      const car = createCarModel('#D95D39');
      car.group.scale.setScalar(1.05);
      car.group.rotation.y = Math.PI / 2;
      car.group.position.set(0, 0.16, 1.25);
      scene.add(car.group);

      orbit.target.set(0, 0.5, 0.1);

      tick = (t, dt) => {
        cubes.forEach((c, idx) => {
          c.position.y = 0.46 + Math.sin(t * 1.8 + idx * 0.7) * 0.045;
        });
        car.group.position.x = Math.sin(t * 0.65) * 1.15;
        car.group.rotation.y = Math.cos(t * 0.65) >= 0 ? Math.PI / 2 : -Math.PI / 2;
        car.wheels.forEach((w) => {
          w.rotation.x += dt * 7;
        });
      };
    } else if (pageId === 3) {
      // === DAY 3 HIGHLIGHT: ONOMICHI SENKOJI ROPEWAY + CUTE SITTING CALICO CAT ===
      addPedestal('#7DA06F', '#22324A');

      // Hillside cone + terraced slope
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(1.75, 1.9, 9),
        new THREE.MeshStandardMaterial({ color: '#588259', roughness: 0.88, flatShading: true }),
      );
      hill.position.set(-0.35, 1.0, -0.35);
      hill.castShadow = true;
      scene.add(hill);

      // Cute Onomichi townhouses along foot of hill
      const houseColors = ['#FAF3E0', '#EEDAC0', '#E2BA8A'];
      for (let i = 0; i < 3; i++) {
        const h = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.36, 0.38),
          new THREE.MeshStandardMaterial({ color: houseColors[i], roughness: 0.7 }),
        );
        h.position.set(-1.05 + i * 0.62, 0.26, 1.05);
        const r = new THREE.Mesh(
          new THREE.ConeGeometry(0.34, 0.24, 4),
          new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 }),
        );
        r.rotation.y = Math.PI / 4;
        r.position.set(h.position.x, 0.55, h.position.z);
        scene.add(h, r);
      }

      // Senkoji Ropeway cable & moving red cabin
      const pA = new THREE.Vector3(1.25, 0.45, 0.95);
      const pB = new THREE.Vector3(-0.35, 2.02, -0.35);
      const ropeGeo = new THREE.BufferGeometry().setFromPoints([pA, pB]);
      scene.add(new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: '#1E293B' })));
      disposables.push(ropeGeo);

      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.26, 0.42),
        new THREE.MeshStandardMaterial({ color: '#D95D39', roughness: 0.32 }),
      );
      cabin.castShadow = true;
      scene.add(cabin);

      // Giant adorable Onomichi Cat perched in front!
      const cat = createCatModel();
      cat.group.scale.setScalar(2.25);
      cat.group.position.set(0.95, 0.08, 0.35);
      cat.group.rotation.y = -0.5;
      scene.add(cat.group);

      orbit.target.set(0.1, 0.85, 0.1);

      tick = (t) => {
        const u = (Math.sin(t * 0.85) + 1) * 0.5;
        cabin.position.lerpVectors(pA, pB, u);
        cabin.position.y -= 0.16;
        cat.tail.rotation.z = Math.sin(t * 3.6) * 0.38;
      };
    } else if (pageId === 4) {
      // === DAY 4 HIGHLIGHT: SETO FERRY + MIYANOURA RED PUMPKIN + e-BIKE ===
      addPedestal('#2C879E', '#22324A', true);

      // Miyanoura pier platform
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.22, 2.1),
        new THREE.MeshStandardMaterial({ color: '#E5DDD0', roughness: 0.85 }),
      );
      pier.position.set(0.85, 0.18, 0);
      pier.receiveShadow = true;
      scene.add(pier);

      // Red Spotted Pumpkin right at Miyanoura Port!
      const redPumpkin = createPumpkinModel(false);
      redPumpkin.scale.setScalar(1.9);
      redPumpkin.position.set(0.88, 0.28, -0.35);
      scene.add(redPumpkin);

      // Ougiya Rent-a-Cycle e-Bike parked on pier
      const bike = createBicycleModel();
      bike.group.scale.setScalar(1.65);
      bike.group.position.set(0.85, 0.28, 0.65);
      bike.group.rotation.y = -0.8;
      scene.add(bike.group);

      // Seto Passenger Ferry gliding into port with steam puffs!
      const ferry = createFerryModel();
      ferry.group.scale.setScalar(1.45);
      ferry.group.position.set(-0.95, 0.1, 0);
      scene.add(ferry.group);

      orbit.target.set(0.1, 0.65, 0);

      tick = (t) => {
        ferry.group.position.z = Math.sin(t * 0.7) * 0.72;
        ferry.group.position.y = 0.1 + Math.sin(t * 2.8) * 0.04;
        ferry.group.rotation.z = Math.sin(t * 2.2) * 0.05;
        ferry.puffs.forEach((p, idx) => {
          const cyc = (t * 0.85 + idx * 0.25) % 1;
          p.position.y = 0.55 + cyc * 0.52;
          p.position.z = -0.2 - cyc * 0.3;
          p.scale.setScalar(0.65 + cyc * 1.15);
          (p.material as THREE.MeshStandardMaterial).opacity = (1 - cyc) * 0.72;
        });
        redPumpkin.rotation.y = Math.sin(t * 0.6) * 0.15;
      };
    } else if (pageId === 5) {
      // === DAY 5 HIGHLIGHT: NAOSHIMA YELLOW PUMPKIN ON PIER + CHICHU TRIANGLE ===
      addPedestal('#2C879E', '#22324A', true);

      // Iconic stone jetty extending into the Seto Sea
      const jetty = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.22, 2.75),
        new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.82 }),
      );
      jetty.position.set(0, 0.18, 0.25);
      jetty.receiveShadow = true;
      scene.add(jetty);

      // Giant Hero Yellow Spotted Pumpkin!
      const yellowPumpkin = createPumpkinModel(true);
      yellowPumpkin.scale.setScalar(2.65);
      yellowPumpkin.position.set(0, 0.28, 0.95);
      scene.add(yellowPumpkin);

      // Tadao Ando Chichu Concrete Geometric Courtyard behind it
      const chichu = new THREE.Mesh(
        new THREE.CylinderGeometry(0.88, 0.92, 0.36, 3),
        new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.62 }),
      );
      chichu.position.set(0, 0.36, -0.95);
      chichu.castShadow = true;
      scene.add(chichu);

      orbit.target.set(0, 0.72, 0.25);

      tick = (t) => {
        yellowPumpkin.rotation.y = Math.sin(t * 0.55) * 0.25;
        yellowPumpkin.position.y = 0.28 + Math.sin(t * 1.8) * 0.03;
      };
    } else {
      // === DAY 6 HIGHLIGHT: HK EXPRESS JET SOARING ABOVE CLOUDS HOME TO HKG ===
      const plane = createAirplaneModel('#7B3FE4');
      plane.group.scale.setScalar(1.55);
      plane.group.rotation.y = 0.45;
      plane.group.rotation.x = -0.14;
      scene.add(plane.group);

      const clouds: THREE.Group[] = [];
      const cMat = new THREE.MeshStandardMaterial({ color: '#FFFDF8', roughness: 0.95, transparent: true, opacity: 0.88 });
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        for (let j = 0; j < 3; j++) {
          const s = new THREE.Mesh(new THREE.SphereGeometry(0.38 + (j === 1 ? 0.16 : 0), 10, 8), cMat);
          s.position.set((j - 1) * 0.38, j === 1 ? 0.1 : 0, 0);
          g.add(s);
        }
        g.position.set(-2.2 + i * 0.95, -0.95 - (i % 2) * 0.25, -2.5 + i * 1.0);
        scene.add(g);
        clouds.push(g);
      }

      orbit.target.set(0, 0.1, 0);
      orbit.r = 5.4;
      orbit.gR = 5.4;

      tick = (t, dt) => {
        plane.group.position.y = 0.22 + Math.sin(t * 2.1) * 0.12;
        plane.group.rotation.z = Math.sin(t * 1.4) * 0.08;
        const blink = Math.sin(t * 7) > 0;
        plane.navLightLeft.visible = blink;
        plane.navLightRight.visible = blink;
        clouds.forEach((c) => {
          c.position.z -= dt * 1.1;
          c.position.x -= dt * 0.55;
          if (c.position.z < -3.6) {
            c.position.z = 3.6;
            c.position.x = 1.8 + (Math.random() - 0.5) * 2.4;
          }
        });
      };
    }

    // Smooth Pointer Orbit & Zoom
    const onDown = (e: PointerEvent) => {
      orbit.dragging = true;
      orbit.userMoved = true;
      orbit.lx = e.clientX;
      orbit.ly = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!orbit.dragging) return;
      orbit.gAz -= (e.clientX - orbit.lx) * 0.008;
      orbit.gPol = THREE.MathUtils.clamp(orbit.gPol - (e.clientY - orbit.ly) * 0.006, 0.35, 1.42);
      orbit.lx = e.clientX;
      orbit.ly = e.clientY;
    };
    const onUp = () => {
      orbit.dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.userMoved = true;
      orbit.gR = THREE.MathUtils.clamp(orbit.gR + e.deltaY * 0.006, 3.6, 9.5);
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 340;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();

      if (pageId !== 'overview' && trip.hasSetoDiorama) {
        const pal = LIGHTS[lightingRef.current];
        scene.background = new THREE.Color(pal.bg);
        sun.color.set(pal.sun);
        sun.intensity = pal.sunI;
        sun.position.set(...pal.pos);
        ambient.color.set(pal.amb);
        ambient.intensity = pal.ambI;
      }

      if (orbit.lastReset !== resetRef.current) {
        orbit.gAz = 0.55;
        orbit.gPol = 1.06;
        orbit.userMoved = false;
        orbit.lastReset = resetRef.current;
      }

      if (!orbit.dragging && !orbit.userMoved && pageId !== 'overview') {
        orbit.gAz += dt * 0.24;
      }

      tick(t, dt);

      const k = 1 - Math.exp(-dt * 6);
      orbit.az += (orbit.gAz - orbit.az) * k;
      orbit.pol += (orbit.gPol - orbit.pol) * k;
      orbit.r += (orbit.gR - orbit.r) * k;

      camera.position.set(
        orbit.target.x + orbit.r * Math.sin(orbit.pol) * Math.sin(orbit.az),
        orbit.target.y + orbit.r * Math.cos(orbit.pol),
        orbit.target.z + orbit.r * Math.sin(orbit.pol) * Math.cos(orbit.az),
      );
      camera.lookAt(orbit.target);
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [pageId, trip.id, trip.hasSetoDiorama]);

  const spotInfo =
    pageId === 'overview'
      ? {
          label: trip.flights[0]
            ? `${trip.flights[0].from.code} ✈ ${trip.flights[0].to.code}`
            : trip.title,
          sub: trip.flights[0] ? `${trip.flights[0].distanceKm.toLocaleString()} km` : trip.country,
        }
      : DAY_SPOT_TITLES[pageId] ?? {
          label: trip.days.find((d) => d.dayNumber === pageId)?.title ?? `Day ${pageId}`,
          sub: trip.days.find((d) => d.dayNumber === pageId)?.region ?? trip.country,
        };

  return (
    <div className="hero3d-card">
      <div ref={mountRef} className="hero3d-canvas" />

      <div className="hero3d-label">
        <span className="hero3d-sub">{spotInfo.sub}</span>
        <strong>{spotInfo.label}</strong>
      </div>

      <div className="hero3d-controls">
        {pageId !== 'overview' && (
          <>
            <button
              type="button"
              className={`h3d-btn ${lighting === 'day' ? 'active' : ''}`}
              onClick={() => setLighting('day')}
              aria-label="Daylight"
            >
              <Sun size={14} />
            </button>
            <button
              type="button"
              className={`h3d-btn ${lighting === 'sunset' ? 'active' : ''}`}
              onClick={() => setLighting('sunset')}
              aria-label="Sunset"
            >
              <Sunrise size={14} />
            </button>
            <button
              type="button"
              className={`h3d-btn ${lighting === 'night' ? 'active' : ''}`}
              onClick={() => setLighting('night')}
              aria-label="Night"
            >
              <Moon size={14} />
            </button>
          </>
        )}
        <button
          type="button"
          className="h3d-btn"
          onClick={() => {
            resetRef.current += 1;
          }}
          aria-label="Reset view"
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
}
