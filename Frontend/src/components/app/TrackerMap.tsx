import { useEffect } from 'react'
import { Circle, CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import type { SafeZone, TrackerPoint, TrackerStatus } from '../../lib/types'

// Leaflet + OpenStreetMap: free, no API key. We only use circles and lines
// (no image markers), so there is no "missing marker icon" problem with Vite.

const COLORS = {
  zone: '#0e4d64',     // teal
  trail: '#c2660e',    // amber-deep
  safe: '#0e4d64',
  danger: '#c2660e',
  sos: '#b91c1c',      // red: only for SOS
}

type TrackerMapProps = {
  zones: SafeZone[]
  trail: TrackerPoint[]
  status: TrackerStatus
  isOnline: boolean
}

// Keeps the child in view when they move (without zooming in or out).
function FollowChild({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap()
  useEffect(() => {
    if (!map.getBounds().pad(-0.2).contains([lat, lng])) {
      map.panTo([lat, lng], { animate: true })
    }
  }, [map, lat, lng])
  return null
}

export default function TrackerMap({ zones, trail, status, isOnline }: TrackerMapProps) {
  const last = trail.at(-1)
  const center: [number, number] = last ? [last.lat, last.lng] : zones[0] ? [zones[0].lat, zones[0].lng] : [3.848, 11.502]

  const childColor = status === 'sos' ? COLORS.sos : status === 'outside' ? COLORS.danger : COLORS.safe

  return (
    <MapContainer center={center} zoom={16} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {zones.map((zone) => (
        <Circle
          key={zone.id}
          center={[zone.lat, zone.lng]}
          radius={zone.radius_m}
          pathOptions={{ color: COLORS.zone, weight: 2, fillOpacity: 0.12, dashArray: '6 6' }}
        >
          <Tooltip direction="top">{zone.name}</Tooltip>
        </Circle>
      ))}

      {trail.length > 1 && (
        <Polyline positions={trail.map((p) => [p.lat, p.lng])} pathOptions={{ color: COLORS.trail, weight: 4, opacity: 0.75 }} />
      )}

      {/* Small dots where SOS was pressed */}
      {trail
        .filter((p) => p.is_sos)
        .map((p) => (
          <CircleMarker key={p.recorded_at} center={[p.lat, p.lng]} radius={14} pathOptions={{ color: COLORS.sos, weight: 3, fillOpacity: 0.25 }} />
        ))}

      {last && (
        <>
          <CircleMarker
            center={[last.lat, last.lng]}
            radius={10}
            pathOptions={{
              color: '#ffffff',
              weight: 3,
              fillColor: childColor,
              fillOpacity: isOnline ? 1 : 0.4, // faded = last KNOWN position (signal lost)
            }}
          />
          <FollowChild lat={last.lat} lng={last.lng} />
        </>
      )}
    </MapContainer>
  )
}
