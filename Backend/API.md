# SafeMe API (MVP)

Base URL: `http://127.0.0.1:8000/api/v1`. All answers are JSON. Send `Accept: application/json`.
Logged-in calls send the header `Authorization: Bearer <token>`.

Phone numbers can be written any way (`6 90 00 00 00`, `+237690000000`, ...): they are
always saved as `+237XXXXXXXXX`. Phone numbers are **never** returned by public endpoints.

## How the code is organised

```
Request (validation)  →  Controller (HTTP only)  →  Service (business logic)  →  Model (database)
```

| Folder | Role |
|---|---|
| `app/` | Core: users, roles, login, shared helpers (`Support/Phone`, `Support/Text`, `Support/Geo`, `Services/FileService`) |
| `Modules/Children/` | Missing children: reports, alerts, sightings, moderation |
| `Modules/Documents/` | Lost & found documents with automatic matching |
| `config/safeme.php` | Every setting (limits, search zone, upload sizes) |

## Auth

| Method | URL | Who | Body |
|---|---|---|---|
| POST | `/auth/register` | anyone | name, email, phone?, password, password_confirmation |
| POST | `/auth/login` | anyone | email, password → `{ user, token }` |
| GET | `/auth/me` | logged in | |
| POST | `/auth/logout` | logged in | |

## Missing children

**Reporter (parent / guardian): no account**

| Method | URL | Body |
|---|---|---|
| POST | `/reports` | *multipart*: child_name, child_age, child_gender?, child_photo, description?, last_seen_at, last_seen_lat, last_seen_lng, last_seen_place?, reporter_name, reporter_phone, relationship (`parent`/`guardian`), declaration=1, documents[0][type], documents[0][file] … → `{ public_id, status, missing_documents }` |
| POST | `/reports/{public_id}/follow` | reporter_phone → status, documents, all sightings, rejection reason |
| POST | `/reports/{public_id}/documents` | *multipart*: reporter_phone, documents[…] (only while pending) |

Document types: `birth_certificate`, `reporter_id`, `guardianship_order`, `photo_with_child`.
A parent needs `birth_certificate` + `reporter_id`. A guardian needs `guardianship_order` + `reporter_id`.

**Public**

| Method | URL | Notes |
|---|---|---|
| GET | `/alerts?lat=&lng=&radius_km=` | approved alerts + `search_zone` (centre + radius growing 2 km/hour) + `distance_km` |
| GET | `/alerts/{public_id}` | one alert + search zone + confirmed sightings |
| GET | `/alerts/{public_id}/photo` | the child's photo (only when approved; admins always) |
| POST | `/alerts/{public_id}/sightings` | *multipart*: lat, lng, seen_at, note?, photo?, witness_phone? |

**Admin / police** (role `admin` or `super_admin`)

| Method | URL |
|---|---|
| GET | `/admin/reports?status=pending` (also `approved`, `rejected`, `found`, `closed`) |
| GET | `/admin/reports/{public_id}` (reporter phone, documents, all sightings) |
| GET | `/admin/reports/{public_id}/documents/{id}` (opens the proof file) |
| POST | `/admin/reports/{public_id}/approve` |
| POST | `/admin/reports/{public_id}/reject` (reason) |
| POST | `/admin/reports/{public_id}/found` |
| POST | `/admin/reports/{public_id}/close` |
| POST | `/admin/sightings/{id}/confirm` · `/dismiss` |
| GET | `/admin/sightings/{id}/photo` |

Allowed status changes: `pending → approved | rejected`, `approved → found | closed`. Anything else answers **409**.

## IoT tracker (GPS worn by the child)

**The device** (ESP32, phone, or the demo command), no user account:

| Method | URL | Header | Body |
|---|---|---|---|
| POST | `/tracker/locations` | `X-Device-Token: <token>` | lat, lng, battery?, sos?, recorded_at? → `{ ok, alerts }` |

**The parent** (logged in):

