// Nomes das paletas vêm de packages/tokens/palettes.json (copiado no build), não de texto fixo.
import palettesJson from './generated/palettes.json';
import type { Lang } from './i18n';

export interface PaletteInfo { id: string; name: Record<Lang, string> }
export const PALETTES: PaletteInfo[] = (palettesJson as { palettes: PaletteInfo[] }).palettes.map((p) => ({ id: p.id, name: p.name }));
export const DEFAULT_PALETTE: string = (palettesJson as { default: string }).default;
