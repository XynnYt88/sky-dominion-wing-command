import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { terrainHeight, WATER_Y } from "./terrain";
import { vnoise } from "./noise";

export type Quality = { mobile: boolean; shadow: number; clouds: number; particles: number; pixelRatio: number; bloom: boolean };

const TERRAIN_SIZE = 6400;
const HM_RES = 256;

/** Sky, sun, ocean, island + mountain terrain and billboard clouds. */
export class Environment {
  sky: Sky;
  sun = new THREE.DirectionalLight(0xffffff, 3.2);
  hemi = new THREE.HemisphereLight(0xbfd8ff, 0x2a2622, 0.5);
  sunDir = new THREE.Vector3();
  ocean: THREE.Mesh;
  oceanMat: THREE.ShaderMaterial;
  clouds: THREE.InstancedMesh;
  cloudMat: THREE.ShaderMaterial;
  terrain: THREE.Mesh;
  fogAir = new THREE.FogExp2(0xb9c9d8, 0.00016);
  fogWater = new THREE.FogExp2(0x0b4a63, 0.011);
  underwater = false;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private envScene = new THREE.Scene();
  private envSky: Sky;
  private lastEnvElev = -99;
  private time = 0;
  elevation = 26;
  azimuth = 200;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, q: Quality) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sky = makeSky();
    this.sky.scale.setScalar(20000);
    scene.add(this.sky);
    this.envSky = makeSky();
    this.envSky.scale.setScalar(1000);
    this.envScene.add(this.envSky);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(q.shadow, q.shadow);
    const sc = this.sun.shadow.camera;
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 600;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = this.fogAir;

    const hm = buildHeightTexture();
    this.terrain = buildTerrain(q.mobile ? 200 : 280);
    scene.add(this.terrain);
    scene.add(buildRocks(q.mobile ? 70 : 160));

    this.oceanMat = oceanMaterial(hm);
    this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(TERRAIN_SIZE * 2, TERRAIN_SIZE * 2, 1, 1).rotateX(-Math.PI / 2), this.oceanMat);
    this.ocean.position.y = WATER_Y;
    this.ocean.renderOrder = 1;
    scene.add(this.ocean);

    this.cloudMat = cloudMaterial();
    this.clouds = buildClouds(this.cloudMat, q.clouds);
    scene.add(this.clouds);
    this.updateSun(true);
  }

  private updateSun(force = false) {
    const phi = THREE.MathUtils.degToRad(90 - this.elevation);
    const theta = THREE.MathUtils.degToRad(this.azimuth);
    this.sunDir.setFromSphericalCoords(1, phi, theta);
    for (const s of [this.sky, this.envSky]) (s.material as THREE.ShaderMaterial).uniforms["sunPosition"]!.value.copy(this.sunDir);
    const warm = THREE.MathUtils.smoothstep(this.elevation, 4, 30);
    this.sun.color.setRGB(1, 0.72 + 0.26 * warm, 0.5 + 0.45 * warm);
    this.sun.intensity = 1.0 + 1.8 * warm;
    this.oceanMat.uniforms["sunDir"]!.value.copy(this.sunDir);
    this.oceanMat.uniforms["sunColor"]!.value.copy(this.sun.color);
    this.cloudMat.uniforms["sunDir"]!.value.copy(this.sunDir);
    this.cloudMat.uniforms["sunColor"]!.value.copy(this.sun.color);
    this.fogAir.color.setRGB(0.55 + 0.2 * warm, 0.62 + 0.18 * warm, 0.7 + 0.15 * warm);
    if (force || Math.abs(this.elevation - this.lastEnvElev) > 3) {
      this.lastEnvElev = this.elevation;
      const rt = this.pmrem.fromScene(this.envScene as unknown as THREE.Scene, 0, 0.1, 2000);
      this.envRT?.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = 0.45;
    }
  }

  update(dt: number, focus: THREE.Vector3, camera: THREE.Camera) {
    this.time += dt;
    // Slow, visible day drift: sun sweeps between morning and afternoon heights.
    this.elevation = 24 + Math.sin(this.time * 0.02) * 12;
    this.azimuth = 200 + this.time * 0.6;
    this.updateSun();
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 300);
    this.sun.target.position.copy(focus);
    this.oceanMat.uniforms["time"]!.value = this.time;
    this.cloudMat.uniforms["time"]!.value = this.time;
    this.ocean.position.x = Math.round(camera.position.x / 50) * 50;
    this.ocean.position.z = Math.round(camera.position.z / 50) * 50;
    const under = camera.position.y < WATER_Y - 0.3;
    if (under !== this.underwater) {
      this.underwater = under;
      this.scene.fog = under ? this.fogWater : this.fogAir;
      this.sky.visible = !under;
      this.clouds.visible = !under;
      this.scene.background = under ? new THREE.Color(0x06303f) : null;
    }
  }
}

