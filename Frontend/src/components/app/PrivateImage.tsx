import { useEffect, useState } from 'react'
import { api } from '../../lib/api'

/**
 * A PRIVATE image (child profile, tracker camera, tip photo).
 * A plain <img src> cannot send the login token, so we download it with the token
 * and show it as a temporary blob URL (freed when the component goes away).
 */
export default function PrivateImage({ path, alt, className = '' }: { path: string; alt: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let url: string | null = null
    let cancelled = false
    setFailed(false)
    api
      .blob(path)
      .then((file) => {
        if (cancelled) return URL.revokeObjectURL(file.url)
        url = file.url
        setSrc(file.url)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [path])

  if (src) return <img src={src} alt={alt} className={`object-cover ${className}`} />
  return <div aria-hidden="true" className={`bg-teal-soft ${failed ? '' : 'animate-pulse'} ${className}`} />
}
