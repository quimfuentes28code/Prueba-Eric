// Interfaz: nombre de región, minimapa, etiquetas flotantes, lista de lugares y ajustes.
import * as THREE from 'three';
import { world, heightAt, regionAt, regionName } from './world.js';

const $ = (id) => document.getElementById(id);

// Posiciones de las etiquetas de región (px de la imagen original)
// Altura de etiqueta y distancia de llegada por tipo de lugar
const LM_VIEW = {
  castle: [120, 300], techbase: [75, 260], mammothpen: [40, 230], portal: [30, 330], porttown: [35, 200], porttown2: [35, 200],
  farmvillage: [40, 230], oasis: [40, 230], pyramid: [55, 170], pagoda: [50, 190], lighthouse: [48, 110], junglepyramid: [45, 140],
  snowvillage: [30, 170], market: [35, 160], stilts: [30, 180], farm: [25, 190], cave: [40, 150], hutvillage: [30, 140],
  fortress: [40, 150], redhuts: [30, 160], canyoncamp: [30, 170], waterfall: [30, 130], vortex: [25, 110],
};

const REGION_LABELS = [
  ['Lago Glaciar', 500, 160], ['Cordillera Helada', 1180, 90], ['Bosque Nevado', 1220, 245],
  ['Tundra de los Mamuts', 1460, 430], ['Tierras Volcánicas', 520, 440], ['Altiplano Rocoso', 250, 590],
  ['Bosque de Pinos', 960, 400], ['Selva Profunda', 280, 800], ['Pantano Sombrío', 470, 860],
  ['Bosque de los Cerezos', 1560, 700], ['Praderas del Este', 1900, 620], ['Bosque Frondoso', 1560, 1030],
  ['Sabana Otoñal', 620, 1250], ['Cañón Rojo', 1060, 1010], ['Tierras Muertas', 1390, 1160],
  ['Gran Desierto', 1250, 1400], ['Mar Interior', 870, 620],
];

