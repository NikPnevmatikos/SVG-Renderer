import { createDefaultStyle, parseSvg, type PlanOptions } from 'svg-core';
import {
  createChildrenBuilder,
  matrixToTransform,
  paintToString,
  planToChildren,
  planToTree,
  styleToProps,
  type ElementDesc,
} from './mapping';

const tree = (
  xml: string,
  options?: { width?: number | string; height?: number | string },
  planOptions?: PlanOptions
): ElementDesc => {
  const doc = parseSvg(xml);
  return planToTree(planOptions ? doc.plan(planOptions) : doc.plan(), doc, options);
};

describe('styleToProps', () => {
  it('emits only non-default props', () => {
    expect(styleToProps(createDefaultStyle())).toEqual({ fill: 'black' });
  });

  it('emits stroke props only when there is a stroke', () => {
    const style = createDefaultStyle();
    style.fill = { type: 'none' };
    style.stroke = { type: 'color', value: '#333' };
    style.strokeWidth = 2;
    style.strokeLinecap = 'round';
    style.strokeDasharray = [4, 2];
    style.opacity = 0.5;
    style.clipPath = 'clip';
    expect(styleToProps(style)).toEqual({
      fill: 'none',
      stroke: '#333',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeDasharray: [4, 2],
      opacity: 0.5,
      clipPath: 'url(#clip)',
    });
  });

  it('formats paints and transforms', () => {
    expect(paintToString({ type: 'ref', id: 'g', fallback: 'red' })).toBe('url(#g)');
    expect(matrixToTransform([1, 0, 0, 1, 0, 0])).toBeUndefined();
    expect(matrixToTransform([2, 0, 0, 2, 10, 5])).toBe('matrix(2 0 0 2 10 5)');
  });
});

describe('planToChildren', () => {
  it('gives the children of the tree, whatever region and size the root shows', () => {
    const doc = parseSvg(`
      <svg viewBox="0 0 10 10">
        <defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>
        <rect id="a" width="4" height="4" fill="url(#g)"/>
        <g opacity="0.5"><circle cx="5" cy="5" r="1"/></g>
      </svg>`);
    const plan = doc.plan();
    const children = planToChildren(plan, doc);
    expect(children.map((child) => child.type)).toEqual(['Defs', 'Rect', 'G']);
    expect(planToTree(plan, doc).children).toEqual(children);
    expect(planToTree(plan, doc, { width: 300, height: 200, viewBox: { x: 2, y: 2, width: 4, height: 4 } }).children).toEqual(children);
  });

  it('applies overrides', () => {
    const doc = parseSvg('<svg viewBox="0 0 10 10"><rect id="a" width="4" height="4"/><rect id="b" x="5" width="4" height="4"/></svg>');
    const a = doc.getElementById('a');
    if (!a) throw new Error('missing node');
    const plan = doc.plan({ interactive: (node) => node.id === 'a' });
    const children = planToChildren(plan, doc, new Map([[a, { fill: { type: 'color', value: 'lime' } }]]));
    expect(children.find((child) => child.props.id === 'a')?.props.fill).toBe('lime');
  });
});

