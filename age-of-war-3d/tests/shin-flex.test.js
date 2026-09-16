import * as THREE from 'three';
import { QuatUnitMesh } from '../src/units/gltf-cast.js';
import { fakeEntity, loadTemplates } from './mount-walk.test.js';

// Knees must fold: a stride with a frozen shin reads as peg-legs. March
// headlessly and require the shin joint's local orientation to articulate.
export default [
  {
    name: 'shin joints flex through the stride',
    async run(t) {
      const tpl = await loadTemplates();
      for (const [role, speed, type] of [
        ['clubman', 0.8, 'melee'],
        ['dino', 1.8, 'fast'],
      ]) {
        const e = fakeEntity({ speed, type });
        const inst = QuatUnitMesh(e, role, tpl);
        let shin = null;
        inst.mesh.children[0].traverse((o) => {
          if (shin || !o.isBone || !/(lowleg|lowerleg|shin|knee)/i.test(o.name) || /end/i.test(o.name)) return;
          if (!o.name.endsWith('L')) return;
          if (role === 'dino' && !/^back/i.test(o.name)) return;
          shin = o;
        });
        if (!shin) {
          t.assert(`${role} has a shin bone`, false, 'no shin');
          inst.dispose();
          continue;
        }
        const rest = shin.quaternion.clone();
        const q = new THREE.Quaternion();
        const ee = fakeEntity({ speed, type });
        const dt = 1 / 60;
        let peak = 0;
        for (let f = 0; f < 300; f++) {
          ee.x += ee.speed * dt * 60;
          ee.walkPhase += dt * ee.speed * 4;
          inst.update(dt, ee);
          q.copy(shin.quaternion);
          const a = q.angleTo(rest);
          if (a > peak) peak = a;
        }
        t.assert(`${role} shin flexes`, peak > 0.15, `peak ${peak.toFixed(3)} rad`);
        inst.dispose();
      }
    },
  },
];
