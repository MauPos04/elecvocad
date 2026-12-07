import type { Group } from 'three';
import type { CPart } from '../../circuits/model';
import type { PartState } from '../../circuits/sim/circuit';
import type { MaterialCache } from '../colors3d';
import type { MountMap } from '../layout';

/** Extra per-frame inputs that are not in PartState (mirrors the 2D paintSim). */
export interface FrameExtra { boardD13?: number; boardTx?: boolean; boardOver?: boolean; live?: ReadonlyMap<string, Record<string, number | string>> }
export interface PartModel {
  group: Group;
  /** Apply simulation state; `st` undefined + running false = stopped. */
  update?(st: PartState | undefined, running: boolean, extra?: FrameExtra): void;
  dispose?(): void;
}
export interface BuildCtx { mats: MaterialCache; map: MountMap }
export type ModelBuilder = (part: CPart, ctx: BuildCtx) => PartModel;
