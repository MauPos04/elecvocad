/** Circuits workspace strings (Spanish default, English). All texts are original. */
import { getLang } from '../ui/i18n';

const es = {
  mode3d: 'Diseño 3D', modeCircuit: 'Circuito', modeSwitch: 'Tipo de editor', schemeLabel: 'Apariencia', schemeLight: 'Claro', schemeNight: 'Noche', schemeSystem: 'Sistema',
  caseIntro: 'Caja imprimible para la placa EV-1: base con postes para tornillos M3, recortes para USB-C y alimentación, y tapa opcional.', caseWall: 'Pared (mm)', caseClearance: 'Holgura (mm)', caseLid: 'Incluir tapa', casePrint: 'Se imprime sin soportes: la base apoya en la cama con la abertura hacia arriba y la tapa, plana. Para cerrar, voltea la tapa por su lado largo.', caseExport: 'Exportar STL', caseClose: 'Cerrar', caseInfo: 'Exterior {0} × {1} × {2} mm · generada en {3} ms',
  view2dHint: 'Vista 2D: editar el circuito (V)', view3dHint: 'Vista 3D del circuito (V)', viewSwitch: 'Vista del circuito', view3dLabel: 'Vista 3D del circuito', camera: 'Cámara', camTop: 'Planta', camIso: 'Isométrica', camFront: 'Alzado', view3dNote: 'Vista 3D: arrastra para orbitar, clic derecho para desplazar, rueda para zoom. Se edita en 2D.', no3d: 'Este navegador no puede mostrar la vista 3D (WebGL no disponible).',
  parts: 'Piezas', searchParts: 'Buscar pieza…', noResults: 'Sin resultados', examples: 'Ejemplos',
  grp_boards: 'Placas', grp_basic: 'Básicos', grp_actuators: 'Actuadores', grp_power: 'Alimentación', grp_instruments: 'Instrumentos', grp_cases: 'Cajas / accesorios', genCase: 'Generar caja', genCaseSoon: 'próximamente',
  cat_breadboard: 'Protoboards', cat_basic: 'Básicos', cat_power: 'Alimentación', cat_input: 'Entrada', cat_output: 'Salida', cat_board: 'Microcontrolador', cat_instrument: 'Instrumentos',
  undo: 'Deshacer', redo: 'Rehacer', rotate: 'Rotar (R)', duplicate: 'Duplicar (Ctrl+D)', delete: 'Borrar (Supr)', newCircuit: 'Circuito nuevo', confirmNew: '¿Vaciar el circuito? Puedes deshacerlo con Ctrl+Z.',
  start: 'Iniciar', stop: 'Detener', startHint: 'Iniciar/detener la simulación (Ctrl+Enter)', code: 'Código', codeHint: 'Panel de código (Ctrl+Shift+K)', fit: 'Encuadrar (F)', zoomIn: 'Acercar', zoomOut: 'Alejar',
  export: 'Exportar', exportIno: 'Código .ino', exportCsv: 'Lista de componentes (CSV)', bom: 'Lista de componentes', bomEmpty: 'No hay componentes',
  blocksHeader: 'Generado desde bloques (solo lectura en modo Bloques)', modeBlocks: 'Bloques', modeBlocksText: 'Bloques + Texto', modeText: 'Texto', editMode: 'Modo de edición', blocksLoading: 'Cargando bloques…', confirmToText: 'Pasar a Texto es de una vía: el código quedará como texto editable y los cambios no volverán a los bloques. ¿Continuar?', confirmToBlocks: 'Volver a Bloques descarta el texto actual y regenera el código desde los bloques. ¿Continuar?', blocksArea: 'Editor de bloques',
  inspector: 'Inspector', check: 'Comprobación', checkOk: 'Sin problemas detectados antes de simular.', emptySel: 'Selecciona una pieza o un cable para ver sus propiedades.', multiSel: 'elementos seleccionados',
  emptyCanvas: 'Arrastra una protoboard y piezas desde el panel, o empieza con un ejemplo', placing: 'Haz clic en el lienzo para colocar la pieza (Esc cancela)',
  wiring: 'Haz clic en otro terminal para terminar el cable; clic en vacío añade un codo; Esc cancela',
  lockedSim: 'Detén la simulación para editar', simulating: 'Simulando', stopped: 'Detenida', alertsN: 'avisos', alert1: 'aviso', partsN: 'piezas', wiresN: 'cables', zoom: 'Zoom',
  value: 'Valor', unit: 'Unidad', color: 'Color', wireColor: 'Color del cable', ledColor: 'Color del LED', cells: 'Pilas AA', position: 'Posición del cursor', light: 'Luz', temperature: 'Temperatura',
  mode: 'Modo', volts: 'Voltios (V)', amps: 'Amperios (A)', ohms: 'Ohmios (Ω)', pressHint: 'Mantén pulsado el botón con el ratón durante la simulación', toggle: 'Cambiar posición', slideLeft: 'Contacto 1', slideRight: 'Contacto 2',
  invalidOhms: 'Valor fuera de rango (1 Ω – 10 MΩ)', pins: 'Terminales', program: 'Programa', programCode: 'Código (intérprete)', programHex: 'Archivo .hex',
  loadHex: 'Cargar firmware (.hex)', hexLoaded: '.hex cargado', clearHex: 'Volver al código', noBoard: 'Añade una placa EV-1 al circuito para programarla.',
  console: 'Consola', serial: 'Monitor serie', send: 'Enviar', clear: 'Limpiar', autoscroll: 'Desplazamiento automático', serialEmpty: 'Inicia la simulación para ver datos', serialClosed: 'Sin puerto abierto (falta Serial.begin)',
  noErrors: 'Sin errores', compileFailed: 'No se pudo compilar: la simulación no arrancó', line: 'Línea', supported: 'Funciones soportadas',
  supportedHelp: 'El simulador ejecuta un subconjunto de C/C++ para sketches .ino (lista abajo). Para programas con otras librerías, compila en tu equipo para ATmega328P a 16 MHz y carga el .hex.',
  mute: 'Silenciar sonido', unmute: 'Activar sonido', saved: 'Guardado', alertTitle: 'Aviso',
  a_short: 'Cortocircuito: los terminales de la fuente están unidos sin resistencia. Quita el cable o la conexión directa.',
  a_unconnected: 'Terminal sin conectar: {0}. Conéctalo a un orificio con otra pieza o a un cable.',
  a_wireOpen: 'Cable con un extremo suelto: no forma parte de ninguna conexión.',
  a_ledOver: 'Corriente alta en el LED: {0} (recomendado 20 mA). Usa una resistencia mayor.',
  a_ledDamaged: 'LED dañado: pasaron {0}. Añade una resistencia en serie (p. ej. 220 Ω) y vuelve a iniciar.',
  a_polarity: 'LED al revés: el cátodo (pata corta, lado plano) debe ir hacia GND o −.',
  a_pinOver: 'Corriente excesiva en el pin {0}: {1} (máximo recomendado 40 mA).',
  a_floating: 'Pin {0} flotante: está en INPUT sin conexión y su lectura no es fiable. Usa INPUT_PULLUP o una resistencia.',
  a_ohmPowered: 'No se puede medir resistencia en un circuito con tensión. Desconecta la alimentación.',
  e_expected: 'Se esperaba «{0}» (se encontró «{1}»)', e_undeclared: '«{0}» no está declarado en este ámbito', e_unsupported: '«{0}» no está soportado por el simulador',
  e_unsupportedInclude: 'La librería <{0}> no está disponible en el simulador (usa un .hex)', e_needInclude: 'Falta #include <{0}>', e_noSetup: 'Falta la función setup()', e_noLoop: 'Falta la función loop()',
  e_argCount: '«{0}» espera {1} argumento(s)', e_badChar: 'Carácter no válido «{0}»', e_unterminatedString: 'Texto sin cerrar (falta la comilla)', e_unterminatedComment: 'Comentario sin cerrar',
  e_notLvalue: 'No se puede asignar a esta expresión', e_redeclared: '«{0}» ya está declarado', e_notArray: 'No es un array', e_badOperand: 'Operación no válida para este tipo',
  e_voidValue: 'Una función void no devuelve valor', e_expectedType: 'Se esperaba un tipo', e_expectedName: 'Se esperaba un nombre (se encontró «{0}»)', e_unexpected: 'Símbolo inesperado «{0}»',
  e_unknownType: '«{0}» no es un tipo conocido', e_badNumber: 'Número no válido', e_noBody: 'La función «{0}» se declaró pero no se definió', e_returnValue: '«{0}» debe devolver un valor',
  e_returnVoid: '«{0}» es void y no puede devolver un valor', e_badType: 'Tipo no válido para «{0}»', e_badArray: 'Tamaño de array no válido en «{0}»', e_tooManyInit: 'Demasiados valores iniciales en «{0}»',
  e_tooLong: 'Bucle demasiado largo dentro de una función usada en una expresión', e_hexError: 'Archivo .hex no válido: {0}', e_extraBoard: 'Solo se simula una placa por circuito en esta versión',
  ex_led: 'LED con pila', ex_series: 'Serie y paralelo', ex_blink: 'LED parpadeante', ex_traffic: 'Semáforo', ex_button: 'Pulsador', ex_pot: 'Potenciómetro → LED', ex_servo: 'Servo', ex_melody: 'Melodía',
  grp_semis: 'Semiconductores', capacitance: 'Capacidad', inductance: 'Inductancia', beta: 'Ganancia β (hFE)', vth: 'Tensión umbral Vth (V)', invalidValue: 'Valor no válido o fuera de rango ({0})',
  wave: 'Forma de onda', wave_sine: 'Seno', wave_square: 'Cuadrada', wave_triangle: 'Triangular', freq: 'Frecuencia', amp: 'Amplitud de pico (V)', offset: 'Desplazamiento de continua (V)',
  tdiv: 'Base de tiempo (por división)', scopeHelp: 'Escala vertical automática por canal (1-2-5, 0 V en la línea central). Disparo automático en el flanco de subida de CH1.', scopeIdle: 'Inicia la simulación para ver las señales',
  simStep: 'Paso de simulación', analogMode: 'Simulación en el tiempo', semisHelp: 'Modelo simplificado: Ebers–Moll con β fija para los bipolares y ley cuadrática para el MOSFET; sin capacidades internas ni efectos térmicos.',
  a_capReverse: 'Capacitor electrolítico al revés ({0} entre + y −). Gíralo: el terminal + va hacia la tensión más alta.',
  a_overCurrent: 'Corriente excesiva: {0} (máximo del encapsulado: {1}). Pon una resistencia en serie con la base o la puerta, reduce la carga o usa un encapsulado de potencia.',
  a_overPower: 'Disipa {0} y su potencia nominal es {1}: se calentaría hasta dañarse. Usa una pieza de más potencia o reduce la corriente.',
  a_overVoltage: 'Tiene {0} y su tensión nominal es {1}. Elige un capacitor de más tensión.',
  watts: 'Potencia nominal', vmax: 'Tensión nominal', pkg: 'Encapsulado', pinout: 'Orden de las patas (vista frontal)',
  pkg_to92: 'TO-92 (señal pequeña)', pkg_to220: 'TO-220 (potencia)',
  variantHelp: 'Las piezas reales vienen en varias potencias, tensiones y encapsulados, y el orden de las patas cambia según el fabricante: revisa la hoja de datos de la pieza que compres.',
  ex_rc: 'Carga de un capacitor (RC)', ex_transistor: 'Transistor como interruptor', ex_filter: 'Filtro RC con señal alterna', ex_rlc: 'Oscilación RLC',
  disclaimer: 'Simulación educativa simplificada (continua, en el tiempo y digital): no certifica el comportamiento del hardware real.',
};
type Dict = typeof es;
const en: Dict = {
  mode3d: '3D design', modeCircuit: 'Circuit', modeSwitch: 'Editor type', schemeLabel: 'Appearance', schemeLight: 'Light', schemeNight: 'Night', schemeSystem: 'System',
  caseIntro: 'Printable enclosure for the EV-1 board: base with posts for M3 screws, openings for USB-C and power, and an optional lid.', caseWall: 'Wall (mm)', caseClearance: 'Clearance (mm)', caseLid: 'Include lid', casePrint: 'Prints without supports: the base sits on the bed with the opening up, and the lid is flat. To close it, turn the lid over along its long edge.', caseExport: 'Export STL', caseClose: 'Close', caseInfo: 'Outside {0} × {1} × {2} mm · generated in {3} ms',
  view2dHint: '2D view: edit the circuit (V)', view3dHint: '3D view of the circuit (V)', viewSwitch: 'Circuit view', view3dLabel: '3D view of the circuit', camera: 'Camera', camTop: 'Top', camIso: 'Isometric', camFront: 'Front', view3dNote: '3D view: drag to orbit, right-click to pan, wheel to zoom. Edit in 2D.', no3d: 'This browser cannot show the 3D view (WebGL unavailable).',
  parts: 'Parts', searchParts: 'Search parts…', noResults: 'No results', examples: 'Examples',
  grp_boards: 'Boards', grp_basic: 'Basics', grp_actuators: 'Actuators', grp_power: 'Power', grp_instruments: 'Instruments', grp_cases: 'Cases / accessories', genCase: 'Generate case', genCaseSoon: 'coming soon',
  cat_breadboard: 'Breadboards', cat_basic: 'Basic', cat_power: 'Power', cat_input: 'Input', cat_output: 'Output', cat_board: 'Microcontroller', cat_instrument: 'Instruments',
  undo: 'Undo', redo: 'Redo', rotate: 'Rotate (R)', duplicate: 'Duplicate (Ctrl+D)', delete: 'Delete (Del)', newCircuit: 'New circuit', confirmNew: 'Clear the circuit? You can undo with Ctrl+Z.',
  start: 'Start', stop: 'Stop', startHint: 'Start/stop the simulation (Ctrl+Enter)', code: 'Code', codeHint: 'Code panel (Ctrl+Shift+K)', fit: 'Fit (F)', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
  export: 'Export', exportIno: '.ino code', exportCsv: 'Parts list (CSV)', bom: 'Parts list', bomEmpty: 'No parts',
  blocksHeader: 'Generated from blocks (read-only in Blocks mode)', modeBlocks: 'Blocks', modeBlocksText: 'Blocks + Text', modeText: 'Text', editMode: 'Editing mode', blocksLoading: 'Loading blocks…', confirmToText: 'Switching to Text is one-way: the code becomes editable text and changes will not go back to the blocks. Continue?', confirmToBlocks: 'Going back to Blocks discards the current text and regenerates the code from the blocks. Continue?', blocksArea: 'Block editor',
  inspector: 'Inspector', check: 'Check', checkOk: 'No problems found before simulating.', emptySel: 'Select a part or a wire to see its properties.', multiSel: 'items selected',
  emptyCanvas: 'Drag a breadboard and parts from the panel, or start from an example', placing: 'Click the canvas to place the part (Esc cancels)',
  wiring: 'Click another terminal to finish the wire; click empty space to add a bend; Esc cancels',
  lockedSim: 'Stop the simulation to edit', simulating: 'Simulating', stopped: 'Stopped', alertsN: 'alerts', alert1: 'alert', partsN: 'parts', wiresN: 'wires', zoom: 'Zoom',
  value: 'Value', unit: 'Unit', color: 'Colour', wireColor: 'Wire colour', ledColor: 'LED colour', cells: 'AA cells', position: 'Wiper position', light: 'Light', temperature: 'Temperature',
  mode: 'Mode', volts: 'Volts (V)', amps: 'Amps (A)', ohms: 'Ohms (Ω)', pressHint: 'Hold the button down with the mouse while simulating', toggle: 'Toggle', slideLeft: 'Contact 1', slideRight: 'Contact 2',
  invalidOhms: 'Value out of range (1 Ω – 10 MΩ)', pins: 'Terminals', program: 'Program', programCode: 'Code (interpreter)', programHex: '.hex file',
  loadHex: 'Load firmware (.hex)', hexLoaded: '.hex loaded', clearHex: 'Back to code', noBoard: 'Add an EV-1 board to the circuit to program it.',
  console: 'Console', serial: 'Serial monitor', send: 'Send', clear: 'Clear', autoscroll: 'Auto-scroll', serialEmpty: 'Start the simulation to see data', serialClosed: 'No port open (Serial.begin missing)',
  noErrors: 'No errors', compileFailed: 'Could not compile: the simulation did not start', line: 'Line', supported: 'Supported functions',
  supportedHelp: 'The simulator runs a C/C++ subset for .ino sketches (list below). For programs using other libraries, compile on your computer for an ATmega328P at 16 MHz and load the .hex.',
  mute: 'Mute sound', unmute: 'Unmute sound', saved: 'Saved', alertTitle: 'Alert',
  a_short: 'Short circuit: the source terminals are joined with no resistance. Remove the wire or direct connection.',
  a_unconnected: 'Unconnected terminal: {0}. Connect it to a hole shared with another part, or to a wire.',
  a_wireOpen: 'Wire with a loose end: it is not part of any connection.',
  a_ledOver: 'High LED current: {0} (20 mA recommended). Use a larger resistor.',
  a_ledDamaged: 'LED damaged: {0} flowed. Add a series resistor (e.g. 220 Ω) and start again.',
  a_polarity: 'LED reversed: the cathode (short leg, flat side) must go to GND or −.',
  a_pinOver: 'Excessive current on pin {0}: {1} (40 mA recommended maximum).',
  a_floating: 'Pin {0} is floating: it is an INPUT with nothing connected, so its reading is unreliable. Use INPUT_PULLUP or a resistor.',
  a_ohmPowered: 'Resistance cannot be measured on a powered circuit. Disconnect the power.',
  e_expected: 'Expected "{0}" (found "{1}")', e_undeclared: '"{0}" was not declared in this scope', e_unsupported: '"{0}" is not supported by the simulator',
  e_unsupportedInclude: 'Library <{0}> is not available in the simulator (use a .hex)', e_needInclude: 'Missing #include <{0}>', e_noSetup: 'Missing setup() function', e_noLoop: 'Missing loop() function',
  e_argCount: '"{0}" expects {1} argument(s)', e_badChar: 'Invalid character "{0}"', e_unterminatedString: 'Unterminated string (missing quote)', e_unterminatedComment: 'Unterminated comment',
  e_notLvalue: 'Cannot assign to this expression', e_redeclared: '"{0}" is already declared', e_notArray: 'Not an array', e_badOperand: 'Invalid operation for this type',
  e_voidValue: 'A void function returns no value', e_expectedType: 'Expected a type', e_expectedName: 'Expected a name (found "{0}")', e_unexpected: 'Unexpected symbol "{0}"',
  e_unknownType: '"{0}" is not a known type', e_badNumber: 'Invalid number', e_noBody: 'Function "{0}" is declared but not defined', e_returnValue: '"{0}" must return a value',
  e_returnVoid: '"{0}" is void and cannot return a value', e_badType: 'Invalid type for "{0}"', e_badArray: 'Invalid array size in "{0}"', e_tooManyInit: 'Too many initial values in "{0}"',
  e_tooLong: 'Loop too long inside a function used in an expression', e_hexError: 'Invalid .hex file: {0}', e_extraBoard: 'Only one board per circuit is simulated in this version',
  ex_led: 'LED and battery', ex_series: 'Series and parallel', ex_blink: 'Blinking LED', ex_traffic: 'Traffic light', ex_button: 'Push button', ex_pot: 'Potentiometer → LED', ex_servo: 'Servo', ex_melody: 'Melody',
  grp_semis: 'Semiconductors', capacitance: 'Capacitance', inductance: 'Inductance', beta: 'Gain β (hFE)', vth: 'Threshold voltage Vth (V)', invalidValue: 'Invalid or out-of-range value ({0})',
  wave: 'Waveform', wave_sine: 'Sine', wave_square: 'Square', wave_triangle: 'Triangle', freq: 'Frequency', amp: 'Peak amplitude (V)', offset: 'DC offset (V)',
  tdiv: 'Time base (per division)', scopeHelp: 'Automatic vertical scale per channel (1-2-5, 0 V on the centre line). Automatic trigger on a CH1 rising edge.', scopeIdle: 'Start the simulation to see the signals',
  simStep: 'Simulation step', analogMode: 'Time-domain simulation', semisHelp: 'Simplified model: Ebers–Moll with a fixed β for the bipolar transistors and the square law for the MOSFET; no internal capacitances or thermal effects.',
  a_capReverse: 'Electrolytic capacitor reversed ({0} between + and −). Turn it around: the + terminal goes to the higher voltage.',
  a_overCurrent: 'Excessive current: {0} (package maximum: {1}). Put a resistor in series with the base or gate, reduce the load or use a power package.',
  a_overPower: 'It dissipates {0} and its power rating is {1}: it would overheat and fail. Use a higher-rated part or reduce the current.',
  a_overVoltage: 'It has {0} across it and its voltage rating is {1}. Choose a capacitor with a higher voltage rating.',
  watts: 'Power rating', vmax: 'Voltage rating', pkg: 'Package', pinout: 'Pin order (front view)',
  pkg_to92: 'TO-92 (small signal)', pkg_to220: 'TO-220 (power)',
  variantHelp: 'Real parts come in several power ratings, voltage ratings and packages, and the pin order changes between manufacturers: check the datasheet of the part you buy.',
  ex_rc: 'Capacitor charging (RC)', ex_transistor: 'Transistor as a switch', ex_filter: 'RC filter with an AC signal', ex_rlc: 'RLC ringing',
  disclaimer: 'Simplified educational simulation (DC, time domain and digital): it does not certify real hardware behaviour.',
};

