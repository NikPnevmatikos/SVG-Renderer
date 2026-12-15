import * as React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import * as RNSVG from 'react-native-svg';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Image,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Polyline,
  RadialGradient,
  Rect,
  Stop,
  Text,
  TSpan,
} from 'react-native-svg';
import type { PlanOptions, Rect as DocumentRect, SvgDocument, SvgNode, SvgSource } from 'svg-core';
import {
  createChildrenBuilder,
  rootProps,
  type ElementDesc,
  type ElementType,
  type StyleOverride,
  type TreeOptions,
} from './mapping';
import { useSvgDocument } from './useSvgDocument';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyComponent = React.ComponentType<any>;

const COMPONENTS: Record<Exclude<ElementType, 'Raw'>, AnyComponent> = {
  Svg,
  G,
  Rect,
  Circle,
  Ellipse,
  Line,
  Polyline,
  Polygon,
  Path,
  Text,
  TSpan,
  Image,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  ClipPath,
};

function resolveComponent(desc: ElementDesc): AnyComponent | null {
  if (desc.type !== 'Raw') return COMPONENTS[desc.type];
  const candidate = (RNSVG as unknown as Record<string, unknown>)[desc.component ?? ''];
  return typeof candidate === 'function' || (typeof candidate === 'object' && candidate !== null)
    ? (candidate as AnyComponent)
    : null;
}

/**
 * Turn an element description into react-native-svg elements. Unknown passthrough elements
 * render nothing. `extraChildren` are appended inside the root element (in-SVG decorators).
 */
export function renderElementTree(
  desc: ElementDesc,
  extraProps?: Record<string, unknown>,
  extraChildren?: React.ReactNode
): React.ReactElement | null {
  return toElement(desc, (child) => renderElementTree(child), extraProps, extraChildren);
}

function toElement(
  desc: ElementDesc,
  renderChild: (child: ElementDesc) => React.ReactElement | null,
  extraProps?: Record<string, unknown>,
  extraChildren?: React.ReactNode
): React.ReactElement | null {
  const Component = resolveComponent(desc);
  if (!Component) return null;
  const props = extraProps ? { ...desc.props, ...extraProps } : desc.props;
  let children: React.ReactNode;
  if (desc.text !== undefined) children = desc.text;
  else if (desc.children.length > 0 || extraChildren !== undefined) {
    const rendered: React.ReactNode[] = desc.children.map(renderChild).filter((child) => child !== null);
    if (extraChildren !== undefined) rendered.push(extraChildren);
    children = rendered;
  }
  return React.createElement(Component, { key: desc.key, ...props }, children);
}

type ElementCache = WeakMap<ElementDesc, React.ReactElement | null>;

/** `renderElementTree` that remembers what it made: the same description gives the same element. */
function cachedElement(desc: ElementDesc, cache: ElementCache): React.ReactElement | null {
  const known = cache.get(desc);
  if (known !== undefined) return known;
  const element = toElement(desc, (child) => cachedElement(child, cache));
  cache.set(desc, element);
  return element;
}

export { useSvgDocument } from './useSvgDocument';
export type { UseSvgDocumentResult } from './useSvgDocument';

export interface SvgRendererProps {
  source: SvgSource;
  width?: number | string;
  height?: number | string;
  style?: StyleProp<ViewStyle>;
  /** Forwarded to `document.plan()`. */
  planOptions?: PlanOptions;
  /** Render only this document-space region, stretched onto `width × height`. */
  viewBox?: DocumentRect;
  /** Per-node style overrides, e.g. a selection highlight. Overridden nodes should be marked interactive in `planOptions`. */
  overrides?: ReadonlyMap<SvgNode, StyleOverride>;
  /** react-native-svg elements appended inside the root `<Svg>`, in document coordinates. */
  children?: React.ReactNode;
  /** Called once per parsed or received document. */
  onDocument?: (document: SvgDocument) => void;
  /** Called when fetching or parsing fails. Nothing is rendered in that case. */
  onError?: (error: Error) => void;
  /** Rendered while a remote source loads or after an error. */
  fallback?: React.ReactNode;
}

export function SvgRenderer({
  source,
  width,
  height,
  style,
  planOptions,
  viewBox,
  overrides,
  children,
  onDocument,
  onError,
  fallback = null,
}: SvgRendererProps): React.ReactElement | null {
  const { document, error } = useSvgDocument(source);

  const reportedDocument = React.useRef<SvgDocument | null>(null);
  React.useEffect(() => {
    if (document && reportedDocument.current !== document) {
      reportedDocument.current = document;
      onDocument?.(document);
    }
  }, [document, onDocument]);

  const reportedError = React.useRef<Error | null>(null);
  React.useEffect(() => {
    if (error && reportedError.current !== error) {
      reportedError.current = error;
      onError?.(error);
    }
  }, [error, onError]);

  // Three steps, each redone only when its own inputs change. A viewer shows another region
  // after every gesture and re-renders for reasons that never touch the drawing; neither may
  // cost a pass over every shape.
  const plan = React.useMemo(() => {
    if (!document) return null;
    return planOptions ? document.plan(planOptions) : document.plan();
  }, [document, planOptions]);

  // The drawing itself: every element under the root. Size and viewBox are not inputs, and
  // React skips an element it is handed again unchanged, so a render that keeps the plan and
  // the overrides leaves every shape alone.
  //
  // New overrides (a tap selects an element) do not start over either. The builder describes
  // the drawing again but hands back the same descriptions for everything the change did not
  // touch, and the cache turns the same description into the same element. Such a render then
  // costs the elements it restyles and the groups around them, not the whole drawing.
  const drawing = React.useMemo(() => {
    if (!document || !plan) return null;
    const cache: ElementCache = new WeakMap();
    return { describe: createChildrenBuilder(plan, document), cache };
  }, [document, plan]);

  const content = React.useMemo(() => {
    if (!drawing) return null;
    return drawing
      .describe(overrides)
      .map((child) => cachedElement(child, drawing.cache))
      .filter((child) => child !== null);
  }, [drawing, overrides]);

  const root = React.useMemo(() => {
    if (!document) return null;
    const options: TreeOptions = {};
    if (width !== undefined) options.width = width;
    if (height !== undefined) options.height = height;
    if (viewBox !== undefined) options.viewBox = viewBox;
    return rootProps(document, options);
  }, [document, width, height, viewBox]);

  if (!content || !root) return <>{fallback}</>;
  return React.createElement(COMPONENTS.Svg, style ? { ...root, style } : root, content, children);
}
