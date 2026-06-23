import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react'
import { signedVideoUrl } from '../lib/storage'
import { Spinner } from './ui'

interface VideoPlayerProps {
  /** Storage path in the videos bucket. */
  path: string
  className?: string
  controls?: boolean
  autoPlay?: boolean
  loop?: boolean
}

export interface VideoPlayerHandle {
  el: HTMLVideoElement | null
}

/** Loads a short-lived signed URL and plays a private clip. */
const VideoPlayer = forwardRef<VideoPlayerHandle, VideoPlayerProps>(function VideoPlayer(
  { path, className = '', controls = true, autoPlay = false, loop = false },
  ref,
) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState(false)

  useImperativeHandle(ref, () => ({ el: videoRef.current }), [])

  useEffect(() => {
    let active = true
    setUrl(null)
    setError(false)
    signedVideoUrl(path)
      .then((u) => active && setUrl(u))
      .catch(() => active && setError(true))
    return () => {
      active = false
    }
  }, [path])

  if (error) {
    return (
      <div className={`flex items-center justify-center bg-surface-2 text-sm text-ink-dim ${className}`}>
        Couldn’t load clip
      </div>
    )
  }

  if (!url) {
    return (
      <div className={`flex items-center justify-center bg-surface-2 ${className}`}>
        <Spinner />
      </div>
    )
  }

  return (
    <video
      ref={videoRef}
      src={url}
      className={className}
      controls={controls}
      autoPlay={autoPlay}
      loop={loop}
      playsInline
      muted={autoPlay}
    />
  )
})

export default VideoPlayer
