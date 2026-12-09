// Place search with Photon (photon.komoot.io): free, no API key, OpenStreetMap data,
// and made for "search while typing" (Nominatim's usage rules forbid that).

const PHOTON_URL = 'https://photon.komoot.io'
const CAMEROON_BBOX = '8.4,1.6,16.2,13.1' // minLng,minLat,maxLng,maxLat (same box as the backend)

export type Place = {
  id: string
  name: string   // "Marché Mokolo"
  detail: string // "Yaoundé, Centre"
  lat: number
  lng: number
}

// The parts of a Photon answer we use (GeoJSON).
type PhotonFeature = {
  geometry: { coordinates: [number, number] } // [lng, lat] — GeoJSON puts longitude first!
  properties: {
    osm_id?: number
    name?: string
    street?: string
    housenumber?: string
    district?: string
    city?: string
    state?: string
  }
}

function toPlace(feature: PhotonFeature, index: number): Place {
  const p = feature.properties
  const street = [p.housenumber, p.street].filter(Boolean).join(' ')
  const name = p.name || street || p.city || p.state || '?'
  // "district, city, region" without repeats and without the name itself
  const parts = [p.district, p.city, p.state].filter((part): part is string => !!part && part !== name)
  const [lng, lat] = feature.geometry.coordinates

  return { id: `${p.osm_id ?? 'x'}-${index}`, name, detail: [...new Set(parts)].join(', '), lat, lng }
}

/** Places in Cameroon matching the text. `signal` lets us cancel an old search. */
export async function searchPlaces(text: string, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ q: text, limit: '6', lang: 'fr', bbox: CAMEROON_BBOX })
  const response = await fetch(`${PHOTON_URL}/api/?${params}`, { signal })
  if (!response.ok) return []
  const data: { features: PhotonFeature[] } = await response.json()
  return data.features.map(toPlace)
}

/** The name of the place at a GPS point ("reverse geocoding"), or null. */
export async function placeName(lat: number, lng: number): Promise<string | null> {
  try {
    const params = new URLSearchParams({ lat: String(lat), lon: String(lng), lang: 'fr' })
    const response = await fetch(`${PHOTON_URL}/reverse?${params}`)
    if (!response.ok) return null
    const data: { features: PhotonFeature[] } = await response.json()
    if (data.features.length === 0) return null
    const place = toPlace(data.features[0], 0)
    return place.detail ? `${place.name}, ${place.detail}` : place.name
  } catch {
    return null // no internet: the parent types the place
  }
}
