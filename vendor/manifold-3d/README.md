# Vendored: manifold-3d 3.5.5 (core WASM bindings only)

- Source: https://github.com/elalish/manifold (npm package `manifold-3d`, version 3.5.5)
- License: Apache-2.0 (see `LICENSE` in this folder). Attribution also in the repository `NOTICE` and `THIRD_PARTY_LICENSES`.
- Files copied unmodified from the npm package: `manifold.js`, `manifold.wasm`, `manifold.d.ts`, `LICENSE`.

Why vendored instead of an npm dependency: the npm package also declares dependencies for its
command-line / glTF tooling (`@gltf-transform/*` → `sharp` → optional `libvips` binaries under LGPL-3.0).
The editor only needs the core WASM bindings, so vendoring them keeps the whole dependency tree
under permissive licenses. To update: copy the same four files from a newer `manifold-3d` release
and run `npm test`.
