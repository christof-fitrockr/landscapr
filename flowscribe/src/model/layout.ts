import { graphlib, layout as dagreLayout } from '@dagrejs/dagre';
import type { Position, Step } from './types';

export const NODE_SIZE: Record<Step['type'], { w: number; h: number }> = {
  start: { w: 56, h: 56 },
  end: { w: 56, h: 56 },
  task: { w: 200, h: 72 },
  subprocess: { w: 200, h: 72 },
  decision: { w: 84, h: 84 },
  parallel: { w: 56, h: 56 },
  join: { w: 56, h: 56 },
};

/** top-left positions for all steps, laid out top to bottom */
export function autoLayout(steps: Step[]): Record<string, Position> {
  const g = new graphlib.Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 50, ranksep: 60, marginx: 20, marginy: 20 });
  g.setDefaultEdgeLabel(() => ({}));
  const ids = new Set(steps.map((s) => s.id));
  for (const s of steps) {
    const { w, h } = NODE_SIZE[s.type] ?? NODE_SIZE.task;
    g.setNode(s.id, { width: w, height: h });
  }
  for (const s of steps) for (const l of s.next ?? []) if (ids.has(l.to)) g.setEdge(s.id, l.to);
  dagreLayout(g);
  clearStraightEdges(g, steps);
  const out: Record<string, Position> = {};
  for (const s of steps) {
    const n = g.node(s.id) as { x: number; y: number; width: number; height: number };
    // centre all node kinds on the same axis
    out[s.id] = [Math.round(n.x - n.width / 2), Math.round(n.y - n.height / 2)];
  }
  return out;
}

type Box = { x: number; y: number; width: number; height: number };

/**
 * The diagram draws a vertical edge as a straight line between two aligned
 * steps, while dagre routes it around the steps in between. Move such steps
 * aside, so a skipping branch (e.g. "nein" past an extra approval) stays visible.
 */
function clearStraightEdges(g: graphlib.Graph, steps: Step[]) {
  const ids = new Set(steps.map((s) => s.id));
  const box = (id: string) => g.node(id) as Box;
  for (const s of steps) {
    for (const l of s.next ?? []) {
      if (!ids.has(l.to)) continue;
      const a = box(s.id);
      const b = box(l.to);
      if (Math.abs(a.x - b.x) > 10 || b.y <= a.y) continue;
      for (const other of steps) {
        if (other.id === s.id || other.id === l.to) continue;
        const n = box(other.id);
        const top = n.y - n.height / 2;
        const bottom = n.y + n.height / 2;
        const left = n.x - n.width / 2;
        const right = n.x + n.width / 2;
        if (top > a.y && bottom < b.y && left < a.x + 24 && right > a.x - 24) {
          n.x += n.x >= a.x ? a.x + 40 - left : -(right - (a.x - 40));
        }
      }
    }
  }
}

/** stored positions, with a dagre layout filling the gaps */
export function positionsFor(steps: Step[], stored: Record<string, Position> | undefined): Record<string, Position> {
  const missing = steps.some((s) => !stored?.[s.id]);
  if (!missing) return stored!;
  const auto = autoLayout(steps);
  return { ...auto, ...Object.fromEntries(Object.entries(stored ?? {}).filter(([id]) => id in auto)) };
}
