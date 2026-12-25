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
  pageId: 'overview' | number;
}

const HIROSHIMA_SPOTS: Record<number, { label: string; sub: string }> = {
  1: { label: '廣島紙鶴塔 · Orizuru Tower', sub: 'Hiroshima' },
  2: { label: '下瀨美術館 · Simose Art Museum', sub: 'Otake' },
  3: { label: '貓之細道 · Senkoji & Cat Alley', sub: 'Onomichi' },
  4: { label: '宮浦港 · Seto Ferry & Red Pumpkin', sub: 'Naoshima' },
  5: { label: '南瓜碼頭 · Yellow Pumpkin & Chichu', sub: 'Naoshima' },
  6: { label: 'HIJ → HKG · Flight Home', sub: 'HK Express' },
};

const MELBOURNE_SPOTS: Record<number, { label: string; sub: string }> = {
  1: { label: 'CX163 · Touchdown Melbourne', sub: 'HKG → MEL' },
  2: { label: 'State Library & Lune Croissant', sub: 'Melbourne CBD' },
  3: { label: 'Split Point Lighthouse', sub: 'Great Ocean Road' },
  4: { label: 'Californian Redwoods & Koala', sub: 'Otways' },
  5: { label: 'The Twelve Apostles', sub: 'Port Campbell' },
  6: { label: 'Otway Fly Treetop Zipline', sub: 'Weeaproinah' },
  7: { label: 'Puffing Billy & Little Penguins', sub: 'Phillip Island' },
  8: { label: 'Melbourne W-Class Tram & Coffee', sub: 'Fitzroy' },
  9: { label: 'CX104 · Flight Home', sub: 'MEL → HKG' },
};