describe('createChildrenBuilder', () => {
  const doc = parseSvg(`
    <svg viewBox="0 0 30 10">
      <defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>
      <rect id="a" width="4" height="4" fill="url(#g)"/>
      <g id="left" opacity="0.5"><rect id="b" x="5" width="4" height="4"/><rect id="c" x="10" width="4" height="4"/></g>
      <g id="right" opacity="0.5"><rect id="d" x="15" width="4" height="4"/></g>
      <text id="t" x="20" y="5">hi</text>
    </svg>`);
  const ids = new Set(['a', 'b', 'c', 'd']);
  const plan = doc.plan({ interactive: (node) => node.id !== undefined && ids.has(node.id) });
  const node = (id: string) => {
    const found = doc.getElementById(id);
    if (!found) throw new Error(`missing ${id}`);
    return found;
  };
  const lime = { fill: { type: 'color' as const, value: 'lime' } };
  const findIn = (list: ElementDesc[], id: string): ElementDesc | undefined => {
    for (const desc of list) {
      if (desc.props.id === id) return desc;
      const inside = findIn(desc.children, id);
      if (inside) return inside;
    }
    return undefined;
  };
  const byId = (list: ElementDesc[], id: string): ElementDesc => {
    const found = findIn(list, id);
    if (!found) throw new Error(`no description for ${id}`);
    return found;
  };

  it('describes the plan like planToChildren', () => {
    const overrides = new Map([[node('b'), lime]]);
    expect(createChildrenBuilder(plan, doc)()).toEqual(planToChildren(plan, doc));
    expect(createChildrenBuilder(plan, doc)(overrides)).toEqual(planToChildren(plan, doc, overrides));
    expect(planToChildren(plan, doc).map((desc) => desc.type)).toEqual(['Defs', 'Rect', 'G', 'G', 'Text']);
  });

  it('returns the same list while nothing changes', () => {
    const describe = createChildrenBuilder(plan, doc);
    const first = describe();
    expect(describe()).toBe(first);
    expect(describe(new Map())).toBe(first);
    const overrides = new Map([[node('b'), lime]]);
    const restyled = describe(overrides);
    expect(restyled).not.toBe(first);
    // Another map holding the same override objects changes nothing.
    expect(describe(new Map(overrides))).toBe(restyled);
  });

  it('keeps every description an override change does not touch', () => {
    const describe = createChildrenBuilder(plan, doc);
    const before = describe();
    const after = describe(new Map([[node('b'), lime]]));

    expect(byId(after, 'b').props.fill).toBe('lime');
    expect(byId(after, 'b')).not.toBe(byId(before, 'b'));
    // The group around the restyled element is new, its other child is not.
    expect(byId(after, 'left')).not.toBe(byId(before, 'left'));
    expect(byId(after, 'c')).toBe(byId(before, 'c'));
    // Everything else, the definitions included, is the very same object.
    expect(after[0]).toBe(before[0]);
    for (const id of ['a', 'right', 'd', 't']) expect(byId(after, id)).toBe(byId(before, id));
    expect(after.map((desc) => desc.key)).toEqual(before.map((desc) => desc.key));
  });

  it('goes back to the plain description when an override is removed', () => {
    const describe = createChildrenBuilder(plan, doc);
    const plain = describe();
    const plainB = { ...byId(plain, 'b') };
    describe(new Map([[node('b'), lime]]));
    const moved = describe(new Map([[node('d'), lime]]));
    expect(byId(moved, 'b')).toEqual(plainB);
    expect(byId(moved, 'd').props.fill).toBe('lime');
    expect(byId(moved, 'a')).toBe(byId(plain, 'a'));
    expect(describe()).toEqual(planToChildren(plan, doc));
  });
});