| Method | URL | Notes |
|---|---|---|
| GET | `/my/trackers` | my trackers + status |
| POST | `/my/trackers` | child_name, zone?{name, lat, lng, radius_m} → `device_token` (shown **once**) |
| GET | `/my/trackers/{public_id}` | live map: status (`safe`/`outside`/`sos`/`unknown`), is_online, zones, trail, alerts |
| POST | `/my/trackers/{public_id}/zones` | name, lat, lng, radius_m (50–5000) |
| POST | `/my/trackers/{public_id}/alerts/read` | |

Alerts are created only on a **change**: `left_zone` (inside → outside), `back_in_zone`, `sos`.
No point for `TRACKER_OFFLINE_AFTER_SECONDS` (default 60) → `is_online: false` ("signal lost").

### The presentation demo (separate, removable)

Switch it off without deleting anything: `TRACKER_DEMO=false` (Backend `.env`) and `VITE_DEMO=false` (Frontend `.env` / Vercel).

**Remove the demo for good** (about 2 minutes):
1. Backend: delete `Modules/Children/app/Demo/`, `Modules/Children/routes/demo.php`, `Modules/Children/tests/Feature/TrackerDemoTest.php`.
2. Backend: remove the `TrackerDemoCommand` line in `ChildrenServiceProvider::$commands`, the `demo.php` block in `Providers/RouteServiceProvider.php`, and `demo_enabled` in `config/safeme.php`.
3. Frontend: delete `src/demo/`, then let `npx tsc -b` list the lines to remove (the `DEMO_ENABLED` / `DemoBanner` / `useDemoPlayer` uses in `App.tsx`, `AppLayout.tsx`, `TrackerPage.tsx`, `Hero.tsx`, `navLinks.ts`).
4. Frontend: delete the `demo` block in `src/locales/fr.json` and `en.json`.

**Demo page of the app** (`/demo` → "Lancer"): the browser plays the scenario on the parent's own demo tracker.

| Method | URL | Notes |
|---|---|---|
| POST | `/my/demo/{scenario}/start` | resets the demo tracker → `{ tracker_id, steps }` |
| POST | `/my/trackers/{tracker}/demo/{scenario}/steps/{index}` | sends point `index` (0 … steps-1) |

Scenarios: `safe`, `leaves-zone`, `disappeared`. Only on your own demo tracker. Turn off with `TRACKER_DEMO=false`.

**Same demo from a terminal** (plays the device, one point every 2 s):

```bash
php artisan safeme:tracker-demo safe          # stays at school
php artisan safeme:tracker-demo leaves-zone   # walks out → parent alerted
php artisan safeme:tracker-demo disappeared   # vehicle, SOS, then signal lost
# option: --email=parent@example.com (default: the super admin)
```

## Lost & found documents

| Method | URL | Who | Body |
|---|---|---|---|
| GET | `/found-documents?name=&doc_type=` | anyone | name required → masked results (`A****** T******`) |
| POST | `/found-documents` | anyone | doc_type, owner_name, number_last_digits?, found_city, found_place?, found_at, finder_name, finder_phone |
| POST | `/found-documents/{public_id}/follow` | the finder | phone → matches, owner contact once confirmed |
| POST | `/lost-documents` | anyone | doc_type, owner_name, number_last_digits?, lost_city?, owner_phone → `matches_found` |
| POST | `/lost-documents/{public_id}/follow` | the owner | phone → matches, finder contact once confirmed |
| GET | `/admin/document-matches?status=pending` | admin | both sides with phones |
| POST | `/admin/document-matches/{id}/confirm` · `/reject` | admin | |
| POST | `/admin/found-documents/{public_id}/returned` | admin | |

Doc types: `national_id`, `passport`, `birth_certificate`, `driving_licence`, `diploma`, `student_card`, `other`.
Matching = same type + same name (word order, accents and capitals ignored) + same last digits when both sides gave them.

## Super admin

| Method | URL | Body |
|---|---|---|
| GET | `/admin/users?role=&search=` | |
| POST | `/admin/users/admins` | name, email, phone?, password (12+) |
| PATCH | `/admin/users/{id}/role` | role = `admin` or `citizen` |

