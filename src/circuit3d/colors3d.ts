/** Theme colours for the 3D circuit view. Every colour is read from the active theme (no literals). */
import { Color, MeshStandardMaterial, type Material } from 'three';
import { BAND_HEX, C, WIRE_COLORS } from '../circuits/colors';
import { currentTheme } from '../theme';

export const scene3d = () => currentTheme().scene;
export const col = (css: string) => new Color(css);
export const wireColor = (i: number) => WIRE_COLORS[i]?.hex || WIRE_COLORS[0].hex;
export { BAND_HEX, C };

/** Shared materials per colour and finish, disposed together when the scene is rebuilt. */
export class MaterialCache {
  private map = new Map<string, MeshStandardMaterial>();
  get(css: string, finish: 'matte' | 'plastic' | 'metal' = 'plastic'): MeshStandardMaterial {
    const k = `${css}|${finish}`;
    let m = this.map.get(k);
    if (!m) {
      m = new MeshStandardMaterial({
        color: col(css),
        roughness: finish === 'metal' ? 0.35 : finish === 'matte' ? 0.85 : 0.55,
        metalness: finish === 'metal' ? 0.55 : 0,
      });
      this.map.set(k, m);
    }
    return m;
  }
  /** A material that the simulation changes (LEDs): never shared. */
  own(css: string): MeshStandardMaterial { return new MeshStandardMaterial({ color: col(css), roughness: 0.3, metalness: 0 }); }
  dispose() { for (const m of this.map.values()) m.dispose(); this.map.clear(); }
  get size() { return this.map.size; }
  all(): Material[] { return [...this.map.values()]; }
}
