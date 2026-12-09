// SafeMe tracker: GPS + camera -> SafeMe API over WiFi.
//
//  - every 5 s  : POST /api/v1/tracker/locations   (JSON: lat, lng, battery, sos)
//  - every 2 min: POST /api/v1/tracker/photos       (raw JPEG body)
//  - SOS button : an SOS point + a photo at once, retried until the server accepts it
//
// Identity: every request carries X-Device-Serial + X-Device-Token (the factory secret).
// The server refuses the device until a parent has claimed it in the app.
//
// Arduino IDE: Tools > PSRAM = "OPI PSRAM" (ESP32-S3) or "Enabled" (ESP32-CAM).
// Library: TinyGPSPlus. esp_camera comes with the ESP32 board package.
// First: copy config.example.h to config.h and fill it in.

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <TinyGPSPlus.h>
#include "esp_camera.h"
#include "config.h"

TinyGPSPlus gps;
HardwareSerial gpsSerial(1);

bool cameraOk = false;
unsigned long lastPoint = 0;
unsigned long lastPhoto = 0;

// Last good position: used for an SOS pressed while the GPS has no fix (indoors).
bool hasLastFix = false;
double lastLat = 0, lastLng = 0;

// An SOS that could not be delivered yet (no WiFi, server down): retried every loop.
bool sosPending = false;
bool sosPhotoPending = false;

void feedGps() {
  while (gpsSerial.available()) gps.encode(gpsSerial.read());
}

// ── HTTP(S) ────────────────────────────────────────────
WiFiClientSecure secureClient;
WiFiClient plainClient;

/** Opens a request to the API with the device identity headers. */
void beginRequest(HTTPClient &http, const String &path) {
  String url = String(API_BASE) + path;
  if (url.startsWith("https://")) {
#ifdef API_ROOT_CA
    secureClient.setCACert(API_ROOT_CA);   // the server certificate is checked: no man-in-the-middle
#else
    secureClient.setInsecure();            // DEMO ONLY: encrypted, but the certificate is not checked
#endif
    http.begin(secureClient, url);
  } else {
    http.begin(plainClient, url);
  }
  http.addHeader("Accept", "application/json");
  http.addHeader("X-Device-Serial", DEVICE_SERIAL);
  http.addHeader("X-Device-Token", DEVICE_SECRET);
}

void explain(int code) {
  if (code == 401) Serial.println("  Wrong DEVICE_SERIAL / DEVICE_SECRET (check config.h, or the secret was renewed in the app).");
  if (code == 403) Serial.println("  Device not claimed yet (parent: My space > Devices > Link a tracker), or locked by SafeMe.");
  if (code == 429) Serial.println("  Too many requests: slow down POINT_EVERY_MS.");
  if (code < 0)    Serial.println("  Server unreachable: check API_BASE (PC IP, same WiFi, --host=0.0.0.0).");
}

// ── Camera ─────────────────────────────────────────────
bool startCamera() {
  camera_config_t c = {};
  c.ledc_channel = LEDC_CHANNEL_0;
  c.ledc_timer   = LEDC_TIMER_0;
  c.pin_d0 = Y2_GPIO_NUM;  c.pin_d1 = Y3_GPIO_NUM;  c.pin_d2 = Y4_GPIO_NUM;  c.pin_d3 = Y5_GPIO_NUM;
  c.pin_d4 = Y6_GPIO_NUM;  c.pin_d5 = Y7_GPIO_NUM;  c.pin_d6 = Y8_GPIO_NUM;  c.pin_d7 = Y9_GPIO_NUM;
  c.pin_xclk = XCLK_GPIO_NUM;     c.pin_pclk = PCLK_GPIO_NUM;
  c.pin_vsync = VSYNC_GPIO_NUM;   c.pin_href = HREF_GPIO_NUM;
  c.pin_sccb_sda = SIOD_GPIO_NUM; c.pin_sccb_scl = SIOC_GPIO_NUM;
  c.pin_pwdn = PWDN_GPIO_NUM;     c.pin_reset = RESET_GPIO_NUM;
  c.xclk_freq_hz = 20000000;
  c.pixel_format = PIXFORMAT_JPEG;
  c.frame_size   = FRAMESIZE_VGA;   // 640x480: ~30-60 KB, OK on a weak network (server max: 300 KB)
  c.jpeg_quality = 14;              // 10 = better, 20 = smaller
  c.fb_count     = 1;
  c.fb_location  = psramFound() ? CAMERA_FB_IN_PSRAM : CAMERA_FB_IN_DRAM;
  c.grab_mode    = CAMERA_GRAB_LATEST;

  esp_err_t err = esp_camera_init(&c);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed (0x%x) - check CAMERA_MODEL in config.h\n", err);
    return false;
  }
  Serial.println("Camera ready");
  return true;
}

// ── WiFi ───────────────────────────────────────────────
void ensureWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.print("WiFi connecting");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  for (int i = 0; i < 20 && WiFi.status() != WL_CONNECTED; i++) {
    delay(500);
    Serial.print(".");
    feedGps();
  }
  if (WiFi.status() == WL_CONNECTED) Serial.println(" OK " + WiFi.localIP().toString());
  else Serial.println(" failed (will retry)");
}

int readBattery() {
#if BATTERY_PIN >= 0
  // 1:2 voltage divider on a LiPo: 3.3 V = 0 %, 4.2 V = 100 %
  float v = analogReadMilliVolts(BATTERY_PIN) * 2 / 1000.0;
  return constrain((int)((v - 3.3) / 0.9 * 100), 0, 100);
#else
  return 100;
#endif
}

