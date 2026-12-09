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
import { capacitorModel, funcgenModel, inductorModel, scopeModel, to220Model, transistorModel } from './analog';
import { dipModel, relayModel, seg7Model } from './ics';
import { lcdModel, ultrasonicModel } from './display';
import {
  bulbModel, dipSwitchModel, flexModel, fruitModel, fsrModel, gasModel, gearmotorModel, headerModel, irReceiverModel, keypadModel, ledStripModel, lightSensorModel,
  photodiodeModel, pirModel, psuModel, seg7x4Model, soilModel, solarModel, tiltModel, vibrationModel,
} from './parts16';
import {
  freqCounterModel, i2cAnalyzerModel, i2cExpanderModel, lcdI2cModel, logicAnalyzerModel, meterModel, motorEncoderModel, patternGenModel, portModel, spiAnalyzerModel, subcktModel,
} from './parts17';
import type { BuildCtx, ModelBuilder } from './types';

const to220 = (_p: unknown, ctx: BuildCtx) => to220Model(ctx);

export const MODELS: Partial<Record<PartType, ModelBuilder>> = {
  breadboard_full: breadboardModel, breadboard_half: breadboardModel, ev1: ev1Model, led: ledModel, resistor: resistorModel, button: buttonModel, pot: potModel, servo: servoModel,
  battery9v: battery9vModel, battery_aa: batteryAaModel, diode: diodeModel, led_rgb: ledRgbModel,
  capacitor: capacitorModel, inductor: inductorModel, npn: transistorModel, pnp: transistorModel, nmos: transistorModel, funcgen: funcgenModel, scope: scopeModel,
  gate_and: dipModel, gate_or: dipModel, gate_nand: dipModel, gate_nor: dipModel, gate_xor: dipModel, gate_not: dipModel, timer555: dipModel, opamp: dipModel, shift595: dipModel,
  seg7: seg7Model, relay: relayModel, lcd: lcdModel, ultrasonic: ultrasonicModel,
  // 1.6.0
  photodiode: photodiodeModel, light_sensor: lightSensorModel, flex: flexModel, fsr: fsrModel, pir: pirModel, soil: soilModel, tilt: tiltModel, gas: gasModel, ir_receiver: irReceiverModel,
  zener: diodeModel, dip_switch: dipSwitchModel, keypad: keypadModel, header: headerModel,
  pmos: transistorModel, darlington: to220, regulator: to220, relay_dpdt: relayModel,
  comparator: dipModel, optocoupler: dipModel, hbridge: dipModel, timer556: dipModel, schmitt: dipModel, dff: dipModel, jkff: dipModel, latch573: dipModel,
  counter393: dipModel, johnson4017: dipModel, adder283: dipModel, bcd7seg: dipModel,
  ledstrip: ledStripModel, bulb: bulbModel, vibration: vibrationModel, gearmotor: gearmotorModel, seg7x4: seg7x4Model, psu: psuModel, solar: solarModel, fruit: fruitModel,
  // 1.7.0
  i2c_expander: i2cExpanderModel, lcd_i2c: lcdI2cModel, motor_encoder: motorEncoderModel, logic_analyzer: logicAnalyzerModel, pattern_gen: patternGenModel,
  freq_counter: freqCounterModel, i2c_analyzer: i2cAnalyzerModel, spi_analyzer: spiAnalyzerModel, voltmeter: meterModel, ammeter: meterModel,
  // 1.8.0
  port: portModel, subckt: subcktModel,
};
export const modelFor = (t: PartType): ModelBuilder => MODELS[t] ?? genericModel;
export const hasDetailedModel = (t: PartType) => !!MODELS[t];
export type { PartModel, FrameExtra } from './types';