describe('planToTree', () => {
  it('builds the root Svg with viewBox and sizing', () => {
    const root = tree('<svg viewBox="0 0 100 50"/>', { width: 200 });
    expect(root.type).toBe('Svg');
    expect(root.props).toEqual({
      width: 200,
      height: '100%',
      viewBox: '0 0 100 50',
      preserveAspectRatio: 'xMidYMid meet',
    });
    expect(root.children).toEqual([]);
  });

  it('falls back to content bounds when there is no viewBox', () => {
    const root = tree('<svg><rect x="5" y="5" width="10" height="20"/></svg>');
    expect(root.props.viewBox).toBe('5 5 10 20');
  });

  it('maps shapes with resolved style, ids and transforms', () => {
    const root = tree(`
      <svg viewBox="0 0 10 10">
        <g fill="red" stroke="blue" stroke-width="0.5">
          <rect id="r" x="1" y="2" width="3" height="4" rx="1" transform="translate(1 1)"/>
          <circle cx="1" cy="1" r="1" fill="none"/>
          <polygon points="0 0 1 0 1 1"/>
          <line x1="0" y1="0" x2="1" y2="1" stroke-dasharray="1 2"/>
        </g>
      </svg>`);
    const [rect, circle, polygon, line] = root.children;
    expect(rect).toEqual({
      type: 'Rect',
      key: 'u0',
      children: [],
      props: {
        fill: 'red',
        stroke: 'blue',
        strokeWidth: 0.5,
        id: 'r',
        transform: 'matrix(1 0 0 1 1 1)',
        x: 1,
        y: 2,
        width: 3,
        height: 4,
        rx: 1,
        ry: 1,
      },
    });
    expect(circle?.type).toBe('Circle');
    expect(circle?.props.fill).toBe('none');
    expect(polygon?.props.points).toBe('0,0 1,0 1,1');
    expect(line?.props.strokeDasharray).toEqual([1, 2]);
  });

  it('nests groups that need a wrapper and flattens the rest', () => {
    const root = tree(`
      <svg viewBox="0 0 10 10">
        <g><g opacity="0.5" transform="scale(2)"><rect width="1" height="1"/></g></g>
      </svg>`);
    expect(root.children).toHaveLength(1);
    const group = root.children[0]!;
    expect(group.type).toBe('G');
    expect(group.props).toEqual({ opacity: 0.5, transform: 'matrix(2 0 0 2 0 0)' });
    expect(group.children[0]?.type).toBe('Rect');
  });

  it('maps text with tspans and single-run text', () => {
    const root = tree(`
      <svg viewBox="0 0 10 10" font-family="Arial, Helvetica" font-size="12">
        <text x="1" y="2" text-anchor="middle">plain</text>
        <text x="1" y="2">a <tspan dx="1" fill="red" font-weight="bold">b</tspan></text>
      </svg>`);
    const [plain, rich] = root.children;
    expect(plain).toEqual({
      type: 'Text',
      key: 'u0',
      children: [],
      text: 'plain',
      props: { fill: 'black', fontSize: 12, fontFamily: 'Arial', textAnchor: 'middle', x: 1, y: 2 },
    });
    expect(rich?.children).toHaveLength(2);
    expect(rich?.children[0]).toMatchObject({ type: 'TSpan', text: 'a ', props: {} });
    expect(rich?.children[1]).toMatchObject({
      type: 'TSpan',
      text: 'b',
      props: { dx: 1, fill: 'red', fontWeight: 'bold', fontSize: 12, fontFamily: 'Arial' },
    });
  });

  it('emits Defs with gradients, clip paths and raw passthrough definitions', () => {
    const root = tree(`
      <svg viewBox="0 0 10 10">
        <defs>
          <linearGradient id="g" x1="0" x2="1" y2="0.5"><stop offset="0.5" stop-color="red" stop-opacity="0.5"/></linearGradient>
          <radialGradient id="rg" gradientUnits="userSpaceOnUse" cx="5" cy="5" r="4"><stop offset="0" stop-color="blue"/></radialGradient>
          <clipPath id="c"><rect width="4" height="4" clip-rule="evenodd"/></clipPath>
          <pattern id="p" width="2" height="2" patternUnits="userSpaceOnUse" style="fill: none"><circle r="1" fill="#000"/></pattern>
        </defs>
        <rect width="10" height="10" fill="url(#g)" clip-path="url(#c)"/>
      </svg>`);
    const defs = root.children[0]!;
    expect(defs.type).toBe('Defs');
    const [g, rg, c, p] = defs.children;
    // objectBoundingBox fractions become percentages; react-native-svg reads plain numbers as absolute.
    expect(g).toMatchObject({
      type: 'LinearGradient',
      props: { id: 'g', gradientUnits: 'objectBoundingBox', x1: '0%', y1: '0%', x2: '100%', y2: '50%' },
    });
    expect(g!.children[0]).toMatchObject({ type: 'Stop', props: { offset: 0.5, stopColor: 'red', stopOpacity: 0.5 } });
    expect(rg).toMatchObject({
      type: 'RadialGradient',
      props: { id: 'rg', gradientUnits: 'userSpaceOnUse', cx: 5, cy: 5, r: 4, fx: 5, fy: 5 },
    });
    expect(c).toMatchObject({ type: 'ClipPath', props: { id: 'c' } });
    expect(c!.children[0]).toMatchObject({ type: 'Rect', props: { clipRule: 'evenodd', width: 4, height: 4 } });
    expect(p).toMatchObject({
      type: 'Raw',
      component: 'Pattern',
      props: { id: 'p', width: '2', height: '2', patternUnits: 'userSpaceOnUse', fill: 'none' },
    });
    expect(p!.children[0]).toMatchObject({ type: 'Raw', component: 'Circle', props: { r: '1', fill: '#000' } });
    const rect = root.children[1]!;
    expect(rect.props.fill).toBe('url(#g)');
    expect(rect.props.clipPath).toBe('url(#c)');
  });

  it('renders batches as single paths with the shared style', () => {
    const root = tree(`
      <svg viewBox="0 0 10 10">
        <rect width="2" height="2" fill="#123" stroke="#456" stroke-width="0.5"/>
        <rect x="4" width="2" height="2" fill="#123" stroke="#456" stroke-width="0.5"/>
        <circle cx="8" cy="8" r="1" fill="red"/>
      </svg>`);
    expect(root.children.map((c) => c.type)).toEqual(['Path', 'Circle']);
    expect(root.children[0]).toMatchObject({
      type: 'Path',
      props: { fill: '#123', stroke: '#456', strokeWidth: 0.5, d: 'M0 0L2 0L2 2L0 2ZM4 0L6 0L6 2L4 2Z' },
    });
  });

  it('re-serializes malformed paths and maps images', () => {
    const root = tree(
      `
      <svg viewBox="0 0 10 10">
        <path d="M0 0 L5 5 L"/>
        <path d="M0 0h5v5z"/>
        <image href="https://example.com/a.png" width="4" height="4" opacity="0.5"/>
      </svg>`,
      undefined,
      { batching: false }
    );
    expect(root.children[0]?.props.d).toBe('M0 0L5 5');
    expect(root.children[1]?.props.d).toBe('M0 0h5v5z');
    expect(root.children[2]).toMatchObject({
      type: 'Image',
      props: { href: { uri: 'https://example.com/a.png' }, x: 0, y: 0, width: 4, height: 4, opacity: 0.5 },
    });
  });
});
