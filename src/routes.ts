import type { Point } from './model';

/** A kind of route, such as cable tray. Saved in each project, like point types. */
export interface RouteType { id: string; label: string; color: string; dash: number[] }
/** An open line on the plan showing where containment or cabling runs. */
export interface Route { id: string; page: number; typeId: string; vertices: Point[]; notes?: string }

export const ROUTE_LIMITS = { label: 60, notes: 300, vertices: 2_000, types: 50 };
export const DEFAULT_ROUTE_TYPES: RouteType[] = [
  { id: 'trunking', label: 'Trunking', color: '#B45309', dash: [] },
  { id: 'tray', label: 'Cable tray', color: '#1D4ED8', dash: [8, 3] },
  { id: 'conduit', label: 'Conduit', color: '#6D28D9', dash: [2, 2] },
  { id: 'cable', label: 'Cable route', color: '#0F766E', dash: [6, 2, 2, 2] },
];
/** Route line width in PDF points. */
export const ROUTE_WIDTH = 2;
