# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the packages use
[Semantic Versioning](https://semver.org/).

## Unreleased

Nothing yet.

## 0.4.0 - 2026-12-15

svg-core 0.2.0 and svg-renderer 0.4.0. A performance release for the React Native viewer: after
a gesture and on a tap it now redoes only what changed, and it no longer shows blank space while
panning or zooming out.

### Changed

- `svg-core`: `document.plan(options)` caches its result per options object, as the default
  plan already was. A viewer that lays the drawing out again after every gesture with the same
  options now plans it once. Options are read once: pass a new object to plan differently. This
  is why the core moves to 0.2.0: code that changed what an options object's `interactive`
  function answers and planned again with the same object now gets the earlier plan.
- `svg-renderer`: requires `svg-core` ^0.2.0.
- `svg-renderer`: `SvgRenderer` keeps the plan, the drawing's elements and the root props in
  separate steps. A render that changes neither the plan nor the overrides (another `viewBox`,
  size, `style` or `children`, or a parent that simply rendered again) no longer renders every
  shape again.
- `svg-renderer/viewer`: a layer renders again only when something it draws has changed. After
  each gesture the outgoing layer used to render in full twice before it was dropped, and the new
  layer once more after it was ready: with a drawing of 550 units, about 2,200 component renders
  per gesture where 550 (mounting the new layer) are needed. In-SVG decorators are evaluated per
  layer, for the camera that layer was laid out for.
- `svg-renderer`: when `overrides` change, `SvgRenderer` renders again only the elements whose
  override is a different object than before, and the groups around them. Everything else keeps
  its element and is skipped.
- `svg-renderer/viewer`: a tap no longer plans and draws the whole drawing again. Selecting or
  pressing an interactive element keeps the plan (it changes only when an override lands on a
  node that is not interactive), and only the restyled elements render. With a drawing of 550
  units a tap was one planning pass and 552 component renders, and the same again when
  `pressedStyle` wore off; it is now no planning and one or two renders per layer.
- Example app and development dependencies upgraded to Expo SDK 58 (React Native 0.88, React
  19.3, react-native-svg 15.16, reanimated 4.7, gesture-handler 3.3). The published peer ranges
  are unchanged. The viewer still uses gesture-handler's `Gesture` builder API, which 3.x keeps
  but marks as deprecated.
- Example app: the "Floor plan" fixture is the hand-written synthetic drawing again, as its
  description says.

### Fixed

- `svg-renderer/viewer`: no more blank space during gestures. Zoomed in past the pixel budget,
  a layer covers the viewport plus some overscan, so a long pan or a zoom out showed empty space
  until the next layer was ready. The viewer now keeps a backdrop under the detail layers: the
  whole drawing at the scale that fits the viewport, shown only where the detail layer does not
  reach. It is the layer the viewer starts with, so mounting costs the same; a gesture still
  mounts one layer, and returning to the fitted view mounts none.

### Added

- `svg-renderer`: `planToChildren(plan, document, overrides?)`, the element descriptions that go
  inside the root `<Svg>`, without the root, and `createChildrenBuilder(plan, document)`, which
  describes the same plan again as overrides change and hands back the same description objects
  for everything a change did not touch.
- Example app: `npm run fixtures:local` lists your own SVGs from the git-ignored
  `fixtures-private/` folder among the example's fixtures, without committing them.

## 0.3.1 - 2026-09-10

svg-core 0.1.1 and svg-renderer 0.3.1.

### Fixed

- `svg-core`: style batching no longer fills the holes of merged outlines. Winding
  normalization turned every subpath of a merged path the same way, which erased the counters
  of text converted to outlines (the holes in A, B, O, ...) and the holes of rings whenever
  several same-styled shapes were merged. Outlines whose subpaths wind both ways now keep their
  direction and only merge with shapes they do not overlap; uniformly wound outlines are still
  normalized. New `orientForMerge` helper; `splitSubpaths` starts a new subpath after a
  closepath that is followed by a drawing command without a moveto, as renderers do.
- Conformance: `text-outlines.svg` fixture (glyph outlines in both winding conventions, nested
  counters, overlapping rings and squares) in the resvg round-trip.

### Changed

- `svg-renderer`: requires `svg-core` ^0.1.1, so updating the renderer alone brings the fix.

## 0.3.0 - 2026-09-04

svg-renderer only; svg-core is unchanged at 0.1.0.

### Added

- `svg-renderer/web`: the renderer and the pan/zoom viewer for React DOM, sharing the parse,
  plan, hit-testing, selection, decorator and controls model with the native entry. Pointer
  events drive pan, pinch, tap, double tap and long press; `wheelZoom` zooms about the cursor;
  inertia, out-of-bounds return, re-anchoring during pauses, `avoidOverlap` labels, `pressedStyle`
  and keyboard/screen-reader targets all work as on native. Vite example in `example-web`.

### Changed

- `svg-renderer`: `react-native` and `react-native-svg` are optional peer dependencies, so web
  projects can install the package without them (native apps still need them; a missing
  `react-native-svg` now surfaces at runtime instead of at install).
- `useSvgDocument` moved to a platform-neutral module; it is still exported from the main entry.

## 0.2.0 - 2026-09-04

svg-renderer only; svg-core is unchanged at 0.1.0.

### Added

- `svg-renderer` viewer: pan inertia (`inertia`, on by default) that glides to a stop inside the
  content bounds and an eased return when a gesture ends outside them; re-anchoring during
  gesture pauses, so a long pinch stays crisp; `onElementLongPress`; `pressedStyle` /
  `pressedDuration` touch feedback; `accessibility` screen-reader targets for interactive
  elements; `fitToElements(ids)` on the ref; decorator `avoidOverlap` / `priority` that hide
  colliding overlay labels by priority whenever the camera settles.
- Example: a "Booths 150" fixture (dense exhibition hall) and a three-way badge mode toggle
  (always / when large / no overlap); long presses are reported in the status line.

### Changed

- `svg-renderer` viewer: the live camera is owned by the UI thread and every raster layer
  positions itself against it, with the previous layer kept until the new one has laid out.
  Re-anchoring no longer jumps or flashes. Backend contract (breaking for custom backends):
  `ViewerBackendProps` now carries `camera`, `live` and `onReady` instead of `base` and `delta`.

## 0.1.1 - 2026-09-03

svg-renderer only; svg-core is unchanged at 0.1.0.

### Added

- `svg-renderer`: decorator visibility limits. `minTargetSize` hides a decoration while its element
  is drawn smaller than that many screen pixels and fades it in as the user zooms (evaluated on the
  UI thread for overlay decorators, at rest for in-SVG ones); `minZoom` / `maxZoom` bound it to a
  zoom range. Ref fit and zoom calls made before the first layout are queued and applied once the
  viewer is measured.

## 0.1.0 - 2026-09-03

### Fixed

- `document.contentBounds` now includes stroke bands (half the stroke width, scaled by the
  node's world transform). Fitting or cropping to the content no longer cuts the outer half of
  edge strokes; the viewer also keeps a small slack around its rasterized region for estimated
  text bounds and miter joins.

### Added

- `svg-renderer`: `<SvgViewer>`, imported from `svg-renderer/viewer`, with
  pan, pinch and double-tap zoom driven on the UI thread, taps resolved through the core's hit
  testing to the nearest interactive ancestor, `interactive` as selector, predicate or
  id-to-data record, `elementStyles` for selection highlights, `decorators` anchored to
  elements (in-SVG or fixed-size overlay), built-in zoom in / zoom out / fit controls
  (`controls`, `renderControls`), `fitToElement` / `fitToBounds` / `fitToContent` / `zoomBy` /
  `zoomTo` on the ref, camera clamping to zoom limits and content bounds, and a pluggable
  backend contract. The react-native-svg backend rasterizes the whole drawing while it fits a
  pixel budget and an overscanned viewport region beyond that, re-anchoring after each gesture
  so zoomed content stays crisp. gesture-handler and reanimated are optional peers, loaded
  only by the `/viewer` entry. Built-in selection: `selectionMode` (`single` toggles one
  element, tapping it again deselects; `multiple` toggles membership), controlled or
  uncontrolled `selection`, `onSelectionChange`, `selectedStyle`, and `select` / `deselect` /
  `toggleSelection` / `clearSelection` / `getSelection` on the ref.
- `svg-core`: camera math (`fitCamera`, `zoomCamera`, `composeCamera`, `chooseRenderRegion`, ...).
- `svg-renderer`: `overrides` (per-node style overrides), `viewBox` (render a region) and
  `children` (extra elements inside the root `<Svg>`) props on `<SvgRenderer>`.
- Example: a Viewer mode with region badges, selection, fit and zoom controls.
- `svg-core`: CSS cascade. `<style>` stylesheets are parsed (comments, `!important`,
  at-rules skipped with warnings) and applied with correct specificity and source order on
  top of presentation attributes and below inline `style`. Selectors: type, universal, `#id`,
  `.class`, attribute operators, descendant/child/adjacent/sibling combinators, selector
  lists, `:first-child`/`:last-child`/`:only-child`/`:root`. CSS custom properties with
  `var()` fallbacks and inheritance. `document.querySelectorAll` uses the same engine.
- `svg-core`: typed definitions. Linear and radial gradients (stops from attributes or
  stylesheet classes, `objectBoundingBox`/`userSpaceOnUse` units, `gradientTransform`,
  `spreadMethod`, `href` inheritance with cycle detection), clip paths built as detached scene
  nodes with `clip-rule`, and raw passthrough for patterns, masks, markers and filters.
  References to missing definitions are replaced by their fallback paint and reported once.
- `svg-core`: `<use>` expansion. The referenced element (any element by id, including
  in-tree groups) is rebuilt under a group carrying the use's style and
  `transform × translate(x, y)`; `<symbol>` viewBoxes are mapped onto the use's width and
  height with `preserveAspectRatio`. Clones never claim ids; cycles, missing and
  non-renderable targets are reported.
- `svg-core`: style batching in the render planner (on by default). Opaque, same-styled
  static shapes are merged into one path with local transforms flattened and stroke metrics
  scaled, even when other styles are interleaved between them, as long as nothing painted in
  between overlaps them; every batch is emitted where its first shape was, so the picture is
  unchanged. Filled shapes have their
  winding normalized so nonzero unions stay exact, fill-and-stroke shapes only merge when they
  do not overlap, and translucent, even-odd, dashed, paint-server, clipped, masked, filtered
  and non-scaling-stroke shapes are left individual. `RenderPlan` reports `batchCount` and
  `mergedShapes`.
- `svg-core`: hit testing. `document.elementsAt(point, options)` returns the leaf nodes under
  a point in document coordinates, topmost first, using a spatial index over world bounds
  and exact geometry (fill rule, stroke bands, nested transforms, world-unit tolerance).
  `painted` mode follows SVG pointer semantics; `geometry` mode treats unfilled outlines as
  hit inside. Also `nodeContainsPoint`, `shapeContainsPoint`, `flattenPath`, `findAncestor`
  and `SpatialIndex`.
- `svg-core`: SVG emitter (`toSvgString`, `planToSvgString`) producing standalone SVG from the
  scene graph or from a render plan; JSON intermediate representation
  (`serializeDocument` / `deserializeDocument`) for caching and server-side normalization;
  `svg-core` CLI with `inspect`, `plan` and `normalize` commands; `<switch>` picks the first
  renderable branch (skips `foreignObject`, required extensions and non-English languages),
  which makes draw.io exports render their text labels.
- Conformance: a resvg round-trip test renders every synthetic fixture three ways (original,
  normalized SVG, batched plan) and compares pixels. Three editor-style fixtures added
  (Inkscape layers, Figma clip and mask, draw.io diagram). `npm run bench` times parse and
  plan on generated 1k/10k/50k element grids.
- Packages now build to CommonJS so Node (CLI, servers, tests) loads them as well as Metro.
- Example app upgraded to Expo SDK 57 (React Native 0.86, React 19.2, react-native-svg 15.15)
  so it runs in the current Expo Go; the renderer's dev dependencies follow the same versions.
- `svg-renderer`: renders `<Defs>` with gradients, clip paths and passthrough definitions.
  Bounding-box gradient coordinates are emitted as percentages because react-native-svg
  reads plain numbers as absolute lengths.

- Monorepo scaffold: `packages/core` (`svg-core`),
  `packages/react-native-svg` (`svg-renderer`), Expo example app, CI.
- `svg-core`: dependency-free XML tokenizer, transform parsing, path data parsing with exact
  bounding boxes (arcs converted to cubics), presentation-attribute and inline-style
  resolution with inheritance, document builder producing a typed scene graph, pass-through
  render planner, minimal `querySelectorAll`, warnings for unsupported features.
- `svg-renderer`: `<SvgRenderer>` rendering a render plan through `react-native-svg`.
- Synthetic fixtures and a generator for 1k / 10k / 50k element benchmark files.
- Design document (`docs/DESIGN.md`).
