/** Strings for the 1.11.0 physics lab (Spanish by default, English complete). All original. */
import { getLang } from '../core/lang';

const es = {
  physics: 'Física', physSelection: 'Selección', physTitle: 'Laboratorio de física', physClose: 'Cerrar',
  physGravity: 'Gravedad (m/s²)', physDuration: 'Duración (s)', physGround: 'Suelo en Z = 0', physGroundMat: 'Material del suelo',
  physSelectHint: 'Selecciona una forma para darle física (por defecto se mueve y es de plástico).',
  physRole: 'Papel', roleDynamic: 'Se mueve', roleStatic: 'Fija', roleOff: 'Sin física',
  physMaterial: 'Material', matWood: 'Madera', matPlastic: 'Plástico', matMetal: 'Metal', matRubber: 'Caucho', matIce: 'Hielo',
  physV0: 'Velocidad inicial (mm/s)', physTrace: 'Dibujar su trayectoria', physMass: 'Masa aproximada', physHoleOff: 'Los huecos y las formas ocultas no tienen física.',
  physJoints: 'Uniones', jointHinge: 'Bisagra', jointFixed: 'Unión fija', jointSpring: 'Muelle', jointWorld: 'el mundo',
  jointNeedSel: 'Selecciona una forma (unión con el mundo) o dos formas (unión entre ellas)',
  jointAxis: 'Eje', jointAnchor: 'Punto (mm)', jointAnchor2: 'Otro extremo (mm)', jointMotor: 'Motor', jointRpm: 'rpm', jointTorque: 'Par máx. (N·m)',
  jointStiffness: 'Rigidez (N/m)', jointDamping: 'Amortiguación (N·s/m)', jointRest: 'Longitud en reposo (mm)', jointDelete: 'Quitar unión', jointNone: 'Sin uniones.',
  jointAdded: 'Unión añadida', physJoint: 'Unión',
  physRun: 'Simular', physRunning: 'Simulando…', physLoading: 'Cargando el motor de física…', physLoadFailed: 'No se pudo cargar el motor de física',
  physDone: '{0} · {1} s simulados en {2} ms', physBodyOne: '1 cuerpo', physBodyMany: '{0} cuerpos', physNothing: 'No hay formas que se muevan: marca alguna como «Se mueve»',
  physPlay: 'Reproducir', physPause: 'Pausa', physTime: 'Tiempo', physTraces: 'Trayectorias',
  physApply: 'Aplicar este instante', physApplied: 'Posiciones aplicadas (Ctrl+Z para deshacer)', physBack: 'Volver al diseño', physCsv: 'Datos (.csv)',
  physStale: 'El diseño cambió: vuelve a simular', physExample: 'Cargar ejemplo', physExampleName: 'Laboratorio de física',
  physTooMany: 'Solo se simulan {0} cuerpos', physJointSkipped: 'Se omitió una unión cuyas formas ya no tienen física ({0})', physCut: 'La simulación tardó demasiado y se cortó a los {0} s',
  physFell: '«{0}» cayó fuera de la escena',
  physNote: 'Motor Rapier (Apache-2.0). Los cuerpos que se mueven chocan como su envolvente convexa; las fijas, con su forma exacta. Valores de material genéricos.',
  csvT: 't (s)', csvBody: 'cuerpo', csvX: 'x (mm)', csvY: 'y (mm)', csvZ: 'z (mm)', csvVx: 'vx (mm/s)', csvVy: 'vy (mm/s)', csvVz: 'vz (mm/s)', csvSpeed: 'rapidez (mm/s)',
  exRamp: 'Rampa', exSupport: 'Soporte', exStop: 'Tope', exBallRubber: 'Bola de caucho', exBallMetal: 'Bola de metal', exBallWood: 'Bola de madera', exBob: 'Péndulo', exPost: 'Poste',
  exTable: 'Plato giratorio', exBlock: 'Bloque', exWeight: 'Pesa del muelle',
};
type Dict = typeof es;
const en: Dict = {
  physics: 'Physics', physSelection: 'Selection', physTitle: 'Physics lab', physClose: 'Close',
  physGravity: 'Gravity (m/s²)', physDuration: 'Duration (s)', physGround: 'Floor at Z = 0', physGroundMat: 'Floor material',
  physSelectHint: 'Select a shape to give it physics (by default it moves and is plastic).',
  physRole: 'Role', roleDynamic: 'Moves', roleStatic: 'Fixed', roleOff: 'No physics',
  physMaterial: 'Material', matWood: 'Wood', matPlastic: 'Plastic', matMetal: 'Metal', matRubber: 'Rubber', matIce: 'Ice',
  physV0: 'Initial velocity (mm/s)', physTrace: 'Draw its path', physMass: 'Approximate mass', physHoleOff: 'Holes and hidden shapes have no physics.',
  physJoints: 'Joints', jointHinge: 'Hinge', jointFixed: 'Fixed joint', jointSpring: 'Spring', jointWorld: 'the world',
  jointNeedSel: 'Select one shape (joint to the world) or two shapes (joint between them)',
  jointAxis: 'Axis', jointAnchor: 'Point (mm)', jointAnchor2: 'Other end (mm)', jointMotor: 'Motor', jointRpm: 'rpm', jointTorque: 'Max torque (N·m)',
  jointStiffness: 'Stiffness (N/m)', jointDamping: 'Damping (N·s/m)', jointRest: 'Rest length (mm)', jointDelete: 'Remove joint', jointNone: 'No joints.',
  jointAdded: 'Joint added', physJoint: 'Joint',
  physRun: 'Simulate', physRunning: 'Simulating…', physLoading: 'Loading the physics engine…', physLoadFailed: 'The physics engine could not be loaded',
  physDone: '{0} · {1} s simulated in {2} ms', physBodyOne: '1 body', physBodyMany: '{0} bodies', physNothing: 'Nothing moves: mark a shape as “Moves”',
  physPlay: 'Play', physPause: 'Pause', physTime: 'Time', physTraces: 'Paths',
  physApply: 'Apply this moment', physApplied: 'Positions applied (Ctrl+Z to undo)', physBack: 'Back to the design', physCsv: 'Data (.csv)',
  physStale: 'The design changed: simulate again', physExample: 'Load example', physExampleName: 'Physics lab',
  physTooMany: 'Only {0} bodies are simulated', physJointSkipped: 'A joint whose shapes no longer have physics was skipped ({0})', physCut: 'The simulation took too long and stopped at {0} s',
  physFell: '“{0}” fell out of the scene',
  physNote: 'Rapier engine (Apache-2.0). Moving bodies collide as their convex hull; fixed ones with their exact shape. Generic material values.',
  csvT: 't (s)', csvBody: 'body', csvX: 'x (mm)', csvY: 'y (mm)', csvZ: 'z (mm)', csvVx: 'vx (mm/s)', csvVy: 'vy (mm/s)', csvVz: 'vz (mm/s)', csvSpeed: 'speed (mm/s)',
  exRamp: 'Ramp', exSupport: 'Support', exStop: 'Stop', exBallRubber: 'Rubber ball', exBallMetal: 'Metal ball', exBallWood: 'Wooden ball', exBob: 'Pendulum', exPost: 'Post',
  exTable: 'Turntable', exBlock: 'Block', exWeight: 'Spring weight',
};

export const I18N111 = { es, en };
export type Key111 = keyof Dict;
export function t111(key: Key111, ...args: (string | number)[]): string {
  return (getLang() === 'en' ? en : es)[key].replace(/\{(\d)\}/g, (_, i) => String(args[+i] ?? ''));
}
