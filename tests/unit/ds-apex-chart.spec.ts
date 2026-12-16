import { describe, expect, it } from 'vitest'
import {
  DS_CHART_PALETTE_FALLBACK as palette,
  mergeDsApexChartTheme,
  mixColor,
  solidColor,
} from '~/utils/ds-apex-chart'

describe('mergeDsApexChartTheme', () => {
  it('uses the accent for a single neutral series and keeps other options', () => {
    const merged = mergeDsApexChartTheme(
      { colors: ['#111827'], chart: { type: 'line', toolbar: { show: false } } },
      palette
    )
    expect(merged.colors).toEqual([palette.accent])
    expect(merged.chart).toMatchObject({
      type: 'line',
      toolbar: { show: false },
      fontFamily: palette.font,
    })
  })

  it('keeps green and amber series semantic', () => {
    expect(mergeDsApexChartTheme({ colors: ['#059669'] }, palette).colors).toEqual([
      palette.success,
    ])
    expect(mergeDsApexChartTheme({ colors: ['#fbbf24'] }, palette).colors).toEqual([
      palette.warning,
    ])
  })

  it('gives multi-series charts the full palette', () => {
    const merged = mergeDsApexChartTheme({ colors: ['#a', '#b', '#c'] }, palette)
    expect(merged.colors).toHaveLength(5)
    expect((merged.colors as string[])[0]).toBe(palette.accent)
  })

  it('recolours heatmap steps from the surface to the accent', () => {
    const merged = mergeDsApexChartTheme(
      {
        plotOptions: {
          heatmap: {
            colorScale: {
              ranges: [
                { from: 0, to: 0, color: '#eee' },
                { from: 1, to: 5, color: '#333' },
              ],
            },
          },
        },
      },
      palette
    ) as any
    const ranges = merged.plotOptions.heatmap.colorScale.ranges
    expect(ranges[0].color).toBe(solidColor(palette.surface, '#e9edf5'))
    expect(ranges[1].color).toBe(mixColor(palette.accent, palette.surface, 1))
    expect(ranges[1].from).toBe(1)
  })
})

describe('mixColor', () => {
  it('mixes to a solid hex that ApexCharts can read', () => {
    expect(mixColor('#143f8d', '#ffffff', 1)).toBe('#143f8d')
    expect(mixColor('#143f8d', '#ffffff', 0)).toBe('#ffffff')
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mixColor('rgb(0 0 0)', 'rgb(255, 255, 255)', 0.5)).toBe('#808080')
    expect(mixColor('#ffffff', 'oklch(0.2 0 0)', 1)).toBe('#ffffff')
    expect(solidColor('rgb(1 2 3 / 0.5)', '#000000')).toBe('#010203')
    expect(solidColor('color-mix(in srgb, red, blue)', '#e9edf5')).toBe('#e9edf5')
  })
})
