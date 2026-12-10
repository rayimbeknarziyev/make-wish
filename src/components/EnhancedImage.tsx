import type { ImgHTMLAttributes } from 'react'
import manifest from '../data/enhanced-assets.json'

type Variant = { src: string; srcSet: string; sizes: string }
const assets = manifest as Record<string, Variant>

/** Browser-native variant selection; enhancement itself is strictly offline. */
export default function EnhancedImage({
  src,
  sizes,
  onError,
  ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
  const enhanced = src ? assets[src] : undefined
  return (
    <img
      {...props}
      src={enhanced?.src ?? src}
      srcSet={enhanced?.srcSet ?? props.srcSet}
      sizes={sizes ?? enhanced?.sizes}
      onError={(event) => {
        const img = event.currentTarget
        if (enhanced && src && img.getAttribute('src') !== src) {
          img.removeAttribute('srcset')
          img.src = src
        } else onError?.(event)
      }}
    />
  )
}
