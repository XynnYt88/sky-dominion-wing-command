import type { Quality } from './data';
export const PROP_BUDGET: Record<Quality, number> = { low: 18, medium: 36, high: 65, ultra: 90 };
export function propHeight(id: string) { return id === 'palm' ? 90 : id === 'shrubs' ? 8 : id === 'daisies' ? 3 : id === 'city' ? 1100 : 65; }
export function normalizeScale(id: string, size: number, dimensions: { x: number; y: number; z: number }) {
  return size / Math.max(0.001, id === 'city' ? Math.max(dimensions.x, dimensions.z) : dimensions.y);
}