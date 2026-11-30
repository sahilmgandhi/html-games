import * as THREE from 'three';
import { gritTexture } from '../core/pbr.js';

const PATHS = {
  0: ['stone', 'brown_mud_03'],
  1: ['castle', 'castle_brick_07'],
  2: ['renaissance', 'plastered_wall_03'],
  3: ['.', 'cracked_concrete_02'],
  4: ['future', 'metal_plate_02'],
};
const loads = new Map();

function loadSet(age) {
  if (loads.has(age)) return loads.get(age);
  if (typeof document === 'undefined' || typeof fetch === 'undefined') return Promise.resolve(null);
  const [dir, name] = PATHS[age];
  const promise = Promise.all(['diffuse', 'normal', 'roughness'].map((kind) =>
    new THREE.TextureLoader().loadAsync(`assets/materials/${dir}/${kind}.jpg`))).catch(() => null);
  loads.set(age, promise);
  return promise;
}

export function surfaceMaterial(age, color, roughness = 0.9) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.65),
    map: gritTexture(), roughness, metalness: 0,
  });
  mat.userData.ageSurface = age;
  loadSet(age).then((textures) => {
    if (!textures) return;
    const [diffuse, normal, roughnessMap] = textures;
    for (const tex of textures) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      tex.anisotropy = 8;
    }
    diffuse.colorSpace = THREE.SRGBColorSpace;
    mat.normalScale.set(0.6, 0.6);
    mat.map = diffuse;
    mat.normalMap = normal;
    mat.roughnessMap = roughnessMap;
    mat.needsUpdate = true;
  });
  return mat;
}