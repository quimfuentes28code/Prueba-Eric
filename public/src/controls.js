// Vuelo libre "noclip": te mueves hacia donde miras, sin colisiones ni gravedad.
import * as THREE from 'three';

export class FlyControls {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.yaw = 0; this.pitch = -0.5;
    this.vel = new THREE.Vector3();
    this.speed = 120;           // unidades/segundo
    this.sensitivity = 1.0;
    this.invertY = false;
    this.keys = new Set();
    this.locked = false;
    this.enabled = false;
    this.touchMove = new THREE.Vector2();   // joystick (-1..1)
    this.touchVert = 0;
    this.touchBoost = false;
    this.anim = null;
    this.onLockChange = () => {};
    this._drag = null;

    document.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'AltLeft' || e.code === 'AltRight' || (e.ctrlKey && e.code === 'KeyW')) e.preventDefault();
    });
    document.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    dom.addEventListener('click', () => {
      if (!this.enabled || this.locked || document.body.classList.contains('touch')) return;
      const p = dom.requestPointerLock?.();
      if (p && p.catch) p.catch(() => {});
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      this.onLockChange(this.locked);
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled || !this.locked) return;
      this.look(e.movementX, e.movementY, 0.0022);
    });
    // Arrastre con ratón como alternativa si no hay pointer lock
    dom.addEventListener('mousedown', (e) => { if (!this.locked) this._drag = { x: e.clientX, y: e.clientY, moved: 0 }; });
    window.addEventListener('mouseup', () => { this._drag = null; });
    window.addEventListener('mousemove', (e) => {
      if (!this._drag || this.locked || !this.enabled) return;
      const dx = e.clientX - this._drag.x, dy = e.clientY - this._drag.y;
      this._drag.x = e.clientX; this._drag.y = e.clientY;
      this.look(dx, dy, 0.004);
    });
    dom.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.speed = THREE.MathUtils.clamp(this.speed * (e.deltaY > 0 ? 0.88 : 1.14), 8, 900);
    }, { passive: false });

    // Táctil: arrastrar en la mitad derecha para mirar
    this._touchLook = new Map();
    dom.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) this._touchLook.set(t.identifier, { x: t.clientX, y: t.clientY });
    }, { passive: true });
    dom.addEventListener('touchmove', (e) => {
      if (!this.enabled) return;
      for (const t of e.changedTouches) {
        const p = this._touchLook.get(t.identifier);
        if (!p) continue;
        this.look(t.clientX - p.x, t.clientY - p.y, 0.005);
        p.x = t.clientX; p.y = t.clientY;
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e) => { for (const t of e.changedTouches) this._touchLook.delete(t.identifier); };
    dom.addEventListener('touchend', end);
    dom.addEventListener('touchcancel', end);
  }

  look(dx, dy, k) {
    this.anim = null;
    const s = k * this.sensitivity;
    this.yaw -= dx * s;
    this.pitch -= dy * s * (this.invertY ? -1 : 1);
    this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
  }

  lookAt(target) {
    const d = new THREE.Vector3().subVectors(target, this.camera.position);
    this.yaw = Math.atan2(-d.x, -d.z);
    this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  }

  // Vuelo animado hasta una posición, mirando a un objetivo
  flyTo(pos, target, duration = 2.6) {
    const from = this.camera.position.clone();
    const d = new THREE.Vector3().subVectors(target, pos);
    const toYaw = Math.atan2(-d.x, -d.z);
    const toPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    let fromYaw = this.yaw;
    while (toYaw - fromYaw > Math.PI) fromYaw += Math.PI * 2;
    while (toYaw - fromYaw < -Math.PI) fromYaw -= Math.PI * 2;
    const dist = from.distanceTo(pos);
    const lift = Math.min(400, dist * 0.25);
    this.vel.set(0, 0, 0);
    this.anim = { t: 0, duration: Math.max(1.2, Math.min(duration, 1 + dist / 500)), from, to: pos.clone(), fromYaw, toYaw, fromPitch: this.pitch, toPitch, lift };
  }

  update(dt) {
    const cam = this.camera;
    if (this.anim) {
      const a = this.anim;
      a.t += dt / a.duration;
      const t = Math.min(1, a.t);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      cam.position.lerpVectors(a.from, a.to, e);
      cam.position.y += Math.sin(Math.PI * e) * a.lift;
      this.yaw = THREE.MathUtils.lerp(a.fromYaw, a.toYaw, e);
      this.pitch = THREE.MathUtils.lerp(a.fromPitch, a.toPitch, e);
      if (t >= 1) this.anim = null;
    }

    const k = this.keys;
    const input = new THREE.Vector3();
    if (this.enabled) {
      if (k.has('KeyW') || k.has('ArrowUp')) input.z -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) input.z += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) input.x -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) input.x += 1;
      if (k.has('Space') || k.has('KeyE')) input.y += 1;
      if (k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyQ') || k.has('KeyC')) input.y -= 1;
      input.x += this.touchMove.x; input.z += this.touchMove.y; input.y += this.touchVert;
    }
    if (input.lengthSq() > 0 && this.anim) this.anim = null;

    let mult = 1;
    if (k.has('ShiftLeft') || k.has('ShiftRight') || this.touchBoost) mult *= 4;
    if (k.has('AltLeft') || k.has('AltRight')) mult *= 0.25;

    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const wish = new THREE.Vector3()
      .addScaledVector(fwd, -input.z)
      .addScaledVector(right, input.x)
      .addScaledVector(new THREE.Vector3(0, 1, 0), input.y);
    if (wish.lengthSq() > 1) wish.normalize();
    wish.multiplyScalar(this.speed * mult);

    // Aceleración suave con inercia ligera
    const accel = 1 - Math.exp(-dt * 7);
    this.vel.lerp(wish, accel);
    if (!this.anim) cam.position.addScaledVector(this.vel, dt);
    cam.quaternion.copy(q);
  }

  get currentSpeed() { return this.vel.length(); }
}
