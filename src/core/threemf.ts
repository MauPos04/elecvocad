/**
 * 3MF export (1.9.0): the 3D Manufacturing Format core specification (an open, published standard), written
 * from scratch: an OPC zip with the content types, the relationship to the model, and one mesh object per
 * exported part with its colour in a base-materials group. Millimetres; Z up, as in the editor.
 */
import type { BufferGeometry } from 'three';
import { zipStore } from './zip';

export interface ThreeMfPart { name: string; color: string; geo: BufferGeometry }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n: number) => String(+n.toFixed(5));

/** Indexed vertices (welded on exact positions) and triangles of a non-indexed triangle soup. */
export function weld(geo: BufferGeometry): { vertices: number[]; triangles: number[] } {
  const pos = geo.getAttribute('position');
  const vertices: number[] = [], triangles: number[] = [];
  const map = new Map<string, number>();
  const idx = geo.index;
  const n = idx ? idx.count : pos.count;
  const id = (k: number) => {
    const x = +pos.getX(k).toFixed(5), y = +pos.getY(k).toFixed(5), z = +pos.getZ(k).toFixed(5);
    const key = `${x},${y},${z}`;
    let i = map.get(key);
    if (i === undefined) { i = vertices.length / 3; vertices.push(x, y, z); map.set(key, i); }
    return i;
  };
  for (let t = 0; t + 2 < n; t += 3) {
    const a = id(idx ? idx.getX(t) : t), b = id(idx ? idx.getX(t + 1) : t + 1), c = id(idx ? idx.getX(t + 2) : t + 2);
    if (a !== b && b !== c && a !== c) triangles.push(a, b, c);
  }
  return { vertices, triangles };
}

export function threeMfModel(parts: ThreeMfPart[], appName: string): string {
  const mats = parts.map((p) => `      <base name="${esc(p.name)}" displaycolor="${esc(p.color.toUpperCase())}FF"/>`).join('\n');
  const objs = parts.map((p, i) => {
    const { vertices, triangles } = weld(p.geo);
    const vs: string[] = [], ts: string[] = [];
    for (let k = 0; k < vertices.length; k += 3) vs.push(`          <vertex x="${num(vertices[k])}" y="${num(vertices[k + 1])}" z="${num(vertices[k + 2])}"/>`);
    for (let k = 0; k < triangles.length; k += 3) ts.push(`          <triangle v1="${triangles[k]}" v2="${triangles[k + 1]}" v3="${triangles[k + 2]}"/>`);
    return `    <object id="${i + 2}" type="model" name="${esc(p.name)}" pid="1" pindex="${i}">\n      <mesh>\n        <vertices>\n${vs.join('\n')}\n        </vertices>\n        <triangles>\n${ts.join('\n')}\n        </triangles>\n      </mesh>\n    </object>`;
  }).join('\n');
  const items = parts.map((_, i) => `    <item objectid="${i + 2}"/>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <metadata name="Application">${esc(appName)}</metadata>
  <resources>
    <basematerials id="1">
${mats}
    </basematerials>
${objs}
  </resources>
  <build>
${items}
  </build>
</model>
`;
}

export const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>
`;
export const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`;

export function export3MF(parts: ThreeMfPart[], appName: string): Uint8Array {
  return zipStore([
    { name: '[Content_Types].xml', data: CONTENT_TYPES },
    { name: '_rels/.rels', data: RELS },
    { name: '3D/3dmodel.model', data: threeMfModel(parts, appName) },
  ]);
}
