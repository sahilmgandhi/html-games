import { QuatUnitMesh } from '../src/units/gltf-cast.js';
import { fakeEntity, loadTemplates } from './mount-walk.test.js';

export default [
  {
    name: 'attack clip holds its recovery pose until cooldown ends',
    async run(t) {
      const templates = await loadTemplates();
      const role = 'dueler';
      const clip = templates[role].clips.get(templates[role].spec.attack);
      const e = fakeEntity({ attackSpeed: 2, attackCooldown: 2 });
      const inst = QuatUnitMesh(e, role, templates);
      let arm;
      inst.mesh.children[0].traverse((node) => {
        if (node.name === 'LowerArmR') arm = node;
      });
      const dt = 1 / 120;
      let elapsed = 0;
      const advanceTo = (time) => {
        while (elapsed < time) {
          inst.update(dt, e);
          elapsed += dt;
        }
        return arm.quaternion.clone();
      };

      t.assert('attack arm is present', !!arm, 'LowerArmR');
      const afterClip = advanceTo(clip.duration + 0.15);
      const later = advanceTo(clip.duration + 0.35);
      t.assert('recovery pose stays settled during cooldown',
        afterClip.angleTo(later) < 0.02,
        `pose drift ${afterClip.angleTo(later).toFixed(3)} rad`);
      inst.dispose();
    },
  },
];
