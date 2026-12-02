// Cielo, sol, luces y ciclo de día.
import * as THREE from 'three';

const lerp = (a, b, t) => a + (b - a) * t;
const C = (h) => new THREE.Color(h);

// Paletas para distintos momentos del día (t: 0 = amanecer, 0.5 = mediodía, 1 = noche)
const KEYS = [
  { t: 0.00, zen: C(0x2a3f6e), hor: C(0xf2a37a), sun: C(0xffb27a), sunI: 1.4, hemi: 0.55, fog: C(0xd9a98f), exp: 0.95 },
  { t: 0.18, zen: C(0x3f78c4), hor: C(0xcfe2ef), sun: C(0xfff0d8), sunI: 2.6, hemi: 0.95, fog: C(0xbfd6e4), exp: 1.0 },
  { t: 0.50, zen: C(0x2f6fd0), hor: C(0xd6e8f4), sun: C(0xffffff), sunI: 3.0, hemi: 1.05, fog: C(0xc8deec), exp: 1.0 },
  { t: 0.78, zen: C(0x34508e), hor: C(0xf6b07c), sun: C(0xffa560), sunI: 1.8, hemi: 0.7, fog: C(0xe0b195), exp: 0.95 },
  { t: 0.88, zen: C(0x101a36), hor: C(0x8a5a6a), sun: C(0xff7a4a), sunI: 0.5, hemi: 0.35, fog: C(0x4a4458), exp: 0.9 },
  { t: 1.00, zen: C(0x050914), hor: C(0x1b2840), sun: C(0x8fa8ff), sunI: 0.45, hemi: 0.22, fog: C(0x141e30), exp: 0.85 },
];

function sample(t) {
  let a = KEYS[0], b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++) {
    if (t >= KEYS[i].t && t <= KEYS[i + 1].t) { a = KEYS[i]; b = KEYS[i + 1]; break; }
  }
  const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return {
    zen: a.zen.clone().lerp(b.zen, k), hor: a.hor.clone().lerp(b.hor, k), sun: a.sun.clone().lerp(b.sun, k),
    fog: a.fog.clone().lerp(b.fog, k), sunI: lerp(a.sunI, b.sunI, k), hemi: lerp(a.hemi, b.hemi, k), exp: lerp(a.exp, b.exp, k),
  };
}

export function createSky(scene, renderer) {
  const skyU = {
    uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uNight: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(9000, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
      fragmentShader: `
        uniform vec3 uZen, uHor, uSunDir, uSunCol; uniform float uNight; varying vec3 vDir;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float y = max(d.y, 0.0);
          vec3 col = mix(uHor, uZen, pow(y, 0.55));
          col = mix(col, uHor * 0.9, smoothstep(0.0, -0.25, d.y));
          float s = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunCol * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.08);
          // estrellas de noche
          vec3 q = floor(d * 420.0);
          float st = step(0.9975, h(q)) * smoothstep(0.05, 0.3, d.y) * uNight;
          col += vec3(st) * (0.6 + 0.4 * h(q + 1.0));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xdfeeff, 0x6a6048, 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -300; sc.right = 300; sc.top = 300; sc.bottom = -300; sc.near = 10; sc.far = 2400;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.6;
  sc.layers.enable(1); // capa del terreno simplificado para sombras
  scene.add(sun, sun.target);

  scene.fog = new THREE.FogExp2(0xc8deec, 0.00016);

  const state = { t: 0.3, sunDir: new THREE.Vector3(), night: 0, pal: null };

  function setTime(t) {
    state.t = t;
    const pal = sample(t);
    state.pal = pal;
    // Arco del sol: t 0..0.88 de este a oeste; noche -> luna alta
    let dir;
    if (t <= 0.88) {
      const a = (t / 0.88) * Math.PI;           // 0 (este) .. PI (oeste)
      dir = new THREE.Vector3(Math.cos(a) * 0.9, Math.sin(a) * 0.95 + 0.08, 0.35).normalize();
    } else {
      dir = new THREE.Vector3(-0.3, 0.85, 0.4).normalize(); // luz de luna
    }
    state.sunDir.copy(dir);
    state.night = THREE.MathUtils.smoothstep(t, 0.8, 0.97);
    skyU.uZen.value.copy(pal.zen); skyU.uHor.value.copy(pal.hor);
    skyU.uSunDir.value.copy(t <= 0.88 ? dir : new THREE.Vector3(0, -1, 0));
    skyU.uSunCol.value.copy(pal.sun); skyU.uNight.value = state.night;
    sun.color.copy(pal.sun); sun.intensity = pal.sunI;
    hemi.intensity = pal.hemi;
    hemi.color.copy(pal.zen).lerp(new THREE.Color(0xffffff), 0.6);
    scene.fog.color.copy(pal.fog);
    renderer.toneMappingExposure = pal.exp;
  }

  // La cámara de sombras sigue al jugador (encajada a la rejilla de texels para evitar parpadeos)
  const tmp = new THREE.Vector3();
  function update(camera, shadowRadius) {
    const fwd = tmp.set(0, 0, -1).applyQuaternion(camera.quaternion);
    fwd.y = 0; if (fwd.lengthSq() > 0) fwd.normalize();
    const focus = camera.position.clone().addScaledVector(fwd, shadowRadius * 0.55);
    focus.y = Math.max(0, Math.min(focus.y, 60));
    const texel = (shadowRadius * 2) / sun.shadow.mapSize.x;
    focus.x = Math.round(focus.x / texel) * texel;
    focus.z = Math.round(focus.z / texel) * texel;
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(state.sunDir, 1200);
    if (sc.right !== shadowRadius) {
      sc.left = -shadowRadius; sc.right = shadowRadius; sc.top = shadowRadius; sc.bottom = -shadowRadius;
      sc.updateProjectionMatrix();
    }
    sky.position.copy(camera.position);
  }

  return { sky, sun, hemi, state, setTime, update };
}
