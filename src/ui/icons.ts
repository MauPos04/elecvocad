/** Icons from the lucide project (ISC license). */
import {
  AlignCenterVertical, AlignEndVertical, AlignStartVertical, ArrowDownToLine, Box, CircleHelp, Cone, Copy,
  Cylinder, Download, FilePlus, FlipHorizontal, Focus, FolderOpen, Group, House, Move3d, Pyramid, Redo2,
  Rotate3d, Save, Scale3d, Slice, Square, SquareDashed, Torus, Trash2, Type, Undo2, Ungroup, Upload, X,
  Circle, CircleDot, Triangle, Layers, Plus, Minus, Grid3x3, Ruler, LibraryBig, StickyNote, Lock, LockOpen, Eye, EyeOff, LayoutGrid, Puzzle, Globe, Pill, Hexagon, MoveRight, Cross, Pencil, Spline, History, Blocks, BrickWall, Code, Magnet, SquarePen, Scissors, RulerDimensionLine, Play, Pause, Atom, createElement, type IconNode,
} from 'lucide';

const ICONS: Record<string, IconNode> = {
  alignStart: AlignStartVertical, alignCenter: AlignCenterVertical, alignEnd: AlignEndVertical,
  drop: ArrowDownToLine, box: Box, help: CircleHelp, cone: Cone, copy: Copy, cylinder: Cylinder,
  download: Download, newFile: FilePlus, mirror: FlipHorizontal, focus: Focus, open: FolderOpen,
  group: Group, home: House, move: Move3d, pyramid: Pyramid, redo: Redo2, rotate: Rotate3d, save: Save,
  scale: Scale3d, wedge: Slice, solid: Square, hole: SquareDashed, torus: Torus, trash: Trash2, text: Type,
  undo: Undo2, ungroup: Ungroup, upload: Upload, close: X, sphere: Circle, tube: CircleDot, top: Triangle, layers: Layers, plus: Plus, minus: Minus, workplane: Grid3x3, ruler: Ruler, projects: LibraryBig, notes: StickyNote,
  lock: Lock, unlock: LockOpen, eye: Eye, eyeOff: EyeOff, grid: LayoutGrid, piece: Puzzle, globe: Globe,
  capsule: Pill, nut: Hexagon, arrow: MoveRight, cross: Cross, pencil: Pencil, spline: Spline, history: History, blocks: Blocks,
  bricks: BrickWall, code: Code, magnet: Magnet, editGroup: SquarePen, laser: Scissors, measure: RulerDimensionLine, play: Play, pause: Pause, physics: Atom,
};

export function icon(name: keyof typeof ICONS | string, size = 18): SVGElement {
  const node = ICONS[name] ?? Square;
  const el = createElement(node, { width: size, height: size, 'aria-hidden': 'true', 'stroke-width': 1.8 });
  return el;
}
