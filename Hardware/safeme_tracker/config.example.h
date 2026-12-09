// Copy this file to config.h and fill it in. config.h is git-ignored (it holds the device secret).
#pragma once

// ── WiFi (your phone hotspot works fine) ──
#define WIFI_SSID     "your-wifi"
#define WIFI_PASSWORD "your-password"

// ── SafeMe API ──
// Moving demo: the public https address of the cloudflared tunnel + /api/v1
//   e.g. "https://something-random.trycloudflare.com/api/v1"
// Same-WiFi test: "http://<PC IPv4 from ipconfig>:8000/api/v1" (NOT 127.0.0.1)
#define API_BASE      "https://your-tunnel.trycloudflare.com/api/v1"

// Device identity, from the factory CSV (Admin > Devices > Generate a factory batch):
//   DEVICE_SERIAL = the serial printed on the case    DEVICE_SECRET = the 40-character secret
// The claim code is NOT here: it goes on the sticker, the parent types it in the app.
#define DEVICE_SERIAL "SM-XXXX-XXXX"
#define DEVICE_SECRET "paste-the-40-character-device-secret-here"

// HTTPS in production: paste the root certificate (PEM) of your API host here.
// With an http:// API_BASE it is not used. Never ship devices over plain http:
// anyone on the same WiFi could read the child position and the device secret.
// #define API_ROOT_CA "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----\n"
// Without API_ROOT_CA, an https:// address is still ENCRYPTED but the server certificate is
// not checked (fine for a demo tunnel, NOT for real devices).

// ── Timing ──
#define POINT_EVERY_MS  5000UL     // GPS point every 5 s
#define GPS_MAX_AGE_MS  10000UL    // a fix older than this is "stale" (tunnel, indoors)
#define PHOTO_EVERY_MS  120000UL   // photo every 2 min

// ── Pins ──
// Freenove ESP32-WROVER: the camera uses GPIO 4 and 5, so the GPS goes on 32 / 33.
#define GPS_RX_PIN  32  // ESP32 RX  <- GPS TX
#define GPS_TX_PIN  33  // ESP32 TX  -> GPS RX
#define SOS_PIN     -1  // a push button to GND, e.g. 1 ; -1 = no button
#define BATTERY_PIN -1  // ADC pin with a 1:2 divider ; -1 = always 100 %

// ── Camera board: keep ONE line ──
#define CAMERA_MODEL_WROVER_KIT       // Freenove ESP32-WROVER CAM (our prototypes)
// #define CAMERA_MODEL_XIAO_ESP32S3  // Seeed XIAO ESP32S3 Sense
// #define CAMERA_MODEL_AI_THINKER    // classic ESP32-CAM (move GPS to 14/15: 4 is the flash LED)
// #define CAMERA_MODEL_ESP32S3_EYE   // Freenove ESP32-S3 WROOM CAM / ESP32-S3-EYE (camera uses 4/5! move GPS to 1/2)

#include "camera_pins.h"
