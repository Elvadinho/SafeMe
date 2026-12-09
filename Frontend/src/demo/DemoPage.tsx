import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import AlertCard from './AlertCard'
import TrackerScenarios from './TrackerScenarios'
import Footer from '../components/landing/Footer'
import Navbar from '../components/landing/Navbar'
import SectionHeading from '../components/landing/SectionHeading'
import { withBase } from '../utils/withBase'

// /demo: the live alert card (timer + map + sightings) on its own page.
export default function DemoPage() {
  const { t } = useTranslation()

  return (
    <>
      <Navbar />
      <main className="bg-cream">

        {/* 1. The GPS tracker scenarios (first: this is what we play live for the jury) */}
        <section id="tracker-demo" className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 lg:pt-20">
          <a
            href={withBase('/')}
            className="mb-8 inline-flex items-center gap-2 text-sm font-semibold label-mono text-teal hover:text-amber-deep"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('demo.page.back')}
          </a>
          <SectionHeading as="h1" eyebrow={t('demo.tracker.eyebrow')} title={t('demo.tracker.title')} text={t('demo.tracker.text')} />
          <div className="mt-10">
            <TrackerScenarios />
          </div>
        </section>

        {/* 2. The live alert card (timer + map + sightings) */}
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 border-t-2 border-line px-4 pb-24 pt-16 sm:px-6 lg:grid-cols-2">
          <div>
            <SectionHeading as="h2" eyebrow={t('demo.page.eyebrow')} title={t('demo.page.title')} text={t('demo.page.text')} />
          </div>

          <div className="mx-auto w-full max-w-md">
            <AlertCard />
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
