/** Scene data model. Units: millimetres. Z axis points up; the workplane is the XY plane. */
export type Vec3 = [number, number, number];

export interface Transform {
  position: Vec3;
  /** Euler angles in degrees, XYZ order. */
  rotation: Vec3;
  scale: Vec3;
}

export type PrimitiveType =
  | 'box'
  | 'cylinder'
  | 'sphere'
  | 'cone'
  | 'torus'
  | 'wedge'
  | 'pyramid'
  | 'tube'
  | 'roof'
  | 'halfsphere'
  | 'paraboloid'
  | 'polygon'
  | 'star'
  | 'heart'
  | 'gear'
  | 'text'
  | 'capsule'
  | 'nut'
  | 'arrow'
  | 'cross'
  | 'sketch';

export interface PrimitiveParams {
  /** Radial segments for round shapes. */
  segments?: number;
  /** Text content for the text shape. */
  text?: string;
  /** Inner/outer ratio for torus (tube thickness) and tube (hole size). */
  ratio?: number;
  /** Edge bevel radius in mm (box only). */
  radius?: number;
  /** Number of sides for polygon / cylinder-like prisms (3-64) or star points (3-32) or gear teeth (6-60). */
  sides?: number;
  /** Sketch (1.9.0): outline points as a flat [x0, y0, x1, y1, …] list in the drawing's own millimetres. */
  points?: number[];
  /** Sketch: the outline is a closed area (true) or an open line given a width (false). */
  closed?: boolean;
  /** Sketch: draw a smooth curve through the points instead of straight segments. */
  smooth?: boolean;
  /** Sketch: line width in the drawing's millimetres for open lines. */
  width?: number;
  /** Sketch: extrude the outline straight up, or revolve it around its left edge. */
  op?: 'extrude' | 'revolve';
  /** Sketch revolve: sweep angle in degrees (10–360). */
  angle?: number;
}

interface BaseObject {
  id: string;
  name: string;
  color: string;
  hole: boolean;
  transform: Transform;
  /** Rendered see-through; does not change exported geometry. */
  transparent?: boolean;
  /** Locked objects cannot be moved, scaled, rotated or deleted. */
  locked?: boolean;
  /** Hidden objects are not rendered, picked or exported. */
  hidden?: boolean;
}

export interface PrimitiveObject extends BaseObject {
  kind: 'primitive';
  primitive: PrimitiveType;
  params: PrimitiveParams;
}

export type GroupMode = 'union' | 'bundle' | 'intersect';

export interface GroupObject extends BaseObject {
  kind: 'group';
  /** union: solids add, holes cut. bundle: kept together, not fused. intersect: only the overlap of solids. */
  mode?: GroupMode;
  /** Children transforms are relative to the group. */
  children: SceneObject[];
}

export interface MeshObject extends BaseObject {
  kind: 'mesh';
  /** Non-indexed triangle positions (Float32Array) encoded as base64. */
  positions: string;
}

export type SceneObject = PrimitiveObject | GroupObject | MeshObject;

export type Units = 'mm' | 'in';

export interface DocSettings {
  /** Grid snap step in mm; 0 disables snapping. */
  snap: number;
  /** Rotation snap in degrees; 0 disables snapping. */
  rotationSnap: number;
  /** Display units (internal values are always mm). */
  units: Units;
  /** Workplane side length in mm (10-1000). */
  planeSize: number;
}

/** A text note pinned to a point in space (not exported, does not follow shapes). */
export interface Note {
  id: string;
  position: Vec3;
  text: string;
}

export const NOTE_MAX_CHARS = 140;
export const NOTE_MAX_LINES = 5;

export interface DocumentState {
  objects: SceneObject[];
  settings: DocSettings;
  notes?: Note[];
}

export const DEFAULT_SETTINGS: DocSettings = { snap: 1, rotationSnap: 15, units: 'mm', planeSize: 200 };

export function emptyDocument(): DocumentState {
  return { objects: [], settings: { ...DEFAULT_SETTINGS } };
}
