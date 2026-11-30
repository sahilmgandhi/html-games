import * as THREE from 'three';
import { AuthoredSoldierMesh } from '../src/units/authored-soldier.js';

function fakeEntity(over = {}) {
  return {
    x: 1200, z: 0, side: 'player', type: 'ranged', ageIndex: 3,
    hp: 100, maxHp: 100, alive: true, dying: false, deathTimer: 0,
    walkPhase: 0, attackSpeed: 1, attackCooldown: 0, hitFlash: 0, isHero: false,
    speed: 0.7, ...over,
  };
}

function template() {
  const root = new THREE.Group();
  root.name = 'Scene';
  const armature = new THREE.Group();
  armature.name = 'Armature';
  armature.scale.setScalar(0.01);
  root.add(armature);
  const bone = new THREE.Bone();
  bone.name = 'Hips';
  armature.add(bone);
  armature.updateMatrixWorld(true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 180, 0, 1, 0, 0], 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const skin = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  armature.add(skin);
  skin.bind(new THREE.Skeleton([bone]), skin.matrixWorld);
  return {
    object: root,
    clips: new Map([['walk', new THREE.AnimationClip('walk', 1, [])], ['run', new THREE.AnimationClip('run', 1, [])]]),
  };
}

export default [
  {
    name: 'Modern soldier converts centimeter rig units once',
    run(t) {
      const um = AuthoredSoldierMesh(fakeEntity(), template(), { targetH: 2.15 });
      const body = um.mesh.children[0];
      body.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(body);
      const height = box.max.y - box.min.y;
      t.assert('rendered body targets 2.15m', Math.abs(height - 2.15) < 0.01, `height=${height}`);
      um.update(1 / 60, fakeEntity({ walkPhase: 1 }));
      t.assert('walk clip plays while marching', um.currentClip === 'walk', um.currentClip);
      um.update(1 / 60, fakeEntity({ walkPhase: 1 }));
      t.assert('walk pauses when stationary', um.currentClip === 'idle', um.currentClip);
      um.dispose();
    },
  },
  {
    name: 'Modern soldier fires, flashes and settles into death without missing clips',
    run(t) {
      const rifle = { object: new THREE.Group() };
      const um = AuthoredSoldierMesh(fakeEntity(), template(), { targetH: 2.15 }, rifle);
      um.update(1 / 60, fakeEntity({ attackCooldown: 0.3 }));
      t.assert('attack works without authored attack clip', um.currentClip === 'attack', um.currentClip);
      t.assert('windup delays the shot', !um.mesh.children.some((o) => o.name === 'muzzleflash'), '');
      um.update(0.12, fakeEntity({ attackCooldown: 0.3 }));
      um.update(0.01, fakeEntity({ attackCooldown: 0.3 }));
      t.assert('attack spawns muzzle flash and tracer',
        um.mesh.children.some((o) => o.name === 'muzzleflash')
          && um.mesh.children.some((o) => o.name === 'tracer'), '');
      um.update(0.1, fakeEntity({ hitFlash: 0.1 }));
      t.assert('hit flash does not throw', um.mesh.children[0].scale.y < um.mesh.children[0].scale.x, '');
      um.update(0.3, fakeEntity({ alive: false, dying: true, deathTimer: 0.3 }));
      t.assert('death uses procedural fall', um.currentClip === 'death' && um.mesh.rotation.z < 0, '');
      um.update(0.3, fakeEntity({ alive: false, dying: true, deathTimer: 0.6 }));
      t.assert('death reaches the ground pose', Math.abs(um.mesh.rotation.z + Math.PI / 2) < 1e-6, '');
      um.dispose();
    },
  },
];
