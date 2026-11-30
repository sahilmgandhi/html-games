import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { toMeters } from '../simulation/config.js';
import {
  solidify, cloneMats, makeHpBar, disposeDeep, glowMat, glowSprite,
  FLASH_HEX, FLASH_PEAK,
} from '../core/pbr.js';

const AUTHORED_SPEC = {
  clubman: { url: 'assets/stone/viking.glb', targetH: 2.1 },
  hero: { url: 'assets/stone/viking.glb', targetH: 2.4 * 1.18, hero: true },
  swordsman: { url: 'assets/castle/knight.glb', targetH: 2.15 },
  paladin: { url: 'assets/castle/knight.glb', targetH: 2.5 * 1.18, hero: true },
  dueler: { url: 'assets/renaissance/pirate.glb', targetH: 2.1 },
  musketeer: { url: 'assets/renaissance/pirate.glb', targetH: 2.15, rifle: 'akProp' },
  cannoneer: { url: 'assets/renaissance/pirate.glb', targetH: 2.2 },
  engineer: { url: 'assets/renaissance/pirate.glb', targetH: 2.6 * 1.18, hero: true },
  meleeinf: { url: 'assets/modern/soldier.glb', targetH: 2.15 },
  infantry: { url: 'assets/modern/soldier.glb', targetH: 2.15, rifle: 'akProp' },
  commander: { url: 'assets/modern/soldier.glb', targetH: 2.3 * 1.18, hero: true },
  godsblade: { url: 'assets/future/robot.glb', targetH: 2.3 },
  blaster: { url: 'assets/future/alien.glb', targetH: 2.15 },
  warmachine: { url: 'assets/future/scifi.glb', targetH: 2.6 },
  supersoldier: { url: 'assets/future/scifi.glb', targetH: 2.8 },
  titan: { url: 'assets/future/scifi.glb', targetH: 3.0 * 1.18, hero: true },
};
export const AUTHORED_ROLES = Object.keys(AUTHORED_SPEC);

const templates = new Map();
const loadPromises = new Map();

export function setAuthoredTemplate(role, template) { templates.set(role, template); }
export function getAuthoredTemplate(role) { return templates.get(role) || null; }
export function getAuthoredSpec(role) { return AUTHORED_SPEC[role] || null; }

export function loadAuthoredOnce(role) {
  const spec = AUTHORED_SPEC[role];
  if (!spec || loadPromises.has(role)) return loadPromises.get(role) || Promise.resolve(null);
  const promise = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(spec.url).then((gltf) => {
    const template = { object: gltf.scene, clips: new Map(gltf.animations.map((c) => [c.name, c])) };
    templates.set(role, template);
    if (typeof window !== 'undefined') window[`__authored_${role}_loaded`] = true;
    return template;
  }, () => {
    if (typeof window !== 'undefined') window[`__authored_${role}_loaded`] = false;
    return null;
  });
  loadPromises.set(role, promise);
  return promise;
}

export function ensureAuthoredLoaded(role) {
  if (templates.has(role) || typeof fetch === 'undefined') return;
  loadAuthoredOnce(role);
}

function skinnedBounds(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse((o) => {
    if (o.isSkinnedMesh) {
      o.computeBoundingBox();
      box.union(o.boundingBox);
    }
  });
  return box;
}

