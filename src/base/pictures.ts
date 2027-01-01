// Loads the pictures in src/assets. Their names carry a fingerprint after the build, so a saved copy is always right.
import * as THREE from 'three';
import light from '../assets/light.webp';
import lightSlides from '../assets/light-slides.webp';
import teak from '../assets/teak.webp';
import beech from '../assets/beech.webp';
import walnut from '../assets/walnut.webp';
import benchtop from '../assets/benchtop.webp';
import stone from '../assets/stone.webp';
import plaster from '../assets/plaster.webp';
import sandpaper from '../assets/sandpaper.webp';
import garden from '../assets/garden.webp';

export const PICTURES = { light, lightSlides, teak, beech, walnut, benchtop, stone, plaster, sandpaper, garden };
export type Pictures = Record<keyof typeof PICTURES, THREE.Texture>;

export async function loadPictures(): Promise<Pictures> {
  const loader = new THREE.TextureLoader();
  const all = await Promise.all(
    Object.entries(PICTURES).map(async ([name, url]) => {
      const t = await loader.loadAsync(url);
      t.colorSpace = THREE.SRGBColorSpace;
      if (name.startsWith('light')) {
        t.generateMipmaps = false;
        t.minFilter = THREE.LinearFilter;
        t.channel = 1;
      } else {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
      }
      return [name, t] as const;
    }),
  );
  return Object.fromEntries(all) as Pictures;
}
