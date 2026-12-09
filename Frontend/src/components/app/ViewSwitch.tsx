import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { List, Map } from 'lucide-react'

/** "Missing children" has ONE entry in the menu, seen two ways: as a list (feed) or on a map. */
export default function ViewSwitch() {
  const { t } = useTranslation()
  const item = ({ isActive }: { isActive: boolean }) =>
    `flex h-10 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors ${isActive ? 'bg-teal text-white' : 'text-teal-deep hover:bg-teal-soft'}`

  return (
    <nav aria-label={t('app.feed.views')} className="inline-flex gap-1 rounded-lg border-2 border-teal-deep bg-white p-1">
      <NavLink to="/feed" className={item}>
        <List className="size-4" aria-hidden="true" />
        {t('app.feed.viewList')}
      </NavLink>
      <NavLink to="/alerts" end className={item}>
        <Map className="size-4" aria-hidden="true" />
        {t('app.feed.viewMap')}
      </NavLink>
    </nav>
  )
}
