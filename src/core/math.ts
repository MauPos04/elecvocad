import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import type { Transform, Vec3 } from './types';

export function identityTransform(): Transform {
  return { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
}

export function transformToMatrix(t: Transform, target = new Matrix4()): Matrix4 {
  const q = new Quaternion().setFromEuler(
    new Euler(
      MathUtils.degToRad(t.rotation[0]),
      MathUtils.degToRad(t.rotation[1]),
      MathUtils.degToRad(t.rotation[2]),
      'XYZ',
    ),
  );
  return target.compose(new Vector3(...t.position), q, new Vector3(...t.scale));
}

/** Round to avoid float noise (1e-6 mm precision). */
export function clean(n: number): number {
  const r = Math.round(n * 1e6) / 1e6;
  return Object.is(r, -0) ? 0 : r;
}

export function cleanVec(v: Vec3): Vec3 {
  return [clean(v[0]), clean(v[1]), clean(v[2])];
}

export function matrixToTransform(m: Matrix4): Transform {
  const p = new Vector3();
  const q = new Quaternion();
  const s = new Vector3();
  m.decompose(p, q, s);
  const e = new Euler().setFromQuaternion(q, 'XYZ');
  return {
    position: cleanVec([p.x, p.y, p.z]),
    rotation: cleanVec([
      MathUtils.radToDeg(e.x),
      MathUtils.radToDeg(e.y),
      MathUtils.radToDeg(e.z),
    ]),
    scale: cleanVec([s.x, s.y, s.z]),
  };
}

export function snapValue(v: number, step: number): number {
  if (!step || step <= 0) return v;
  return clean(Math.round(v / step) * step);
}
