import * as THREE from 'three';
import { createEnvironment } from '../src/environment/environment.js';
import { createTerrain } from '../src/terrain/terrain.js';

function detailCount(root, kind) {
  let n = 0;
  root.traverse((o) => { if (o.userData && o.userData.detail === kind) n++; });
  return n;
}

// Background/ground pass: mesas sit on talus skirts instead of floating
// trunks, trees carry dark under-skirts that break the cone read, and the
// lane seats into the ground on edged borders with denser scatter.
export default [
  {
    name: 'mesas carry talus, trees carry under-skirts',
    run(t) {
      for (const age of [0, 1, 2]) {
        const scene = new THREE.Scene();
        const env = createEnvironment(scene, age);
        t.assert(`age ${age} trees skirted`, detailCount(env.group, 'skirt-tree') >= 10,
          `skirts=${detailCount(env.group, 'skirt-tree')}`);
        env.dispose();
      }
      const scene = new THREE.Scene();
      const env = createEnvironment(scene, 0);
      t.assert('stone mesas on talus', detailCount(env.group, 'mesa-talus') >= 4,
        `talus=${detailCount(env.group, 'mesa-talus')}`);
      env.dispose();
    },
  },
  {
    name: 'lane seats on edged borders with dense scatter',
    run(t) {
      const scene = new THREE.Scene();
      const terrain = createTerrain(scene, 0);
      t.assert('two lane-edge borders', detailCount(terrain.group, 'lane-edge') === 2,
        `edges=${detailCount(terrain.group, 'lane-edge')}`);
      let inst = 0;
      terrain.group.traverse((o) => { if (o.isInstancedMesh) inst += o.count; });
      t.assert('dense pebble/tuft scatter', inst >= 580, `inst=${inst}`);
      terrain.dispose();
    },
  },
  {
    name: 'ground and lane share textured macro variation',
    run(t) {
      const scene = new THREE.Scene();
      const terrain = createTerrain(scene, 0);
      let ground = null;
      let lane = null;
      terrain.group.traverse((o) => {
        if (!ground && o.isMesh && o.geometry?.attributes?.position?.count > 1000) ground = o;
        if (o.userData?.detail === 'packed-lane') lane = o;
      });
      t.assert('ground uses vertex colors', !!ground?.material?.vertexColors, '');
      t.assert('ground has baked color attribute', !!ground?.geometry?.attributes?.color, '');
      t.assert('lane reuses the ground texture', lane?.material?.map === ground?.material?.map, '');
      const laneUv = lane?.geometry?.attributes?.uv;
      const uvSpan = (offset) => {
        let min = Infinity;
        let max = -Infinity;
        for (let i = offset; laneUv && i < laneUv.array.length; i += 2) {
          min = Math.min(min, laneUv.array[i]);
          max = Math.max(max, laneUv.array[i]);
        }
        return max - min;
      };
      const repeatX = ground?.material?.map?.repeat?.x;
      const repeatY = ground?.material?.map?.repeat?.y;
      const laneTileWidth = lane?.geometry?.parameters?.width / (uvSpan(0) * repeatX);
      const laneTileDepth = lane?.geometry?.parameters?.height / (uvSpan(1) * repeatY);
      const groundTileWidth = ground?.geometry?.parameters?.width / repeatX;
      const groundTileDepth = ground?.geometry?.parameters?.height / repeatY;
      t.assert('lane and ground keep equal texture density on both axes',
        Math.abs(laneTileWidth - groundTileWidth) < 1e-6
          && Math.abs(laneTileDepth - groundTileDepth) < 1e-6, '');
      terrain.dispose();
    },
  },
  {
    name: 'terrain rebuilds deterministically for each age',
    run(t) {
      const scene = new THREE.Scene();
      const terrain = createTerrain(scene, 0);
      const sample = () => {
        const ground = terrain.group.children.find((o) => o.isMesh && o.geometry?.attributes?.color);
        const colors = ground?.geometry?.attributes?.color?.array;
        return colors ? [colors[0], colors[1], colors[2], colors.at(-3), colors.at(-2), colors.at(-1)] : null;
      };
      const stone = sample();
      terrain.setAge(2);
      const renaissance = sample();
      t.assert('age rebuild changes ground variation', JSON.stringify(stone) !== JSON.stringify(renaissance), '');
      terrain.setAge(0);
      t.assert('age rebuild is deterministic', JSON.stringify(stone) === JSON.stringify(sample()), '');
      terrain.dispose();
    },
  },
];
