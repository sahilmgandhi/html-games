import * as THREE from 'three';
import { ParticleSystem3D } from '../src/particles/particles.js';
if (!globalThis.document.body) {
  globalThis.document.body = { appendChild() {} };
  const origCreate = globalThis.document.createElement;
  globalThis.document.createElement = (...a) => Object.assign(origCreate(...a),
    { style: {}, className: '', appendChild() {}, remove() {} });
}

export default [
  {
    name: 'heavy bursts create a bounded fading impact flash',
    run(t) {
      const scene = new THREE.Scene();
      const fx = new ParticleSystem3D(scene);
      fx.burst(1, 1, 0, { count: 12 });
      const active = fx._flashes.filter((f) => f.ttl > 0);
      t.assert('heavy burst lights one flash', active.length === 1, `active=${active.length}`);
      const size = active[0].sprite.scale.x;
      fx.update(0.06);
      t.assert('flash fades and expands', active[0].sprite.material.opacity < 0.95 && active[0].sprite.scale.x > size, '');
      fx.update(0.2);
      t.assert('flash expires', fx._flashes.every((f) => f.ttl <= 0 && !f.sprite.visible), '');
      for (let i = 0; i < 20; i++) fx.burst(1, 1, 0, { count: 12, smoke: false });
      t.assert('flash pool stays bounded', fx._flashes.length === 16, `len=${fx._flashes.length}`);
      fx.dispose();
    },
  },
];