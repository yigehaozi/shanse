import { geoBounds, geoContains } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import worldAtlas from 'world-atlas/countries-110m.json'
import { ISO_NUMERIC_TO_ALPHA2 } from '../utils/isoCountries'

export interface CountryFeature extends Feature<Geometry> {
  alpha2: string | null
  bounds: [[number, number], [number, number]]
}

export type CountryHitTester = (lonLat: [number, number]) => string | null

function inGeoBounds(
  lonLat: [number, number],
  bounds: [[number, number], [number, number]],
): boolean {
  const [lon, lat] = lonLat
  const [[lonMin, latMin], [lonMax, latMax]] = bounds
  if (lat < latMin || lat > latMax) return false
  return lonMin <= lonMax ? lon >= lonMin && lon <= lonMax : lon >= lonMin || lon <= lonMax
}

let cachedCountries: CountryFeature[] | null = null
let cachedTester: CountryHitTester | null = null

export function getWorldCountries(): CountryFeature[] {
  if (cachedCountries) return cachedCountries
  const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>
  const fc = feature(topo, topo.objects.countries) as unknown as FeatureCollection<Geometry>
  cachedCountries = fc.features.map(f => {
    const numId = f.id != null ? String(f.id).padStart(3, '0') : ''
    return {
      ...f,
      alpha2: ISO_NUMERIC_TO_ALPHA2[numId] ?? null,
      bounds: geoBounds(f),
    }
  })
  return cachedCountries
}

/**
 * 构建国家多边形精确命中测试器（仅在用户首次移入/点击地球或 Canvas 2D 降级时动态加载）。
 */
export function getCountryHitTester(): CountryHitTester {
  if (cachedTester) return cachedTester
  const countries = getWorldCountries()

  cachedTester = (lonLat: [number, number]) => {
    for (const country of countries) {
      if (country.alpha2 && inGeoBounds(lonLat, country.bounds) && geoContains(country, lonLat)) {
        return country.alpha2
      }
    }
    return null
  }
  return cachedTester
}
