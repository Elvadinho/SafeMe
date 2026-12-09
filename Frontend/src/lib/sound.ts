// The alert "beep beep", made with the Web Audio API (no sound file).
// Browsers block sound until the user clicks somewhere: call unlockAudio()
// inside a click handler (e.g. a Demo scenario button), then beep() works later.

let audio: AudioContext | null = null

export function unlockAudio(): void {
  try {
    audio ??= new AudioContext()
    void audio.resume()
  } catch {
    // very old browser: no sound, the visual alert is still there
  }
}

export function beep(): void {
  if (!audio) return
  const ctx = audio
  ;[0, 0.25].forEach((delay) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.2, ctx.currentTime + delay)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.2)
    osc.connect(gain).connect(ctx.destination)
    osc.start(ctx.currentTime + delay)
    osc.stop(ctx.currentTime + delay + 0.2)
  })
}