export class HUD {
  constructor({ camera, controls, onQuality, onTime, onFx, settings }) {
    this.camera = camera;
    this.controls = controls;
    this.settings = settings;
    this.lastRegion = -1;
    this.labelsOn = settings.labels !== false;
    this.minimapOn = true;
    this.labels = [];
    this._v = new THREE.Vector3();

    this.mini = $('minimap');
    this.mctx = this.mini.getContext('2d');
    this.mini.addEventListener('click', (e) => this._miniClick(e));

    // Botones
    $('btn-places').onclick = () => this.toggle('places');
    $('btn-settings').onclick = () => this.toggle('settings');
    $('btn-help').onclick = () => this.toggle('help');
    $('btn-overview').onclick = () => this.overview();
    $('btn-labels').onclick = () => this.setLabels(!this.labelsOn);
    document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => $(b.dataset.close).classList.add('hidden'); });

    // Ajustes
    const q = $('set-quality'); q.value = settings.quality;
    q.onchange = () => onQuality(q.value);
    const sp = $('set-speed'); sp.value = controls.speed;
    sp.oninput = () => { controls.speed = +sp.value; };
    const se = $('set-sens'); se.value = controls.sensitivity;
    se.oninput = () => { controls.sensitivity = +se.value; settings.sens = +se.value; settings.save(); };
    const inv = $('set-invert'); inv.checked = controls.invertY;
    inv.onchange = () => { controls.invertY = inv.checked; settings.invert = inv.checked; settings.save(); };
    const tm = $('set-time'); tm.value = settings.time;
    tm.oninput = () => onTime(+tm.value);
    const fx = $('set-fx'); fx.checked = settings.fx !== false;
    fx.onchange = () => onFx(fx.checked);

    document.addEventListener('keydown', (e) => {
      if (!controls.enabled || (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT'))) return;
      if (e.code === 'KeyM') { this.minimapOn = !this.minimapOn; $('minimap-wrap').classList.toggle('hidden', !this.minimapOn); }
      if (e.code === 'KeyL') this.toggle('places');
      if (e.code === 'KeyH') this.toggle('help');
      if (e.code === 'KeyN') this.setLabels(!this.labelsOn);
      if (e.code === 'KeyV') this.overview();
    });

    this._buildPlaces();
    this._buildLabels();
    this.setLabels(this.labelsOn);
  }

  toggle(id) {
    const el = $(id);
    const show = el.classList.contains('hidden');
    ['places', 'settings', 'help'].forEach((p) => $(p).classList.add('hidden'));
    if (show) {
      el.classList.remove('hidden');
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  setLabels(on) {
    this.labelsOn = on;
    $('btn-labels').classList.toggle('on', on);
    $('labels').classList.toggle('hidden', !on);
    this.settings.labels = on; this.settings.save();
  }

  overview() {
    const pos = new THREE.Vector3(0, 1250, 1150);
    this.controls.flyTo(pos, new THREE.Vector3(0, 0, -60), 3);
  }

  goTo(lm) {
    const r = (LM_VIEW[lm.type] || [30, 130])[1];
    const target = new THREE.Vector3(lm.x, Math.max(0, lm.h) + 10, lm.z);
    // Llegar desde el sur-sureste, ligeramente elevado
    const dir = new THREE.Vector3(0.35, 0, 1).normalize();
    const pos = target.clone().addScaledVector(dir, r);
    pos.y = Math.max(heightAt(pos.x, pos.z) + 25, target.y + r * 0.55);
    this.controls.flyTo(pos, target);
    $('places').classList.add('hidden');
  }

  _buildPlaces() {
    const list = $('places-list');
    list.innerHTML = '';
    const groups = new Map();
    for (const lm of world.meta.landmarks) {
      let rid = regionAt(lm.x, lm.z);
      if (lm.type === 'portal') rid = 18;
      const g = regionName(rid) || 'Otros';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(lm);
    }
    const ov = document.createElement('button');
    ov.textContent = 'Vista general del mapa';
    ov.onclick = () => { this.overview(); $('places').classList.add('hidden'); };
    list.appendChild(ov);
    for (const [g, items] of groups) {
      const h = document.createElement('div'); h.className = 'grp'; h.textContent = g; list.appendChild(h);
      for (const lm of items) {
        const b = document.createElement('button');
        b.textContent = lm.name;
        b.onclick = () => this.goTo(lm);
        list.appendChild(b);
      }
    }
  }

  _buildLabels() {
    const root = $('labels');
    root.innerHTML = '';
    for (const lm of world.meta.landmarks) {
      const el = document.createElement('div');
      el.className = 'lbl'; el.textContent = lm.name;
      root.appendChild(el);
      this.labels.push({ el, pos: new THREE.Vector3(lm.x, Math.max(0, lm.h) + (LM_VIEW[lm.type] || [30])[0], lm.z), kind: 'lm' });
    }
    for (const [name, px, py] of REGION_LABELS) {
      const el = document.createElement('div');
      el.className = 'lbl region'; el.textContent = name;
      root.appendChild(el);
      const x = px - world.W / 2, z = py - world.D / 2;
      this.labels.push({ el, pos: new THREE.Vector3(x, Math.max(0, heightAt(x, z)) + 60, z), kind: 'region' });
    }
  }

  _miniClick(e) {
    const r = this.mini.getBoundingClientRect();
    const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
    const x = u * world.W - world.W / 2, z = v * world.D - world.D / 2;
    const cam = this.camera.position;
    const y = Math.max(cam.y, heightAt(x, z) + 60);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    fwd.y = 0; fwd.normalize();
    const pos = new THREE.Vector3(x, y, z).addScaledVector(fwd, -80);
    this.controls.flyTo(pos, new THREE.Vector3(x, heightAt(x, z), z), 1.8);
  }

  update(dt) {
    const cam = this.camera;
    const p = cam.position;
    // Región bajo la cámara
    const rid = regionAt(p.x, p.z);
    if (rid !== this.lastRegion) {
      this.lastRegion = rid;
      const el = $('region-name');
      el.style.opacity = 0;
      setTimeout(() => { el.textContent = regionName(rid); el.style.opacity = 1; }, 250);
    }
    const ground = heightAt(p.x, p.z);
    $('alt').textContent = `Altitud ${Math.round(p.y)} m · sobre el suelo ${Math.round(p.y - Math.max(0, ground))} m`;
    $('spd').textContent = `Velocidad ${Math.round(this.controls.currentSpeed)} m/s (base ${Math.round(this.controls.speed)})`;

    if (this.minimapOn) this._drawMini();
    if (this.labelsOn) this._updateLabels();
  }

  _drawMini() {
    const c = this.mctx, w = this.mini.width, h = this.mini.height;
    c.drawImage(world.minimapImg, 0, 0, w, h);
    const p = this.camera.position;
    const x = (p.x + world.W / 2) / world.W * w, y = (p.z + world.D / 2) / world.D * h;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const ang = Math.atan2(fwd.z, fwd.x);
    const fov = THREE.MathUtils.degToRad(this.camera.fov) * this.camera.aspect * 0.5;
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(255, 240, 180, 0.22)';
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 46, ang - fov, ang + fov); c.closePath(); c.fill();
    c.rotate(ang);
    c.fillStyle = '#ffe08a'; c.strokeStyle = '#1a1a1a'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(9, 0); c.lineTo(-6, -6); c.lineTo(-3, 0); c.lineTo(-6, 6); c.closePath();
    c.fill(); c.stroke();
    c.restore();
  }

  _updateLabels() {
    const cam = this.camera;
    const W = window.innerWidth, H = window.innerHeight;
    const camPos = cam.position;
    const alt = camPos.y;
    for (const l of this.labels) {
      const d = camPos.distanceTo(l.pos);
      let op;
      if (l.kind === 'region') {
        // Las regiones se ven al volar alto; los lugares, al acercarse
        op = THREE.MathUtils.smoothstep(alt, 140, 320) * (1 - THREE.MathUtils.smoothstep(d, 1800, 2600));
      } else {
        op = (1 - THREE.MathUtils.smoothstep(d, 380, 650)) * (1 - THREE.MathUtils.smoothstep(d, 0, 25) * 0) ;
        op *= 1 - THREE.MathUtils.smoothstep(alt, 500, 800);
      }
      if (op < 0.02) { if (l.vis !== false) { l.el.style.display = 'none'; l.vis = false; } continue; }
      this._v.copy(l.pos).project(cam);
      if (this._v.z > 1 || this._v.z < -1 || Math.abs(this._v.x) > 1.2 || Math.abs(this._v.y) > 1.2) {
        if (l.vis !== false) { l.el.style.display = 'none'; l.vis = false; }
        continue;
      }
      if (l.vis !== true) { l.el.style.display = 'block'; l.vis = true; }
      const sx = (this._v.x * 0.5 + 0.5) * W, sy = (-this._v.y * 0.5 + 0.5) * H;
      l.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      l.el.style.opacity = op.toFixed(2);
    }
  }
}
