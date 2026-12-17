export type PropertyGroup = 'size' | 'spacing' | 'layout' | 'appearance';
export type Editor = { kind: 'length' | 'color' | 'css' } | { kind: 'choice'; options: readonly string[] };

type Property = { group: PropertyGroup } & Editor;

export const designProperties = {
  width: { group: 'size', kind: 'length' },
  height: { group: 'size', kind: 'length' },
  'max-width': { group: 'size', kind: 'length' },
  'min-height': { group: 'size', kind: 'length' },
  padding: { group: 'spacing', kind: 'length' },
  margin: { group: 'spacing', kind: 'length' },
  gap: { group: 'spacing', kind: 'length' },
  display: { group: 'layout', kind: 'choice', options: ['block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'contents', 'none'] },
  'flex-direction': { group: 'layout', kind: 'choice', options: ['row', 'column', 'row-reverse', 'column-reverse'] },
  'align-items': { group: 'layout', kind: 'choice', options: ['normal', 'stretch', 'start', 'center', 'end', 'baseline', 'flex-start', 'flex-end'] },
  'justify-content': { group: 'layout', kind: 'choice', options: ['normal', 'start', 'center', 'end', 'space-between', 'space-around', 'space-evenly', 'flex-start', 'flex-end'] },
  'grid-template-columns': { group: 'layout', kind: 'css' },
  'border-radius': { group: 'appearance', kind: 'length' },
  'background-color': { group: 'appearance', kind: 'color' },
  'color': { group: 'appearance', kind: 'color' },
  'font-size': { group: 'appearance', kind: 'length' },
} as const satisfies Record<string, Property>;

export type DesignProperty = keyof typeof designProperties;
export const propertyGroups: PropertyGroup[] = ['size', 'spacing', 'layout', 'appearance'];

export const lengthUnits = ['px', 'rem', 'em', '%', 'vw', 'vh'] as const;
type LengthUnit = (typeof lengthUnits)[number];

export function parseLength(value: string): { amount: number; unit: LengthUnit } | undefined {
  const match = /^(-?(?:\d+(?:\.\d+)?|\.\d+))([a-z%]*)$/i.exec(value.trim());
  if (!match) return;
  const amount = Number(match[1]);
  const unit = lengthUnits.find(item => item === match[2]) ?? (amount === 0 && !match[2] ? 'px' : undefined);
  if (unit && Number.isFinite(amount)) return { amount, unit };
}

export function colorSwatch(value: string): string {
  const color = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(color)) return color;
  if (/^#[0-9a-f]{3}$/.test(color)) return `#${[...color.slice(1)].map(digit => digit.repeat(2)).join('')}`;
  // getComputedStyle serializes legacy sRGB colors as rgb() or rgba().
  const rgb = /^rgba?\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})(?:,\s*[\d.]+)?\s*\)$/.exec(color);
  if (!rgb) return '#000000';
  return `#${rgb.slice(1, 4).map(channel => Math.min(255, Number(channel)).toString(16).padStart(2, '0')).join('')}`;
}
