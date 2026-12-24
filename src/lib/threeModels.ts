import * as THREE from 'three';

export interface AnimatedAirplane {
  group: THREE.Group;
  navLightLeft: THREE.Mesh;
  navLightRight: THREE.Mesh;
}

export interface AnimatedCar {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  headlights: THREE.Mesh[];
}

export interface AnimatedFerry {
  group: THREE.Group;
  puffs: THREE.Mesh[];
}

export interface AnimatedBike {
  group: THREE.Group;
  wheels: THREE.Mesh[];
}

export interface AnimatedCrane {
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
}

export interface AnimatedCat {
  group: THREE.Group;
  tail: THREE.Group;
}

/**
 * Procedural 3D Jet Airplane (forward axis = +Z)
 */
export function createAirplaneModel(tailColor = '#7B3FE4'): AnimatedAirplane {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#FBF9F4',
    roughness: 0.25,
    metalness: 0.2,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: '#DCE4EE',
    roughness: 0.35,
    metalness: 0.25,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: tailColor,
    roughness: 0.3,
    metalness: 0.15,
  });
  const coralAccentMat = new THREE.MeshStandardMaterial({
    color: '#D95D39',
    roughness: 0.3,
    metalness: 0.15,
  });
  const cockpitMat = new THREE.MeshStandardMaterial({
    color: '#14213D',
    roughness: 0.1,
    metalness: 0.8,
  });
  const engineMat = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    roughness: 0.3,
    metalness: 0.6,
  });

  // Main fuselage cylinder + rounded nose + tapered tail
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.35, 16), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.castShadow = true;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), bodyMat);
  nose.scale.set(1, 0.92, 1.9);
  nose.position.set(0, -0.01, 0.67);
  group.add(nose);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 16), bodyMat);
  tailCone.rotation.x = -Math.PI / 2;
  tailCone.position.set(0, 0.02, -0.92);
  group.add(tailCone);

  // Cockpit windshield
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.07, 0.22), cockpitMat);
  cockpit.position.set(0, 0.075, 0.66);
  cockpit.rotation.x = 0.28;
  group.add(cockpit);

  // Livery stripe along fuselage
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.032, 1.15), coralAccentMat);
  stripe.position.set(0, -0.01, 0.02);
  group.add(stripe);

  // Swept main wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.28);
  wingShape.lineTo(1.05, -0.25);
  wingShape.lineTo(1.05, -0.4);
  wingShape.lineTo(0, -0.14);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 2,
  });

  const rightWing = new THREE.Mesh(wingGeo, bellyMat);
  rightWing.rotation.x = Math.PI / 2;
  rightWing.position.set(0.06, -0.02, 0.14);
  rightWing.castShadow = true;
  group.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  leftWing.position.x = -0.06;
  group.add(leftWing);

  // Winglets
  const wingletGeo = new THREE.BoxGeometry(0.025, 0.16, 0.12);
  const rWinglet = new THREE.Mesh(wingletGeo, tailMat);
  rWinglet.position.set(1.09, 0.05, -0.18);
  rWinglet.rotation.z = -0.25;
  group.add(rWinglet);

  const lWinglet = rWinglet.clone();
  lWinglet.position.x = -1.09;
  lWinglet.rotation.z = 0.25;
  group.add(lWinglet);

  // Twin turbofan engines
  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.058, 0.28, 12), engineMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 0.42, -0.09, 0.08);
    group.add(nacelle);
  }

  // Vertical tail fin
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(-0.34, 0.48);
  finShape.lineTo(-0.48, 0.48);
  finShape.lineTo(-0.32, 0);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.03,
    bevelEnabled: false,
  });
  const fin = new THREE.Mesh(finGeo, tailMat);
  fin.rotation.y = Math.PI / 2;
  fin.position.set(-0.015, 0.08, -0.68);
  group.add(fin);

  // Horizontal stabilizers
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.024, 0.18), bellyMat);
  hStab.position.set(0, 0.04, -0.88);
  group.add(hStab);

  // Wingtip nav lights
  const navLightLeft = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#EF4444' }),
  );
  navLightLeft.position.set(-1.11, 0.02, -0.18);
  group.add(navLightLeft);

  const navLightRight = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#22C55E' }),
  );
  navLightRight.position.set(1.11, 0.02, -0.18);
  group.add(navLightRight);

  return { group, navLightLeft, navLightRight };
}