export type CKey = keyof Dict;
export function ct(key: CKey, ...args: (string | number)[]): string {
  const s = (getLang() === 'en' ? en : es)[key] ?? key;
  return s.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? ''));
}
export function errText(key: string, args: string[]): string {
  const k = `e_${key}` as CKey;
  return k in es ? ct(k, ...args) : key;
}

const PART_NAMES: Record<'es' | 'en', Record<string, string>> = {
  es: { breadboard_full: 'Protoboard 830', breadboard_half: 'Protoboard 400', resistor: 'Resistencia', led: 'LED', led_rgb: 'LED RGB', diode: 'Diodo', battery9v: 'Pila 9 V', battery_aa: 'Portapilas AA',
    coin3v: 'Pila de botón 3 V', button: 'Pulsador', switch_slide: 'Interruptor deslizante', pot: 'Potenciómetro', ldr: 'Fotorresistencia (LDR)', tmp36: 'Sensor de temperatura', piezo: 'Zumbador piezo',
    servo: 'Servo 180°', motor: 'Motor DC', multimeter: 'Multímetro', ev1: 'Placa EV-1 (ATmega328P)',
    capacitor: 'Capacitor', inductor: 'Bobina (inductor)', npn: 'Transistor NPN', pnp: 'Transistor PNP', nmos: 'MOSFET canal N', funcgen: 'Generador de señales', scope: 'Osciloscopio' },
  en: { breadboard_full: 'Breadboard 830', breadboard_half: 'Breadboard 400', resistor: 'Resistor', led: 'LED', led_rgb: 'RGB LED', diode: 'Diode', battery9v: '9 V battery', battery_aa: 'AA holder',
    coin3v: '3 V coin cell', button: 'Push button', switch_slide: 'Slide switch', pot: 'Potentiometer', ldr: 'Photoresistor (LDR)', tmp36: 'Temperature sensor', piezo: 'Piezo buzzer',
    servo: 'Servo 180°', motor: 'DC motor', multimeter: 'Multimeter', ev1: 'EV-1 board (ATmega328P)',
    capacitor: 'Capacitor', inductor: 'Inductor', npn: 'NPN transistor', pnp: 'PNP transistor', nmos: 'N-channel MOSFET', funcgen: 'Signal generator', scope: 'Oscilloscope' },
};
export const partName = (type: string) => PART_NAMES[getLang()][type] ?? type;
const LED_NAMES: Record<'es' | 'en', Record<string, string>> = {
  es: { red: 'rojo', yellow: 'amarillo', green: 'verde', blue: 'azul', white: 'blanco' }, en: { red: 'red', yellow: 'yellow', green: 'green', blue: 'blue', white: 'white' },
};
export const ledName = (c: string) => LED_NAMES[getLang()][c] ?? c;
/** Terminal names are written in Spanish in the catalogue; this gives the English label (symbols and header names such as D13 or GND stay as they are). */
const PIN_EN: Record<string, string> = { 'ánodo +': 'anode +', 'cátodo −': 'cathode −', 'ánodo': 'anode', 'cátodo': 'cathode', 'común': 'common', cursor: 'wiper', 'señal': 'signal' };
export const pinLabel = (name: string) => (getLang() === 'en' ? PIN_EN[name] ?? name : name);