/** A fresh GPS fix (valid AND recent). Remembers it for a later SOS without fix. */
bool freshFix() {
  bool fresh = gps.location.isValid() && gps.location.age() < GPS_MAX_AGE_MS;
  if (fresh) {
    hasLastFix = true;
    lastLat = gps.location.lat();
    lastLng = gps.location.lng();
  }
  return fresh;
}

// ── Send a GPS point. Returns true when the server accepted it. ──
bool sendPoint(bool sos) {
  bool fresh = freshFix();
  if (!fresh && !(sos && hasLastFix)) {
    // Normal point without fix: skip. SOS without ANY known position: keep it pending.
    // charsProcessed tells the 2 cases apart: 0 = no data from the module (wiring: TX->32, RX->33, power),
    // > 0 = the module talks but sees no satellite yet (go outside, antenna up, wait 1-5 min).
    if (gps.charsProcessed() < 10) Serial.println("NO DATA from the GPS module: check wiring (GPS TX -> GPIO 32, GPS RX -> GPIO 33, VCC, GND)");
    else Serial.printf("GPS OK, waiting for satellites (%d in view, %lu chars received) - go outside\n", gps.satellites.value(), gps.charsProcessed());
    return false;
  }

  // GPS quality data (speed, direction, altitude, satellites, HDOP) only with a FRESH fix:
  // for an SOS on the last known position these values would be wrong, so they are left out.
  char extra[128] = "";
  if (fresh) {
    snprintf(extra, sizeof(extra), ",\"speed_kmh\":%.1f,\"heading\":%.0f,\"altitude_m\":%.1f,\"satellites\":%u,\"hdop\":%.2f",
             gps.speed.isValid() ? gps.speed.kmph() : 0.0,
             gps.course.isValid() ? gps.course.deg() : 0.0,
             gps.altitude.isValid() ? gps.altitude.meters() : 0.0,
             (unsigned)gps.satellites.value(),
             gps.hdop.isValid() ? gps.hdop.hdop() : 99.0);
  }
  char body[256];
  snprintf(body, sizeof(body), "{\"lat\":%.6f,\"lng\":%.6f,\"battery\":%d,\"sos\":%s%s}",
           lastLat, lastLng, readBattery(), sos ? "true" : "false", extra);

  HTTPClient http;
  beginRequest(http, "/tracker/locations");
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(8000);
  int code = http.POST(body);
  Serial.printf("Point %s%s -> HTTP %d\n", body, fresh ? "" : " (last known position)", code);
  explain(code);
  http.end();
  return code == 201;
}

// ── Send a photo. Returns true when the server accepted it. ──
bool sendPhoto(bool sos) {
  if (!cameraOk) return true; // nothing to retry
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) { Serial.println("Photo capture failed"); return false; }

  HTTPClient http;
  beginRequest(http, String("/tracker/photos") + (sos ? "?sos=1" : ""));
  http.addHeader("Content-Type", "image/jpeg");
  http.setTimeout(15000);
  int code = http.POST(fb->buf, fb->len);
  Serial.printf("Photo %u bytes -> HTTP %d\n", fb->len, code);
  explain(code);
  http.end();
  esp_camera_fb_return(fb);
  return code == 201;
}

// ── Main ──────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  delay(500);
  // Every ESP32 has a unique hardware ID burnt at the factory (its MAC address, in eFuse).
  // It is printed here to label the prototype, but it is NOT secret (anyone nearby can read
  // a MAC), so the server trusts DEVICE_SERIAL + DEVICE_SECRET, never the MAC alone.
  uint64_t chip = ESP.getEfuseMac();
  Serial.printf("\nSafeMe tracker %s starting (chip id %04X%08X)\n", DEVICE_SERIAL, (uint16_t)(chip >> 32), (uint32_t)chip);
#if SOS_PIN >= 0
  pinMode(SOS_PIN, INPUT_PULLUP);   // push button between SOS_PIN and GND
#endif
  cameraOk = startCamera();
  ensureWifi();
  // GPS serial LAST (after the camera driver set up its pins), with a big receive buffer:
  // an HTTPS photo upload blocks the loop several seconds, and at 9600 baud the GPS sends
  // ~1 KB per second. The default 256-byte buffer would overflow and lose the sentences.
  gpsSerial.setRxBufferSize(4096);
  gpsSerial.begin(9600, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
  Serial.printf("GPS serial on RX=%d TX=%d\n", GPS_RX_PIN, GPS_TX_PIN);
}

void loop() {
  feedGps();
  freshFix(); // keep the last known position up to date

#if SOS_PIN >= 0
  static unsigned long lastSos = 0;
  if (digitalRead(SOS_PIN) == LOW && millis() - lastSos > 10000) {
    lastSos = millis();
    sosPending = true;
    sosPhotoPending = true;
    Serial.println("SOS pressed!");
  }
#endif

  // SOS first, retried every 2 s until delivered (the parent MUST receive it).
  static unsigned long lastSosTry = 0;
  if ((sosPending || sosPhotoPending) && millis() - lastSosTry >= 2000) {
    lastSosTry = millis();
    ensureWifi();
    if (WiFi.status() == WL_CONNECTED) {
      if (sosPending && sendPoint(true)) sosPending = false;
      if (sosPhotoPending && sendPhoto(true)) sosPhotoPending = false;
    }
  }

  if (millis() - lastPoint >= POINT_EVERY_MS) {
    lastPoint = millis();
    ensureWifi();
    if (WiFi.status() == WL_CONNECTED) sendPoint(false);
  }

  if (millis() - lastPhoto >= PHOTO_EVERY_MS) {
    lastPhoto = millis();
    if (WiFi.status() == WL_CONNECTED) sendPhoto(false);
  }
}
