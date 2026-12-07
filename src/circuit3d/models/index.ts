import type { PartType } from '../../circuits/model';
import { breadboardModel } from './breadboard';
import { ev1Model } from './ev1';
import { genericModel } from './generic';
import { ledModel } from './led';
import { resistorModel } from './resistor';
import type { ModelBuilder } from './types';

export const MODELS: Partial<Record<PartType, ModelBuilder>> = {
  breadboard_full: breadboardModel, breadboard_half: breadboardModel, ev1: ev1Model, led: ledModel, resistor: resistorModel,
};
export const modelFor = (t: PartType): ModelBuilder => MODELS[t] ?? genericModel;
export const hasDetailedModel = (t: PartType) => !!MODELS[t];
export type { PartModel, FrameExtra } from './types';