## Status codes

`201` created · `401` not logged in · `403` wrong role · `404` not found (or wrong phone) ·
`409` action not allowed in this status · `422` validation errors · `429` too many requests.

## Run it

```bash
php artisan migrate
php artisan db:seed      # creates the super admin from SUPER_ADMIN_* in .env
php artisan serve
php artisan test         # 36 tests
```

---

## Devices at scale: identity, ownership, security (2026-11-30)

**Model.** Parent account → child profiles (`children`) → trackers (`tracker_devices.child_id`).
A device belongs to exactly one parent. Every `/my/*` route only reaches the data of the
logged-in parent: anything else answers **404** (we never confirm that it exists).

**Device lifecycle**

| Step | Who | Endpoint |
|---|---|---|
| Factory batch: serial + secret + claim code (shown ONCE, CSV) | super admin | `POST /admin/devices/batch {count}` |
| Claim with the sticker code, for one of MY children | parent | `POST /my/trackers/claim {serial, claim_code, child_id}` |
| Send GPS / photo | device | `POST /tracker/locations`, `POST /tracker/photos` with headers `X-Device-Serial` + `X-Device-Token` |
| Give to another child / unpair (wipes history) / new secret | parent | `PATCH`, `DELETE /my/trackers/{id}`, `POST /my/trackers/{id}/rotate-token` |
| Lock, force-unpair, unblock claiming, live view (audited) | admin | `/admin/devices/{id}/lock|unlock|unpair|reset-claim`, `GET /admin/devices/{id}` |

Security rules:
- Only SHA-256 hashes of the device secret and claim code are stored; comparisons use `hash_equals`.
- Unknown serial and wrong secret give the same 401. Unclaimed or locked device: 403, nothing stored.
- Claim: 5 tries/min per user, and the device locks after 10 wrong codes (admin unlocks it).
- Device rate limit: 60/min per serial AND 600/min per IP (fake-serial floods).
- Device photos are re-encoded with GD (metadata and hidden bytes dropped), max 300 KB / 2048 px, served with `nosniff`.
- `audit_logs`: device claimed / unpaired / secret rotated / locked, factory batches, admin viewing a position, comment moderation. Super admin: `GET /admin/audit-logs`.
- GPS history older than `TRACKER_HISTORY_DAYS` (30) is deleted nightly; expired Sanctum tokens too (`php artisan schedule:run` every minute in cron).
- CORS: only the origins in `FRONTEND_URL` (comma separated). Demo routes: off unless `TRACKER_DEMO=true`.
- Production: devices MUST use https (`API_ROOT_CA` in the firmware config).

## Parent space

- `GET|POST /my/children`, `GET /my/children/{id}`, `POST /my/children/{id}/update` (multipart), `DELETE /my/children/{id}`, `GET /my/children/{id}/photo`
- `POST /my/children/{id}/alerts`: alert from the profile (photo copied), stays **pending** until an admin approves. One active alert per child.
- `GET /my/alerts`, `GET /my/alerts/{id}` (with ALL private tips), `POST /my/alerts/{id}/found|close`, `GET /my/alerts/{id}/tips/{sighting}/photo`
- Safe zones: `POST|PUT|DELETE /my/trackers/{id}/zones[/{zone}]` (max 10 per device)

## Public feed and comments

- `GET /feed?cursor=...`: approved alerts, 10 per page (cursor pagination), plus children found in the last 24 h.
- `GET /alerts/{id}/comments?cursor=...` (public), `POST /alerts/{id}/comments {body}` (account, 6/min), `DELETE /comments/{id}` (own), `POST /comments/{id}/flag` (3 flags = hidden until review).
- Tips (`POST /alerts/{id}/sightings`) stay PRIVATE: only the alert owner and the police see them.
- Admin: `GET /admin/stats`, `GET /admin/comments?filter=flagged|hidden`, `POST /admin/comments/{id}/hide|restore`.