/**
 * Procedural 3D Nissan Kicks e-POWER SUV (forward = +Z)
 */
export function createCarModel(color = '#E05A36'): AnimatedCar {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.35 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#1B2845', roughness: 0.25, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#334E68', roughness: 0.1, metalness: 0.75 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1E242B', roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#D8DEE9', roughness: 0.25, metalness: 0.8 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#FFF6D6',
    emissive: '#FFE8A3',
    emissiveIntensity: 0.6,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#EF4444',
    emissive: '#DC2626',
    emissiveIntensity: 0.5,
  });

  // Lower body
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.82), bodyMat);
  chassis.position.set(0, 0.17, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Cabin upper (two-tone dark roof like Nissan Kicks!)
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.44), glassMat);
  cabin.position.set(0, 0.32, -0.05);
  cabin.castShadow = true;
  group.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.035, 0.43), roofMat);
  roof.position.set(0, 0.41, -0.05);
  group.add(roof);

  // Little luggage rack box on roof for road trip vibes!
  const roofBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.06, 0.28),
    new THREE.MeshStandardMaterial({ color: '#F4EDE1', roughness: 0.4 }),
  );
  roofBox.position.set(0, 0.455, -0.06);
  group.add(roofBox);

  // Headlights & Taillights
  const headlights: THREE.Mesh[] = [];
  for (const sx of [-0.14, 0.14]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.03), headlightMat);
    hl.position.set(sx, 0.2, 0.415);
    group.add(hl);
    headlights.push(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.03), taillightMat);
    tl.position.set(sx, 0.21, -0.415);
    group.add(tl);
  }

  // Wheels
  const wheels: THREE.Mesh[] = [];
  const wheelPositions: [number, number][] = [
    [-0.22, 0.24],
    [0.22, 0.24],
    [-0.22, -0.24],
    [0.22, -0.24],
  ];
  for (const [wx, wz] of wheelPositions) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.065, 14), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(wx, 0.09, wz);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.072, 10), rimMat);
    tire.add(rim);
    group.add(tire);
    wheels.push(tire);
  }

  return { group, wheels, headlights };
}

/**
 * Procedural 3D Seto Inland Sea Passenger Ferry (forward = +Z)
 */
export function createFerryModel(): AnimatedFerry {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#1B365D', roughness: 0.4 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#D95D39', roughness: 0.35 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#FAF8F4', roughness: 0.35 });
  const winMat = new THREE.MeshStandardMaterial({
    color: '#FFE6A7',
    emissive: '#F59E0B',
    emissiveIntensity: 0.4,
  });

  // Hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 1.02), hullMat);
  hull.position.set(0, 0.09, 0);
  hull.castShadow = true;
  group.add(hull);

  // Pointed bow
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.34, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.scale.set(1.25, 1, 0.6);
  bow.position.set(0, 0.09, 0.62);
  group.add(bow);

  // Red waterline stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.475, 0.032, 1.0), stripeMat);
  stripe.position.set(0, 0.15, 0);
  group.add(stripe);

  // Main passenger cabin
  const cabin1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.72), deckMat);
  cabin1.position.set(0, 0.26, -0.02);
  cabin1.castShadow = true;
  group.add(cabin1);

  // Windows strip
  const winStrip = new THREE.Mesh(new THREE.BoxGeometry(0.395, 0.06, 0.56), winMat);
  winStrip.position.set(0, 0.27, 0);
  group.add(winStrip);

  // Upper bridge
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.34), deckMat);
  bridge.position.set(0, 0.4, 0.08);
  group.add(bridge);

  // Funnel
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.22, 10), stripeMat);
  funnel.position.set(0, 0.46, -0.2);
  group.add(funnel);

  // Cartoon steam puffs
  const puffs: THREE.Mesh[] = [];
  const puffMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    transparent: true,
    opacity: 0.78,
    roughness: 0.9,
  });
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055 + i * 0.015, 8, 8), puffMat.clone());
    puff.position.set(0, 0.6 + i * 0.12, -0.22 - i * 0.08);
    group.add(puff);
    puffs.push(puff);
  }

  return { group, puffs };
}

