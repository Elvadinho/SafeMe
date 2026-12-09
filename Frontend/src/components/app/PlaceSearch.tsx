import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2, MapPin } from 'lucide-react'
import { searchPlaces, type Place } from '../../lib/places'

type PlaceSearchProps = {
  name: string                       // field name sent in the FormData ("last_seen_place")
  value: string
  onChange: (text: string) => void   // the parent types freely (free text is allowed too)
  onPick: (place: Place) => void     // the parent chose a suggestion → we also get lat/lng
  placeholder?: string
}

const MIN_LETTERS = 3
const DEBOUNCE_MS = 350 // wait until the parent stops typing, so we don't search at every key

/** A text field that proposes places in Cameroon while typing (an accessible "combobox"). */
export default function PlaceSearch({ name, value, onChange, onPick, placeholder }: PlaceSearchProps) {
  const { t } = useTranslation()
  const listId = useId()
  const [results, setResults] = useState<Place[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [active, setActive] = useState(-1) // highlighted suggestion (keyboard ↑ ↓)
  const [hasTyped, setHasTyped] = useState(false) // no search after a pick or a pre-fill

  useEffect(() => {
    const text = value.trim()
    if (!hasTyped || text.length < MIN_LETTERS) {
      setResults([])
      return
    }

    // AbortController cancels the previous search if the parent types again quickly,
    // so an old (slow) answer can never replace a newer one.
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setIsLoading(true)
      searchPlaces(text, controller.signal)
        .then((places) => {
          setResults(places)
          setIsOpen(true)
          setActive(-1)
        })
        .catch(() => undefined) // aborted or offline: free text still works
        .finally(() => setIsLoading(false))
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [value, hasTyped])

  function pick(place: Place) {
    onChange(place.detail ? `${place.name}, ${place.detail}` : place.name)
    onPick(place)
    setHasTyped(false)
    setIsOpen(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!isOpen || results.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((i) => (i + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1))
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault() // choose the place, do not submit the form
      pick(results[active])
    } else if (event.key === 'Escape') {
      setIsOpen(false)
    }
  }

  const showList = isOpen && hasTyped && value.trim().length >= MIN_LETTERS

  return (
    <div className="relative">
      <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        name={name}
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setHasTyped(true)
        }}
        onKeyDown={onKeyDown}
        onFocus={() => results.length > 0 && setIsOpen(true)}
        onBlur={() => setTimeout(() => setIsOpen(false), 150)} // let a click on a suggestion happen first
        placeholder={placeholder}
        maxLength={160}
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        className="field pl-9 pr-9"
      />
      {isLoading && <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted" aria-hidden="true" />}

      {showList && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-auto rounded-lg border-2 border-teal-deep bg-white shadow-hard-sm">
          {results.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted">{t('app.places.none')}</li>
          ) : (
            results.map((place, index) => (
              <li
                key={place.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                // onMouseDown (not onClick): it runs before the input's blur closes the list
                onMouseDown={(event) => {
                  event.preventDefault()
                  pick(place)
                }}
                onMouseEnter={() => setActive(index)}
                className={`flex cursor-pointer items-start gap-2 px-3 py-2 text-sm ${index === active ? 'bg-teal-soft' : ''}`}
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-amber-deep" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-teal-deep">{place.name}</span>
                  {place.detail && <span className="block text-xs text-muted">{place.detail}</span>}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
