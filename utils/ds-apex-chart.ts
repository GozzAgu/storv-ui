/**
 * ApexCharts needs literal colours, so design-system charts read them from the `--s-*`
 * tokens at runtime and merge them over each chart's own options.
 */
export interface DsChartPalette {
  accent: string
  /** Body text colour, for monochrome series. */
  ink: string
  success: string
  warning: string
  info: string
  muted: string
  grid: string
  surface: string
  font: string
}

export const DS_CHART_PALETTE_FALLBACK: DsChartPalette = {
  accent: '#3d63f2',
  ink: '#0a0a0a',
  success: '#067647',
  warning: '#b54708',
  info: '#175cd3',
  muted: '#667085',
  grid: '#e4e7ec',
  surface: '#f2f4f7',
  font: "'Albert Sans Variable', 'Albert Sans', sans-serif",
}

export function readDsChartPalette(
  fallback: DsChartPalette = DS_CHART_PALETTE_FALLBACK
): DsChartPalette {
  if (typeof document === 'undefined') return fallback
  const style = getComputedStyle(document.documentElement)
  const read = (name: string, value: string) => style.getPropertyValue(name).trim() || value
  // ApexCharts only reads solid `#rrggbb` / `rgb(r,g,b)`; a token may be `rgb(r g b / a)`,
  // `transparent` or `color-mix(…)`, which crash its colour parser — so normalise every colour
  // to a solid hex (falling back when it can't be parsed) before it reaches the chart.
  const color = (name: string, value: string) => solidColor(read(name, value), value)
  return {
    accent: color('--s-accent', fallback.accent),
    ink: color('--s-text', fallback.ink),
    success: color('--s-success', fallback.success),
    warning: color('--s-warning', fallback.warning),
    info: color('--s-info', fallback.info),
    muted: color('--s-text-muted', fallback.muted),
    // `--s-line` is a solid rule colour; `--s-border` is a translucent hairline ApexCharts can't read.
    grid: color('--s-line', fallback.grid),
    surface: color('--s-surface-2', fallback.surface),
    font: read('--s-font-sans', fallback.font),
  }
}

const GREEN_SERIES = new Set(['#059669', '#34d399'])
const AMBER_SERIES = new Set(['#b45309', '#fbbf24'])

/** A CSS colour as [r, g, b], for `#rgb`, `#rrggbb` and `rgb()` in either syntax; else null. */
function parseRgb(color: string): [number, number, number] | null {
  const c = color.trim()
  let m = /^#([0-9a-f]{3})$/i.exec(c)
  if (m) return [...m[1]!].map((d) => parseInt(d + d, 16)) as [number, number, number]
  m = /^#([0-9a-f]{6})$/i.exec(c)
  if (m) {
    const v = parseInt(m[1]!, 16)
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(c)
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null
}

const toHex = (rgb: [number, number, number]) =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/** `color` as a solid `#rrggbb` ApexCharts can read, or `fallback` when it can't be parsed. */
export function solidColor(color: string, fallback: string): string {
  const rgb = parseRgb(color)
  return rgb ? toHex(rgb) : fallback
}

/**
 * A solid `#rrggbb` part way from `base` to `color` (0 = base, 1 = color), for heatmap steps.
 * ApexCharts only reads `#rrggbb` and `rgb(r,g,b)`: `rgb(r g b / a)` crashes it.
 */
export function mixColor(color: string, base: string, amount: number): string {
  const a = parseRgb(color) ?? parseRgb(HEATMAP_ACCENT)!
  const b = parseRgb(base) ?? parseRgb(HEATMAP_BASE)!
  const t = Math.min(1, Math.max(0, amount))
  return toHex([0, 1, 2].map((i) => b[i]! + (a[i]! - b[i]!) * t) as [number, number, number])
}

const HEATMAP_ACCENT = '#3d63f2'
const HEATMAP_BASE = '#e9edf5'

function seriesColors(original: unknown, palette: DsChartPalette): string[] {
  const list = Array.isArray(original) ? original.map((c) => String(c).toLowerCase()) : []
  if (list.length > 1) {
    return [palette.accent, palette.info, palette.success, palette.warning, palette.muted]
  }
  const only = list[0] ?? ''
  if (GREEN_SERIES.has(only)) return [palette.success]
  if (AMBER_SERIES.has(only)) return [palette.warning]
  return [palette.accent]
}

function withLabelColor(axis: unknown, color: string): unknown {
  if (!axis || typeof axis !== 'object' || Array.isArray(axis)) return axis
  const record = axis as Record<string, unknown>
  const labels = (record.labels as Record<string, unknown>) ?? {}
  const style = (labels.style as Record<string, unknown>) ?? {}
  return { ...record, labels: { ...labels, style: { ...style, colors: color } } }
}

export function mergeDsApexChartTheme<T extends Record<string, unknown>>(
  options: T,
  palette: DsChartPalette
): T {
  const merged: Record<string, unknown> = { ...options }

  merged.chart = {
    ...((merged.chart as Record<string, unknown>) ?? {}),
    fontFamily: palette.font,
    foreColor: palette.muted,
  }
  merged.colors = seriesColors(merged.colors, palette)
  merged.grid = { ...((merged.grid as Record<string, unknown>) ?? {}), borderColor: palette.grid }
  merged.xaxis = withLabelColor(merged.xaxis, palette.muted)
  merged.yaxis = withLabelColor(merged.yaxis, palette.muted)

  const plotOptions = merged.plotOptions as Record<string, any> | undefined
  const ranges = plotOptions?.heatmap?.colorScale?.ranges
  if (Array.isArray(ranges)) {
    const steps = ranges.length - 1
    merged.plotOptions = {
      ...plotOptions,
      heatmap: {
        ...plotOptions!.heatmap,
        colorScale: {
          ...plotOptions!.heatmap.colorScale,
          ranges: ranges.map((range: Record<string, unknown>, index: number) => ({
            ...range,
            color:
              index === 0
                ? solidColor(palette.surface, HEATMAP_BASE)
                : mixColor(palette.accent, palette.surface, steps > 0 ? index / steps : 1),
          })),
        },
      },
    }
  }

  return merged as T
}
