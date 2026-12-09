import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Play, RotateCcw } from 'lucide-react'
import { unlockAudio } from '../lib/sound'
import type { Scenario } from './TrackerScenarios'
import type { DemoProgress } from './useDemoPlayer'

/** PRESENTATION DEMO: "Scenario X: point 8 / 20" + Replay / Other scenarios, above the tracker panel. */
export default function DemoBanner({ scenario, progress }: { scenario: Scenario | null; progress: DemoProgress | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()

  if (!scenario || !progress) return null

  return (
    <div className="rounded-xl border-2 border-teal-deep bg-teal p-3 text-white">
      <p className="label-mono flex items-center gap-2 text-[0.7rem] tabular-nums">
        <Play className="size-3.5" aria-hidden="true" />
        {t(progress.step < progress.steps ? 'demo.tracker.running' : 'demo.tracker.finished', {
          name: t(`demo.tracker.scenarios.${scenario}.title`),
          step: progress.step,
          steps: progress.steps,
        })}
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
        <div className="h-full bg-amber transition-[width] duration-500" style={{ width: `${(progress.step / progress.steps) * 100}%` }} />
      </div>
      <div className="mt-3 flex gap-3 text-xs">
        <button
          type="button"
          onClick={() => {
            unlockAudio()
            navigate(`/tracker?demo=${scenario}&run=${Date.now()}`)
          }}
          className="label-mono inline-flex items-center gap-1 underline underline-offset-4 hover:text-amber"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          {t('demo.tracker.replay')}
        </button>
        <Link to="/demo" className="label-mono underline underline-offset-4 hover:text-amber">
          {t('demo.tracker.other')}
        </Link>
      </div>
    </div>
  )
}