/**
 * Procedural 3D Naoshima Rental e-Bike (forward = +Z)
 */
export function createBicycleModel(): AnimatedBike {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#2A7B76', roughness: 0.35, metalness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.8 });
  const basketMat = new THREE.MeshStandardMaterial({ color: '#D4A373', roughness: 0.7 });
  const hatMat = new THREE.MeshStandardMaterial({ color: '#F4C95D', roughness: 0.6 });

  const wheels: THREE.Mesh[] = [];
  for (const wz of [-0.18, 0.18]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 8, 18), tireMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0, 0.12, wz);
    group.add(wheel);
    wheels.push(wheel);
  }

  // Frame bar
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.36), frameMat);
  bar.position.set(0, 0.2, 0);
  group.add(bar);

  // Handlebar post & bar
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), frameMat);
  post.position.set(0, 0.24, 0.14);
  post.rotation.x = -0.25;
  group.add(post);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 8), tireMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.34, 0.13);
  group.add(handlebar);

  // Cute front basket
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.11), basketMat);
  basket.position.set(0, 0.28, 0.23);
  group.add(basket);

  // Little stylized rider silhouette with sunhat
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.06, 0.12, 6, 8),
    new THREE.MeshStandardMaterial({ color: '#D95D39', roughness: 0.5 }),
  );
  torso.position.set(0, 0.34, -0.05);
  torso.rotation.x = 0.22;
  group.add(torso);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.015, 14), hatMat);
  brim.position.set(0, 0.49, -0.02);
  group.add(brim);

  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8), hatMat);
  crown.position.set(0, 0.51, -0.02);
  group.add(crown);

  return { group, wheels };
}

/**
 * Procedural 3D Sanyo Shinkansen Bullet Train (forward = +Z)
 */
export function createShinkansenModel(): THREE.Group {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.2, metalness: 0.25 });
  const blueMat = new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.25, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.1, metalness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.35), whiteMat);
  body.position.set(0, 0.14, 0);
  body.castShadow = true;
  group.add(body);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.252, 0.04, 1.32), blueMat);
  stripe.position.set(0, 0.11, 0);
  group.add(stripe);

  // Aerodynamic nose cones front & back
  for (const dir of [-1, 1]) {
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 12), whiteMat);
    nose.rotation.x = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    nose.scale.set(0.85, 1, 0.72);
    nose.position.set(0, 0.11, dir * 0.86);
    group.add(nose);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.14), glassMat);
    cab.position.set(0, 0.2, dir * 0.65);
    group.add(cab);
  }

  return group;
}

/**
 * Procedural Yayoi Kusama-inspired Spotted Pumpkin (Yellow or Red)
 */
export function createPumpkinModel(isYellow = true): THREE.Group {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isYellow ? '#F4C430' : '#D63230';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#111827';
    for (let x = 8; x < 256; x += 20) {
      for (let y = 10; y < 128; y += 16) {
        const radius = y > 35 && y < 95 ? 4.5 : 2.8;
        ctx.beginPath();
        ctx.arc(x + (y % 32 === 10 ? 0 : 8), y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.05 });

  // Ribbed pumpkin silhouette from overlapping spheres
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), mat);
    lobe.scale.set(0.75, 0.96, 0.75);
    lobe.position.set(Math.cos(angle) * 0.1, 0.22, Math.sin(angle) * 0.1);
    lobe.castShadow = true;
    group.add(lobe);
  }

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.05, 0.14, 8),
    new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.7 }),
  );
  stem.position.set(0, 0.45, 0);
  stem.rotation.z = 0.2;
  group.add(stem);

  return group;
}

