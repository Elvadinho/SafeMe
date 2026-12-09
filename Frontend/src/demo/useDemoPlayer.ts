import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { DEMO_ENABLED } from './config'
import { SCENARIOS, type Scenario } from './TrackerScenarios'

const STEP_MS = 2000 // the demo "device" sends one GPS point every 2 seconds

export type DemoProgress = { step: number; steps: number }

type Callbacks = {
  onStart: (trackerId: string) => void // the demo tracker to show on the map
  onError: (error: unknown) => void
}

function isScenario(value: string | null): value is Scenario {
  return SCENARIOS.includes(value as Scenario)
}

/**
 * PRESENTATION DEMO: reads /tracker?demo=leaves-zone&run=123, resets the demo tracker,
 * then plays the scenario like a real device would (one GPS point every 2 s).
 * The tracker page shows it with its normal polling: it does not know it is a demo.
 * Returns scenario = null when there is no demo (or when the demo is switched off).
 */
export function useDemoPlayer({ onStart, onError }: Callbacks): { scenario: Scenario | null; progress: DemoProgress | null } {
  const [params] = useSearchParams()
  const param = params.get('demo')
  const scenario = DEMO_ENABLED && isScenario(param) ? param : null
  const run = params.get('run') // a new value = "replay", even for the same scenario
  const [progress, setProgress] = useState<DemoProgress | null>(null)

  // The callbacks change at every render; a ref lets the effect use the latest ones
  // without restarting the scenario each time.
  const callbacks = useRef({ onStart, onError })
  useEffect(() => {
    callbacks.current = { onStart, onError }
  })

  useEffect(() => {
    if (!scenario) return
    let cancelled = false
    let timer: ReturnType<typeof setInterval> | undefined

    api
      .post<{ tracker_id: string; steps: number }>(`/my/demo/${scenario}/start`)
      .then(({ tracker_id, steps }) => {
        if (cancelled) return
        callbacks.current.onStart(tracker_id)
        setProgress({ step: 0, steps })

        let index = 0
        const sendNext = () => {
          if (cancelled || index >= steps) return clearInterval(timer)
          const current = index++
          api
            .post(`/my/trackers/${tracker_id}/demo/${scenario}/steps/${current}`)
            .then(() => !cancelled && setProgress({ step: current + 1, steps }))
            .catch(() => undefined) // one lost point is fine, like a real device on a bad network
        }
        sendNext()
        timer = setInterval(sendNext, STEP_MS)
      })
      .catch((error) => !cancelled && callbacks.current.onError(error))

    // Leaving the page (or starting another scenario) stops this run.
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [scenario, run])

  return { scenario, progress }
}
