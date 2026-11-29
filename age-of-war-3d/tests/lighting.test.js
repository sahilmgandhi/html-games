import * as THREE from 'three';
import { createLighting } from '../src/lighting/lighting.js';

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

export default [
  {
    name: 'HDRI loading follows the current age without blocking the light rig',
    async run(t) {
      const scene = new THREE.Scene();
      const deferred = new Map();
      const lighting = createLighting(scene, {
        loadEnvironment(path) {
          return new Promise((resolve) => deferred.set(path, resolve));
        },
      });
      t.assert('direct lights work before HDRIs load', scene.children.some((o) => o.isDirectionalLight), '');
      t.assert('no environment before async load', scene.environment === null, '');

      lighting.setAge(4);
      await flush();
      const day = new THREE.DataTexture();
      deferred.get('assets/hdri/rogland_overcast_1k.hdr')(day);
      await flush();
      t.assert('late day map does not replace dusk age', scene.environment === null, '');

      const dusk = new THREE.DataTexture();
      deferred.get('assets/hdri/qwantani_dusk_2_1k.hdr')(dusk);
      await flush();
      t.assert('current age receives its HDRI', scene.environment === dusk, '');
      t.assert('HDRI uses equirectangular mapping',
        dusk.mapping === THREE.EquirectangularReflectionMapping, '');

      lighting.setAge(3);
      t.assert('loaded day map applies immediately', scene.environment === day, '');
      t.assert('Modern uses its environment intensity', scene.environmentIntensity === 1.15, '');
      lighting.dispose();
      t.assert('dispose clears environment', scene.environment === null, '');
    },
  },
  {
    name: 'HDRI failures leave the direct-light fallback intact',
    async run(t) {
      const scene = new THREE.Scene();
      const lighting = createLighting(scene, {
        loadEnvironment: async () => { throw new Error('offline'); },
      });
      await flush();
      lighting.setAge(4);
      await flush();
      t.assert('failed HDRI leaves environment empty', scene.environment === null, '');
      t.assert('direct light rig remains available', lighting.sun.parent === scene, '');
      lighting.dispose();
    },
  },
];
