import type { legendLayout } from './legend';
import { pathData } from './model';
import { badgeBox, roundedRect } from './points';
import { HATCH_WIDTH, hatchPath, hatchSegments, patternFor } from './patterns';
import type { Category } from './model';
import { attributeLayout, commandsToPath, placeSymbol, type Placement, type SymbolAttributes, type SymbolDef } from './symbols';

/** A symbol in its colour, with optional attribute text round it. Shared by the plan, the legend and the library. */
export function SymbolGraphic({ symbol, placement, color, attributes, selected = false }: { symbol: SymbolDef; placement: Placement; color: string; attributes?: SymbolAttributes; selected?: boolean }) {
  const placed = placeSymbol(symbol, placement);
  return <g>
    {selected && <circle cx={placement.position.x} cy={placement.position.y} r={placed.radius * 1.25} fill="none" stroke="#245D4F" strokeOpacity={0.45} strokeWidth={placed.stroke * 4}/>}
    <circle cx={placement.position.x} cy={placement.position.y} r={placed.radius} fill="white" fillOpacity={0.001}/>
    {placed.paths.map((path, i) => <path key={i} d={commandsToPath(path.commands)} fill={path.fill ? color : 'none'} stroke={color} strokeWidth={placed.stroke} strokeLinejoin="round" strokeLinecap="round"/>)}
    {placed.texts.map((text, i) => <text key={`t${i}`} x={text.x} y={text.y} fontFamily="DM Sans, sans-serif" fontSize={text.size} fill={color} textAnchor={text.anchor}>{text.text}</text>)}
    {attributes && attributeLayout(attributes, placement).map((text, i) => <text key={`a${i}`} x={text.x} y={text.y} fontFamily="DM Sans, sans-serif" fontSize={text.size} fontWeight={600} fill={color} textAnchor={text.anchor}>{text.text}</text>)}
  </g>;
}

function swatchHatch(item: { x: number; y: number; width: number; height: number; category: Category }, categories: Category[]) {
  const { pattern, spacing } = patternFor(categories, item.category.id);
  const { x, y, width, height } = item;
  return hatchPath(hatchSegments([{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }], pattern, spacing * 0.6));
}

/** A placed point's badge: its code in a rounded box outlined in the type's colour. */
export function PointBadge({ text, x, y, size, color, selected = false }: { text: string; x: number; y: number; size: number; color: string; selected?: boolean }) {
  const box = badgeBox(text, x, y, size);
  return <g>
    {selected && <path d={pathData(roundedRect(box.x - box.stroke * 2.5, box.y - box.stroke * 2.5, box.width + box.stroke * 5, box.height + box.stroke * 5, box.height / 2 + box.stroke * 2.5))} fill="none" stroke="#245D4F" strokeWidth={box.stroke * 1.4}/>}
    <path d={pathData(roundedRect(box.x, box.y, box.width, box.height, box.height / 2))} fill="white" stroke={color} strokeWidth={box.stroke}/>
    <text x={box.textX} y={box.baseline} fontFamily="DM Sans, sans-serif" fontSize={box.fontSize} fontWeight={600} fill={color} textAnchor="middle">{text}</text>
  </g>;
}

export function NumberBadge({ x, y, radius, number, color }: { x: number; y: number; radius: number; number: number; color: string }) {
  const size = radius * (String(number).length === 1 ? 1.2 : String(number).length === 2 ? 1.05 : String(number).length === 3 ? 0.82 : 0.65);
  return <g>
    <circle cx={x} cy={y} r={radius} fill="white" stroke={color} strokeWidth={radius * 0.22}/>
    <text x={x} y={y + size * 0.34} fontFamily="DM Sans, sans-serif" fontSize={size} fontWeight={600} fill="#222222" textAnchor="middle">{number}</text>
  </g>;
}

export function LegendGraphic({ layout, categories, patterns }: { layout: ReturnType<typeof legendLayout>; categories: Category[]; patterns?: boolean }) {
  return <>
    <rect width={layout.width} height={layout.height} fill="white"/>
    <g transform={`scale(${layout.scale})`} fontFamily="DM Sans, sans-serif">
      {layout.items.map((item, i) => item.type === 'text'
        ? <text key={i} x={item.x} y={item.y} fontSize={item.size} fontWeight={item.weight} fill={item.color}>{item.text}</text>
        : item.type === 'number' ? <NumberBadge key={i} {...item}/>
        : item.type === 'badge' ? <PointBadge key={i} {...item}/>
        : item.type === 'symbol' ? <SymbolGraphic key={i} symbol={item.symbol} color={item.color} placement={{ position: { x: item.x, y: item.y }, size: item.size }}/>
        : item.type === 'line' ? <line key={i} x1={item.x} y1={item.y} x2={item.x + item.width} y2={item.y} stroke={item.color} strokeWidth={2} strokeDasharray={item.dash.join(' ') || undefined}/>
        : item.type === 'rule' ? <rect key={i} x={item.x} y={item.y} width={item.width} height={0.6} fill="#BBBBBB"/>
          : <g key={i}>
            <rect x={item.x} y={item.y} width={item.width} height={item.height} fill={item.category.color} fillOpacity={item.category.opacity} stroke={item.category.color} strokeWidth={1.4} rx={1}/>
            {patterns && <path d={swatchHatch(item, categories)} stroke={item.category.color} strokeWidth={HATCH_WIDTH * 0.6} fill="none"/>}
          </g>) }
    </g>
  </>;
}
