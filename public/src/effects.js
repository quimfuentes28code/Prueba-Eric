// Efectos atmosféricos: aurora boreal, nevada del norte, humo y brasas de los volcanes, nubes y bancos de niebla.
import * as THREE from 'three';
import { world, heightAt } from './world.js';

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const R = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  for (let i = 0; i < 26; i++) {
    const x = 30 + R() * 68, y = 40 + R() * 48, r = 14 + R() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createEffects(scene, density = 1) {
  const root = new THREE.Group();
  root.name = 'effects';
  scene.add(root);
  const W2 = world.W / 2, D2 = world.D / 2;
  const P = (px, py) => [px - W2, py - D2];
  const dot = softDot();
  const updaters = [];
  const scalable = [];  // [geometry, total]
  let night = 0;
  let camY = 0;

  // ---------------- Aurora boreal sobre la cordillera
  {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uTime: { value: 0 }, uI: { value: 0.35 } },
      vertexShader: `uniform float uTime; varying vec2 vUv;
        void main(){ vUv = uv; vec3 p = position;
          p.z += sin(p.x * 0.012 + uTime * 0.25) * 30.0 + sin(p.x * 0.031 - uTime * 0.4) * 12.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uI; varying vec2 vUv;
        void main(){
          float rays = 0.55 + 0.45 * sin(vUv.x * 90.0 + sin(vUv.x * 13.0 + uTime * 0.6) * 4.0);
          float fadeY = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
          float fadeX = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
          vec3 col = mix(vec3(0.15, 1.0, 0.45), vec3(0.65, 0.3, 1.0), smoothstep(0.35, 0.95, vUv.y));
          float a = rays * fadeY * fadeX * uI * (0.7 + 0.3 * sin(uTime * 0.7 + vUv.x * 8.0));
          gl_FragColor = vec4(col * a, a);
        }`,
    });
    const curtains = [[-330, -700, 760, 210], [-150, -650, 900, 250], [100, -720, 700, 190]];
    curtains.forEach(([x, z, len, y]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 110, 120, 1), mat);
      m.position.set(x + len / 2 - 100, y, z);
      root.add(m);
    });
    updaters.push((t) => { mat.uniforms.uTime.value = t; mat.uniforms.uI.value = 0.3 + night * 0.9; });
  }

  // ---------------- Nevada sobre el norte
  {
    const N = 9000;
    const [x0, z0] = P(380, 10), [x1, z1] = P(1780, 520);
    const pos = new Float32Array(N * 3), sd = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = x0 + Math.random() * (x1 - x0);
      pos[i * 3 + 1] = Math.random();
      pos[i * 3 + 2] = z0 + Math.random() * (z1 - z0);
      sd[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 100, (z0 + z1) / 2), 900);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uTex: { value: dot } },
      vertexShader: `attribute float aSeed; uniform float uTime; varying float vA;
        void main(){ vec3 p = position;
          float h = 260.0;
          p.y = mod(position.y * h - uTime * (9.0 + aSeed * 7.0), h);
          p.x += sin(uTime * 0.6 + aSeed * 30.0) * 4.0;
          p.z += cos(uTime * 0.5 + aSeed * 20.0) * 4.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = smoothstep(900.0, 200.0, -mv.z);
          gl_PointSize = (1.4 + aSeed * 1.6) * 300.0 / -mv.z;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; varying float vA;
        void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(1.0, 1.0, 1.0, t.a * vA * 0.9); }`,
    });
    const pts = new THREE.Points(geo, mat);
    root.add(pts);
    scalable.push([geo, N]);
    updaters.push((t) => { mat.uniforms.uTime.value = t; });
  }

  // ---------------- Humo y brasas de los volcanes
  {
    const craters = world.meta.volcanoes.filter((v) => v.crater > 0);
    const NS = 260 * craters.length, NE = 220 * craters.length;
    const mk = (N, isSmoke) => {
      const pos = new Float32Array(N * 3), sd = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const v = craters[i % craters.length];
        pos[i * 3] = v.x; pos[i * 3 + 1] = v.h - 6; pos[i * 3 + 2] = v.z;
        sd[i] = Math.random();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(craters[0].x, 150, craters[0].z), 600);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        blending: isSmoke ? THREE.NormalBlending : THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uTex: { value: dot }, uNight: { value: 0 } },
        vertexShader: `attribute float aSeed; uniform float uTime; varying float vA; varying float vT;
          void main(){
            float life = ${isSmoke ? '14.0' : '4.0'};
            float t = fract(aSeed * 7.31 + uTime / life * (0.8 + aSeed * 0.4));
            vT = t;
            vec3 p = position;
            float ang = aSeed * 40.0;
            ${isSmoke
    ? 'p.y += t * 190.0; p.x += t * t * 120.0 + sin(ang) * (4.0 + t * 30.0); p.z += t * 30.0 + cos(ang) * (4.0 + t * 30.0);'
    : 'p.y += t * 50.0 - t * t * 30.0; p.x += sin(ang) * t * 26.0; p.z += cos(ang) * t * 26.0;'}
            vA = ${isSmoke ? 'smoothstep(0.0, 0.08, t) * (1.0 - t)' : '(1.0 - t)'};
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = ${isSmoke ? '(14.0 + t * 70.0)' : '(1.6 + aSeed * 1.5)'} * 300.0 / -mv.z;
            gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform sampler2D uTex; uniform float uNight; varying float vA; varying float vT;
          void main(){ vec4 tx = texture2D(uTex, gl_PointCoord);
            ${isSmoke
    ? 'vec3 c = mix(vec3(0.18, 0.15, 0.14), vec3(0.42, 0.4, 0.4), vT); c = mix(c, vec3(0.45, 0.2, 0.08), (1.0 - vT) * 0.5 * (0.4 + uNight)); gl_FragColor = vec4(c, tx.a * vA * 0.55);'
    : 'gl_FragColor = vec4(vec3(1.0, 0.55, 0.15) * 2.0, tx.a * vA);'}
          }`,
      });
      const pts = new THREE.Points(geo, mat);
      root.add(pts);
      scalable.push([geo, N]);
      updaters.push((t) => { mat.uniforms.uTime.value = t; mat.uniforms.uNight.value = night; });
    };
    mk(NS, true);
    mk(NE, false);
    for (const v of craters) {
      const l = new THREE.PointLight(0xff6a20, 300, 120, 1.8);
      l.position.set(v.x, v.h + 10, v.z);
      root.add(l);
      updaters.push((t) => { l.intensity = (150 + night * 2200) * (0.85 + 0.15 * Math.sin(t * 3 + v.x)); });
    }
  }

  // ---------------- Nubes altas y bancos de niebla en los bordes (como en el mapa)
  {
    const tex = cloudTexture();
    const clouds = new THREE.Group();
    const R = (() => { let s = 99; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    const make = (x, y, z, size, op) => {
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: op, fog: true, color: 0xffffff });
      const s = new THREE.Sprite(m);
      s.position.set(x, y, z);
      s.scale.set(size, size * 0.55, 1);
      s.userData = { vx: 2 + R() * 3, base: x, op };
      clouds.add(s);
    };
    for (let i = 0; i < 28; i++) make((R() - 0.5) * 2400, 330 + R() * 160, (R() - 0.5) * 1900, 260 + R() * 260, 0.55 + R() * 0.3);
    // niebla alrededor del borde del mapa
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2;
      const rx = W2 + 140 + R() * 220, rz = D2 + 120 + R() * 200;
      make(Math.cos(a) * rx, 30 + R() * 70, Math.sin(a) * rz, 420 + R() * 300, 0.5 + R() * 0.3);
    }
    root.add(clouds);
    updaters.push((t, dt) => {
      for (const s of clouds.children) {
        if (s.position.y < 150) continue;
        s.position.x += s.userData.vx * dt;
        if (s.position.x > 1500) s.position.x = -1500;
      }
      const tint = 1 - night * 0.75;
      for (const s of clouds.children) {
        s.material.color.setScalar(tint);
        if (s.position.y >= 150) s.material.opacity = s.userData.op * (1 - THREE.MathUtils.smoothstep(camY - s.position.y, 40, 260));
      }
    });
  }

  // ---------------- Luciérnagas en el pantano y la selva (de noche)
  {
    const N = 700;
    const pos = new Float32Array(N * 3), sd = new Float32Array(N);
    let k = 0;
    while (k < N) {
      const px = 200 + Math.random() * 600, py = 780 + Math.random() * 300;
      const [x, z] = P(px, py);
      const h = heightAt(x, z);
      pos[k * 3] = x; pos[k * 3 + 1] = Math.max(0, h) + 2 + Math.random() * 10; pos[k * 3 + 2] = z;
      sd[k] = Math.random(); k++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uTex: { value: dot }, uNight: { value: 0 } },
      vertexShader: `attribute float aSeed; uniform float uTime; varying float vA;
        void main(){ vec3 p = position;
          p.x += sin(uTime * 0.5 + aSeed * 50.0) * 3.0; p.y += sin(uTime * 0.8 + aSeed * 20.0) * 1.5; p.z += cos(uTime * 0.4 + aSeed * 30.0) * 3.0;
          vA = 0.5 + 0.5 * sin(uTime * 3.0 + aSeed * 60.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = 2.5 * 300.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; uniform float uNight; varying float vA;
        void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vec3(0.8, 1.0, 0.4) * 1.5, t.a * vA * uNight); }`,
    });
    const pts = new THREE.Points(geo, mat);
    root.add(pts);
    updaters.push((t) => { mat.uniforms.uTime.value = t; mat.uniforms.uNight.value = night; pts.visible = night > 0.05; });
  }

  function setDensity(d) {
    for (const [geo, total] of scalable) geo.setDrawRange(0, Math.floor(total * d));
  }
  setDensity(density);

  return {
    update(t, dt, camera) { camY = camera.position.y; if (root.visible) for (const f of updaters) f(t, dt); },
    setEnabled(on) { root.visible = on; },
    setDensity,
    setNight(n) { night = n; },
  };
}