function makeSky() {
  const sky = new Sky();
  const u = (sky.material as THREE.ShaderMaterial).uniforms;
  u["turbidity"]!.value = 5.5;
  u["rayleigh"]!.value = 1.5;
  u["mieCoefficient"]!.value = 0.004;
  u["mieDirectionalG"]!.value = 0.82;
  return sky;
}

function buildHeightTexture() {
  const data = new Uint8Array(HM_RES * HM_RES * 4);
  for (let j = 0; j < HM_RES; j++) for (let i = 0; i < HM_RES; i++) {
    const x = (i / (HM_RES - 1) - 0.5) * TERRAIN_SIZE, z = (j / (HM_RES - 1) - 0.5) * TERRAIN_SIZE;
    const h = terrainHeight(x, z);
    const v = Math.max(0, Math.min(255, Math.round((h + 64) * 2)));
    const k = (j * HM_RES + i) * 4;
    data[k] = v; data[k + 1] = v; data[k + 2] = v; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, HM_RES, HM_RES);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function buildTerrain(seg: number) {
  const g = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, seg, seg).rotateX(-Math.PI / 2);
  const p = g.attributes["position"] as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const sand = new THREE.Color(0x9c8a6a), grass = new THREE.Color(0x3d4a2c), rock = new THREE.Color(0x4a4440), dark = new THREE.Color(0x2a2726), snow = new THREE.Color(0xeef2f6), seabed = new THREE.Color(0x4f5b52);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const h = terrainHeight(x, z);
    p.setY(i, h);
    const n = vnoise(x * 0.02, z * 0.02) * 0.5 + 0.5;
    if (h < -2) c.copy(seabed).lerp(sand, THREE.MathUtils.smoothstep(h, -30, -2));
    else if (h < 3.5) c.copy(sand);
    else if (h < 40) c.copy(grass).lerp(rock, n * 0.6 + THREE.MathUtils.smoothstep(h, 12, 40) * 0.5);
    else if (h < 260) c.copy(rock).lerp(dark, n);
    else c.copy(dark).lerp(snow, THREE.MathUtils.smoothstep(h, 260, 360));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.02 }));
  m.receiveShadow = true;
  return m;
}

function buildRocks(n: number) {
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x3b3735, roughness: 0.9, flatShading: true }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let k = 0;
  for (let i = 0; i < n * 4 && k < n; i++) {
    const a = i * 2.39996, r = 90 + ((i * 97) % 280);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = terrainHeight(x, z);
    if (h < 2) continue;
    const sz = 1.5 + ((i * 31) % 10) * 0.6;
    p.set(x, h + sz * 0.3, z);
    q.setFromEuler(new THREE.Euler(i, i * 0.7, i * 1.3));
    s.set(sz, sz * 0.7, sz * 1.2);
    mesh.setMatrixAt(k++, m.compose(p, q, s));
  }
  mesh.count = k;
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

