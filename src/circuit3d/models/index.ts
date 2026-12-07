import type { PartType } from '../../circuits/model';
import { breadboardModel } from './breadboard';
import { ev1Model } from './ev1';
import { genericModel } from './generic';
import { ledModel } from './led';
import { resistorModel } from './resistor';
import { buttonModel } from './button';
import { potModel } from './pot';
import { servoModel } from './servo';
import { battery9vModel, batteryAaModel } from './battery';
import { diodeModel, ledRgbModel } from './diode';
import { capacitorModel, funcgenModel, inductorModel, scopeModel, transistorModel } from './analog';
import type { ModelBuilder } from './types';

export const MODELS: Partial<Record<PartType, ModelBuilder>> = {
  breadboard_full: breadboardModel, breadboard_half: breadboardModel, ev1: ev1Model, led: ledModel, resistor: resistorModel, button: buttonModel, pot: potModel, servo: servoModel,
  battery9v: battery9vModel, battery_aa: batteryAaModel, diode: diodeModel, led_rgb: ledRgbModel,
  capacitor: capacitorModel, inductor: inductorModel, npn: transistorModel, pnp: transistorModel, nmos: transistorModel, funcgen: funcgenModel, scope: scopeModel,
};
export const modelFor = (t: PartType): ModelBuilder => MODELS[t] ?? genericModel;
export const hasDetailedModel = (t: PartType) => !!MODELS[t];
export type { PartModel, FrameExtra } from './types';