/**
 * Procedural Origami Orizuru Paper Crane for Hiroshima
 */
export function createOrizuruModel(): AnimatedCrane {
  const group = new THREE.Group();
  const paperMat = new THREE.MeshStandardMaterial({
    color: '#F7D060',
    roughness: 0.55,
    side: THREE.DoubleSide,
  });

  // Central folded diamond body
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), paperMat);
  body.scale.set(0.7, 0.55, 1.35);
  group.add(body);

  // Neck + head
  const neck = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.32, 4), paperMat);
  neck.position.set(0, 0.14, 0.22);
  neck.rotation.x = 0.6;
  group.add(neck);

  // Tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34, 4), paperMat);
  tail.position.set(0, 0.14, -0.24);
  tail.rotation.x = -0.65;
  group.add(tail);

  // Articulated wings
  const wingGeo = new THREE.BufferGeometry();
  const vertices = new Float32Array([0, 0, 0.15, 0.48, 0.08, -0.02, 0, 0, -0.15]);
  wingGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  wingGeo.computeVertexNormals();

  const rightWing = new THREE.Group();
  const rwMesh = new THREE.Mesh(wingGeo, paperMat);
  rightWing.add(rwMesh);
  group.add(rightWing);

  const leftWing = new THREE.Group();
  const lwMesh = new THREE.Mesh(wingGeo, paperMat);
  lwMesh.scale.x = -1;
  leftWing.add(lwMesh);
  group.add(leftWing);

  return { group, leftWing, rightWing };
}

/**
 * Adorable Sitting Onomichi Calico Cat for Cat Alley
 */
export function createCatModel(): AnimatedCat {
  const group = new THREE.Group();
  const creamMat = new THREE.MeshStandardMaterial({ color: '#FAF3E0', roughness: 0.6 });
  const gingerMat = new THREE.MeshStandardMaterial({ color: '#D97736', roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#2B2D42', roughness: 0.5 });

  // Body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), creamMat);
  body.scale.set(0.95, 1.15, 0.95);
  body.position.set(0, 0.2, 0);
  body.castShadow = true;
  group.add(body);

  // Calico patch
  const patch = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), gingerMat);
  patch.position.set(0.08, 0.24, -0.04);
  group.add(patch);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), creamMat);
  head.position.set(0, 0.44, 0.04);
  group.add(head);

  // Ears
  const earGeo = new THREE.ConeGeometry(0.05, 0.11, 4);
  const leftEar = new THREE.Mesh(earGeo, gingerMat);
  leftEar.position.set(-0.08, 0.57, 0.04);
  leftEar.rotation.z = 0.22;
  group.add(leftEar);

  const rightEar = new THREE.Mesh(earGeo, darkMat);
  rightEar.position.set(0.08, 0.57, 0.04);
  rightEar.rotation.z = -0.22;
  group.add(rightEar);

  // Eyes
  for (const ex of [-0.05, 0.05]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), darkMat);
    eye.position.set(ex, 0.46, 0.16);
    group.add(eye);
  }

  // Animated Tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.14, -0.14);
  const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.22, 6, 8), gingerMat);
  tailMesh.position.set(0, 0.12, -0.06);
  tailMesh.rotation.x = -0.55;
  tail.add(tailMesh);
  group.add(tail);

  return { group, tail };
}

/**
 * Generates a stylized editorial Earth atlas texture completely offline (zero CORS)
 */
