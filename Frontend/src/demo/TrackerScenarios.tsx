import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { CircleAlert, Play, ShieldCheck, Siren } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { unlockAudio } from '../lib/sound'

export const SCENARIOS = ['safe', 'leaves-zone', 'disappeared'] as const
export type Scenario = (typeof SCENARIOS)[number]

// One look per scenario: teal = safe, amber = warning, red = only for the emergency.
const LOOK: Record<Scenario, { Icon: typeof ShieldCheck; accent: string }> = {
  safe: { Icon: ShieldCheck, accent: 'bg-teal text-white' },
  'leaves-zone': { Icon: CircleAlert, accent: 'bg-amber text-teal-deep' },
  disappeared: { Icon: Siren, accent: 'bg-red-700 text-white' },
}

/** The 3 tracker scenarios. A click opens the live map and plays the scenario there. */
export default function TrackerScenarios() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()

  function play(scenario: Scenario) {
    unlockAudio() // this click allows the alert sound on the next page
    // run=… makes every click a new URL, so "Replay" restarts even the same scenario
    navigate(`/tracker?demo=${scenario}&run=${Date.now()}`)
  }

  return (
    <div>
      <div className="grid gap-5 md:grid-cols-3">
        {SCENARIOS.map((scenario, index) => {
          const { Icon, accent } = LOOK[scenario]
          return (
            <article key={scenario} className="card flex flex-col p-5">
              <div className="flex items-center gap-3">
                <span className={`grid size-11 place-items-center rounded-md border-2 border-teal-deep ${accent}`}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="label-mono text-muted">0{index + 1}</span>
              </div>
              <h3 className="mt-4 text-3xl text-teal-deep">{t(`demo.tracker.scenarios.${scenario}.title`)}</h3>
              <p className="mt-2 flex-1 text-pretty">{t(`demo.tracker.scenarios.${scenario}.text`)}</p>
              <button type="button" onClick={() => play(scenario)} className="btn-primary mt-5 w-full">
                <Play className="size-4" aria-hidden="true" />
                {t('demo.tracker.play')}
              </button>
            </article>
          )
        })}
      </div>
      {!user && <p className="mt-4 text-sm text-muted">{t('demo.tracker.loginHint')}</p>}
    </div>
  )
}
