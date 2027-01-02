/** Loads a project GLB in tests (node/jsdom): textures are stripped so the loader never waits on image decoding. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type * as THREE from "three";

export function loadTestGlb(
  publicPath: string,
): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  const buf = readFileSync(
    path.resolve(__dirname, "../../../public", publicPath.replace(/^\//, "")),
  );
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  delete json.textures;
  delete json.images;
  delete json.samplers;
  for (const m of json.materials ?? []) {
    delete m.normalTexture;
    delete m.occlusionTexture;
    delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) {
      delete m.pbrMetallicRoughness.baseColorTexture;
      delete m.pbrMetallicRoughness.metallicRoughnessTexture;
    }
    if (m.extensions) delete m.extensions;
  }
  json.extensionsUsed = (json.extensionsUsed ?? []).filter((e: string) => e !== "EXT_texture_webp");
  json.extensionsRequired = (json.extensionsRequired ?? []).filter(
    (e: string) => e !== "EXT_texture_webp",
  );
  let jsonStr = JSON.stringify(json);
  while (jsonStr.length % 4) jsonStr += " ";
  const jsonBuf = Buffer.from(jsonStr, "utf8");
  const rest = buf.subarray(20 + jsonLen);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + jsonBuf.length + rest.length, 8);
  head.writeUInt32LE(jsonBuf.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const out = Buffer.concat([head, jsonBuf, rest]);
  const ab = new ArrayBuffer(out.length);
  new Uint8Array(ab).set(out);
  return new Promise((res, rej) => new GLTFLoader().parse(ab, "", (g) => res(g), rej));
}
