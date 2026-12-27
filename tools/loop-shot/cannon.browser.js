// Runs in a browser page with three.js: models Loop Shot's cannon and renders
// it from all round. window.renderCannon() -> a data: address for the sheet.
//
// The sheet has FRAMES frames, in rows of 4, three times over: first the
// light and shade of the whole thing, in grey (the game colours the barrel
// with it), then the shine that goes on top whatever the colour, then the
// parts that are the same on every cannon: wheels, wood, brass, the dark of
// the bore.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FRAMES = 16, SIZE = 176;

function model(mode) {
  const g = new THREE.Group();
  const gun = mode === 'shade' ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: THREE.DoubleSide })
    : mode === 'shine' ? new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide })
      // Hides what's behind it, and leaves nothing of itself.
      : new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const part = (c, rough = 0.5, metal = 0) => (mode === 'parts' ? new THREE.MeshPhysicalMaterial({ color: c, roughness: rough, metalness: metal, clearcoat: 0.6, clearcoatRoughness: 0.25 }) : new THREE.MeshBasicMaterial(mode === 'shade' ? { color: 0x000000 } : { color: 0x000000 }));
  const tyre = part(0x3a3560, 0.4), wood = part(0x9c5527, 0.6), woodDark = part(0x6b3517, 0.6), brass = part(0xffc02e, 0.25, 0.35), bore = part(0x0d0a1c, 0.9);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, to = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };
  // It points to -z (away from us, up the screen).
  // The barrel: fat, round at the back, a big lip at the front. Turned on a lathe.
  const barrel = new THREE.Group();
  barrel.position.set(0, 0.9, 0.06);
  barrel.scale.set(1.2, 1.12, 1.04);
  barrel.rotation.x = 0.16; // nose up a little
  g.add(barrel);
  const pts = [[0, 1.0], [0.24, 0.97], [0.44, 0.86], [0.58, 0.68], [0.65, 0.44], [0.65, 0.2], [0.62, -0.1], [0.57, -0.5], [0.55, -0.72], [0.6, -0.76], [0.7, -0.8], [0.745, -0.88], [0.745, -1.0], [0.7, -1.09], [0.61, -1.13], [0.5, -1.12], [0.43, -1.06], [0.4, -0.95]];
  const curve = new THREE.SplineCurve(pts.map(([r, z]) => new THREE.Vector2(r, -z))).getPoints(90).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
  add(new THREE.LatheGeometry(curve, 72), gun, 0, 0, 0, -Math.PI / 2, 0, 0, barrel);
  add(new THREE.CircleGeometry(0.43, 48), bore, 0, 0, -0.98, 0, Math.PI, 0, barrel);
  add(new THREE.SphereGeometry(0.17, 32, 24), gun, 0, 0.02, 1.1, 0, 0, 0, barrel); // the knob at the back
  add(new THREE.TorusGeometry(0.625, 0.05, 16, 64), brass, 0, 0, -0.42, 0, 0, 0, barrel);
  // The carriage under it: two cheeks and a tail.
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.16, 0.42, 1.2), wood, s * 0.6, 0.5, 0.3, -0.12);
    // Wheels: a dark tyre, a wooden face with spokes, a brass hub.
    const w = new THREE.Group();
    w.position.set(s * 0.95, 0.56, 0.14);
    w.rotation.set(0, Math.PI / 2, 0);
    w.rotation.z = 0;
    g.add(w);
    add(new THREE.TorusGeometry(0.45, 0.135, 20, 48), tyre, 0, 0, 0, 0, 0, 0, w);
    add(new THREE.CylinderGeometry(0.4, 0.4, 0.13, 40), woodDark, 0, 0, 0, Math.PI / 2, 0, 0, w);
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.8, 0.13, 0.19), wood, 0, 0, 0, 0, 0, (i * Math.PI) / 3 + 0.26, w);
    add(new THREE.CylinderGeometry(0.15, 0.17, 0.32, 28), brass, 0, 0, 0, Math.PI / 2, 0, 0, w);
  }
  add(new THREE.CylinderGeometry(0.09, 0.09, 1.9, 20), woodDark, 0, 0.56, 0.12, 0, 0, Math.PI / 2);
  add(new THREE.BoxGeometry(0.56, 0.2, 0.5), wood, 0, 0.26, 0.98, 0.3);
  return g;
}

window.renderCannon = async () => {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  const Z = SIZE * 2; // drawn double size and brought down, for smooth edges
  r.setSize(Z, Z);
  r.setClearColor(0, 0);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.06).texture;
  const cam = new THREE.OrthographicCamera(-1.38, 1.38, 1.38, -1.38, 0.1, 20), up = (57 * Math.PI) / 180;
  cam.position.set(0, 0.7 + 8 * Math.sin(up), 8 * Math.cos(up));
  cam.lookAt(0, 0.7, 0);
  const sheet = document.createElement('canvas');
  sheet.width = SIZE * 4;
  sheet.height = SIZE * (FRAMES / 4) * 3;
  const g = sheet.getContext('2d');
  g.imageSmoothingQuality = 'high';
  for (const [third, mode] of [[0, 'shade'], [1, 'shine'], [2, 'parts']]) {
    const scene = new THREE.Scene(), cannon = model(mode);
    scene.environment = env;
    scene.environmentIntensity = { shade: 0.06, shine: 0.4, parts: 0.55 }[mode];
    scene.add(cannon);
    const key = new THREE.DirectionalLight(0xffffff, { shade: 2.1, shine: 1.2, parts: 2.4 }[mode]);
    key.position.set(-3, 7, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    key.shadow.bias = -0.002;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 });
    scene.add(key);
    for (let i = 0; i < FRAMES; i++) {
      cannon.rotation.y = -(i / FRAMES) * Math.PI * 2; // turning clockwise, as seen from above
      r.render(scene, cam);
      const x = (i % 4) * SIZE, y = (Math.floor(i / 4) + third * (FRAMES / 4)) * SIZE;
      g.filter = mode === 'parts' ? 'none' : 'grayscale(1)';
      g.drawImage(r.domElement, x, y, SIZE, SIZE);
    }
  }
  return sheet.toDataURL('image/webp', 0.93);
};
