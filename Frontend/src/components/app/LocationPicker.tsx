import { useEffect } from 'react'
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

export type LatLng = { lat: number; lng: number }

type LocationPickerProps = {
  value: LatLng | null
  onChange: (value: LatLng) => void
}

// Listens to clicks on the map (must be INSIDE <MapContainer>).
function ClickToPick({ onChange }: { onChange: (value: LatLng) => void }) {
  useMapEvents({
    click: (event) => onChange({ lat: Number(event.latlng.lat.toFixed(7)), lng: Number(event.latlng.lng.toFixed(7)) }),
  })
  return null
}

// When the point changes from outside (a place chosen in the search field), move the map there.
function FlyTo({ value }: { value: LatLng | null }) {
  const map = useMap()
  useEffect(() => {
    if (value) map.flyTo([value.lat, value.lng], Math.max(map.getZoom(), 15), { duration: 0.6 })
  }, [map, value])
  return null
}

/** A small map to confirm (or adjust with a click) the place where the child was last seen. */
export default function LocationPicker({ value, onChange }: LocationPickerProps) {
  const center: [number, number] = value ? [value.lat, value.lng] : [3.848, 11.502] // Yaoundé

  return (
    // isolate = the map gets its own layer, so its +/- buttons (z-index 1000) stay under the sticky header
    <div className="isolate">
      {/* scrollWheelZoom off: in a long form, the mouse wheel must scroll the PAGE, not zoom the map */}
      <MapContainer center={center} zoom={value ? 15 : 12} scrollWheelZoom={false} className="h-56 w-full rounded-lg border-2 border-teal-deep">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickToPick onChange={onChange} />
        <FlyTo value={value} />
        {value && (
          <CircleMarker center={[value.lat, value.lng]} radius={10} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#c2660e', fillOpacity: 1 }} />
        )}
      </MapContainer>
    </div>
  )
}
