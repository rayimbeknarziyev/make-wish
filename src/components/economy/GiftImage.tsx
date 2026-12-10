import { useEffect, useState } from 'react'
import { Gift } from 'lucide-react'
import { supabase } from '../../lib/supabase'
export default function GiftImage({
  path,
  alt,
  className = '',
}: {
  path: string | null
  alt: string
  className?: string
}) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let active = true,
      objectUrl: string | undefined
    setUrl(null)
    if (path)
      void supabase.storage
        .from('gift-images')
        .download(path)
        .then(({ data }) => {
          if (data && active) {
            objectUrl = URL.createObjectURL(data)
            setUrl(objectUrl)
          }
        })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path])
  return url ? (
    <img className={className} src={url} alt={alt} loading="lazy" />
  ) : (
    <div
      className={`wrapped-gift-art ${className}`}
      role="img"
      aria-label={alt}
    >
      <span className="gift-ribbon" />
      <Gift size={64} />
      <span className="gift-art-spark">✦</span>
    </div>
  )
}