export function AuthoredSoldierMesh(entity, template, spec, rifleTemplate = null) {
  const mesh = new THREE.Group();
  const body = SkeletonUtils.clone(template.object);
  body.rotation.y = Math.PI / 2;
  const rawBox = skinnedBounds(body);
  const unitScale = body.getObjectByName('Armature')?.scale.x || 1;
  const rawHeight = Math.max(0.001, (rawBox.max.y - rawBox.min.y) * unitScale);
  const targetHeight = spec.targetH;
  const bodyScale = targetHeight / rawHeight;
  body.scale.setScalar(bodyScale);
  body.position.y -= rawBox.min.y * unitScale * bodyScale;
  mesh.add(body);

  const rightHand = body.getObjectByName('RightHand');
  let gunProp = null;
  if (rifleTemplate?.object) {
    gunProp = rifleTemplate.object.clone();
    gunProp.name = 'ak';
    gunProp.rotation.y = Math.PI / 2;
    if (rightHand) {
      const handScale = new THREE.Vector3();
      rightHand.getWorldScale(handScale);
      if (handScale.x > 0) gunProp.scale.setScalar(0.75 / handScale.x);
    }
    gunProp.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.userData.modernGun = true;
    });
    (rightHand || body).add(gunProp);
  }

  const bar = makeHpBar(entity.isHero ? 1.8 : 1.3);
  bar.sprite.position.y = targetHeight + 0.35;
  bar.sprite.visible = false;
  mesh.add(bar.sprite);
  solidify(mesh);
  const mats = cloneMats(mesh);
  const gold = new THREE.Color('#c9a227');
  for (const m of mats) {
    if (m.color && m.userData.modernGun) {
      m.color.set('#30363c');
      if ('roughness' in m) m.roughness = 0.55;
      if ('metalness' in m) m.metalness = 0.65;
    } else if (m.color) {
      m.color.set(entity.side === 'enemy' ? '#ffb0a0' : '#a8c8ff');
      if (entity.isHero) m.color.lerp(gold, 0.25);
    }
    if ('emissive' in m) {
      m.emissive = new THREE.Color('#000000');
      m.transparent = true;
    }
  }

  const mixer = new THREE.AnimationMixer(body);
  const actions = new Map();
  for (const [name, clip] of template.clips) actions.set(name, mixer.clipAction(clip));
  let active = actions.get('walk') || actions.values().next().value || null;
  if (active) {
    active.play();
    active.paused = true;
  }
  let currentClip = 'idle';

  const poseBones = ['RightArm', 'LeftArm', 'RightForeArm', 'LeftForeArm']
    .map((name) => body.getObjectByName(name)).filter(Boolean);
  const restPose = poseBones.map((bone) => ({ bone, rotation: bone.rotation.clone() }));
  const fx = [];
  let attackT = 0;
  let wasAttacking = false;
  let lastWalkPhase = entity.walkPhase;

  function setFlash(level) {
    for (const m of mats) {
      if ('emissive' in m) m.emissive.setHex(level > 0 ? FLASH_HEX : 0x000000);
      if ('emissiveIntensity' in m) m.emissiveIntensity = level > 0 ? level * FLASH_PEAK : 1;
    }
  }

  function playClip(name) {
    const next = actions.get(name);
    if (!next) return;
    if (active !== next) {
      if (active) active.fadeOut(0.12);
      next.reset().fadeIn(0.12).play();
      active = next;
    }
    active.paused = false;
    currentClip = name;
  }

  function muzzleLocal() {
    mesh.updateMatrixWorld(true);
    if (gunProp) return mesh.worldToLocal(gunProp.localToWorld(new THREE.Vector3(-1.05, 0.3, 0)));
    const hand = rightHand || body;
    return mesh.worldToLocal(hand.localToWorld(new THREE.Vector3(0, 0.25, 0)));
  }

  function fireFx() {
    const m = muzzleLocal();
    const fy = Math.max(m.y, 0.45);
    const flash = glowSprite('#ffe9a3', 0.95, 0.8);
    flash.name = 'muzzleflash';
    flash.position.set(m.x, fy, m.z);
    mesh.add(flash);
    fx.push({ obj: flash, ttl: 0.12 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3, 0.06, 0.06), glowMat('#ffd23a', 0.8));
    beam.name = 'tracer';
    beam.position.set(m.x + 1.5, fy, m.z);
    mesh.add(beam);
    fx.push({ obj: beam, ttl: 0.15 });
  }

  return {
    mesh,
    get currentClip() { return currentClip; },
    update(dt, e) {
      mesh.position.set(toMeters(e.x), 0, e.z || 0);
      mesh.rotation.y = e.side === 'player' ? 0 : Math.PI;

      const dying = e.dying || !e.alive;
      const attacking = !dying && e.attackSpeed > 0 && e.attackCooldown > 0;
      const moving = !dying && !attacking && e.walkPhase !== lastWalkPhase;
      lastWalkPhase = e.walkPhase;

      if (attacking && !wasAttacking) {
        attackT = 0.28;
        fireFx();
      }
      wasAttacking = attacking;

      if (dying) {
        currentClip = 'death';
        if (active) active.paused = true;
      } else if (attacking) {
        currentClip = 'attack';
        attackT = Math.max(0, attackT - dt);
        if (active) active.paused = true;
      } else if (moving) {
        playClip(e.speed > 1 ? 'run' : 'walk');
      } else {
        currentClip = 'idle';
        if (active) active.paused = true;
      }

      const attackBlend = attacking ? Math.min(1, attackT / 0.18) : 0;
      for (const { bone, rotation } of restPose) {
        bone.rotation.copy(rotation);
        if (attackBlend > 0) bone.rotation.x -= attackBlend * 0.45;
      }
      mixer.update(dt);

      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        f.ttl -= dt;
        if (f.ttl <= 0) {
          mesh.remove(f.obj);
          f.obj.material?.dispose?.();
          fx.splice(i, 1);
        }
      }

      if (e.hitFlash > 0) {
        const pop = Math.min(1, e.hitFlash / 0.1);
        body.scale.set(bodyScale * (1 + pop * 0.05), bodyScale * (1 - pop * 0.05), bodyScale * (1 + pop * 0.05));
        setFlash(pop);
      } else {
        body.scale.setScalar(bodyScale);
        setFlash(0);
      }

      if (dying) {
        const raw = Math.min(1, (e.deathTimer || 0) / 0.6);
        mesh.rotation.z = -raw * Math.PI / 2;
        for (const m of mats) m.opacity = 1 - raw * 0.65;
        bar.sprite.visible = false;
      } else {
        mesh.rotation.z = 0;
        for (const m of mats) m.opacity = 1;
        const frac = e.hp / e.maxHp;
        bar.sprite.visible = frac < 0.999;
        if (bar.sprite.visible) bar.set(frac);
      }
    },
    dispose() {
      for (const f of fx) {
        mesh.remove(f.obj);
        f.obj.material?.dispose?.();
      }
      fx.length = 0;
      disposeDeep(mesh);
      bar.sprite.material.map?.dispose?.();
      bar.sprite.material.dispose?.();
    },
  };
}
