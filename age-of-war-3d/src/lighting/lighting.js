// Sun + shadows + ambient fill. One 2048px PCF-soft directional map.
// Contract: createLighting(scene) -> { sun, update(dt), setAge(i), dispose() }
// Per-age mood: Stone warm day, Castle cold moonlit night, Renaissance golden
// day, Modern overcast steel, Future neon dusk. Unknown ages reuse Stone.
// A dim counter-directional rim light (no shadows) lifts backlit faces so
// silhouettes separate from the background, most visibly on moonlit nights.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const HDRI_PATHS = {
  day: 'assets/hdri/rogland_overcast_1k.hdr',
  dusk: 'assets/hdri/qwantani_dusk_2_1k.hdr',
};

const AGE_MOOD = [
  { sun: 0xffdfb2, sunI: 2.6, pos: [4, 15, 13], sky: 0x9a86b8, gnd: 0x5a4a3a, hemiI: 0.7, rim: 0xb0c4de, rimI: 0.85, hdri: 'day', envI: 0.65, shadow: 0.78 },
  { sun: 0x8fa8ff, sunI: 1.7, pos: [-7, 12, 9], sky: 0x2a3a6e, gnd: 0x141a28, hemiI: 0.95, rim: 0x5a76c8, rimI: 1.05, hdri: 'dusk', envI: 0.55, shadow: 0.58 },
  { sun: 0xffe8c0, sunI: 2.8, pos: [8, 16, 10], sky: 0xa898c0, gnd: 0x6a5a44, hemiI: 0.65, rim: 0xc8b49a, rimI: 0.7, hdri: 'day', envI: 0.7, shadow: 0.82 },
  { sun: 0xd8e0ea, sunI: 2.0, pos: [0, 18, 6], sky: 0x8a94a8, gnd: 0x4a4a52, hemiI: 1.2, rim: 0x9aa4b8, rimI: 1.1, hdri: 'day', envI: 1.15, shadow: 0.68 },
  { sun: 0xbfa8ff, sunI: 2.2, pos: [-8, 14, 12], sky: 0x6a5ac8, gnd: 0x2a2a44, hemiI: 0.88, rim: 0x8a7ae8, rimI: 1.0, hdri: 'dusk', envI: 0.65, shadow: 0.62 },
];

export function createLighting(scene, options = {}) {
  const textures = new Map();
  const pending = new Set();
  let disposed = false;
  let currentMood = AGE_MOOD[0];
  const loader = options.loadEnvironment ?? (typeof window === 'undefined' ? null : new HDRLoader());
  const loadEnvironment = typeof loader === 'function' ? loader : loader?.loadAsync.bind(loader);

  function loadHdri(key) {
    if (!loadEnvironment || pending.has(key) || textures.has(key)) return;
    pending.add(key);
    Promise.resolve()
      .then(() => loadEnvironment(HDRI_PATHS[key]))
      .then((texture) => {
        if (disposed) {
          texture.dispose();
          return;
        }
        texture.mapping = THREE.EquirectangularReflectionMapping;
        textures.set(key, texture);
        if (currentMood.hdri === key) scene.environment = texture;
      })
      .catch(() => {
        // The authored sky and direct lights remain the complete fallback.
      });
  }

  function applyMood(mood) {
    currentMood = mood;
    sun.color.setHex(mood.sun);
    sun.intensity = mood.sunI;
    sun.shadow.intensity = mood.shadow;
    sun.position.set(...mood.pos);
    hemi.color.setHex(mood.sky);
    hemi.groundColor.setHex(mood.gnd);
    hemi.intensity = mood.hemiI * 1.12;
    rim.color.setHex(mood.rim);
    rim.intensity = mood.rimI * 1.08;
    rim.position.set(-mood.pos[0], 7, -mood.pos[2]);
    scene.environment = textures.get(mood.hdri) || null;
    scene.environmentIntensity = mood.envI;
    loadHdri(mood.hdri);
  }

  const sun = new THREE.DirectionalLight(0xffdfb2, 2.6);
  sun.position.set(4, 15, 13);
  sun.target.position.set(12, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 60;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight(0x9a86b8, 0x5a4a3a, 0.55);
  scene.add(hemi);

  // Counter-directional rim: mirrors the sun's azimuth so faces the sun
  // never touches get a cool modeling lift instead of flat black.
  const rim = new THREE.DirectionalLight(0xb0c4de, 0.45);
  rim.position.set(-4, 7, -13);
  rim.target.position.set(12, 0, 0);
  scene.add(rim);
  scene.add(rim.target);

  applyMood(AGE_MOOD[0]);

  return {
    sun,
    update() {},
    setAge(i) {
      applyMood(AGE_MOOD[i] || AGE_MOOD[0]);
    },
    dispose() {
      disposed = true;
      scene.environment = null;
      for (const texture of textures.values()) texture.dispose();
      scene.remove(sun);
      scene.remove(sun.target);
      scene.remove(hemi);
      scene.remove(rim);
      scene.remove(rim.target);
      sun.shadow.map?.dispose();
    },
  };
}
