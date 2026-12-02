// Malla del terreno: rejilla con las alturas generadas y la imagen original como textura.
import * as THREE from 'three';
import { world } from './world.js';

// Geometría de un bloque de la rejilla [i0..i1] x [j0..j1] (índices del heightmap) con paso "step"
function chunkGeometry(i0, i1, j0, j1, step, yOffset = 0) {
  const { hw, hh, heights, W, D } = world;
  const H = (i, j) => heights[Math.min(hh - 1, Math.max(0, j)) * hw + Math.min(hw - 1, Math.max(0, i))];
  const xs = [], zs = [];
  for (let i = i0; i < i1; i += step) xs.push(i); xs.push(i1);
  for (let j = j0; j < j1; j += step) zs.push(j); zs.push(j1);
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  let p = 0, t = 0;
  for (const j of zs) {
    for (const i of xs) {
      const x = 2 * i - W / 2, z = 2 * j - D / 2;
      pos[p] = x; pos[p + 1] = H(i, j) + yOffset; pos[p + 2] = z;
      const dx = (H(i + 1, j) - H(i - 1, j)) / 4;
      const dz = (H(i, j + 1) - H(i, j - 1)) / 4;
      const l = Math.hypot(dx, 1, dz);
      nor[p] = -dx / l; nor[p + 1] = 1 / l; nor[p + 2] = -dz / l;
      uv[t] = (x + W / 2) / W; uv[t + 1] = 1 - (z + D / 2) / D;
      p += 3; t += 2;
    }
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let q = 0;
  for (let jz = 0; jz < nz - 1; jz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = jz * nx + ix, b = a + 1, c = a + nx, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b;
      idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

const SHADOW_LAYER = 1;
export { SHADOW_LAYER };

export function createTerrain(renderer, { step = 1 } = {}) {
  const { hw, hh } = world;
  const CX = 5, CZ = 4;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  world.mapTex.anisotropy = Math.min(16, maxAniso);
  world.mapTex.generateMipmaps = true;
  world.mapTex.minFilter = THREE.LinearMipmapLinearFilter;
  world.mapTex.flipY = true;

  const uniforms = { uTime: { value: 0 }, uLava: { value: 1.0 } };
  const mat = new THREE.MeshStandardMaterial({
    map: world.mapTex,
    emissiveMap: world.emissiveTex,
    emissive: new THREE.Color(1.0, 0.75, 0.55),
    emissiveIntensity: 1.6,
    roughness: 0.93,
    metalness: 0.0,
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uLava = uniforms.uLava;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNor;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNor = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos;
varying vec3 vWNor;
uniform float uTime;
uniform float uLava;
float th(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(th(i), th(i+vec2(1,0)), f.x), mix(th(i+vec2(0,1)), th(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  // Detalle de cerca para que la textura no se vea borrosa
  float n = tn(vWPos.xz * 0.9) * 0.5 + tn(vWPos.xz * 3.1) * 0.3 + tn(vWPos.xz * 0.21) * 0.2;
  diffuseColor.rgb *= 0.86 + 0.28 * n;
  // Laderas empinadas: tono de roca
  float steep = smoothstep(0.55, 0.85, 1.0 - vWNor.y);
  vec3 rock = diffuseColor.rgb * vec3(0.78, 0.74, 0.72) + vec3(0.03);
  diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep * 0.6);
  // Fondo marino: más oscuro con la profundidad
  float under = smoothstep(0.0, -18.0, vWPos.y);
  diffuseColor.rgb *= 1.0 - under * 0.45;
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float pulse = 0.75 + 0.25 * sin(uTime * 1.7 + vWPos.x * 0.07) * sin(uTime * 1.1 + vWPos.z * 0.05);
  totalEmissiveRadiance *= pulse * uLava;
}`);
  };
  const group = new THREE.Group();
  const meshes = [];
  for (let cz = 0; cz < CZ; cz++) {
    for (let cx = 0; cx < CX; cx++) {
      const i0 = Math.round((cx / CX) * (hw - 1)), i1 = Math.round(((cx + 1) / CX) * (hw - 1));
      const j0 = Math.round((cz / CZ) * (hh - 1)), j1 = Math.round(((cz + 1) / CZ) * (hh - 1));
      const m = new THREE.Mesh(chunkGeometry(i0, i1, j0, j1, step), mat);
      m.receiveShadow = true;
      m.castShadow = false;
      m.name = `terrain_${cx}_${cz}`;
      group.add(m); meshes.push(m);
    }
  }
  // Versión simplificada que solo se dibuja en el mapa de sombras (capa propia)
  const shadowGeo = chunkGeometry(0, hw - 1, 0, hh - 1, 4, -0.8);
  const shadowMesh = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial());
  shadowMesh.castShadow = true;
  shadowMesh.receiveShadow = false;
  shadowMesh.layers.set(SHADOW_LAYER);
  group.add(shadowMesh);

  // Fondo oceánico fuera del mapa para que no se vea el vacío bajo el agua
  const floorMat = new THREE.MeshBasicMaterial({ color: 0x0d2a30 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -36;
  group.add(floor);
  return {
    group, uniforms, material: mat,
    dispose() { meshes.forEach((m) => m.geometry.dispose()); shadowGeo.dispose(); },
  };
}
