import { beforeAll } from 'vitest';
import { initCsg } from '../../src/core/csg';

beforeAll(async () => {
  const ok = await initCsg();
  if (!ok) throw new Error('manifold-3d failed to initialise in tests');
});
