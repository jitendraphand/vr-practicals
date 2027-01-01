// The student's own hands and controllers in the headset, as real models. Loaded only when VR starts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import handLeft from '../assets/models/hand-left.glb?url';
import handRight from '../assets/models/hand-right.glb?url';
import controllerLeft from '../assets/models/controller-left.glb?url';
import controllerRight from '../assets/models/controller-right.glb?url';

export const MODELS = { 'hand-left': handLeft, 'hand-right': handRight, 'controller-left': controllerLeft, 'controller-right': controllerRight };
const ready = new Map<string, Promise<THREE.Group>>();
const load = (name: keyof typeof MODELS) =>
  ready.get(name) ?? ready.set(name, new GLTFLoader().loadAsync(MODELS[name]).then((g) => g.scene)).get(name)!;

export async function controllerModel(side: 'left' | 'right') {
  const m = await load(`controller-${side}`);
  m.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    Object.assign(mesh.material as THREE.MeshStandardMaterial, { roughness: 0.45, metalness: 0 });
  });
  return m;
}

/** A skinned hand that follows the 25 tracked joints. */
export class HandSkin {
  model: THREE.Group;
  private bones: [string, THREE.Object3D][] = [];
  private constructor(model: THREE.Group) {
    this.model = model;
    const skin = new THREE.MeshStandardMaterial({ color: '#a36f4d', roughness: 0.62, metalness: 0, envMapIntensity: 0.9 });
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) {
        m.material = skin;
        m.frustumCulled = false;
        m.castShadow = true;
        this.bones = m.skeleton.bones.map((b) => [b.name, b] as [string, THREE.Object3D]);
      }
    });
  }
  static async load(side: 'left' | 'right') {
    return new HandSkin(await load(`hand-${side}`));
  }
  follow(joints: Record<string, THREE.Object3D>) {
    for (const [name, bone] of this.bones) {
      const j = joints[name];
      if (!j) continue;
      bone.position.copy(j.position);
      bone.quaternion.copy(j.quaternion);
    }
  }
}
