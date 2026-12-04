import { wrapText } from './legend';
import type { Callout, PageInfo, Point } from './model';

export const CALLOUT_INK = '#245D4F';

export function calloutLayout(callout: Pick<Callout, 'target' | 'box' | 'text'>, page: PageInfo) {
  const { box, target, text } = callout;
  let scale = Math.min(1, page.width / 480, page.height / 260);
  const lines = wrapText(text.replace(/\r\n?/g, '\n'), 151, 12, 400);
  // Preserve explicit line breaks without letting a long note run off the sheet.
  scale = Math.min(scale, page.height * 0.45 / (lines.length * 16 + 12));
  const width = 167 * scale;
  const height = (lines.length * 16 + 12) * scale;
  const inset = 2 * scale;
  const x = Math.max(inset, Math.min(page.width - width - inset, box.x - width / 2));
  const y = Math.max(inset, Math.min(page.height - height - inset, box.y - height / 2));
  const bounds = { x, y, width, height };
  const gap = 9 * scale;

  // If clamping or editing puts the target under its box, move to the nearest clear side.
  if (target.x >= x - gap && target.x <= x + width + gap && target.y >= y - gap && target.y <= y + height + gap) {
    const alternatives = [
      { x: target.x + gap, y }, { x: target.x - width - gap, y },
      { x, y: target.y + gap }, { x, y: target.y - height - gap },
    ].filter(p => p.x >= inset && p.y >= inset && p.x + width + inset <= page.width && p.y + height + inset <= page.height);
    alternatives.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    Object.assign(bounds, alternatives[0]);
  }

  const center = { x: bounds.x + width / 2, y: bounds.y + height / 2 };
  const dx = target.x - center.x, dy = target.y - center.y;
  const edge = 1 / Math.max(Math.abs(dx) / (width / 2), Math.abs(dy) / (height / 2));
  const start = { x: center.x + dx * edge, y: center.y + dy * edge };
  const length = Math.hypot(start.x - target.x, start.y - target.y);
  const along = { x: (start.x - target.x) / length, y: (start.y - target.y) / length };
  const base = { x: target.x + along.x * 7 * scale, y: target.y + along.y * 7 * scale };
  const spread = 3 * scale;
  const arrow: Point[] = [target,
    { x: base.x - along.y * spread, y: base.y + along.x * spread },
    { x: base.x + along.y * spread, y: base.y - along.x * spread },
  ];
  return {
    ...bounds, center, start, target, arrow, size: 12 * scale, stroke: 1.25 * scale,
    lines: lines.map((text, i) => ({ text, x: bounds.x + 8 * scale, y: bounds.y + (19 + i * 16) * scale })),
  };
}
