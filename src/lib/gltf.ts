import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/**
 * GLTFLoader with the meshopt decoder attached. The decoder ships inside the JS bundle (no CDN), so
 * meshopt-compressed models load in the offline Android build as well as on the web.
 */
export function makeGltfLoader(): GLTFLoader {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
}
