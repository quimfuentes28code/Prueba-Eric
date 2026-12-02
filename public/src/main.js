import * as THREE from 'three';
import { loadWorld, world, heightAt } from './world.js';
import { createTerrain } from './terrain.js';
import { createWater } from './water.js';
import { createSky } from './sky.js';
import { FlyControls } from './controls.js';
import { HUD } from './hud.js';
import { createVegetation } from './vegetation.js';
import { createLandmarks } from './landmarks.js';
import { createEffects } from './effects.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');

// ---- Ajustes persistentes (si el navegador lo permite)
const settings = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem('mundo3d') || '{}'); } catch { s = {}; }
  const out = Object.assign({ quality: isTouch ? 'low' : 'medium', time: 0.3, sens: 1, invert: false, labels: true, fx: true }, s);
  out.save = () => { try { const { save, ...rest } = out; localStorage.setItem('mundo3d', JSON.stringify(rest)); } catch { /* sin almacenamiento */ } };
  return out;
})();

const QUALITY = {
  low: { pr: 1, shadows: false, shadowSize: 1024, shadowR: 260, trees: 0.5, step: 2, fx: 0.4, lod: 220 },
  medium: { pr: Math.min(devicePixelRatio, 1.5), shadows: true, shadowSize: 2048, shadowR: 320, trees: 1, step: 1, fx: 0.8, lod: 420 },
  high: { pr: Math.min(devicePixelRatio, 2), shadows: true, shadowSize: 4096, shadowR: 420, trees: 1, step: 1, fx: 1, lod: 700 },
};

async function main() {
  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: false });
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 12000);

  await loadWorld((f, label) => {
    $('loader-bar').style.width = `${Math.round(f * 100)}%`;
    $('loader-text').textContent = label;
  });

  const sky = createSky(scene, renderer);
  let q = QUALITY[settings.quality] || QUALITY.medium;
  let terrain = createTerrain(renderer, { step: q.step });
  scene.add(terrain.group);
  const water = createWater();
  scene.add(water.mesh);

  $('loader-text').textContent = 'Plantando árboles…';
  await new Promise((r) => setTimeout(r, 0));
  let veg = createVegetation(q.trees, q.lod);
  scene.add(veg.group);

  $('loader-text').textContent = 'Construyendo lugares…';
  await new Promise((r) => setTimeout(r, 0));
  const lms = createLandmarks();
  scene.add(lms.group);

  const fx = createEffects(scene, q.fx);
  fx.setEnabled(settings.fx !== false);

  const controls = new FlyControls(camera, canvas);
  controls.sensitivity = settings.sens;
  controls.invertY = settings.invert;

  function applyQuality(name) {
    settings.quality = name; settings.save();
    const nq = QUALITY[name];
    renderer.setPixelRatio(nq.pr);
    renderer.shadowMap.enabled = nq.shadows;
    sky.sun.castShadow = nq.shadows;
    if (sky.sun.shadow.map) { sky.sun.shadow.map.dispose(); sky.sun.shadow.map = null; }
    sky.sun.shadow.mapSize.set(nq.shadowSize, nq.shadowSize);
    if (nq.step !== q.step) {
      scene.remove(terrain.group);
      terrain.dispose();
      terrain = createTerrain(renderer, { step: nq.step });
      scene.add(terrain.group);
    }
    if (nq.trees !== q.trees || nq.lod !== q.lod) {
      scene.remove(veg.group); veg.dispose();
      veg = createVegetation(nq.trees, nq.lod);
      scene.add(veg.group);
    }
    fx.setDensity(nq.fx);
    scene.traverse((o) => { if (o.material) { const m = Array.isArray(o.material) ? o.material : [o.material]; m.forEach((mm) => { mm.needsUpdate = true; }); } });
    q = nq;
  }
  renderer.setPixelRatio(q.pr);
  renderer.shadowMap.enabled = q.shadows;
  sky.sun.castShadow = q.shadows;
  sky.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);

  function applyTime(t) {
    settings.time = t; settings.save();
    sky.setTime(t);
    const pal = sky.state.pal;
    water.uniforms.uSunDir.value.copy(sky.state.sunDir);
    water.uniforms.uSunColor.value.copy(pal.sun);
    water.uniforms.uSkyColor.value.copy(pal.zen);
    water.uniforms.uHorizon.value.copy(pal.hor);
    water.uniforms.uLight.value = 0.35 + 0.65 * Math.min(1, pal.sunI / 2.6);
    terrain.uniforms.uLava.value = 1 + sky.state.night * 1.5;
    lms.setNight(sky.state.night);
    fx.setNight(sky.state.night);
  }
  applyTime(settings.time);

  const hud = new HUD({
    camera, controls, settings,
    onQuality: applyQuality,
    onTime: applyTime,
    onFx: (on) => { settings.fx = on; settings.save(); fx.setEnabled(on); },
  });

  // Posición inicial: sobre el sur, mirando al norte
  camera.position.set(60, 520, 980);
  controls.lookAt(new THREE.Vector3(0, 0, 80));

  // Precompilar shaders para evitar tirones al empezar
  $('loader-text').textContent = 'Preparando gráficos…';
  try { await renderer.compileAsync(scene, camera); } catch { /* opcional */ }

  // Ventanas de inicio
  $('loader').classList.add('hidden');
  $('start').classList.remove('hidden');
  $('start-btn').onclick = () => {
    $('start').classList.add('hidden');
    $('hud').classList.remove('hidden');
    controls.enabled = true;
    if (!isTouch) canvas.requestPointerLock?.()?.catch?.(() => {});
  };
  controls.onLockChange = (locked) => { $('hint').classList.toggle('hidden', locked); };

  setupTouch(controls);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // Exponer para depuración y pruebas automáticas
  window.__mundo = { THREE, scene, camera, controls, renderer, heightAt, world, hud, applyTime, applyQuality };

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    controls.update(dt);
    // Plano cercano/lejano según altitud para mejor precisión
    const alt = Math.abs(camera.position.y - heightAt(camera.position.x, camera.position.z));
    const near = THREE.MathUtils.clamp(alt * 0.01, 0.3, 4);
    if (Math.abs(camera.near - near) > 0.05) { camera.near = near; camera.updateProjectionMatrix(); }
    sky.update(camera, q.shadowR);
    terrain.uniforms.uTime.value = t;
    water.uniforms.uTime.value = t;
    veg.update(t, camera);
    lms.update(t, dt, camera);
    fx.update(t, dt, camera);
    hud.update(dt);
    renderer.render(scene, camera);
  });
}

