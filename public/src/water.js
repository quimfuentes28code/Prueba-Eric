// Agua: plano semitransparente con oleaje, reflejo del cielo, brillo del sol y espuma en la costa.
import * as THREE from 'three';
import { world } from './world.js';

function depthTexture() {
  const { hw, hh, heights } = world;
  const data = new Uint8Array(hw * hh * 4);
  for (let i = 0; i < hw * hh; i++) {
    const h = heights[i];
    const d = Math.max(0, Math.min(1, -h / 30));
    data[i * 4] = d * 255;
    data[i * 4 + 1] = h > 0 ? 255 : 0;
    data[i * 4 + 2] = world.regions[i] === 10 ? 255 : 0; // pantano
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, hw, hh, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

export function createWater() {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uDepth: { value: depthTexture() },
      uMapSize: { value: new THREE.Vector2(world.W, world.D) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
      uSkyColor: { value: new THREE.Color(0.55, 0.72, 0.9) },
      uHorizon: { value: new THREE.Color(0.8, 0.88, 0.95) },
      uLight: { value: 1.0 },
    },
  ]);
  uniforms.uDepth.value = depthTexture();

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    fog: true,
    vertexShader: /* glsl */`
      #include <common>
      #include <fog_pars_vertex>
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform sampler2D uDepth;
      uniform vec2 uMapSize;
      uniform vec3 uSunDir, uSunColor, uSkyColor, uHorizon;
      uniform float uLight;
      varying vec3 vWPos;

      float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
      float gDist = 0.0;
      float waves(vec2 p) {
        float t = uTime;
        float k2 = 1.0 - smoothstep(150.0, 600.0, gDist);
        float k3 = 1.0 - smoothstep(60.0, 260.0, gDist);
        return vn(p * 0.09 + vec2(t * 0.05, t * 0.03)) * 0.5
             + vn(p * 0.23 - vec2(t * 0.07, -t * 0.05)) * 0.3 * k2
             + vn(p * 0.61 + vec2(-t * 0.11, t * 0.09)) * 0.2 * k3;
      }

      void main() {
        vec2 uv = (vWPos.xz + uMapSize * 0.5) / uMapSize;
        bool inside = uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0;
        vec4 dt = inside ? texture2D(uDepth, uv) : vec4(1.0, 0.0, 0.0, 1.0);
        float depth = dt.r;
        float swamp = dt.b;
        if (dt.g > 0.5 && depth < 0.001) discard;

        gDist = length(cameraPosition - vWPos);
        float e = 0.6 + gDist * 0.004;
        float w0 = waves(vWPos.xz);
        float wx = waves(vWPos.xz + vec2(e, 0.0));
        float wz = waves(vWPos.xz + vec2(0.0, e));
        vec3 N = normalize(vec3((w0 - wx) * 2.2, 1.0, (w0 - wz) * 2.2));
        float camDist = length(cameraPosition - vWPos);
        N = normalize(mix(N, vec3(0.0, 1.0, 0.0), smoothstep(200.0, 1200.0, camDist) * 0.9));

        vec3 V = normalize(cameraPosition - vWPos);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);

        vec3 shallowC = vec3(0.42, 0.78, 0.82);
        vec3 deepC = vec3(0.05, 0.21, 0.25);
        vec3 swampC = vec3(0.12, 0.25, 0.22);
        // Mar helado del norte: más blanquecino como en el mapa
        float north = smoothstep(-500.0, -700.0, vWPos.z);
        float edgeFog = inside ? smoothstep(0.32, 0.5, max(abs(uv.x - 0.5), abs(uv.y - 0.5))) : 1.0;
        vec3 base = mix(shallowC, deepC, smoothstep(0.0, 0.45, depth));
        base = mix(base, swampC, swamp);
        base = mix(base, vec3(0.62, 0.76, 0.82), north * 0.65);

        vec3 R = reflect(-V, N);
        vec3 sky = mix(uHorizon, uSkyColor, clamp(R.y * 1.6, 0.0, 1.0));
        vec3 col = mix(base * uLight, sky * uLight, fres * 0.65);
        float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 220.0) * 2.2;
        float spec2 = pow(max(dot(R, normalize(uSunDir)), 0.0), 24.0) * 0.15;
        col += uSunColor * (spec + spec2) * step(0.0, uSunDir.y);

        // Espuma en la orilla
        float foam = smoothstep(0.06, 0.0, depth) * (0.55 + 0.45 * sin(depth * 120.0 - uTime * 1.6 + w0 * 6.0));
        foam *= 1.0 - swamp;
        col = mix(col, vec3(0.95) * uLight, clamp(foam, 0.0, 1.0) * 0.55);

        float alpha = mix(0.22, 0.9, smoothstep(0.0, 0.5, depth));
        alpha = mix(alpha, 0.8, swamp);
        alpha = max(alpha, fres * 0.85);
        alpha = max(alpha, edgeFog * 0.96);
        alpha = max(alpha, north * 0.55);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const geo = new THREE.PlaneGeometry(40000, 40000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = world.meta.sea;
  mesh.renderOrder = 2;
  mesh.name = 'water';
  return { mesh, uniforms };
}