function oceanMaterial(hm: THREE.Texture) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color(1, 1, 1) },
      hm: { value: null }, size: { value: TERRAIN_SIZE },
    }]),
    vertexShader: /* glsl */ `
      varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){
        vec4 w = modelMatrix * vec4(position,1.0);
        vW = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform vec3 sunDir; uniform vec3 sunColor; uniform sampler2D hm; uniform float size;
      varying vec3 vW;
      #include <fog_pars_fragment>
      vec2 wave(vec2 p, vec2 d, float f, float a, float s){ float ph = dot(p,d)*f + time*s; return d * cos(ph) * a * f; }
      void main(){
        vec2 p = vW.xz; vec2 g = vec2(0.0);
        g += wave(p, normalize(vec2(1.0,0.3)), 0.045, 0.9, 1.1);
        g += wave(p, normalize(vec2(-0.4,1.0)), 0.08, 0.45, 1.6);
        g += wave(p, normalize(vec2(0.7,-0.7)), 0.19, 0.18, 2.4);
        g += wave(p, normalize(vec2(-0.9,-0.2)), 0.41, 0.07, 3.3);
        g += wave(p, normalize(vec2(0.2,0.95)), 0.9, 0.03, 4.7);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(cameraPosition - vW);
        float h = texture2D(hm, p/size + 0.5).r * 127.5 - 64.0;
        float depth = clamp(-h, 0.0, 60.0);
        if (!gl_FrontFacing) {
          n = -n;
          float tir = pow(1.0 - abs(dot(v, n)), 3.0);
          vec3 col = mix(vec3(0.05,0.32,0.4), vec3(0.6,0.85,0.9), 0.35 + 0.65*(1.0-tir));
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          return;
        }
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n);
        vec3 skyc = mix(vec3(0.62,0.72,0.82), vec3(0.18,0.38,0.66), clamp(r.y*1.6,0.0,1.0));
        vec3 deep = mix(vec3(0.03,0.13,0.2), vec3(0.06,0.42,0.44), exp(-depth*0.09));
        vec3 col = mix(deep, skyc, fres);
        float spec = pow(max(dot(r, sunDir), 0.0), 380.0) * 6.0 + pow(max(dot(r, sunDir), 0.0), 40.0)*0.25;
        col += sunColor * spec;
        float foam = smoothstep(2.5, 0.0, depth) * (0.55 + 0.45*sin(time*1.7 + p.x*0.12 + p.y*0.09));
        col = mix(col, vec3(0.92,0.95,0.97), foam*0.8);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.uniforms["hm"]!.value = hm;
  return mat;
}

function cloudTexture() {
  const s = 128, c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const img = g.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = x / s - 0.5, dy = y / s - 0.5;
    const r = Math.sqrt(dx * dx + dy * dy) * 2;
    const n = vnoise(x * 0.09, y * 0.09) * 0.5 + vnoise(x * 0.21, y * 0.21) * 0.25;
    const a = Math.max(0, 1 - r) ** 1.6 * (0.75 + n * 0.5);
    const k = (y * s + x) * 4;
    img.data[k] = 255; img.data[k + 1] = 255; img.data[k + 2] = 255; img.data[k + 3] = Math.max(0, Math.min(255, a * 255));
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  return t;
}

function cloudMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, time: { value: 0 }, sunDir: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() } }]),
    vertexShader: /* glsl */ `
      attribute vec4 puff; // xyz offset of puff center, w = shade (0 bottom..1 top)
      varying vec2 vUv; varying float vShade; varying vec3 vC;
      uniform float time;
      #include <fog_pars_vertex>
      void main(){
        vUv = uv; vShade = puff.w;
        vec4 c = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
        c.x += time * 3.0;
        c.x = mod(c.x + 3200.0, 6400.0) - 3200.0;
        float sc = length(instanceMatrix[0].xyz);
        vC = c.xyz;
        vec4 mvPosition = viewMatrix * vec4(c.xyz, 1.0);
        mvPosition.xy += position.xy * sc;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform vec3 sunDir; uniform vec3 sunColor;
      varying vec2 vUv; varying float vShade; varying vec3 vC;
      #include <fog_pars_fragment>
      void main(){
        vec4 t = texture2D(map, vUv);
        float lit = clamp(vShade*0.8 + (vUv.y-0.5)*0.6*sunDir.y + 0.25, 0.0, 1.0);
        vec3 col = mix(vec3(0.5,0.55,0.64), vec3(1.0), lit) * mix(vec3(1.0), sunColor, 0.35);
        gl_FragColor = vec4(col, t.a * 0.82);
        #include <fog_fragment>
      }`,
  });
}

function buildClouds(mat: THREE.ShaderMaterial, clusters: number) {
  mat.uniforms["map"]!.value = cloudTexture();
  const per = 9;
  const count = clusters * per;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, count);
  const puff = new Float32Array(count * 4);
  const m = new THREE.Matrix4();
  let k = 0;
  for (let c = 0; c < clusters; c++) {
    const a = c * 2.39996 + 0.4, r = 250 + ((c * 733) % 2600);
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, cy = 190 + ((c * 151) % 260);
    const w = 70 + ((c * 37) % 90);
    for (let i = 0; i < per; i++) {
      const ox = (vnoise(c, i * 1.7) ) * w * 1.3, oz = vnoise(i * 2.3, c) * w * 0.7, oy = Math.abs(vnoise(c * 0.7, i)) * w * 0.35;
      const s = w * (0.75 + Math.abs(vnoise(i, c * 1.3)) * 0.9);
      m.makeScale(s, s, s).setPosition(cx + ox, cy + oy, cz + oz);
      mesh.setMatrixAt(k, m);
      puff[k * 4 + 3] = Math.min(1, oy / (w * 0.35));
      k++;
    }
  }
  mesh.geometry.setAttribute("puff", new THREE.InstancedBufferAttribute(puff, 4));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
