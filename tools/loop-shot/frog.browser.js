// Runs in a browser page with three.js: models Loop Shot's frog and renders
// it from all round. window.renderFrog() -> a data: address for the sheet.
//
// The sheet has FRAMES frames, in rows of 4, twice over: first the body's
// light and shade alone (the game colours it in), then below it what goes on
// top whatever the colour: eyes, and the shine.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FRAMES = 16, SIZE = 176;

function model(mode) {
  const g = new THREE.Group();
  const body = mode === 'shade'
    ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 })
    : new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 });
  const flat = (c) => (mode === 'shade' ? new THREE.MeshBasicMaterial({ color: 0x000000 }) : new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }));
  const white = flat(0xffffff), dark = flat(0x15122a);
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const ball = new THREE.SphereGeometry(1, 48, 32);
  // It faces -z (away from us, up the screen).
  add(new RoundedBoxGeometry(1.62, 1.16, 1.66, 10, 0.52), body, 0, 0.72, 0.06);
  // Haunches and front feet.
  for (const s of [-1, 1]) {
    add(ball, body, s * 0.74, 0.42, 0.52, 0.34, 0.4, 0.46);
    add(ball, body, s * 0.86, 0.14, 0.2, 0.24, 0.14, 0.36, 0, s * -0.35);
    add(ball, body, s * 0.6, 0.34, -0.58, 0.27, 0.36, 0.3);
    add(ball, body, s * 0.62, 0.14, -0.78, 0.25, 0.14, 0.28, 0, s * 0.3);
    // Eyes: a bump of the body, the white, and the dark of it looking ahead.
    add(ball, body, s * 0.47, 1.3, -0.5, 0.37, 0.36, 0.37);
    add(ball, white, s * 0.49, 1.36, -0.6, 0.305, 0.31, 0.305);
    add(ball, dark, s * 0.5, 1.43, -0.76, 0.175, 0.2, 0.17);
  }
  // A wide mouth.
  const smile = new THREE.TorusGeometry(0.5, 0.035, 12, 40, Math.PI * 0.72);
  add(smile, dark, 0, 1.0, -0.72, 1, 0.62, 1, 0.15, 0, Math.PI + Math.PI * 0.14);
  return g;
}

window.renderFrog = async () => {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  const Z = SIZE * 2; // drawn double size and brought down, for smooth edges
  r.setSize(Z, Z);
  r.setClearColor(0, 0);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.06).texture;
  const cam = new THREE.OrthographicCamera(-1.42, 1.42, 1.42, -1.42, 0.1, 20), up = (54 * Math.PI) / 180;
  cam.position.set(0, 0.74 + 8 * Math.sin(up), 8 * Math.cos(up));
  cam.lookAt(0, 0.74, 0);
  const sheet = document.createElement('canvas');
  sheet.width = SIZE * 4;
  sheet.height = SIZE * (FRAMES / 4) * 2;
  const g = sheet.getContext('2d');
  g.imageSmoothingQuality = 'high';
  for (const [half, mode] of [[0, 'shade'], [1, 'shine']]) {
    const scene = new THREE.Scene(), frog = model(mode);
    scene.environment = env;
    scene.environmentIntensity = mode === 'shade' ? 0.06 : 0.4;
    scene.add(frog);
    const key = new THREE.DirectionalLight(0xffffff, mode === 'shade' ? 2.1 : 1.2);
    key.position.set(-3, 7, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    key.shadow.bias = -0.002;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 });
    scene.add(key);
    for (let i = 0; i < FRAMES; i++) {
      frog.rotation.y = -(i / FRAMES) * Math.PI * 2; // turning clockwise, as seen from above
      r.render(scene, cam);
      const x = (i % 4) * SIZE, y = (Math.floor(i / 4) + half * (FRAMES / 4)) * SIZE;
      g.filter = 'grayscale(1)';
      g.drawImage(r.domElement, x, y, SIZE, SIZE);
    }
  }
  return sheet.toDataURL('image/webp', 0.93);
};
