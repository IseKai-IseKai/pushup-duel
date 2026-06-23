import { supabase } from './supabase'

const BUCKET = 'videos'

/** Build the storage path for a user's clip: <uid>/<timestamp>.<ext> */
export function buildVideoPath(userId: string, mime: string): string {
  const ext = mime.includes('mp4') ? 'mp4' : mime.includes('quicktime') ? 'mov' : 'webm'
  return `${userId}/${Date.now()}.${ext}`
}

/** Upload a recorded/selected clip to the private videos bucket. */
export async function uploadVideo(path: string, blob: Blob): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: blob.type || 'video/webm',
    upsert: false,
  })
  if (error) throw error
}

/** A short-lived signed URL for playing a private clip (default 1 hour). */
export async function signedVideoUrl(path: string, expiresInSec = 3600): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, expiresInSec)
  if (error) throw error
  return data.signedUrl
}

/** Remove a clip from storage (used when a recording is discarded). */
export async function deleteVideo(path: string): Promise<void> {
  await supabase.storage.from(BUCKET).remove([path])
}
