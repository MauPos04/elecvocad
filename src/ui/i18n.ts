/** Minimal i18n: Spanish (default) and English. All strings are original. */
import { getLang, setLang, type Lang } from '../core/lang';
export { getLang, setLang, type Lang };

const es = {
  project: 'Proyecto', untitled: 'Sin título', saved: 'Guardado', saving: 'Guardando…', saveFailed: 'No se pudo guardar',
  newProject: 'Nuevo', open: 'Abrir', save: 'Guardar', import: 'Importar', inches: 'pulgadas', alignRef: 'Referencia', alignSelection: 'Toda la selección', note: 'Nota', notePlace: 'Haz clic en el plano o en una forma para colocar la nota (Esc cancela)', notePlaceholder: 'Escribe una nota (máx. 140 caracteres o 5 líneas)', noteLimit: 'Máximo 140 caracteres o 5 líneas', toggleNotes: 'Mostrar/ocultar notas', teeth: 'Dientes', module: 'Módulo (mm)', teethRange: 'Dientes: 6–60', moduleRange: 'Módulo: 0,2–20 mm', projects: 'Mis proyectos', rename: 'Renombrar', confirmDelete: '¿Borrar el proyecto', fileUnits: 'Unidades del archivo', cancel: 'Cancelar', unsupportedFormat: 'Formato no soportado (usa STL, OBJ o SVG)', emptyFile: 'El archivo está vacío', exportStl: 'Exportar STL', exportObj: 'Exportar OBJ',
  exportStlAscii: 'STL ASCII', exportGlb: 'glTF (.glb)', exportSvg: 'SVG (vista superior)', onlySelection: 'Solo selección',
  undo: 'Deshacer', redo: 'Rehacer', duplicate: 'Duplicar', delete: 'Borrar', group: 'Unir', bundle: 'Haz', ungroup: 'Separar',
  align: 'Alinear', mirror: 'Reflejar', drop: 'Al plano', help: 'Atajos', shapes: 'Formas', search: 'Buscar forma…', noResults: 'Sin resultados',
  inspector: 'Inspector', name: 'Nombre', solid: 'Sólido', hole: 'Hueco', color: 'Color', transparent: 'Transparente',
  position: 'Posición', rotation: 'Rotación (°)', dimensions: 'Dimensiones', width: 'Ancho', depth: 'Fondo', height: 'Alto',
  params: 'Parámetros', sides: 'Lados', text: 'Texto', points: 'Puntas', ratio: 'Proporción', lock: 'Bloquear', hide: 'Ocultar',
  groupType: 'Tipo de grupo', union: 'Unión', intersect: 'Intersección', mixed: 'mixto',
  emptySelection: 'Selecciona una forma para ver sus propiedades.', multiSelection: 'formas seleccionadas',
  emptyScene: 'Arrastra una forma al plano para empezar', placing: 'Haz clic en el plano para colocar la forma (Esc cancela)',
  moveMode: 'Mover (1)', rotateMode: 'Rotar (2)', scaleMode: 'Escalar (3)', workplane: 'Plano de trabajo', ruler: 'Regla', offset: 'desfase', symmetric: 'Escalado simétrico (centro fijo)', rulerHint: 'Haz clic en el plano para colocar el origen de la regla', basePlane: 'Plano base', workplaneHint: 'Haz clic en una cara para colocar el plano (Shift invierte; clic en vacío = plano base)', dropBase: 'El plano activo está inclinado: se baja al plano base', viewHome: 'Vista inicial', viewTop: 'Vista superior',
  viewFront: 'Vista frontal', fit: 'Encuadrar (F)', ortho: 'Perspectiva / ortográfica', units: 'Unidades', grid: 'Rejilla', plane: 'Plano',
  free: 'libre', shapesCount: 'formas', triangles: 'triáng.', language: 'Idioma',
  alignNeedsTwo: 'Selecciona al menos 2 formas para alinear', groupNeedsTwo: 'Selecciona al menos 2 formas para agrupar',
  min: 'mín', center: 'centro', max: 'máx', showAll: 'Mostrar todo',
  invalidNumber: 'Valor no válido', dimRange: 'La dimensión debe estar entre 0,01 y 1000 mm', sidesRange: 'Rango válido: 3–64',
  invalidHex: 'Color no válido (usa #RRGGBB)', planeRange: 'El plano debe medir entre 10 y 1000 mm',
  nothingToExport: 'No hay formas sólidas para exportar', importFailed: 'No se pudo importar', fileTooBig: 'El archivo supera 25 MB',
  openFailed: 'No se pudo abrir el proyecto', locked: 'La forma está bloqueada', emptyGroup: 'El grupo quedó vacío (puedes deshacer)',
  csgFailed: 'No se pudo combinar estas formas', openMesh: 'La malla no es cerrada; las operaciones booleanas pueden fallar',
  undone: 'Deshecho', redone: 'Rehecho', close: 'Cerrar', shortcuts: 'Atajos de teclado', add: 'Añadir', copied: 'Copiado',
  importedMm: 'Importado', bevel: 'Radio de bisel (mm)', bevelClamped: 'Radio limitado al máximo:', storageFull: 'No se pudo guardar en el navegador. Descarga el proyecto con Guardar.',
  export: 'Exportar', mode: 'Modo', views: 'Vistas', importing: 'Importando…',
  theme: 'Tema', scheme: 'Apariencia', schemeLight: 'Claro', schemeDark: 'Oscuro', schemeSystem: 'Sistema',
  collapsePanel: 'Plegar panel', expandPanel: 'Desplegar panel', resizePanel: 'Redimensionar panel',
  tabBasic: 'Básicas', tabText: 'Texto', tabConnectors: 'Conectores', tabCircuits: 'Circuitos', tabPieces: 'Mis piezas', all: 'Todo',
  catalogAll: 'Ver catálogo', catalogTitle: 'Catálogo de formas', favorites: 'Favoritas', sortLabel: 'Orden', sortDefault: 'Orden del catálogo', sortUsed: 'Más usadas',
  noResultsFor: 'Sin resultados para', clearSearch: 'Limpiar búsqueda', addFav: 'Añadir a favoritas', removeFav: 'Quitar de favoritas', initialSize: 'Tamaño inicial',
  holeHint: 'coloca como hueco', clickWord: 'clic', timesUsed: 'Usada', piecesWord: 'piezas', piece: 'Pieza',
  savePiece: 'Guardar selección como pieza', saveAsPiece: 'Guardar como pieza', pieceName: 'Nombre de la pieza', pieceSaved: 'Guardada en Mis piezas', pieceDeleted: 'Pieza borrada', pieceInserted: 'Pieza insertada', examples3d: 'Ejemplos 3D', exampleInserted: 'Ejemplo insertado',
  deletePiece: 'Borrar pieza', confirmDeletePiece: '¿Borrar la pieza', selectToSave: 'Selecciona una o más formas para guardarlas como pieza', piecesEmpty: 'Aún no hay piezas guardadas',
  circuitsOpen: 'Abrir modo Circuitos', circuitsIntro: 'Protoboard, placa EV-1, LED, resistencias y un simulador: diseña y prueba tu circuito.', circuitsExamples: 'Ejemplos', circuitsExLed: 'LED con pila', circuitsExBlink: 'LED parpadeante', circuitsExTraffic: 'Semáforo', connectorsSoon: 'Conectores: próximamente.',
  thumbsFallback: 'Sin WebGL: el catálogo muestra iconos en lugar de miniaturas 3D', shadowsOff: 'Sombras desactivadas', shadowsOffWhy: 'Sombras de contacto desactivadas automáticamente: más de {n} formas (ver docs/PERFORMANCE.md)',
  noSelection: 'Sin selección', viewCube: 'Cubo de vista: clic en una cara, arista o esquina; arrastra para orbitar',
  secObject: 'Objeto', secTransform: 'Transformación', secParams: 'Parámetros', secAlign: 'Alinear', secNotes: 'Notas', notesNone: 'Sin notas en el proyecto', addNote: 'Añadir nota',
  kindGroup: 'Grupo', kindMesh: 'Malla importada', kindPrimitive: 'Forma básica', scrubHint: 'Arrastra la etiqueta para ajustar (⇧ ×10)', schemeNight: 'Noche',
  perspective: 'Perspectiva', orthographic: 'Ortográfica', delKey: 'Supr', helloText: 'Hola',
};

