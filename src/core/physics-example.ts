/**
 * The physics lab example (1.11.0): three balls of different materials roll down a fixed ramp against a stop, a pendulum swings
 * from a hinge, a turntable driven by a motor flings a block, and a weight bounces on a spring. Built with the
 * ordinary document operations, so the shapes stay editable; the physics settings come with it.
 */
import { addPrimitive, setTransform } from './ops';
import { emptyPhysics, type PhysicsDoc } from './physics';
import type { DocumentState, PrimitiveType, Vec3 } from './types';

export type PhysExampleNames = Record<'ramp' | 'support' | 'stop' | 'rubber' | 'metal' | 'wood' | 'bob' | 'post' | 'table' | 'block' | 'weight', string>;

export function buildPhysicsExample(doc: DocumentState, names: PhysExampleNames): { doc: DocumentState; ids: string[]; physics: PhysicsDoc } {
  const ids: Record<string, string> = {};
  const add = (key: keyof PhysExampleNames, type: PrimitiveType, at: Vec3, size: Vec3, rot: Vec3 = [0, 0, 0], color?: string) => {
    const r = addPrimitive(doc, type, { position: at, name: names[key], ...(color ? { color } : {}) });
    doc = setTransform(r.doc, r.id, { scale: size, rotation: rot });
    ids[key] = r.id;
  };
  // Ramp tilted 15° (its high end on the support), three balls at the top.
  add('ramp', 'box', [0, 0, 20], [140, 40, 4], [0, 15, 0]);
  add('support', 'box', [-60, 0, 0], [12, 40, 35]);
  add('rubber', 'sphere', [-50, -12, 37.5], [12, 12, 12]);
  add('metal', 'sphere', [-50, 0, 37.5], [12, 12, 12]);
  add('wood', 'sphere', [-50, 12, 37.5], [12, 12, 12]);
  // A stop where the balls leave the ramp: the rubber one bounces back the most.
  add('stop', 'box', [112, 0, 0], [6, 60, 20]);
  // Pendulum: a bob hinged to the world 50 mm away, released level with the hinge; a post beside it.
  add('bob', 'sphere', [30, 70, 93], [14, 14, 14]);
  add('post', 'cylinder', [-20, 84, 0], [6, 6, 104]);
  // Turntable on a motor (30 rpm) with a block resting near its rim.
  add('table', 'cylinder', [80, 70, 1], [50, 50, 4]);
  add('block', 'box', [96, 70, 5], [10, 10, 10]);
  // A weight hanging from a spring fixed in the world.
  add('weight', 'box', [0, -80, 60], [15, 15, 15]);
  const p = emptyPhysics();
  p.bodies[ids.ramp] = { role: 'static', material: 'wood' };
  p.bodies[ids.support] = { role: 'static', material: 'wood' };
  p.bodies[ids.post] = { role: 'static', material: 'metal' };
  p.bodies[ids.stop] = { role: 'static', material: 'wood' };
  p.bodies[ids.rubber] = { role: 'dynamic', material: 'rubber', trace: true };
  p.bodies[ids.metal] = { role: 'dynamic', material: 'metal', trace: true };
  p.bodies[ids.wood] = { role: 'dynamic', material: 'wood', trace: true };
  p.bodies[ids.bob] = { role: 'dynamic', material: 'metal', trace: true };
  p.bodies[ids.table] = { role: 'dynamic', material: 'rubber' };
  p.bodies[ids.block] = { role: 'dynamic', material: 'wood', trace: true };
  p.bodies[ids.weight] = { role: 'dynamic', material: 'metal', trace: true };
  p.joints = [
    { id: 'j-pendulum', kind: 'hinge', a: ids.bob, b: null, anchor: [-20, 70, 100], axis: 'y' },
    { id: 'j-turntable', kind: 'hinge', a: ids.table, b: null, anchor: [80, 70, 3], axis: 'z', motor: { rpm: 30, torque: 0.5 } },
    { id: 'j-spring', kind: 'spring', a: ids.weight, b: null, anchor: [0, -80, 75], anchor2: [0, -80, 120], axis: 'z', spring: { stiffness: 20, damping: 0.02, rest: 40 } },
  ];
  return { doc, ids: Object.values(ids), physics: p };
}
