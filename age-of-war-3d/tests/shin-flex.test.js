import * as THREE from 'three';
import { QuatUnitMesh } from '../src/units/gltf-cast.js';
import { fakeEntity, loadTemplates } from './mount-walk.test.js';

function shinOf(inst, side, backOnly) {
  let shin = null;
  inst.mesh.children[0].traverse((o) => {
    if (shin || !o.isBone || !/(lowleg|lowerleg|shin|knee)/i.test(o.name) || /end/i.test(o.name)) return;
    if (!o.name.endsWith(side)) return;
    if (backOnly && !/^back/i.test(o.name)) return;
    shin = o;
  });
  return shin;
}

function mobility(samples) {
  const mean = new THREE.Quaternion(0, 0, 0, 0);
  for (const x of samples) { mean.x += x.x; mean.y += x.y; mean.z += x.z; mean.w += x.w; }
  mean.normalize();
  let peak = 0;
  for (const x of samples) peak = Math.max(peak, x.angleTo(mean));
  return peak;
}

// Knees must fold: a stride with a frozen shin reads as peg-legs. March
// headlessly and require the shin joint's local orientation to articulate.
export default [
  {
    name: 'shin joints flex through the stride',
    async run(t) {
      const tpl = await loadTemplates();
      for (const [role, speed, type, backOnly] of [
        ['clubman', 0.8, 'melee', false],
        ['dino', 1.8, 'fast', true],
      ]) {
        const e = fakeEntity({ speed, type });
        const inst = QuatUnitMesh(e, role, tpl);
        const shin = shinOf(inst, 'L', backOnly);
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
  {
    // ...with amplitude near the authored reference: the stripped walk
    // keeps planting, but a timid shin reads stiff next to the authored
    // clip. Procedural shin mobility must land near authored mobility.
    name: 'shin mobility matches the authored walk',
    async run(t) {
      const tpl = await loadTemplates();
      const dt = 1 / 60;
      // Authored reference: full Walk clip on its own mixer, one loop.
      const ea = fakeEntity({ speed: 0.8, type: 'melee' });
      const insta = QuatUnitMesh(ea, 'clubman', tpl);
      const shina = shinOf(insta, 'L', false);
      const mixer = new THREE.AnimationMixer(insta.mesh.children[0]);
      const clip = tpl.clubman.clips.get('Walk');
      mixer.clipAction(clip).play();
      const qa = [];
      const qw = new THREE.Quaternion();
      const steps = Math.round(clip.duration / dt);
      for (let f = 0; f < steps; f++) {
        mixer.update(dt);
        insta.mesh.updateMatrixWorld(true);
        shina.getWorldQuaternion(qw);
        qa.push(qw.clone());
      }
      const authored = mobility(qa);
      insta.dispose();
      // Procedural: marched via inst.update.
      const eb = fakeEntity({ speed: 0.8, type: 'melee' });
      const instb = QuatUnitMesh(eb, 'clubman', tpl);
      const shinb = shinOf(instb, 'L', false);
      const qb = [];
      const ee = fakeEntity({ speed: 0.8, type: 'melee' });
      for (let f = 0; f < 300; f++) {
        ee.x += ee.speed * dt * 60;
        ee.walkPhase += dt * ee.speed * 4;
        instb.update(dt, ee);
        instb.mesh.updateMatrixWorld(true);
        shinb.getWorldQuaternion(qw);
        qb.push(qw.clone());
      }
      const procedural = mobility(qb);
      instb.dispose();
      t.assert('authored reference moves', authored > 0.5, `authored ${authored.toFixed(2)}`);
      const ratio = procedural / Math.max(authored, 1e-6);
      t.assert('procedural matches authored mobility',
        ratio > 0.6 && ratio < 1.4,
        `procedural ${procedural.toFixed(2)} vs authored ${authored.toFixed(2)}`);
    },
  },
];