function setupTouch(controls) {
  const joy = $('joy'), knob = $('joy-knob');
  let id = null, cx = 0, cy = 0;
  const R = 50;
  joy.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0]; id = t.identifier;
    const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    e.preventDefault();
  }, { passive: false });
  joy.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== id) continue;
      let dx = t.clientX - cx, dy = t.clientY - cy;
      const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      controls.touchMove.set(dx / R, dy / R);
    }
    e.preventDefault();
  }, { passive: false });
  const end = (e) => {
    for (const t of e.changedTouches) if (t.identifier === id) { id = null; knob.style.transform = ''; controls.touchMove.set(0, 0); }
  };
  joy.addEventListener('touchend', end); joy.addEventListener('touchcancel', end);
  const hold = (btn, on, off) => {
    btn.addEventListener('touchstart', (e) => { on(); btn.classList.add('active'); e.preventDefault(); }, { passive: false });
    const up = () => { off(); btn.classList.remove('active'); };
    btn.addEventListener('touchend', up); btn.addEventListener('touchcancel', up);
  };
  hold($('t-up'), () => { controls.touchVert = 1; }, () => { controls.touchVert = 0; });
  hold($('t-down'), () => { controls.touchVert = -1; }, () => { controls.touchVert = 0; });
  $('t-boost').addEventListener('touchstart', (e) => {
    controls.touchBoost = !controls.touchBoost; $('t-boost').classList.toggle('active', controls.touchBoost); e.preventDefault();
  }, { passive: false });
}

main().catch((err) => {
  console.error(err);
  $('loader-text').textContent = 'Error al cargar: ' + err.message;
});
