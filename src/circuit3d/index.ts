/** Lazy entry point of the 3D circuit view (loaded with import() the first time the user picks 3D). */
import { Circuit3DView } from './view';
export { Circuit3DView };
export type { CameraPreset, View3DStats } from './view';

export function createCircuit3DView(host: HTMLElement): Circuit3DView {
  return new Circuit3DView(host);
}
