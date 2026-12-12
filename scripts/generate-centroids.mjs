#!/usr/bin/env node
/**
 * 构建/维护辅助脚本：从 world-atlas/countries-110m.json 与 isoCountries.ts
 * 预计算所有国家/地区的静态经纬度质心，输出至 src/utils/countryCentroids.ts，
 * 避免首屏 3D 地球打包 105 KB TopoJSON 与 d3-geo 运行时计算。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { geoCentroid } from 'd3-geo'
import { feature } from 'topojson-client'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const atlas = JSON.parse(
  readFileSync(resolve(root, 'node_modules/world-atlas/countries-110m.json'), 'utf8'),
)
const isoSource = readFileSync(resolve(root, 'src/utils/isoCountries.ts'), 'utf8')

// 剥离极简类型注解以在无转译环境下直接读取源表，保持单点事实来源
const jsSource = isoSource
  .replace(/export const (\w+)\s*:\s*[^=]+=/g, 'const $1 =')
  .concat('\nreturn { ISO_NUMERIC_TO_ALPHA2, EXTRA_CENTROIDS };')
const { ISO_NUMERIC_TO_ALPHA2, EXTRA_CENTROIDS } = new Function(jsSource)()

const round2 = value => Math.round(value * 100) / 100
const centroids = new Map()

for (const [code, coord] of Object.entries(EXTRA_CENTROIDS)) {
  centroids.set(code, [round2(coord[0]), round2(coord[1])])
}

const fc = feature(atlas, atlas.objects.countries)
for (const f of fc.features) {
  const numId = f.id != null ? String(f.id).padStart(3, '0') : ''
  const alpha2 = ISO_NUMERIC_TO_ALPHA2[numId]
  if (!alpha2) continue
  const [lon, lat] = geoCentroid(f)
  if (!Number.isNaN(lon) && !Number.isNaN(lat)) {
    centroids.set(alpha2, [round2(lon), round2(lat)])
  }
}

const sortedEntries = [...centroids.entries()].sort(([a], [b]) => a.localeCompare(b))
const lines = []
for (let i = 0; i < sortedEntries.length; i += 4) {
  const chunk = sortedEntries
    .slice(i, i + 4)
    .map(([code, [lon, lat]]) => `${code}: [${lon}, ${lat}]`)
    .join(', ')
  lines.push(`  ${chunk},`)
}

const output = `/**
 * 静态预计算的国家 / 地区质心坐标 [lon, lat]（由 scripts/generate-centroids.mjs 生成）。
 * 首屏 3D 地球仅加载本模块与 cobe，无需同步打包 105 KB world-atlas / d3-geo / topojson-client。
 */
export const COUNTRY_CENTROIDS: Readonly<Record<string, readonly [number, number]>> = {
${lines.join('\n')}
}

const DEG_TO_RAD = Math.PI / 180

/** 球面两点大圆角距离（弧度），替代 d3-geo 的 geoDistance 以保持核心地球包零依赖 */
export function angularDistance(
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  const lon1 = a[0] * DEG_TO_RAD
  const lat1 = a[1] * DEG_TO_RAD
  const lon2 = b[0] * DEG_TO_RAD
  const lat2 = b[1] * DEG_TO_RAD
  const dLat = (lat2 - lat1) / 2
  const dLon = (lon2 - lon1) / 2
  const sinLat = Math.sin(dLat)
  const sinLon = Math.sin(dLon)
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}
`

const targetPath = resolve(root, 'src/utils/countryCentroids.ts')
writeFileSync(targetPath, output, 'utf8')
console.log(`Generated ${sortedEntries.length} country centroids -> src/utils/countryCentroids.ts (${Buffer.byteLength(output)} bytes)`)