const HOKKAIDO_SPOTS: Record<number, { label: string; sub: string }> = {
  1: { label: 'Toyota Road Trip · Driving in Snow', sub: 'Chitose → Sapporo' },
  2: { label: '森林精靈露台 · Ningle Terrace', sub: 'Biei & Furano' },
  3: { label: 'She Said Yes 💍 · 緩慢北海道', sub: 'Biei · Feb 3' },
  4: { label: '第74屆札幌雪祭 · Snow Castle', sub: 'Odori Park' },
  5: { label: '羊蹄山 · Mt. Yotei & Niseko', sub: 'Niseko' },
  6: { label: 'Annupuri · Snowboard Day', sub: 'Niseko' },
  7: { label: 'CX583 · Flight Home', sub: 'CTS → HKG' },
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
  const [day3Scene, setDay3Scene] = useState<'proposal' | 'lonelyTree'>('proposal');
  const lightingRef = useRef(lighting);
  lightingRef.current = lighting;
  const resetRef = useRef(0);

  const theme = trip.theme3d ?? (trip.hasSetoDiorama ? 'hiroshima' : undefined);

  useEffect(() => {
    setLighting(pageId === 'overview' ? 'night' : 'sunset');
    setDay3Scene('proposal');
  }, [pageId, trip.id]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 330;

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
      r: pageId === 'overview' ? 5.9 : 5.8,
      target: new THREE.Vector3(0, 0.65, 0),
      gAz: 0.55,
      gPol: 1.06,
      gR: pageId === 'overview' ? 5.9 : 5.8,
      dragging: false,
      lx: 0,
      ly: 0,
      userMoved: false,
      lastReset: resetRef.current,
    };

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

    const buildCloudFlightScene = (tailHex: string) => {
      const plane = createAirplaneModel(tailHex);
      plane.group.scale.setScalar(1.55);
      plane.group.rotation.y = 0.45;
      plane.group.rotation.x = -0.14;
      scene.add(plane.group);

      const clouds: THREE.Group[] = [];
      const cMat = new THREE.MeshStandardMaterial({
        color: '#FFFDF8',
        roughness: 0.95,
        transparent: true,
        opacity: 0.88,
      });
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

      return (t: number, dt: number) => {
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
    };

    let tick: (t: number, dt: number) => void = () => {};

    if (pageId === 'overview' || !theme) {
      // === OVERVIEW: 3D FLIGHT GLOBE ===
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

      const lift = Math.min(1.25, Math.max(0.42, fromV.distanceTo(toV) * 0.44));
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

      const jet = createAirplaneModel(theme === 'hiroshima' ? '#7B3FE4' : '#006564');
      jet.group.scale.setScalar(0.32);
      scene.add(jet.group);

      const focusDir = midV.clone().normalize();
      orbit.az = Math.atan2(focusDir.x, focusDir.z);
      orbit.pol = Math.acos(THREE.MathUtils.clamp(focusDir.y, -0.95, 0.95));
      orbit.gAz = orbit.az;
      orbit.gPol = orbit.pol;
      orbit.r = fromV.distanceTo(toV) > 2.2 ? 6.7 : 5.9;
      orbit.gR = orbit.r;
      orbit.target.set(0, 0, 0);

      tick = (t) => {
        scene.background = new THREE.Color('#0E1B2E');
        const u = (t * 0.2) % 1;
        const p = curve.getPointAt(u);
        const nxt = curve.getPointAt(Math.min(0.999, u + 0.02));
        jet.group.position.copy(p);
        jet.group.up.copy(p.clone().normalize());
        jet.group.lookAt(nxt);
      };
    } else if (theme === 'hiroshima') {
      // =====================================================
      // HIROSHIMA · ONOMICHI · NAOSHIMA 3D DAY HIGHLIGHTS
      // =====================================================
      if (pageId === 1) {
        addPedestal('#7EA478', '#22324A');
        const towerBase = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 1.85, 1.15),
          new THREE.MeshStandardMaterial({ color: '#EDF2F7', roughness: 0.28, metalness: 0.12 }),
        );
        towerBase.position.set(0, 1.0, 0);
        towerBase.castShadow = true;
        scene.add(towerBase);

        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(1.32, 0.16, 1.32),
          new THREE.MeshStandardMaterial({ color: '#C68B59', roughness: 0.65 }),
        );
        deck.position.set(0, 1.98, 0);
        scene.add(deck);

        const craneWall = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 1.45, 0.85),
          new THREE.MeshStandardMaterial({ color: '#F4A261', emissive: '#E76F51', emissiveIntensity: 0.2 }),
        );
        craneWall.position.set(0.56, 1.0, 0);
        scene.add(craneWall);

        const crane = createOrizuruModel();
        crane.group.scale.setScalar(1.45);
        crane.group.position.set(0, 2.42, 0);
        scene.add(crane.group);

        const plane = createAirplaneModel('#7B3FE4');
        plane.group.scale.setScalar(0.5);
        scene.add(plane.group);

        orbit.target.set(0, 1.32, 0);
        orbit.r = 7.1;
        orbit.gR = 7.1;

        tick = (t) => {
          crane.group.position.y = 2.42 + Math.sin(t * 2.4) * 0.1;
          crane.group.rotation.y = t * 0.45;
          const flap = Math.sin(t * 4.2) * 0.45;
          crane.leftWing.rotation.z = -flap;
          crane.rightWing.rotation.z = flap;
          const a = t * 0.65;
          plane.group.position.set(Math.cos(a) * 1.95, 2.35 + Math.sin(t * 1.6) * 0.12, Math.sin(a) * 1.95);
          plane.group.lookAt(Math.cos(a + 0.1) * 1.95, 2.35 + Math.sin(t * 1.6) * 0.12, Math.sin(a + 0.1) * 1.95);
        };
      } else if (pageId === 2) {
        addPedestal('#2C879E', '#22324A', true);
        const basin = new THREE.Mesh(
          new THREE.BoxGeometry(3.15, 0.1, 1.75),
          new THREE.MeshStandardMaterial({ color: '#63CADB', roughness: 0.08, metalness: 0.45 }),
        );
        basin.position.set(0, 0.12, -0.15);
        scene.add(basin);

        const palette = ['#E63946', '#F4A261', '#2A9D8F', '#E9C46A', '#3B82F6', '#D95D39', '#8AB17D', '#E76F51'];
        const cubes: THREE.Mesh[] = [];
        palette.forEach((hex, i) => {
          const cube = new THREE.Mesh(
            new THREE.BoxGeometry(0.52, 0.52, 0.52),
            new THREE.MeshStandardMaterial({ color: hex, roughness: 0.18, metalness: 0.12 }),
          );
          cube.position.set(-1.02 + (i % 4) * 0.68, 0.46, -0.52 + Math.floor(i / 4) * 0.72);
          cube.castShadow = true;
          scene.add(cube);
          cubes.push(cube);
        });

        const road = new THREE.Mesh(
          new THREE.BoxGeometry(3.4, 0.08, 0.62),
          new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 }),
        );
        road.position.set(0, 0.12, 1.25);
        scene.add(road);

        const car = createCarModel('#D95D39');
        car.group.scale.setScalar(1.05);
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
        addPedestal('#7DA06F', '#22324A');
        const hill = new THREE.Mesh(
          new THREE.ConeGeometry(1.75, 1.9, 9),
          new THREE.MeshStandardMaterial({ color: '#588259', roughness: 0.88, flatShading: true }),
        );
        hill.position.set(-0.35, 1.0, -0.35);
        scene.add(hill);

        const pA = new THREE.Vector3(1.25, 0.45, 0.95);
        const pB = new THREE.Vector3(-0.35, 2.02, -0.35);
        const ropeGeo = new THREE.BufferGeometry().setFromPoints([pA, pB]);
        scene.add(new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: '#1E293B' })));
        disposables.push(ropeGeo);

        const cabin = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.26, 0.42),
          new THREE.MeshStandardMaterial({ color: '#D95D39', roughness: 0.32 }),
        );
        scene.add(cabin);

        const cat = createCatModel();
        cat.group.scale.setScalar(2.25);
        cat.group.position.set(0.95, 0.08, 0.35);
        cat.group.rotation.y = -0.5;
        scene.add(cat.group);

        orbit.target.set(0.1, 0.85, 0.1);
        tick = (t) => {
          cabin.position.lerpVectors(pA, pB, (Math.sin(t * 0.85) + 1) * 0.5);
          cabin.position.y -= 0.16;
          cat.tail.rotation.z = Math.sin(t * 3.6) * 0.38;
        };
      } else if (pageId === 4) {
        addPedestal('#2C879E', '#22324A', true);
        const pier = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 0.22, 2.1),
          new THREE.MeshStandardMaterial({ color: '#E5DDD0', roughness: 0.85 }),
        );
        pier.position.set(0.85, 0.18, 0);
        scene.add(pier);

        const redPumpkin = createPumpkinModel(false);
        redPumpkin.scale.setScalar(1.9);
        redPumpkin.position.set(0.88, 0.28, -0.35);
        scene.add(redPumpkin);

        const bike = createBicycleModel();
        bike.group.scale.setScalar(1.65);
        bike.group.position.set(0.85, 0.28, 0.65);
        bike.group.rotation.y = -0.8;
        scene.add(bike.group);

        const ferry = createFerryModel();
        ferry.group.scale.setScalar(1.45);
        ferry.group.position.set(-0.95, 0.1, 0);
        scene.add(ferry.group);

        orbit.target.set(0.1, 0.65, 0);
        tick = (t) => {
          ferry.group.position.z = Math.sin(t * 0.7) * 0.72;
          ferry.group.position.y = 0.1 + Math.sin(t * 2.8) * 0.04;
          ferry.puffs.forEach((p, idx) => {
            const cyc = (t * 0.85 + idx * 0.25) % 1;
            p.position.y = 0.55 + cyc * 0.52;
            p.position.z = -0.2 - cyc * 0.3;
            p.scale.setScalar(0.65 + cyc * 1.15);
            (p.material as THREE.MeshStandardMaterial).opacity = (1 - cyc) * 0.72;
          });
        };
      } else if (pageId === 5) {
        addPedestal('#2C879E', '#22324A', true);
        const jetty = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.22, 2.75),
          new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.82 }),
        );
        jetty.position.set(0, 0.18, 0.25);
        scene.add(jetty);

        const yellowPumpkin = createPumpkinModel(true);
        yellowPumpkin.scale.setScalar(2.65);
        yellowPumpkin.position.set(0, 0.28, 0.95);
        scene.add(yellowPumpkin);

        const chichu = new THREE.Mesh(
          new THREE.CylinderGeometry(0.88, 0.92, 0.36, 3),
          new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.62 }),
        );
        chichu.position.set(0, 0.36, -0.95);
        scene.add(chichu);

        orbit.target.set(0, 0.72, 0.25);
        tick = (t) => {
          yellowPumpkin.rotation.y = Math.sin(t * 0.55) * 0.25;
          yellowPumpkin.position.y = 0.28 + Math.sin(t * 1.8) * 0.03;
        };
      } else {
        tick = buildCloudFlightScene('#7B3FE4');
      }
    } else if (theme === 'melbourne') {
      // =====================================================
      // MELBOURNE · GREAT OCEAN ROAD · PHILLIP ISLAND 3D DAYS
      // =====================================================
      if (pageId === 1) {
        // Day 1: Cathay Pacific Jet descending over Melbourne Runway!
        addPedestal('#334155', '#1E293B');
        for (let i = -3; i <= 3; i++) {
          const dash = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, 0.03, 0.32),
            new THREE.MeshBasicMaterial({ color: '#F8FAFC' }),
          );
          dash.position.set(0, 0.11, i * 0.55);
          scene.add(dash);
          for (const side of [-0.95, 0.95]) {
            const light = new THREE.Mesh(
              new THREE.SphereGeometry(0.055, 8, 8),
              new THREE.MeshBasicMaterial({ color: '#F4C95D' }),
            );
            light.position.set(side, 0.14, i * 0.55);
            scene.add(light);
          }
        }
        const cxPlane = createAirplaneModel('#006564');
        cxPlane.group.scale.setScalar(1.35);
        cxPlane.group.position.set(0, 1.25, 0);
        cxPlane.group.rotation.x = 0.12;
        scene.add(cxPlane.group);
        orbit.target.set(0, 0.85, 0);
        tick = (t) => {
          cxPlane.group.position.y = 1.25 + Math.sin(t * 2) * 0.14;
          cxPlane.group.rotation.z = Math.sin(t * 1.4) * 0.07;
          const b = Math.sin(t * 7) > 0;
          cxPlane.navLightLeft.visible = b;
          cxPlane.navLightRight.visible = b;
        };
      } else if (pageId === 2) {
        // Day 2: State Library Victoria Dome + Floating Golden Lune Croissant!
        addPedestal('#D9CEB8', '#22324A');
        const stoneMat = new THREE.MeshStandardMaterial({ color: '#EFEAE0', roughness: 0.55 });
        const roofMat = new THREE.MeshStandardMaterial({ color: '#4B6B7A', roughness: 0.45, metalness: 0.2 });

        const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.22, 0.95, 8), stoneMat);
        drum.position.y = 0.56;
        drum.castShadow = true;
        scene.add(drum);

        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(1.06, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
          roofMat,
        );
        dome.position.y = 1.02;
        scene.add(dome);

        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.25, 8), stoneMat);
        lantern.position.y = 2.08;
        scene.add(lantern);

        // Golden flaky Lune Croissant hovering above!
        const croissant = new THREE.Group();
        const pastryMat = new THREE.MeshStandardMaterial({ color: '#D9822B', roughness: 0.45 });
        for (let i = -2; i <= 2; i++) {
          const r = 0.28 - Math.abs(i) * 0.05;
          const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), pastryMat);
          const ang = i * 0.42;
          seg.position.set(Math.sin(ang) * 0.72, 0, Math.cos(ang) * 0.35 - 0.3);
          seg.scale.set(1.1, 0.85, 1.2);
          croissant.add(seg);
        }
        croissant.position.set(0, 2.55, 0.2);
        croissant.rotation.x = 0.35;
        scene.add(croissant);

        orbit.target.set(0, 1.25, 0);
        orbit.r = 6.9;
        orbit.gR = 6.9;
        tick = (t) => {
          croissant.rotation.y = t * 0.85;
          croissant.position.y = 2.52 + Math.sin(t * 2.2) * 0.1;
        };
      } else if (pageId === 3) {
        // Day 3: Split Point Lighthouse + Rotating Beam + Great Ocean Road SUV!
        addPedestal('#2C879E', '#22324A', true);
        const cliff = new THREE.Mesh(
          new THREE.CylinderGeometry(1.35, 1.65, 0.72, 10),
          new THREE.MeshStandardMaterial({ color: '#879E69', roughness: 0.88, flatShading: true }),
        );
        cliff.position.set(-0.25, 0.42, -0.2);
        scene.add(cliff);

        const tower = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.4, 1.65, 16),
          new THREE.MeshStandardMaterial({ color: '#FAF8F5', roughness: 0.35 }),
        );
        tower.position.set(-0.25, 1.56, -0.2);
        tower.castShadow = true;
        scene.add(tower);

        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(0.32, 0.42, 16),
          new THREE.MeshStandardMaterial({ color: '#D63230', roughness: 0.35 }),
        );
        cap.position.set(-0.25, 2.66, -0.2);
        scene.add(cap);

        // Rotating Lighthouse Beam
        const beamGroup = new THREE.Group();
        beamGroup.position.set(-0.25, 2.4, -0.2);
        const beamMat = new THREE.MeshBasicMaterial({
          color: '#FFF3B0',
          transparent: true,
          opacity: 0.36,
          side: THREE.DoubleSide,
        });
        const beam = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.3, 14, 1, true), beamMat);
        beam.rotation.z = Math.PI / 2;
        beam.position.x = 1.15;
        beamGroup.add(beam);
        scene.add(beamGroup);

        const suv = createCarModel('#1E3A5F');
        suv.group.scale.setScalar(0.95);
        suv.group.position.set(0.65, 0.78, 0.52);
        suv.group.rotation.y = -0.6;
        scene.add(suv.group);

        orbit.target.set(0, 1.2, 0);
        orbit.r = 6.9;
        orbit.gR = 6.9;
        tick = (t) => {
          beamGroup.rotation.y = t * 1.4;
        };
      } else if (pageId === 4) {
        // Day 4: Californian Redwoods + Cute Koala Hugging Trunk!
        addPedestal('#5B7A4A', '#22324A');
        const barkMat = new THREE.MeshStandardMaterial({ color: '#7F3F28', roughness: 0.92 });
        const leafMat = new THREE.MeshStandardMaterial({ color: '#2F5D3A', roughness: 0.85, flatShading: true });

        const trees: [number, number, number, number][] = [
          [0, 0, 0.28, 2.6],
          [-1.0, -0.65, 0.2, 2.2],
          [1.05, -0.55, 0.22, 2.35],
          [-0.8, 0.8, 0.18, 1.9],
        ];
        for (const [tx, tz, rad, h] of trees) {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.75, rad, h, 10), barkMat);
          trunk.position.set(tx, h / 2 + 0.08, tz);
          trunk.castShadow = true;
          scene.add(trunk);
          for (let k = 0; k < 2; k++) {
            const crown = new THREE.Mesh(new THREE.ConeGeometry(rad * 3.1 - k * 0.14, 0.9, 8), leafMat);
            crown.position.set(tx, h + 0.1 + k * 0.42, tz);
            scene.add(crown);
          }
        }

        // Adorable 3D Koala clinging to central redwood!
        const koala = new THREE.Group();
        const furMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.85 });
        const earInner = new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.9 });
        const noseMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4 });
        const kBody = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), furMat);
        kBody.scale.set(0.9, 1.15, 0.9);
        const kHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), furMat);
        kHead.position.set(0, 0.34, 0.05);
        for (const ex of [-0.18, 0.18]) {
          const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), furMat);
          ear.position.set(ex, 0.42, 0.02);
          const fluff = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), earInner);
          fluff.position.set(ex, 0.42, 0.08);
          koala.add(ear, fluff);
        }
        const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.06, 6, 8), noseMat);
        nose.position.set(0, 0.33, 0.24);
        koala.add(kBody, kHead, nose);
        koala.position.set(0, 1.12, 0.36);
        scene.add(koala);

        orbit.target.set(0, 1.25, 0);
        orbit.r = 6.9;
        orbit.gR = 6.9;
        tick = (t) => {
          koala.rotation.z = Math.sin(t * 1.8) * 0.08;
        };
      } else if (pageId === 5) {
        // Day 5: The Twelve Apostles Golden Limestone Sea Stacks!
        addPedestal('#216B8A', '#1B2D44', true);
        const rockMat = new THREE.MeshStandardMaterial({ color: '#D4A36A', roughness: 0.88, flatShading: true });
        const foamMat = new THREE.MeshBasicMaterial({ color: '#F0F9FF', transparent: true, opacity: 0.65 });

        const stacks: [number, number, number, number][] = [
          [-1.15, -0.35, 0.42, 1.65],
          [-0.25, 0.25, 0.5, 2.05],
          [0.75, -0.2, 0.38, 1.55],
          [1.35, 0.55, 0.3, 1.1],
          [-0.85, 0.85, 0.32, 0.95],
        ];
        const rings: THREE.Mesh[] = [];
        for (const [sx, sz, r, h] of stacks) {
          const stack = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r, h, 7), rockMat);
          stack.position.set(sx, h / 2 + 0.05, sz);
          stack.castShadow = true;
          scene.add(stack);

          const foam = new THREE.Mesh(new THREE.RingGeometry(r * 1.02, r * 1.28, 18), foamMat.clone());
          foam.rotation.x = -Math.PI / 2;
          foam.position.set(sx, 0.11, sz);
          scene.add(foam);
          rings.push(foam);
        }

        orbit.target.set(0, 0.85, 0.1);
        orbit.r = 6.4;
        orbit.gR = 6.4;
        tick = (t) => {
          rings.forEach((rg, i) => {
            const s = 1 + ((t * 0.6 + i * 0.2) % 1) * 0.32;
            rg.scale.setScalar(s);
            (rg.material as THREE.MeshBasicMaterial).opacity = (1 - ((t * 0.6 + i * 0.2) % 1)) * 0.65;
          });
        };
      } else if (pageId === 6) {
        // Day 6: Otway Fly Treetop Zipline Canopy!
        addPedestal('#3D6B44', '#22324A');
        const woodMat = new THREE.MeshStandardMaterial({ color: '#8C5A3C', roughness: 0.8 });
        const leafMat = new THREE.MeshStandardMaterial({ color: '#2F6F4E', roughness: 0.85, flatShading: true });

        const p1 = new THREE.Vector3(-1.25, 1.85, -0.2);
        const p2 = new THREE.Vector3(1.25, 1.25, 0.25);

        for (const pos of [p1, p2]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, pos.y, 8), woodMat);
          post.position.set(pos.x, pos.y / 2 + 0.08, pos.z);
          scene.add(post);
          const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 8), woodMat);
          plat.position.set(pos.x, pos.y + 0.08, pos.z);
          scene.add(plat);
          const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), leafMat);
          bush.position.set(pos.x * 1.15, pos.y - 0.55, pos.z - 0.35);
          scene.add(bush);
        }

        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          p1.clone().add(new THREE.Vector3(0, 0.52, 0)),
          p2.clone().add(new THREE.Vector3(0, 0.52, 0)),
        ]);
        scene.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#1E293B' })));
        disposables.push(lineGeo);

        const rider = new THREE.Group();
        const pulley = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.1, 0.12),
          new THREE.MeshStandardMaterial({ color: '#F4C95D', metalness: 0.5 }),
        );
        const body = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.09, 0.22, 6, 8),
          new THREE.MeshStandardMaterial({ color: '#D95D39' }),
        );
        body.position.y = -0.24;
        rider.add(pulley, body);
        scene.add(rider);

        orbit.target.set(0, 1.15, 0);
        orbit.r = 6.3;
        orbit.gR = 6.3;
        tick = (t) => {
          const u = (Math.sin(t * 1.1) + 1) * 0.5;
          rider.position.lerpVectors(
            p1.clone().add(new THREE.Vector3(0, 0.52, 0)),
            p2.clone().add(new THREE.Vector3(0, 0.52, 0)),
            u,
          );
          rider.rotation.z = Math.sin(t * 3) * 0.12;
        };
      } else if (pageId === 7) {
        // Day 7: Puffing Billy Steam Train + Waddling Phillip Island Little Penguins!
        addPedestal('#E8D8B5', '#22324A');

        // Puffing Billy Black & Red Steam Locomotive
        const train = new THREE.Group();
        const blackMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4, metalness: 0.35 });
        const redMat = new THREE.MeshStandardMaterial({ color: '#C83E37', roughness: 0.35 });
        const goldMat = new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.3, metalness: 0.7 });

        const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.95, 16), blackMat);
        boiler.rotation.z = Math.PI / 2;
        boiler.position.set(0.15, 0.42, -0.55);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.56, 0.52), redMat);
        cab.position.set(-0.48, 0.5, -0.55);
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.34, 10), blackMat);
        stack.position.set(0.46, 0.74, -0.55);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), goldMat);
        dome.position.set(0.1, 0.66, -0.55);
        train.add(boiler, cab, stack, dome);
        scene.add(train);

        const puffs: THREE.Mesh[] = [];
        for (let i = 0; i < 4; i++) {
          const pf = new THREE.Mesh(
            new THREE.SphereGeometry(0.09, 8, 8),
            new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.8 }),
          );
          scene.add(pf);
          puffs.push(pf);
        }

        // 3 Cute Waddling Little Penguins in front!
        const penguins: THREE.Group[] = [];
        const pNavy = new THREE.MeshStandardMaterial({ color: '#1E3A5F', roughness: 0.45 });
        const pWhite = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6 });
        const pOrange = new THREE.MeshStandardMaterial({ color: '#F97316', roughness: 0.5 });

        for (let i = 0; i < 3; i++) {
          const pg = new THREE.Group();
          const pBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.22, 6, 10), pNavy);
          pBody.position.y = 0.24;
          const belly = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), pWhite);
          belly.scale.set(0.85, 1.2, 0.6);
          belly.position.set(0, 0.22, 0.08);
          const beak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 6), pOrange);
          beak.rotation.x = Math.PI / 2;
          beak.position.set(0, 0.36, 0.16);
          pg.add(pBody, belly, beak);
          pg.position.set(-0.65 + i * 0.65, 0.09, 0.78 + (i === 1 ? 0.18 : 0));
          scene.add(pg);
          penguins.push(pg);
        }

        orbit.target.set(0, 0.55, 0.1);
        tick = (t) => {
          train.position.x = Math.sin(t * 0.85) * 0.65;
          puffs.forEach((pf, idx) => {
            const c = (t * 0.9 + idx * 0.25) % 1;
            pf.position.set(train.position.x + 0.46 - c * 0.4, 0.95 + c * 0.65, -0.55);
            pf.scale.setScalar(0.7 + c * 1.3);
            (pf.material as THREE.MeshStandardMaterial).opacity = (1 - c) * 0.78;
          });
          penguins.forEach((pg, idx) => {
            pg.rotation.z = Math.sin(t * 5.2 + idx * 1.4) * 0.16;
            pg.position.y = 0.09 + Math.abs(Math.sin(t * 5.2 + idx * 1.4)) * 0.04;
          });
        };
      } else if (pageId === 8) {
        // Day 8: Melbourne Heritage Green & Gold W-Class Tram + Coffee Cup!
        addPedestal('#CBD5E1', '#22324A');
        const greenMat = new THREE.MeshStandardMaterial({ color: '#1B5E3A', roughness: 0.32 });
        const creamMat = new THREE.MeshStandardMaterial({ color: '#F6E7C1', roughness: 0.35 });
        const goldMat = new THREE.MeshStandardMaterial({ color: '#D4A017', roughness: 0.3, metalness: 0.4 });
        const winMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.15, metalness: 0.7 });

        const tram = new THREE.Group();
        const lower = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.42, 0.74), greenMat);
        lower.position.y = 0.38;
        lower.castShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.07, 0.76), goldMat);
        stripe.position.y = 0.56;
        const upper = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.38, 0.72), creamMat);
        upper.position.y = 0.78;
        const wins = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.22, 0.75), winMat);
        wins.position.y = 0.78;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.1, 0.78), greenMat);
        roof.position.y = 1.02;
        const pantograph = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 6, 4), goldMat);
        pantograph.position.y = 1.24;
        tram.add(lower, stripe, upper, wins, roof, pantograph);
        tram.position.set(0, 0.04, -0.22);
        scene.add(tram);

        // Giant Melbourne Flat White Coffee Cup beside it!
        const cup = new THREE.Group();
        const cupBody = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.22, 0.46, 18),
          new THREE.MeshStandardMaterial({ color: '#FAF8F5', roughness: 0.35 }),
        );
        cupBody.position.y = 0.32;
        const crema = new THREE.Mesh(
          new THREE.CylinderGeometry(0.25, 0.25, 0.03, 16),
          new THREE.MeshStandardMaterial({ color: '#9C6644', roughness: 0.4 }),
        );
        crema.position.y = 0.55;
        cup.add(cupBody, crema);
        cup.position.set(0.85, 0.05, 0.85);
        scene.add(cup);

        orbit.target.set(0, 0.62, 0);
        tick = (t) => {
          tram.position.x = Math.sin(t * 0.7) * 0.55;
        };
      } else {
        // Day 9: Cathay Jet Flying Home MEL → HKG
        tick = buildCloudFlightScene('#006564');
      }
    } else if (theme === 'hokkaido') {
      // =====================================================
      // HOKKAIDO WINTER 3D DAY HIGHLIGHTS + DRIFTING SNOW!
      // =====================================================
      const addSnowParticles = () => {
        const count = 140;
        const arr = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          arr[i * 3] = (Math.random() - 0.5) * 6.5;
          arr[i * 3 + 1] = Math.random() * 4.2 + 0.2;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 6.5;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        const mat = new THREE.PointsMaterial({ color: '#FFFFFF', size: 0.085, transparent: true, opacity: 0.9 });
        const pts = new THREE.Points(geo, mat);
        scene.add(pts);
        disposables.push(geo, mat);
        return (dt: number) => {
          const p = geo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < count; i++) {
            let y = p.getY(i) - dt * 0.72;
            if (y < 0.1) y = 4.3;
            p.setY(i, y);
          }
          p.needsUpdate = true;
        };
      };

      const addSnowPine = (x: number, z: number, scale = 1) => {
        const pine = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.09, 0.35, 6),
          new THREE.MeshStandardMaterial({ color: '#5C4033', roughness: 0.9 }),
        );
        trunk.position.y = 0.18;
        const greenMat = new THREE.MeshStandardMaterial({ color: '#2F5E4E', roughness: 0.85, flatShading: true });
        const snowMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.7, flatShading: true });
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 7), greenMat);
        c1.position.y = 0.62;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.58, 7), greenMat);
        c2.position.y = 1.02;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 7), snowMat);
        cap.position.y = 1.24;
        pine.add(trunk, c1, c2, cap);
        pine.position.set(x, 0.08, z);
        pine.scale.setScalar(scale);
        scene.add(pine);
      };

      if (pageId === 1) {
        // Day 1: Driving Toyota Rental Car Together in Snowy Hokkaido (matched to IMG_0453.png!)
        addPedestal('#E8F1F8', '#1E293B');
        const snowTick = addSnowParticles();

        // Snowy road strip
        const road = new THREE.Mesh(
          new THREE.BoxGeometry(1.85, 0.04, 4.1),
          new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.85 }),
        );
        road.position.y = 0.1;
        scene.add(road);

        // Scrolling winter pines alongside the road
        const sidePines: THREE.Group[] = [];
        for (let i = 0; i < 4; i++) {
          const side = i % 2 === 0 ? -1.45 : 1.45;
          const p = new THREE.Group();
          const tr = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.08, 0.34, 6),
            new THREE.MeshStandardMaterial({ color: '#5C4033' }),
          );
          tr.position.y = 0.17;
          const c1 = new THREE.Mesh(
            new THREE.ConeGeometry(0.38, 0.72, 7),
            new THREE.MeshStandardMaterial({ color: '#2F5E4E', flatShading: true }),
          );
          c1.position.y = 0.6;
          const c2 = new THREE.Mesh(
            new THREE.ConeGeometry(0.24, 0.36, 7),
            new THREE.MeshStandardMaterial({ color: '#F8FAFC', flatShading: true }),
          );
          c2.position.y = 0.96;
          p.add(tr, c1, c2);
          p.position.set(side, 0.08, -1.5 + i * 1.0);
          scene.add(p);
          sidePines.push(p);
        }

        // Open-cabin Panoramic Silver-White Toyota Rental Car so both of them are clearly visible!
        const carGroup = new THREE.Group();
        carGroup.position.set(0, 0.12, 0.1);
        scene.add(carGroup);

        const bodyMat = new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.25, metalness: 0.28 });
        const trimMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.55 });
        const seatMat = new THREE.MeshStandardMaterial({ color: '#262C36', roughness: 0.85 });
        const glassMat = new THREE.MeshStandardMaterial({
          color: '#BAE6FD',
          transparent: true,
          opacity: 0.28,
          roughness: 0.08,
          metalness: 0.4,
        });
        const headLightMat = new THREE.MeshStandardMaterial({
          color: '#FFFBEB',
          emissive: '#FDE68A',
          emissiveIntensity: 0.95,
        });

        // Lower body + hood + trunk
        const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.44, 2.35), bodyMat);
        lowerBody.position.set(0, 0.38, 0);
        lowerBody.castShadow = true;
        carGroup.add(lowerBody);

        // Cabin interior floor + center console + gear shift
        const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 1.05), trimMat);
        consoleBox.position.set(0, 0.62, 0.15);
        carGroup.add(consoleBox);

        // Windshield frame + transparent panoramic windshield
        const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.58, 0.05), glassMat);
        windshield.position.set(0, 0.82, 0.72);
        windshield.rotation.x = -0.38;
        carGroup.add(windshield);

        // Sleek A-pillars & roof frame rails (open top so you see both inside clearly!)
        for (const px of [-0.66, 0.66]) {
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.64, 8), bodyMat);
          pillar.position.set(px, 0.82, 0.72);
          pillar.rotation.x = -0.38;
          const rearPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.58, 8), bodyMat);
          rearPillar.position.set(px, 0.82, -0.68);
          rearPillar.rotation.x = 0.22;
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.24), bodyMat);
          rail.position.set(px, 1.08, -0.02);
          carGroup.add(pillar, rearPillar, rail);
        }

        // Front Seats (2 dark backrests)
        for (const sx of [-0.36, 0.36]) {
          const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.12), seatMat);
          seatBack.position.set(sx, 0.86, -0.36);
          seatBack.rotation.x = -0.14;
          const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.11), seatMat);
          headrest.position.set(sx, 1.22, -0.4);
          carGroup.add(seatBack, headrest);
        }

        // Steering wheel on Right-Hand Drive side (x = -0.36 facing +Z!)
        const steering = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.024, 8, 18), trimMat);
        steering.position.set(-0.36, 0.78, 0.44);
        steering.rotation.x = 0.42;
        carGroup.add(steering);

        // Headlights + Taillights + 4 Spinning Snow Wheels
        for (const sx of [-0.52, 0.52]) {
          const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.05), headLightMat);
          hl.position.set(sx, 0.44, 1.18);
          carGroup.add(hl);
        }
        const wheels: THREE.Mesh[] = [];
        const tireMat = new THREE.MeshStandardMaterial({ color: '#181C24', roughness: 0.85 });
        const rimMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.7, roughness: 0.25 });
        for (const [wx, wz] of [
          [-0.76, 0.72],
          [0.76, 0.72],
          [-0.76, -0.72],
          [0.76, -0.72],
        ]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 16), tireMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.22, wz);
          w.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.155, 10), rimMat));
          carGroup.add(w);
          wheels.push(w);
        }

        const skinMat = new THREE.MeshStandardMaterial({ color: '#F5CBB5', roughness: 0.55 });
        const darkHairMat = new THREE.MeshStandardMaterial({ color: '#241812', roughness: 0.65 });
        const brownBobMat = new THREE.MeshStandardMaterial({ color: '#5A3624', roughness: 0.62 });
        const beltMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.75 });

        // === HIM (Driver Seat, x = -0.36): White Crewneck Sweatshirt + Clear Glasses + Dark Hair ===
        const him = new THREE.Group();
        him.position.set(-0.36, 0.56, -0.05);
        const whiteSweaterMat = new THREE.MeshStandardMaterial({ color: '#F6F3EC', roughness: 0.6 });
        const khakiMat = new THREE.MeshStandardMaterial({ color: '#C4AE8B', roughness: 0.75 });
        const himTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.22, 6, 12), whiteSweaterMat);
        himTorso.position.y = 0.22;
        const himLap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.28), khakiMat);
        himLap.position.set(0, 0.06, 0.16);
        // Diagonal Seatbelt
        const himBelt = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.03), beltMat);
        himBelt.position.set(0, 0.22, 0.155);
        himBelt.rotation.z = 0.55;
        // Arms holding steering wheel
        for (const ax of [-0.16, 0.16]) {
          const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 6, 8), whiteSweaterMat);
          arm.position.set(ax, 0.25, 0.18);
          arm.rotation.x = Math.PI / 2.2;
          him.add(arm);
        }
        // Head + Short Styled Dark Hair + Clear Glasses!
        const himHead = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), skinMat);
        himHead.position.y = 0.52;
        const himHair = new THREE.Mesh(
          new THREE.SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
          darkHairMat,
        );
        himHair.position.set(0, 0.545, -0.015);
        himHair.rotation.x = -0.22;
        // Clear-frame glasses!
        const glassFrameMat = new THREE.MeshStandardMaterial({
          color: '#E2E8F0',
          transparent: true,
          opacity: 0.85,
          roughness: 0.15,
        });
        for (const gx of [-0.05, 0.05]) {
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 6, 14), glassFrameMat);
          rim.position.set(gx, 0.52, 0.142);
          him.add(rim);
        }
        him.add(himTorso, himLap, himBelt, himHead, himHair);
        carGroup.add(him);

        // === HER (Passenger Seat, x = +0.36): Bright Ocean-Blue Fluffy Sweater + Grey Beanie + Brown Bob ===
        const her = new THREE.Group();
        her.position.set(0.36, 0.54, -0.05);
        const blueKnitMat = new THREE.MeshStandardMaterial({ color: '#2B7EB5', roughness: 0.85 });
        const greyBeanieMat = new THREE.MeshStandardMaterial({ color: '#8A949E', roughness: 0.88 });
        const herTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.2, 6, 12), blueKnitMat);
        herTorso.position.y = 0.21;
        const herBelt = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.4, 0.03), beltMat);
        herBelt.position.set(0, 0.21, 0.145);
        herBelt.rotation.z = -0.55;
        const herHead = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), skinMat);
        herHead.position.y = 0.49;
        // Warm-brown shoulder bob hair
        const herHairBack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.15, 0.18, 14, 1, false, Math.PI * 0.62, Math.PI * 1.76),
          brownBobMat,
        );
        herHairBack.position.set(0, 0.42, -0.015);
        for (const sx of [-0.115, 0.115]) {
          const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.12, 6, 8), brownBobMat);
          strand.position.set(sx, 0.42, 0.032);
          her.add(strand);
        }
        // Ribbed Heather-Grey Beanie
        const beanie = new THREE.Mesh(
          new THREE.SphereGeometry(0.146, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
          greyBeanieMat,
        );
        beanie.position.set(0, 0.525, -0.01);
        beanie.rotation.x = -0.15;
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.028, 8, 18), greyBeanieMat);
        cuff.rotation.x = Math.PI / 2 - 0.15;
        cuff.position.set(0, 0.53, -0.006);
        // Cute smiling face
        const smileMat = new THREE.MeshBasicMaterial({ color: '#1E293B' });
        for (const ex of [-0.045, 0.045]) {
          const eye = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 10, Math.PI), smileMat);
          eye.position.set(ex, 0.495, 0.132);
          her.add(eye);
        }
        her.add(herTorso, herBelt, herHead, herHairBack, beanie, cuff);
        carGroup.add(her);

        orbit.target.set(0, 0.78, 0.1);
        orbit.r = 5.2;
        orbit.gR = 5.2;
        orbit.az = 0.52;
        orbit.gAz = 0.52;

        tick = (t, dt) => {
          snowTick(dt);
          carGroup.position.y = 0.12 + Math.sin(t * 9) * 0.012;
          carGroup.rotation.z = Math.sin(t * 2.2) * 0.018;
          wheels.forEach((w) => {
            w.rotation.x += dt * 10;
          });
          sidePines.forEach((p) => {
            p.position.z -= dt * 1.65;
            if (p.position.z < -2.0) p.position.z = 2.0;
          });
        };
      } else if (pageId === 2) {
        // Day 2: Ningle Terrace (森林精靈露台) Glowing Snow Cabins!
        addPedestal('#EEF5FB', '#22324A');
        const snowTick = addSnowParticles();
        const woodMat = new THREE.MeshStandardMaterial({ color: '#7C4D33', roughness: 0.8 });
        const snowRoof = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.65 });
        const glowWin = new THREE.MeshStandardMaterial({
          color: '#FDE68A',
          emissive: '#F59E0B',
          emissiveIntensity: 1.15,
        });

        const cabins: [number, number, number][] = [
          [-0.75, 0.15, 0.25],
          [0.72, -0.15, -0.3],
          [0.05, 0.85, 0.05],
        ];
        for (const [cx, cz, ry] of cabins) {
          const cab = new THREE.Group();
          const box = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.58, 0.72), woodMat);
          box.position.y = 0.36;
          box.castShadow = true;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.52, 4), snowRoof);
          roof.rotation.y = Math.PI / 4;
          roof.position.y = 0.9;
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.74), glowWin);
          win.position.y = 0.36;
          cab.add(box, roof, win);
          cab.position.set(cx, 0.04, cz);
          cab.rotation.y = ry;
          scene.add(cab);
        }
        addSnowPine(-1.25, -0.9, 1.05);
        addSnowPine(0.15, -1.15, 1.25);
        addSnowPine(1.35, 0.85, 0.95);
        orbit.target.set(0, 0.65, 0);
        tick = (_, dt) => snowTick(dt);
      } else if (pageId === 3 && day3Scene === 'proposal') {
        // Day 3 (Feb 3, 2024): THE PROPOSAL AT 緩慢北海道 (matched to IMG_0452.png!)
        addPedestal('#EEF5FB', '#22324A');
        const snowTick = addSnowParticles();

        // Snowy Hokkaido road with tire-track texture
        const rCanvas = document.createElement('canvas');
        rCanvas.width = 256;
        rCanvas.height = 256;
        const rCtx = rCanvas.getContext('2d');
        if (rCtx) {
          rCtx.fillStyle = '#F3F7FB';
          rCtx.fillRect(0, 0, 256, 256);
          rCtx.fillStyle = '#DDE7F2';
          for (const x of [76, 102, 154, 180]) {
            rCtx.fillRect(x, 0, 14, 256);
          }
        }
        const roadTex = new THREE.CanvasTexture(rCanvas);
        roadTex.colorSpace = THREE.SRGBColorSpace;
        disposables.push(roadTex);

        const snowRoad = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 0.06, 3.85),
          new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.78 }),
        );
        snowRoad.position.set(0, 0.1, 0);
        snowRoad.receiveShadow = true;
        scene.add(snowRoad);

        // Tall sculpted snowbanks lining both sides of the road (like the photo!)
        const bankMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.72, flatShading: true });
        for (const sx of [-1.25, 1.25]) {
          const bank = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 3.4, 8), bankMat);
          bank.rotation.x = Math.PI / 2;
          bank.scale.set(1.0, 1.0, 0.75);
          bank.position.set(sx, 0.34, -0.05);
          bank.receiveShadow = true;
          scene.add(bank);
        }

        // Tall winter birch/forest trees on the left & utility pole on the right (just like IMG_0452!)
        const barkMat = new THREE.MeshStandardMaterial({ color: '#5A4A42', roughness: 0.92 });
        for (const [tx, tz, h] of [
          [-1.38, -0.75, 2.25],
          [-1.52, -0.15, 2.5],
          [-1.32, 0.55, 1.95],
          [-0.95, -1.35, 1.7],
        ]) {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, h, 7), barkMat);
          trunk.position.set(tx, h / 2 + 0.15, tz);
          scene.add(trunk);
          const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.65, 5), barkMat);
          branch.position.set(tx + 0.18, h * 0.72, tz);
          branch.rotation.z = -0.65;
          scene.add(branch);
        }

        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.055, 2.35, 8),
          new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.7 }),
        );
        pole.position.set(1.12, 1.28, -0.85);
        const crossArm = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.04, 0.04),
          new THREE.MeshStandardMaterial({ color: '#64748B' }),
        );
        crossArm.position.set(1.12, 2.28, -0.85);
        scene.add(pole, crossArm);

        const skinMat = new THREE.MeshStandardMaterial({ color: '#F6CFB8', roughness: 0.55 });
        const darkHairMat = new THREE.MeshStandardMaterial({ color: '#241812', roughness: 0.65 });
        const creamPufferMat = new THREE.MeshStandardMaterial({ color: '#EFECE2', roughness: 0.52 });
        const creamPantsMat = new THREE.MeshStandardMaterial({ color: '#E3DDD0', roughness: 0.65 });
        const greyBeanieMat = new THREE.MeshStandardMaterial({ color: '#7D868F', roughness: 0.85 });
        const blackCoatMat = new THREE.MeshStandardMaterial({ color: '#141820', roughness: 0.65 });
        const brownPantsMat = new THREE.MeshStandardMaterial({ color: '#2B241E', roughness: 0.72 });
        const whiteShoeMat = new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.55 });

        // === HER (Standing Left, x = -0.46, facing right toward him!) ===
        const bride = new THREE.Group();
        bride.position.set(-0.46, 0.13, 0.08);
        bride.rotation.y = Math.PI / 2;
        bride.scale.setScalar(1.32);

        for (const lx of [-0.055, 0.055]) {
          const boot = new THREE.Mesh(
            new THREE.BoxGeometry(0.08, 0.06, 0.11),
            new THREE.MeshStandardMaterial({ color: '#8C7A68' }),
          );
          boot.position.set(lx, 0.03, 0.01);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.34, 10), creamPantsMat);
          leg.position.set(lx, 0.21, 0);
          leg.castShadow = true;
          bride.add(boot, leg);
        }
        const puffer = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.2, 6, 14), creamPufferMat);
        puffer.position.y = 0.5;
        puffer.castShadow = true;
        const herArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.2, 6, 8), creamPufferMat);
        herArm.position.set(0.02, 0.53, 0.17);
        herArm.rotation.x = Math.PI / 2.2;
        const herHead = new THREE.Mesh(new THREE.SphereGeometry(0.102, 16, 14), skinMat);
        herHead.position.y = 0.74;
        const herHair = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.112, 0.12, 12, 1, false, Math.PI * 0.65, Math.PI * 1.7),
          darkHairMat,
        );
        herHair.position.set(0, 0.7, -0.012);
        const herBeanie = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
          greyBeanieMat,
        );
        herBeanie.position.set(0, 0.76, -0.008);
        bride.add(puffer, herArm, herHead, herHair, herBeanie);
        scene.add(bride);

        // === HIM (Kneeling on One Knee Right, x = +0.42, facing left toward her!) ===
        const groom = new THREE.Group();
        groom.position.set(0.42, 0.13, 0.08);
        groom.rotation.y = -Math.PI / 2;
        groom.scale.setScalar(1.32);

        const frontShoe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.13), whiteShoeMat);
        frontShoe.position.set(-0.06, 0.028, 0.18);
        const frontShin = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.18, 6, 8), brownPantsMat);
        frontShin.position.set(-0.06, 0.14, 0.17);
        const frontThigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.18, 6, 8), brownPantsMat);
        frontThigh.position.set(-0.06, 0.23, 0.06);
        frontThigh.rotation.x = Math.PI / 2;

        const backThigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.19, 6, 8), brownPantsMat);
        backThigh.position.set(0.06, 0.14, -0.04);
        const backShin = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.2, 6, 8), brownPantsMat);
        backShin.position.set(0.06, 0.055, -0.17);
        backShin.rotation.x = Math.PI / 2;
        const backShoe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.06), whiteShoeMat);
        backShoe.position.set(0.06, 0.06, -0.3);

        const coat = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.22, 6, 12), blackCoatMat);
        coat.position.set(0, 0.41, -0.02);
        coat.castShadow = true;
        const scarf = new THREE.Mesh(
          new THREE.TorusGeometry(0.085, 0.028, 8, 14),
          new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.75 }),
        );
        scarf.rotation.x = Math.PI / 2;
        scarf.position.set(0, 0.54, -0.01);

        for (const ax of [-0.075, 0.075]) {
          const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.24, 6, 8), blackCoatMat);
          arm.position.set(ax, 0.49, 0.18);
          arm.rotation.x = Math.PI / 2.6;
          groom.add(arm);
        }

        const groomHead = new THREE.Mesh(new THREE.SphereGeometry(0.102, 16, 14), skinMat);
        groomHead.position.set(0, 0.65, 0.01);
        const groomHair = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
          darkHairMat,
        );
        groomHair.position.set(0, 0.665, -0.005);

        const ringBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.075, 0.06, 0.075),
          new THREE.MeshStandardMaterial({ color: '#881337', roughness: 0.5 }),
        );
        ringBox.position.set(0, 0.54, 0.34);
        const ringBand = new THREE.Mesh(
          new THREE.TorusGeometry(0.026, 0.006, 8, 16),
          new THREE.MeshStandardMaterial({ color: '#F4C95D', metalness: 0.9, roughness: 0.15 }),
        );
        ringBand.position.set(0, 0.585, 0.34);
        const diamond = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.024, 0),
          new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            emissive: '#BAE6FD',
            emissiveIntensity: 1.2,
            roughness: 0.05,
            metalness: 0.95,
          }),
        );
        diamond.position.set(0, 0.615, 0.34);

        groom.add(
          frontShoe,
          frontShin,
          frontThigh,
          backThigh,
          backShin,
          backShoe,
          coat,
          scarf,
          groomHead,
          groomHair,
          ringBox,
          ringBand,
          diamond,
        );
        scene.add(groom);

        const sparkles: THREE.Mesh[] = [];
        const spMat = new THREE.MeshBasicMaterial({ color: '#FDE68A', transparent: true, opacity: 0.85 });
        for (let i = 0; i < 6; i++) {
          const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), spMat.clone());
          scene.add(sp);
          sparkles.push(sp);
        }

        orbit.target.set(0, 0.72, 0.05);
        orbit.r = 4.6;
        orbit.gR = 4.6;
        orbit.az = 0.08;
        orbit.gAz = 0.08;

        tick = (t, dt) => {
          snowTick(dt);
          diamond.rotation.y = t * 3.2;
          diamond.scale.setScalar(1 + Math.sin(t * 4.5) * 0.18);
          sparkles.forEach((sp, i) => {
            const c = (t * 0.55 + i / 6) % 1;
            const ang = t * 1.4 + i * 1.1;
            sp.position.set(Math.cos(ang) * (0.14 + c * 0.25), 0.92 + c * 0.65, 0.08 + Math.sin(ang) * 0.2);
            (sp.material as THREE.MeshBasicMaterial).opacity = (1 - c) * 0.85;
          });
        };
      } else if (pageId === 3 && day3Scene === 'lonelyTree') {
        // Day 3 (Feb 3, 2024): Biei Lonely Tree (聖誕樹) — matched to IMG_1080.jpeg!
        addPedestal('#EFF6FC', '#22324A');
        const snowTick = addSnowParticles();

        // Vast gently rolling Biei snowfield crest (pure snowy white!)
        const snowHillMat = new THREE.MeshStandardMaterial({ color: '#F7FAFD', roughness: 0.78 });
        const hillCrest = new THREE.Mesh(
          new THREE.SphereGeometry(2.05, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48),
          snowHillMat,
        );
        hillCrest.scale.set(1.06, 0.24, 0.98);
        hillCrest.position.set(0, 0.04, -0.35);
        hillCrest.receiveShadow = true;
        scene.add(hillCrest);

        // === ONE SOLITARY LONELY TREE (聖誕樹) centered on the snowy hilltop crest! ===
        const lonelyTree = new THREE.Group();
        lonelyTree.position.set(0, 0.42, -1.08);
        const treeTrunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.052, 0.34, 8),
          new THREE.MeshStandardMaterial({ color: '#4A382E', roughness: 0.9 }),
        );
        treeTrunk.position.y = 0.16;
        lonelyTree.add(treeTrunk);

        const spruceMat = new THREE.MeshStandardMaterial({ color: '#395248', roughness: 0.85, flatShading: true });
        const frostMat = new THREE.MeshStandardMaterial({ color: '#F1F7FC', roughness: 0.68, flatShading: true });
        const tiers: Array<[number, number, number]> = [
          [0.44, 0.42, 0.42],
          [0.37, 0.38, 0.66],
          [0.3, 0.35, 0.88],
          [0.23, 0.32, 1.08],
          [0.16, 0.28, 1.26],
          [0.095, 0.24, 1.42],
        ];
        tiers.forEach(([rad, h, y], idx) => {
          const bough = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 8), spruceMat);
          bough.position.y = y;
          bough.rotation.y = idx * 0.42;
          bough.castShadow = true;
          const frost = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.82, h * 0.56, 8), frostMat);
          frost.position.y = y + h * 0.18;
          frost.rotation.y = idx * 0.42 + 0.2;
          lonelyTree.add(bough, frost);
        });
        scene.add(lonelyTree);

        // Shared character materials matching IMG_1080.jpeg
        const skinMat = new THREE.MeshStandardMaterial({ color: '#F5CBB5', roughness: 0.55 });
        const darkHairMat = new THREE.MeshStandardMaterial({ color: '#281A14', roughness: 0.65 });
        const brownBobMat = new THREE.MeshStandardMaterial({ color: '#5D3A28', roughness: 0.62 });
        const darkPantsMat = new THREE.MeshStandardMaterial({ color: '#1E2530', roughness: 0.78 });
        const bootMat = new THREE.MeshStandardMaterial({ color: '#1F242D', roughness: 0.7 });
        const smileMat = new THREE.MeshBasicMaterial({ color: '#1E293B' });

        // === HER (Left foreground, facing right toward him, smiling warmly!) ===
        // Grey ribbed knit beanie (with tiny black PULL&BEAR tag), brown chin-length bob, bright ocean-blue fluffy knit sweater!
        const her = new THREE.Group();
        her.position.set(-0.62, 0.22, 0.66);
        her.rotation.y = Math.PI / 2 - 0.26;
        her.scale.setScalar(1.36);

        const blueSweaterMat = new THREE.MeshStandardMaterial({ color: '#2C6F9E', roughness: 0.88 });
        const greyBeanieMat = new THREE.MeshStandardMaterial({ color: '#9CA5B0', roughness: 0.88 });
        const beanieTagMat = new THREE.MeshStandardMaterial({ color: '#181C24', roughness: 0.6 });

        for (const lx of [-0.052, 0.052]) {
          const boot = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.058, 0.11), bootMat);
          boot.position.set(lx, 0.03, 0.01);
          const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.22, 6, 8), darkPantsMat);
          leg.position.set(lx, 0.19, 0);
          leg.castShadow = true;
          her.add(boot, leg);
        }
        const herSweater = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.22, 6, 14), blueSweaterMat);
        herSweater.position.y = 0.46;
        herSweater.castShadow = true;
        for (const sx of [-1, 1]) {
          const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.2, 6, 8), blueSweaterMat);
          arm.position.set(sx * 0.135, 0.44, 0.02);
          arm.rotation.z = sx * 0.18;
          her.add(arm);
        }
        const herHead = new THREE.Mesh(new THREE.SphereGeometry(0.104, 16, 14), skinMat);
        herHead.position.y = 0.71;
        // Straight warm-brown chin-length bob hair
        const herHairBack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.102, 0.118, 0.14, 14, 1, false, Math.PI * 0.62, Math.PI * 1.76),
          brownBobMat,
        );
        herHairBack.position.set(0, 0.665, -0.014);
        for (const sx of [-0.09, 0.09]) {
          const bobSide = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.11, 6, 8), brownBobMat);
          bobSide.position.set(sx, 0.665, 0.026);
          her.add(bobSide);
        }
        // Heather-grey knit beanie + ribbed cuff + tiny black label tag!
        const herBeanie = new THREE.Mesh(
          new THREE.SphereGeometry(0.114, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
          greyBeanieMat,
        );
        herBeanie.position.set(0, 0.74, -0.01);
        herBeanie.rotation.x = -0.18;
        const herCuff = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.024, 8, 18), greyBeanieMat);
        herCuff.rotation.x = Math.PI / 2 - 0.18;
        herCuff.position.set(0, 0.745, -0.008);
        const beanieTag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.016, 0.012), beanieTagMat);
        beanieTag.position.set(0.045, 0.76, 0.106);
        for (const ex of [-0.036, 0.036]) {
          const eye = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 10, Math.PI), smileMat);
          eye.position.set(ex, 0.715, 0.102);
          her.add(eye);
        }
        her.add(herSweater, herHead, herHairBack, herBeanie, herCuff, beanieTag);
        scene.add(her);

        // === HIM (Right foreground, facing left toward her, smiling warmly!) ===
        // Black mont-bell winter jacket + slate-blue inner collar trim + light heather-grey hoodie + black-framed glasses!
        const him = new THREE.Group();
        him.position.set(0.62, 0.22, 0.66);
        him.rotation.y = -Math.PI / 2 + 0.26;
        him.scale.setScalar(1.42);

        const montbellMat = new THREE.MeshStandardMaterial({ color: '#151921', roughness: 0.55 });
        const greyHoodieMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.8 });
        const blueCollarMat = new THREE.MeshStandardMaterial({ color: '#3B6287', roughness: 0.75 });
        const blackFrameMat = new THREE.MeshStandardMaterial({ color: '#181C24', roughness: 0.35 });

        for (const lx of [-0.055, 0.055]) {
          const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.06, 0.12), bootMat);
          shoe.position.set(lx, 0.03, 0.01);
          const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 6, 8), darkPantsMat);
          leg.position.set(lx, 0.2, 0);
          leg.castShadow = true;
          him.add(shoe, leg);
        }
        // Black mont-bell outer jacket
        const jacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.128, 0.23, 6, 14), montbellMat);
        jacket.position.y = 0.49;
        jacket.castShadow = true;
        // Light-grey hoodie front panel + draped hood behind his neck
        const hoodieFront = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.045), greyHoodieMat);
        hoodieFront.position.set(0, 0.5, 0.112);
        const hoodieNeck = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.032, 8, 16), greyHoodieMat);
        hoodieNeck.rotation.x = Math.PI / 2 + 0.15;
        hoodieNeck.position.set(0, 0.625, -0.015);
        // Slate-blue inner collar trim peek
        const blueCollar = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.02, 6, 14, Math.PI * 1.1), blueCollarMat);
        blueCollar.rotation.x = Math.PI / 2;
        blueCollar.rotation.z = -Math.PI * 0.55;
        blueCollar.position.set(0, 0.61, 0.01);

        for (const sx of [-1, 1]) {
          const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.22, 6, 8), montbellMat);
          arm.position.set(sx * 0.145, 0.47, 0.02);
          arm.rotation.z = sx * 0.15;
          him.add(arm);
        }
        const himHead = new THREE.Mesh(new THREE.SphereGeometry(0.106, 16, 14), skinMat);
        himHead.position.y = 0.74;
        const himHair = new THREE.Mesh(
          new THREE.SphereGeometry(0.116, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
          darkHairMat,
        );
        himHair.position.set(0, 0.76, -0.01);
        himHair.rotation.x = -0.18;
        // Black-framed glasses!
        for (const gx of [-0.038, 0.038]) {
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 14), blackFrameMat);
          rim.position.set(gx, 0.742, 0.106);
          him.add(rim);
        }
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.008), blackFrameMat);
        bridge.position.set(0, 0.745, 0.106);
        him.add(jacket, hoodieFront, hoodieNeck, blueCollar, himHead, himHair, bridge);
        scene.add(him);

        // Camera looks right past the smiling couple to the solitary Lonely Tree centered between them!
        orbit.target.set(0, 0.85, -0.12);
        orbit.r = 4.55;
        orbit.gR = 4.55;
        orbit.az = 0.02;
        orbit.gAz = 0.02;
        orbit.pol = 1.24;
        orbit.gPol = 1.24;

        tick = (t, dt) => {
          snowTick(dt);
          lonelyTree.rotation.z = Math.sin(t * 0.85) * 0.018;
          her.rotation.z = Math.sin(t * 1.4) * 0.022;
          him.rotation.z = Math.sin(t * 1.4 + 1.2) * 0.02;
        };
      } else if (pageId === 4) {
        // Day 4 (Feb 4, 2024): 74th Sapporo Snow Festival Giant Snow Castle + Red & White Sapporo TV Tower!
        addPedestal('#EEF5FC', '#22324A');
        const snowTick = addSnowParticles();

        const snowSculptMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.62 });
        const iceTrimMat = new THREE.MeshStandardMaterial({
          color: '#BAE6FD',
          roughness: 0.25,
          metalness: 0.15,
        });
        const redTowerMat = new THREE.MeshStandardMaterial({ color: '#C83E37', roughness: 0.42 });
        const whiteTowerMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.45 });
        const clockGlowMat = new THREE.MeshStandardMaterial({
          color: '#FEF08A',
          emissive: '#F59E0B',
          emissiveIntensity: 1.0,
        });

        // Giant Sculpted Odori Park Snow Castle (left-center)
        const castle = new THREE.Group();
        castle.position.set(-0.42, 0.08, 0.08);
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 0.92), snowSculptMat);
        wall.position.y = 0.36;
        wall.castShadow = true;
        const gate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.96), iceTrimMat);
        gate.position.y = 0.21;
        const centerKeep = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.62, 0.64), snowSculptMat);
        centerKeep.position.y = 0.96;
        const keepSpire = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.56, 4), iceTrimMat);
        keepSpire.rotation.y = Math.PI / 4;
        keepSpire.position.y = 1.54;
        castle.add(wall, gate, centerKeep, keepSpire);

        for (const [tx, tz] of [
          [-0.64, -0.38],
          [0.64, -0.38],
          [-0.64, 0.38],
          [0.64, 0.38],
        ]) {
          const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.02, 10), snowSculptMat);
          turret.position.set(tx, 0.51, tz);
          turret.castShadow = true;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.4, 8), iceTrimMat);
          roof.position.set(tx, 1.2, tz);
          castle.add(turret, roof);
        }
        scene.add(castle);

        // Iconic Red & White Sapporo TV Tower (right-back)
        const tvTower = new THREE.Group();
        tvTower.position.set(1.05, 0.08, -0.35);
        const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 1.15, 4), redTowerMat);
        towerBase.rotation.y = Math.PI / 4;
        towerBase.position.y = 0.58;
        const obsDeck = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.26, 0.48), whiteTowerMat);
        obsDeck.position.y = 1.25;
        const clockFace = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.5), clockGlowMat);
        clockFace.position.y = 1.25;
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 0.95, 4), redTowerMat);
        spire.rotation.y = Math.PI / 4;
        spire.position.y = 1.85;
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.42, 6), whiteTowerMat);
        antenna.position.y = 2.48;
        tvTower.add(towerBase, obsDeck, clockFace, spire, antenna);
        scene.add(tvTower);

        addSnowPine(-1.42, -0.82, 0.85);
        addSnowPine(0.35, 1.12, 0.72);

        orbit.target.set(0.05, 0.95, 0);
        orbit.r = 6.2;
        orbit.gR = 6.2;
        tick = (t, dt) => {
          snowTick(dt);
          clockGlowMat.emissiveIntensity = 0.85 + Math.sin(t * 2.4) * 0.28;
        };
      } else if (pageId === 5) {
        // Day 5: Mount Yotei (Hokkaido's Mt. Fuji) over Niseko!
        addPedestal('#EDF5FC', '#22324A');
        const snowTick = addSnowParticles();
        const peak = new THREE.Mesh(
          new THREE.ConeGeometry(1.78, 2.05, 12),
          new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.62, flatShading: true }),
        );
        peak.position.set(0, 1.1, -0.2);
        peak.castShadow = true;
        scene.add(peak);

        addSnowPine(-1.25, 0.85, 0.95);
        addSnowPine(-0.55, 1.15, 0.78);
        addSnowPine(0.85, 1.05, 0.92);
        addSnowPine(1.35, 0.45, 0.8);

        orbit.target.set(0, 0.95, 0);
        orbit.r = 6.5;
        orbit.gR = 6.5;
        tick = (_, dt) => snowTick(dt);
      } else if (pageId === 6) {
        // Day 6 Real Story: Short-hair girl in white jacket & black pants snowboarding Annupuri
        // and falling face-down into the snow right before reaching the bottom!
        addPedestal('#EDF6FD', '#22324A');
        const snowTick = addSnowParticles();

        const slopeGroup = new THREE.Group();
        slopeGroup.position.set(0, 0.68, 0);
        slopeGroup.rotation.x = 0.36;
        scene.add(slopeGroup);

        const slope = new THREE.Mesh(
          new THREE.BoxGeometry(2.85, 0.22, 2.75),
          new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.52 }),
        );
        slope.receiveShadow = true;
        slopeGroup.add(slope);

        addSnowPine(-1.38, -0.55, 0.95);
        addSnowPine(1.35, -0.45, 0.9);
        addSnowPine(-1.25, 0.85, 0.72);

        // === Short-Hair Girl Snowboarder (Photo-Matched Outfit!) ===
        // Geometric white/grey/slate-blue triangle jacket + hood, white gloves,
        // grey knit beanie with pom-pom, dark short hair, navy-black pants,
        // black boots & mustard-gold bindings on a dark board!
        const riderPivot = new THREE.Group();
        riderPivot.scale.setScalar(1.32);
        slopeGroup.add(riderPivot);

        // Procedural geometric camo/triangle canvas texture matching the jacket
        const jCanvas = document.createElement('canvas');
        jCanvas.width = 256;
        jCanvas.height = 256;
        const jCtx = jCanvas.getContext('2d');
        if (jCtx) {
          jCtx.fillStyle = '#F3F5F7';
          jCtx.fillRect(0, 0, 256, 256);
          const polys: Array<{ color: string; pts: [number, number][] }> = [
            { color: '#2F3D4C', pts: [[10, 12], [76, 30], [34, 88]] },
            { color: '#9BA6B2', pts: [[76, 30], [148, 8], [122, 74]] },
            { color: '#456178', pts: [[148, 8], [220, 44], [166, 98]] },
            { color: '#CBD3DC', pts: [[0, 96], [56, 84], [48, 152], [0, 146]] },
            { color: '#394857', pts: [[56, 84], [134, 72], [110, 142]] },
            { color: '#536F86', pts: [[134, 72], [202, 92], [162, 162]] },
            { color: '#A5B0BC', pts: [[202, 92], [256, 60], [256, 138], [198, 146]] },
            { color: '#263240', pts: [[22, 166], [96, 150], [72, 232]] },
            { color: '#8C99A6', pts: [[96, 150], [166, 166], [132, 240]] },
            { color: '#466179', pts: [[166, 166], [244, 154], [222, 238]] },
            { color: '#DCE2E8', pts: [[110, 142], [166, 166], [134, 72]] },
          ];
          for (const poly of polys) {
            jCtx.beginPath();
            poly.pts.forEach(([px, py], i) => {
              if (i === 0) jCtx.moveTo(px, py);
              else jCtx.lineTo(px, py);
            });
            jCtx.closePath();
            jCtx.fillStyle = poly.color;
            jCtx.fill();
          }
        }
        const jacketTex = new THREE.CanvasTexture(jCanvas);
        jacketTex.wrapS = THREE.RepeatWrapping;
        jacketTex.wrapT = THREE.RepeatWrapping;
        jacketTex.colorSpace = THREE.SRGBColorSpace;
        disposables.push(jacketTex);

        const camoJacketMat = new THREE.MeshStandardMaterial({ map: jacketTex, roughness: 0.48 });
        const whiteGloveMat = new THREE.MeshStandardMaterial({ color: '#F7F9FB', roughness: 0.5 });
        const blackPantsMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.72 });
        const bootMat = new THREE.MeshStandardMaterial({ color: '#0F141C', roughness: 0.65 });
        const bindingMat = new THREE.MeshStandardMaterial({ color: '#C68A35', roughness: 0.42 });
        const beanieMat = new THREE.MeshStandardMaterial({ color: '#7D868F', roughness: 0.85 });
        const beanieCuffMat = new THREE.MeshStandardMaterial({ color: '#6C757E', roughness: 0.88 });
        const skinMat = new THREE.MeshStandardMaterial({ color: '#F6CFB8', roughness: 0.55 });
        const hairMat = new THREE.MeshStandardMaterial({ color: '#271A14', roughness: 0.65 });
        const boardMat = new THREE.MeshStandardMaterial({ color: '#382B26', roughness: 0.3, metalness: 0.15 });
        const boardEdgeMat = new THREE.MeshStandardMaterial({ color: '#6E5A52', roughness: 0.35 });

        // Sleek dark snowboard (sideways stance)
        const boardGroup = new THREE.Group();
        const boardDeck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.62), boardMat);
        boardDeck.position.y = 0.015;
        boardDeck.castShadow = true;
        const noseTip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.025, 12), boardEdgeMat);
        noseTip.position.set(0, 0.02, 0.31);
        const tailTip = noseTip.clone();
        tailTip.position.z = -0.31;
        boardGroup.add(boardDeck, noseTip, tailTip);
        boardGroup.rotation.y = 0.35;
        riderPivot.add(boardGroup);

        // Deep navy-black snow pants + black boots + mustard-gold bindings!
        for (const [lx, lz] of [
          [-0.045, 0.11],
          [0.045, -0.11],
        ]) {
          const boot = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.068, 0.105), bootMat);
          boot.position.set(lx, 0.056, lz);
          // Mustard-tan binding highback & toe strap
          const highback = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.105, 0.028), bindingMat);
          highback.position.set(lx, 0.095, lz - 0.048);
          const strap = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.026, 0.05), bindingMat);
          strap.position.set(lx, 0.082, lz + 0.015);
          const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.16, 6, 8), blackPantsMat);
          leg.position.set(lx, 0.17, lz * 0.65);
          leg.castShadow = true;
          riderPivot.add(boot, highback, strap, leg);
        }

        const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.104, 0.09, 10), blackPantsMat);
        hips.position.y = 0.26;
        riderPivot.add(hips);

        // Geometric White/Slate-Blue/Charcoal Patchwork Jacket + Puffy Draped Hood!
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.17, 6, 14), camoJacketMat);
        torso.position.y = 0.42;
        torso.castShadow = true;
        const jacketHem = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.125, 0.09, 12), camoJacketMat);
        jacketHem.position.y = 0.3;
        const hood = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), camoJacketMat);
        hood.scale.set(1.08, 0.82, 0.95);
        hood.position.set(0, 0.55, -0.095);
        riderPivot.add(torso, jacketHem, hood);

        // Patterned Jacket Sleeves + White Snow Gloves/Mittens!
        const makeArm = (side: -1 | 1) => {
          const arm = new THREE.Group();
          arm.position.set(side * 0.13, 0.5, 0);
          const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.16, 6, 8), camoJacketMat);
          sleeve.position.set(side * 0.06, -0.07, 0.02);
          sleeve.rotation.z = side * 0.55;
          const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), whiteGloveMat);
          mitten.position.set(side * 0.13, -0.15, 0.04);
          arm.add(sleeve, mitten);
          return arm;
        };
        const leftArm = makeArm(-1);
        const rightArm = makeArm(1);
        riderPivot.add(leftArm, rightArm);

        // Head + Short Straight Dark Hair + Heather-Grey Knit Pom-Pom Beanie!
        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.66, 0.01);
        const face = new THREE.Mesh(new THREE.SphereGeometry(0.102, 16, 14), skinMat);
        face.castShadow = true;
        headGroup.add(face);

        // Short straight dark hair peeking out beneath the grey beanie
        const hairBack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.102, 0.114, 0.13, 14, 1, false, Math.PI * 0.62, Math.PI * 1.76),
          hairMat,
        );
        hairBack.position.set(0, -0.045, -0.012);
        for (const sx of [-0.088, 0.088]) {
          const sideBob = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.095, 6, 8), hairMat);
          sideBob.position.set(sx, -0.04, 0.025);
          sideBob.rotation.z = sx > 0 ? 0.1 : -0.1;
          headGroup.add(sideBob);
        }

        // Cozy heather-grey knit beanie dome + ribbed cuff + fluffy pom-pom on top!
        const beanieDome = new THREE.Mesh(
          new THREE.SphereGeometry(0.112, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
          beanieMat,
        );
        beanieDome.position.set(0, 0.022, -0.008);
        beanieDome.rotation.x = -0.16;
        const beanieCuff = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.024, 8, 18), beanieCuffMat);
        beanieCuff.rotation.x = Math.PI / 2 - 0.16;
        beanieCuff.position.set(0, 0.03, -0.006);
        const pomPom = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), beanieMat);
        pomPom.position.set(0, 0.15, -0.03);

        // Cute eyes
        const eyeMat = new THREE.MeshBasicMaterial({ color: '#1E293B' });
        for (const ex of [-0.035, 0.035]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), eyeMat);
          eye.position.set(ex, 0.0, 0.098);
          headGroup.add(eye);
        }
        headGroup.add(hairBack, beanieDome, beanieCuff, pomPom);
        riderPivot.add(headGroup);

        // Comedic Snow-Poof Splash Burst around the face-plant spot!
        const poofGroup = new THREE.Group();
        poofGroup.position.set(0.08, 0.16, 0.62);
        slopeGroup.add(poofGroup);
        const poofs: { mesh: THREE.Mesh; dir: THREE.Vector3 }[] = [];
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const m = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 8, 8),
            new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0 }),
          );
          poofGroup.add(m);
          poofs.push({
            mesh: m,
            dir: new THREE.Vector3(Math.cos(ang) * 0.55, 0.25 + (i % 2) * 0.18, Math.sin(ang) * 0.55),
          });
        }

        // Tiny cartoon golden dizzy stars hovering above her head when face-down!
        const dizzyGroup = new THREE.Group();
        const starMat = new THREE.MeshStandardMaterial({
          color: '#F4C95D',
          emissive: '#F59E0B',
          emissiveIntensity: 0.75,
        });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), starMat);
          st.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
          dizzyGroup.add(st);
        }
        dizzyGroup.visible = false;
        slopeGroup.add(dizzyGroup);

        // === HIM Standing at the Top of the Hill Watching (matched to image.png!) ===
        // Crimson-red snow jacket, black baggy snow pants, black boots, dark hair & silver mirror ski goggles!
        const watcher = new THREE.Group();
        watcher.position.set(-0.62, 0.11, -1.14);
        watcher.rotation.x = -0.36; // stand vertically upright against the slope!
        watcher.rotation.y = 0.25;
        watcher.scale.setScalar(1.36);

        const redJacketMat = new THREE.MeshStandardMaterial({ color: '#C81E2B', roughness: 0.45 });
        const mirrorGoggleMat = new THREE.MeshStandardMaterial({
          color: '#CBD5E1',
          metalness: 0.85,
          roughness: 0.12,
        });

        for (const lx of [-0.055, 0.055]) {
          const wBoot = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.075, 0.13), bootMat);
          wBoot.position.set(lx, 0.038, 0.02);
          const wLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.2, 6, 8), blackPantsMat);
          wLeg.position.set(lx, 0.18, 0);
          wLeg.castShadow = true;
          watcher.add(wBoot, wLeg);
        }
        const wHips = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.09, 10), blackPantsMat);
        wHips.position.y = 0.28;
        const wJacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.2, 6, 12), redJacketMat);
        wJacket.position.y = 0.45;
        wJacket.castShadow = true;
        const wHem = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.1, 12), redJacketMat);
        wHem.position.y = 0.33;
        const wHood = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), redJacketMat);
        wHood.position.set(0, 0.56, -0.095);
        for (const sx of [-1, 1]) {
          const wArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.2, 6, 8), redJacketMat);
          wArm.position.set(sx * 0.145, 0.42, 0.02);
          wArm.rotation.z = sx * 0.12;
          const wHand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), skinMat);
          wHand.position.set(sx * 0.16, 0.3, 0.03);
          watcher.add(wArm, wHand);
        }

        const watcherHead = new THREE.Group();
        watcherHead.position.set(0, 0.69, 0.01);
        const wFace = new THREE.Mesh(new THREE.SphereGeometry(0.102, 16, 14), skinMat);
        const wHair = new THREE.Mesh(
          new THREE.SphereGeometry(0.112, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
          hairMat,
        );
        wHair.position.set(0, 0.018, -0.008);
        const wStrap = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.016, 6, 18), blackPantsMat);
        wStrap.rotation.x = Math.PI / 2;
        wStrap.position.set(0, 0.022, 0);
        const wVisor = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.068, 0.055), mirrorGoggleMat);
        wVisor.position.set(0, 0.02, 0.092);
        watcherHead.add(wFace, wHair, wStrap, wVisor);

        watcher.add(wHips, wJacket, wHem, wHood, watcherHead);
        slopeGroup.add(watcher);

        orbit.target.set(0, 0.72, 0.12);
        orbit.r = 6.1;
        orbit.gR = 6.1;
        orbit.az = 0.48;
        orbit.gAz = 0.48;

        // 6.4s real-story animation loop:
        // 0.00–0.56: She carves down Annupuri while he watches from the top
        // 0.56–0.66: She catches an edge right near the bottom & face-plants!
        // 0.66–0.94: She lies face-down in the snow while he looks down & shakes head laughing
        // 0.94–1.00: Brief reset back to top
        const CYCLE_SEC = 6.4;
        tick = (t, dt) => {
          snowTick(dt);
          const u = (t % CYCLE_SEC) / CYCLE_SEC;

          if (u < 0.56) {
            const p = u / 0.56;
            const z = -0.92 + p * 1.19;
            const x = Math.sin(p * Math.PI * 2.5) * 0.44 + 0.12;
            const turnVel = Math.cos(p * Math.PI * 2.5);

            riderPivot.visible = true;
            riderPivot.position.set(x, 0.11, z);
            riderPivot.rotation.set(0, turnVel * 0.55, -turnVel * 0.22);
            leftArm.rotation.set(0, 0, 0.25 + turnVel * 0.2);
            rightArm.rotation.set(0, 0, -0.25 + turnVel * 0.2);
            dizzyGroup.visible = false;
            poofs.forEach((pf) => {
              (pf.mesh.material as THREE.MeshStandardMaterial).opacity = 0;
            });

            // Him calmly tracking her left & right from the top of the hill
            watcherHead.rotation.y = Math.atan2(x + 0.62, Math.max(0.25, z + 1.14)) * 0.55;
            watcherHead.rotation.x = 0.18 + p * 0.18;
          } else if (u < 0.66) {
            const f = (u - 0.56) / 0.1;
            const ease = f * f;
            const xEnd = Math.sin(Math.PI * 2.5) * 0.44 + 0.12;
            const z = 0.27 + f * 0.16;
            const x = xEnd * (1 - f * 0.35);

            riderPivot.visible = true;
            riderPivot.position.set(x, 0.11 + ease * 0.08, z);
            riderPivot.rotation.set(ease * (Math.PI / 2 - 0.05), 0.12 * (1 - ease), -0.15 * (1 - ease));
            leftArm.rotation.set(-ease * 1.25, 0, 0.5 + ease * 0.55);
            rightArm.rotation.set(-ease * 1.25, 0, -0.5 - ease * 0.55);
            dizzyGroup.visible = false;

            poofGroup.position.set(x, 0.18, z + 0.55);
            poofs.forEach((pf) => {
              pf.mesh.position.copy(pf.dir).multiplyScalar(ease * 0.65);
              pf.mesh.scale.setScalar(0.5 + ease * 0.9);
              (pf.mesh.material as THREE.MeshStandardMaterial).opacity = ease * 0.85;
            });

            watcherHead.rotation.x = 0.38;
          } else if (u < 0.94) {
            const s = (u - 0.66) / 0.28;
            const xFinal = (Math.sin(Math.PI * 2.5) * 0.44 + 0.12) * 0.65;
            const zFinal = 0.43;

            riderPivot.visible = true;
            riderPivot.position.set(xFinal, 0.19, zFinal);
            riderPivot.rotation.set(Math.PI / 2 - 0.04, 0, Math.sin(t * 7.5) * 0.055);
            leftArm.rotation.set(-1.35, 0, 1.05);
            rightArm.rotation.set(-1.35, 0, -1.05);

            const poofFade = Math.max(0, 1 - s * 2.2);
            poofGroup.position.set(xFinal, 0.18, zFinal + 0.55);
            poofs.forEach((pf) => {
              pf.mesh.position.copy(pf.dir).multiplyScalar(0.65 + s * 0.75);
              pf.mesh.scale.setScalar(1.35 + s * 0.5);
              (pf.mesh.material as THREE.MeshStandardMaterial).opacity = poofFade * 0.8;
            });

            dizzyGroup.visible = true;
            dizzyGroup.position.set(xFinal, 0.52, zFinal + 0.82);
            dizzyGroup.rotation.y = t * 4.5;

            // Him looking down from the hilltop shaking his head amused!
            watcherHead.rotation.x = 0.42;
            watcherHead.rotation.y = 0.32 + Math.sin(t * 7) * 0.18;
          } else {
            riderPivot.visible = false;
            dizzyGroup.visible = false;
          }
        };
      } else {
        tick = buildCloudFlightScene('#006564');
      }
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
      orbit.gR = THREE.MathUtils.clamp(orbit.gR + e.deltaY * 0.006, 3.6, 10.0);
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 330;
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

      if (pageId !== 'overview' && theme) {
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
  }, [pageId, trip.id, theme, day3Scene]);

  const spotsMap =
    theme === 'melbourne'
      ? MELBOURNE_SPOTS
      : theme === 'hokkaido'
        ? HOKKAIDO_SPOTS
        : HIROSHIMA_SPOTS;
  const spotInfo =
    pageId === 'overview'
      ? {
          label: trip.flights[0]
            ? `${trip.flights[0].from.code} ✈ ${trip.flights[0].to.code}`
            : trip.title,
          sub: trip.flights[0] ? `${trip.flights[0].distanceKm.toLocaleString()} km` : trip.country,
        }
      : theme === 'hokkaido' && pageId === 3 && day3Scene === 'lonelyTree'
        ? { label: '🎄 Lonely Tree · 聖誕樹', sub: 'Biei · Feb 3' }
        : spotsMap[pageId] ?? {
            label: trip.days.find((d) => d.dayNumber === pageId)?.title ?? `Day ${pageId}`,
            sub: trip.days.find((d) => d.dayNumber === pageId)?.region ?? trip.country,
          };

  return (
    <div className="hero3d-card">
      <div ref={mountRef} className="hero3d-canvas" />

      {theme === 'hokkaido' && pageId === 3 && (
        <div className="hero3d-scene-pills" role="group" aria-label="Day 3 highlight models">
          <button
            type="button"
            id="btn-scene-proposal"
            className={`h3d-pill-btn ${day3Scene === 'proposal' ? 'active' : ''}`}
            onClick={() => setDay3Scene('proposal')}
          >
            💍 Proposal
          </button>
          <button
            type="button"
            id="btn-scene-lonelytree"
            className={`h3d-pill-btn ${day3Scene === 'lonelyTree' ? 'active' : ''}`}
            onClick={() => setDay3Scene('lonelyTree')}
          >
            🎄 Lonely Tree
          </button>
        </div>
      )}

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
