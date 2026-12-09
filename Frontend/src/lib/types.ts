// The shapes of the JSON sent by the Laravel API (see Backend/API.md).

export type User = {
  id: number
  name: string
  email: string
  role: 'super_admin' | 'admin' | 'citizen'
}

// Laravel's ->paginate(20) answer
export type Paginated<T> = {
  data: T[]
  current_page: number
  last_page: number
  total: number
}

// ── Missing children ─────────────────────────────────

export type ReportStatus = 'pending' | 'approved' | 'rejected' | 'found' | 'closed'
export type DocumentType = 'birth_certificate' | 'reporter_id' | 'guardianship_order' | 'photo_with_child'

export type ReportDocument = {
  id: number
  type: DocumentType
  mime_type: string
  size_bytes: number
  created_at: string
}

export type Sighting = {
  id: number
  lat: number | string
  lng: number | string
  seen_at: string
  note: string | null
  status: 'pending' | 'confirmed' | 'dismissed'
  has_photo?: boolean
  witness_phone?: string | null // admins only
  created_at: string
}

export type MissingReport = {
  public_id: string
  child_name: string
  child_age: number
  child_gender: 'male' | 'female' | null
  description: string | null
  last_seen_at: string
  last_seen_lat: number | string // Laravel "decimal" casts arrive as strings
  last_seen_lng: number | string
  last_seen_place: string | null
  relationship: 'parent' | 'guardian'
  status: ReportStatus
  photo_url: string
  created_at: string
  reviewed_at: string | null
  resolved_at?: string | null
  // admins only
  reporter_name?: string
  reporter_phone?: string
  rejection_reason?: string | null
  documents_count?: number
  sightings_count?: number
  documents?: ReportDocument[]
  sightings?: Sighting[]
  reviewer?: { id: number; name: string } | null
}

export type SearchZone = { lat: number; lng: number; radius_km: number; since: string }

// Public side (approved alerts only, never the reporter's data)
export type PublicAlert = { alert: MissingReport; search_zone: SearchZone; distance_km: number | null }
export type PublicAlertView = { alert: MissingReport; search_zone: SearchZone; sightings: Sighting[] }

export type AdminReportView = {
  report: MissingReport
  missing_documents: DocumentType[]
  search_zone: SearchZone
}

// ── Lost & found documents ───────────────────────────

export type DocKind = 'national_id' | 'passport' | 'birth_certificate' | 'driving_licence' | 'diploma' | 'student_card' | 'other'

export type FoundDocument = {
  public_id: string
  doc_type: DocKind
  owner_name: string
  found_city: string
  found_place: string | null
  found_at: string
  status: 'available' | 'matched' | 'returned'
  finder_name?: string // admins only
  finder_phone?: string
  number_last_digits?: string | null
}

export type LostDeclaration = {
  public_id: string
  doc_type: DocKind
  owner_name: string
  lost_city: string | null
  status: 'open' | 'matched' | 'closed'
  owner_phone?: string // admins only
  number_last_digits?: string | null
  created_at: string
}

export type MatchStatus = 'pending' | 'confirmed' | 'rejected'

export type DocumentMatch = {
  id: number
  status: MatchStatus
  reviewed_at: string | null
  created_at: string
  found_document: FoundDocument
  lost_declaration: LostDeclaration
}

// ── Tracker ──────────────────────────────────────────

export type SafeZone = {
  id: number
  name: string
  lat: number
  lng: number
  radius_m: number
}

export type Tracker = {
  public_id: string
  serial: string | null
  child_name: string | null
  child?: Child | null
  is_demo?: boolean
  claimed_at?: string | null
  locked_at?: string | null
  claim_failures?: number
  last_lat: number | null
  last_lng: number | null
  last_seen_at: string | null // ISO date
  battery: number | null
  is_inside: boolean | null
}

export type FixQuality = 'excellent' | 'good' | 'moderate' | 'poor'

export type TrackerPoint = {
  lat: number
  lng: number
  battery: number | null
  is_sos: boolean
  recorded_at: string
  // Optional GPS details (older devices do not send them)
  speed_kmh?: number | null
  heading?: number | null
  altitude_m?: number | null
  satellites?: number | null
  hdop?: number | null
  fix_quality?: FixQuality | null
}

export type TrackerAlertType = 'left_zone' | 'back_in_zone' | 'sos'

export type TrackerAlert = {
  id: number
  type: TrackerAlertType
  zone_name: string | null
  lat: number
  lng: number
  read_at: string | null
  created_at: string
}

export type TrackerPhoto = {
  id: number
  lat: number | null
  lng: number | null
  is_sos: boolean
  created_at: string
}

export type TrackerStatus = 'safe' | 'outside' | 'sos' | 'unknown'

export type TrackerDashboard = {
  tracker: Tracker
  status: TrackerStatus
  is_online: boolean
  offline_after_seconds: number
  zones: SafeZone[]
  trail: TrackerPoint[]
  alerts: TrackerAlert[]
  unread_alerts: number
  photos: TrackerPhoto[]
}

export type TrackerListItem = {
  tracker: Tracker & { zones?: SafeZone[] }
  status: TrackerStatus
  is_online: boolean
  unread_alerts?: number
}

// ── Parent space: children, alerts ───────────────────

export type Child = {
  public_id: string
  name: string
  birth_date: string | null
  gender: 'male' | 'female' | null
  description: string | null
  age: number | null
  has_photo: boolean
}

export type ChildListItem = {
  child: Child
  devices: TrackerListItem[]
  active_alert: MissingReport | null
}

export type MyAlert = MissingReport & {
  sightings_count: number
  comments_count: number
  child: Pick<Child, 'public_id' | 'name'> | null
}

export type MyAlertView = {
  report: MissingReport
  sightings: Sighting[]
  rejection_reason: string | null
}

// ── Public feed + comments ───────────────────────────

// Laravel ->cursorPaginate(): next_cursor = null on the last page
export type CursorPage<T> = { data: T[]; next_cursor: string | null }

export type FeedItem = MissingReport & { comments_count: number }

export type AlertComment = {
  id: number
  body: string
  author: string
  created_at: string
  is_mine: boolean
}

// ── Admin ────────────────────────────────────────────

export type DeviceStats = { total: number; stock: number; claimed: number; online: number; locked: number }

export type AdminStats = {
  alerts: { pending: number; active: number; found_month: number }
  tips_pending: number
  comments_flagged: number
  devices: DeviceStats
}

export type AdminDevice = {
  tracker: Tracker
  owner: { name: string; email: string; phone: string | null } | null
  is_online: boolean
}

export type FactoryDevice = { serial: string; device_secret: string; claim_code: string; qr_payload: string }

export type AdminComment = AlertComment & {
  status: 'visible' | 'hidden'
  flags: number
  alert: { public_id: string | null; child_name: string | null }
  author_email: string | null
}

export type AuditEntry = {
  id: number
  action: string
  subject_type: string | null
  subject_id: string | null
  meta: Record<string, unknown> | null
  ip: string | null
  created_at: string
  user: { id: number; name: string; email: string } | null
}