type Dict = typeof es;

const en: Dict = {
  project: 'Project', untitled: 'Untitled', saved: 'Saved', saving: 'Saving…', saveFailed: 'Could not save',
  newProject: 'New', open: 'Open', save: 'Save', import: 'Import', inches: 'inches', alignRef: 'Reference', alignSelection: 'Whole selection', note: 'Note', notePlace: 'Click the plane or a shape to place the note (Esc cancels)', notePlaceholder: 'Write a note (max. 140 characters or 5 lines)', noteLimit: 'Max. 140 characters or 5 lines', toggleNotes: 'Show/hide notes', teeth: 'Teeth', module: 'Module (mm)', teethRange: 'Teeth: 6–60', moduleRange: 'Module: 0.2–20 mm', projects: 'My projects', rename: 'Rename', confirmDelete: 'Delete project', fileUnits: 'File units', cancel: 'Cancel', unsupportedFormat: 'Unsupported format (use STL, OBJ or SVG)', emptyFile: 'The file is empty', exportStl: 'Export STL', exportObj: 'Export OBJ',
  exportStlAscii: 'ASCII STL', exportGlb: 'glTF (.glb)', exportSvg: 'SVG (top view)', onlySelection: 'Selection only',
  undo: 'Undo', redo: 'Redo', duplicate: 'Duplicate', delete: 'Delete', group: 'Merge', bundle: 'Bundle', ungroup: 'Split',
  align: 'Align', mirror: 'Mirror', drop: 'To plane', help: 'Shortcuts', shapes: 'Shapes', search: 'Search shapes…', noResults: 'No results',
  inspector: 'Inspector', name: 'Name', solid: 'Solid', hole: 'Hole', color: 'Color', transparent: 'See-through',
  position: 'Position', rotation: 'Rotation (°)', dimensions: 'Size', width: 'Width', depth: 'Depth', height: 'Height',
  params: 'Parameters', sides: 'Sides', text: 'Text', points: 'Points', ratio: 'Ratio', lock: 'Lock', hide: 'Hide',
  groupType: 'Group type', union: 'Union', intersect: 'Intersection', mixed: 'mixed',
  emptySelection: 'Select a shape to see its properties.', multiSelection: 'shapes selected',
  emptyScene: 'Drag a shape onto the plane to start', placing: 'Click the plane to place the shape (Esc cancels)',
  moveMode: 'Move (1)', rotateMode: 'Rotate (2)', scaleMode: 'Scale (3)', workplane: 'Workplane', ruler: 'Ruler', offset: 'offset', symmetric: 'Symmetric scaling (fixed centre)', rulerHint: 'Click the plane to place the ruler origin', basePlane: 'Base plane', workplaneHint: 'Click a face to place the workplane (Shift flips; click empty space = base plane)', dropBase: 'The active workplane is tilted: dropping to the base plane', viewHome: 'Home view', viewTop: 'Top view',
  viewFront: 'Front view', fit: 'Fit (F)', ortho: 'Perspective / orthographic', units: 'Units', grid: 'Grid', plane: 'Plane',
  free: 'free', shapesCount: 'shapes', triangles: 'tris', language: 'Language',
  alignNeedsTwo: 'Select at least 2 shapes to align', groupNeedsTwo: 'Select at least 2 shapes to group',
  min: 'min', center: 'center', max: 'max', showAll: 'Show all',
  invalidNumber: 'Invalid value', dimRange: 'Size must be between 0.01 and 1000 mm', sidesRange: 'Valid range: 3–64',
  invalidHex: 'Invalid color (use #RRGGBB)', planeRange: 'Plane must be between 10 and 1000 mm',
  nothingToExport: 'There are no solid shapes to export', importFailed: 'Import failed', fileTooBig: 'File is larger than 25 MB',
  openFailed: 'Could not open the project', locked: 'The shape is locked', emptyGroup: 'The group is empty (you can undo)',
  csgFailed: 'Could not combine these shapes', openMesh: 'The mesh is not closed; boolean operations may fail',
  undone: 'Undone', redone: 'Redone', close: 'Close', shortcuts: 'Keyboard shortcuts', add: 'Add', copied: 'Copied',
  importedMm: 'Imported', bevel: 'Bevel radius (mm)', bevelClamped: 'Radius limited to the maximum:', storageFull: 'Could not save in the browser. Download the project with Save.',
  export: 'Export', mode: 'Mode', views: 'Views', importing: 'Importing…',
  theme: 'Theme', scheme: 'Appearance', schemeLight: 'Light', schemeDark: 'Dark', schemeSystem: 'System',
  collapsePanel: 'Collapse panel', expandPanel: 'Expand panel', resizePanel: 'Resize panel',
  tabBasic: 'Basic', tabText: 'Text', tabConnectors: 'Connectors', tabCircuits: 'Circuits', tabPieces: 'My pieces', all: 'All',
  catalogAll: 'Open catalogue', catalogTitle: 'Shape catalogue', favorites: 'Favourites', sortLabel: 'Sort', sortDefault: 'Catalogue order', sortUsed: 'Most used',
  noResultsFor: 'No results for', clearSearch: 'Clear search', addFav: 'Add to favourites', removeFav: 'Remove from favourites', initialSize: 'Initial size',
  holeHint: 'places it as a hole', clickWord: 'click', timesUsed: 'Used', piecesWord: 'pieces', piece: 'Piece',
  savePiece: 'Save selection as a piece', saveAsPiece: 'Save as piece', pieceName: 'Piece name', pieceSaved: 'Saved to My pieces', pieceDeleted: 'Piece deleted', pieceInserted: 'Piece inserted', examples3d: '3D examples', exampleInserted: 'Example inserted',
  deletePiece: 'Delete piece', confirmDeletePiece: 'Delete the piece', selectToSave: 'Select one or more shapes to save them as a piece', piecesEmpty: 'No saved pieces yet',
  circuitsOpen: 'Open Circuits mode', circuitsIntro: 'Breadboard, EV-1 board, LEDs, resistors and a simulator: design and test your circuit.', circuitsExamples: 'Examples', circuitsExLed: 'LED and battery', circuitsExBlink: 'Blinking LED', circuitsExTraffic: 'Traffic light', connectorsSoon: 'Connectors: coming soon.',
  thumbsFallback: 'No WebGL: the catalogue shows icons instead of 3D thumbnails', shadowsOff: 'Shadows off', shadowsOffWhy: 'Contact shadows switched off automatically: more than {n} shapes (see docs/PERFORMANCE.md)',
  noSelection: 'No selection', viewCube: 'View cube: click a face, edge or corner; drag to orbit',
  secObject: 'Object', secTransform: 'Transform', secParams: 'Parameters', secAlign: 'Align', secNotes: 'Notes', notesNone: 'No notes in this project', addNote: 'Add note',
  kindGroup: 'Group', kindMesh: 'Imported mesh', kindPrimitive: 'Basic shape', scrubHint: 'Drag the label to adjust (⇧ ×10)', schemeNight: 'Night',
  perspective: 'Perspective', orthographic: 'Orthographic', delKey: 'Del', helloText: 'Hello',
};