export function createEarthTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Ocean bathymetry gradient
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, 1024);
    oceanGrad.addColorStop(0, '#132842');
    oceanGrad.addColorStop(0.25, '#1B3B5E');
    oceanGrad.addColorStop(0.5, '#1F4B73');
    oceanGrad.addColorStop(0.75, '#1B3B5E');
    oceanGrad.addColorStop(1, '#12243B');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, 2048, 1024);

    // Subtle latitude & longitude atlas graticule
    ctx.strokeStyle = 'rgba(247, 244, 238, 0.09)';
    ctx.lineWidth = 1;
    for (let lon = -180; lon <= 180; lon += 15) {
      const x = ((lon + 180) / 360) * 2048;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 1024);
      ctx.stroke();
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const y = ((90 - lat) / 180) * 1024;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(2048, y);
      ctx.stroke();
    }

    const toXY = (lon: number, lat: number): [number, number] => [
      ((lon + 180) / 360) * 2048,
      ((90 - lat) / 180) * 1024,
    ];

    const drawPoly = (coords: [number, number][], fill = '#D9CEB8', stroke = '#B9AA8E') => {
      ctx.beginPath();
      coords.forEach(([lon, lat], idx) => {
        const [x, y] = toXY(lon, lat);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    };

    // Simplified accurate world landmass silhouettes
    // North America
    drawPoly([
      [-165, 62], [-140, 69], [-100, 70], [-80, 62], [-60, 48], [-74, 40], [-82, 25],
      [-97, 26], [-90, 15], [-78, 8], [-105, 18], [-122, 34], [-130, 52], [-150, 60],
    ]);
    // South America
    drawPoly([
      [-78, 10], [-62, 10], [-35, -6], [-40, -22], [-56, -38], [-68, -55], [-75, -45], [-81, -5],
    ]);
    // Europe
    drawPoly([
      [-9, 36], [4, 43], [14, 40], [26, 38], [32, 46], [40, 56], [30, 70], [10, 63], [-4, 50],
    ]);
    // Africa
    drawPoly([
      [-17, 15], [-6, 36], [11, 37], [32, 31], [44, 12], [51, 11], [40, -10], [32, -26],
      [20, -35], [12, -16], [8, 4], [-12, 6],
    ]);
    // Asia mainland
    drawPoly([
      [34, 42], [60, 68], [105, 73], [140, 68], [170, 64], [142, 54], [135, 44], [129, 35],
      [121, 39], [122, 31], [118, 24], [114, 22], [108, 21], [109, 12], [103, 2], [99, 14],
      [90, 22], [80, 8], [72, 20], [62, 25], [50, 30], [36, 36],
    ]);
    // Taiwan
    drawPoly([
      [120.2, 22.0], [121.6, 22.5], [121.9, 25.1], [120.8, 25.2], [120.1, 23.5],
    ], '#E5D5B5');
    // Japan Archipelago (highlighted warmly!)
    // Kyushu
    drawPoly([
      [129.6, 31.2], [131.5, 31.4], [131.9, 33.4], [130.0, 33.8], [129.4, 32.6],
    ], '#E8C496', '#D95D39');
    // Shikoku
    drawPoly([
      [132.4, 33.0], [134.6, 33.4], [134.5, 34.3], [132.7, 34.0],
    ], '#E8C496', '#D95D39');
    // Honshu (with Hiroshima / Okayama / Tokyo curve!)
    drawPoly([
      [131.0, 34.0], [133.5, 34.4], [135.5, 34.6], [137.0, 34.8], [139.8, 35.4], [141.0, 37.5],
      [141.6, 41.2], [140.2, 41.2], [139.2, 38.0], [136.8, 36.8], [134.0, 35.6], [131.4, 34.6],
    ], '#E8C496', '#D95D39');
    // Hokkaido
    drawPoly([
      [140.2, 41.6], [143.5, 42.1], [145.6, 43.4], [144.2, 44.5], [141.6, 45.4], [140.1, 43.2],
    ], '#E8C496', '#D95D39');
    // Philippines & Maritime SE Asia
    drawPoly([
      [120, 18], [122.5, 17], [125.5, 9], [123, 7], [120, 14],
    ]);
    drawPoly([
      [96, 5], [105, -6], [116, -8], [118, 2], [108, 1],
    ]);
    // Australia
    drawPoly([
      [114, -22], [130, -12], [143, -11], [153, -27], [149, -38], [136, -35], [115, -34],
    ]);
    // UK
    drawPoly([
      [-5, 50], [1.5, 51.2], [0, 54], [-2, 58.5], [-5.5, 57], [-4.5, 52],
    ]);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Convert geographic latitude & longitude to 3D sphere coordinates
 */
export function latLngToVector3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}