const SHAPES: Record<Lang, Record<string, string>> = {
  es: { box: 'Caja', cylinder: 'Cilindro', sphere: 'Esfera', cone: 'Cono', torus: 'Toroide', wedge: 'Cuña', pyramid: 'Pirámide', tube: 'Tubo', roof: 'Techo', halfsphere: 'Media esfera', paraboloid: 'Paraboloide', polygon: 'Polígono', star: 'Estrella', heart: 'Corazón', gear: 'Engranaje', text: 'Texto', capsule: 'Cápsula', nut: 'Tuerca', arrow: 'Flecha', cross: 'Cruz', sketch: 'Dibujo' },
  en: { box: 'Box', cylinder: 'Cylinder', sphere: 'Sphere', cone: 'Cone', torus: 'Torus', wedge: 'Wedge', pyramid: 'Pyramid', tube: 'Tube', roof: 'Roof', halfsphere: 'Half sphere', paraboloid: 'Paraboloid', polygon: 'Polygon', star: 'Star', heart: 'Heart', gear: 'Gear', text: 'Text', capsule: 'Capsule', nut: 'Nut', arrow: 'Arrow', cross: 'Cross', sketch: 'Drawing' },
};

export function t(key: keyof Dict): string { return (getLang() === 'en' ? en : es)[key]; }
export function shapeName(type: string): string { return SHAPES[getLang()][type] ?? type; }
/** Display name of a built-in theme in the UI language (theme ids stay stable; unknown themes keep their own name). */
const THEME_NAMES: Record<Lang, Record<string, string>> = {
  es: { cobre: 'Taller de cobre', clasico: 'Clásico', plano: 'Plano de ingeniería', bloques: 'Caja de bloques' },
  en: { cobre: 'Copper workshop', clasico: 'Classic', plano: 'Engineering blueprint', bloques: 'Block box' },
};
export function themeName(id: string, fallback: string): string { return THEME_NAMES[getLang()][id] ?? fallback; }
/** Language picker: the label is bilingual on purpose, so it can be found whichever language is showing; each language is named in itself. */
export const LANG_LABEL = 'Idioma / Language';
export const LANG_OPTIONS: [Lang, string][] = [['es', 'Español'], ['en', 'English']];
/** Quote a user value with the language's quotation marks («…» in Spanish, “…” in English). */
export function quote(s: string): string { return getLang() === 'en' ? `\u201c${s}\u201d` : `«${s}»`; }
