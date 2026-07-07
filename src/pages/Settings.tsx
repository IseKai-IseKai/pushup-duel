import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import {
  isIOS,
  isStandalone,
  pushSupported,
  requestNotificationPermission,
  subscribeToPush,
  unsubscribePush,
  updateReminderTime,
} from '../lib/push'
import { feedback, hapticsEnabled, setHapticsEnabled, setSoundEnabled, soundEnabled } from '../lib/feedback'
import Avatar from '../components/Avatar'
import { Button, Card } from '../components/ui'
import { BellIcon } from '../components/icons'

const DEFAULT_REMINDER = '20:00' // 8:00 PM local

export default function Settings() {
  const { user, profile, refreshProfile, signOut } = useAuth()

  const [name, setName] = useState(profile?.display_name ?? '')
  const [savingName, setSavingName] = useState(false)

  const [permission, setPermission] = useState<NotificationPermission>(
    pushSupported ? Notification.permission : 'denied',
  )
  const [reminderOn, setReminderOn] = useState(false)
  const [reminderTime, setReminderTime] = useState(DEFAULT_REMINDER)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushMsg, setPushMsg] = useState<string | null>(null)

  // Load this device's saved reminder, if any.
  useEffect(() => {
    if (!user) return
    ;(async () => {
      const { data } = await supabase
        .from('push_subscriptions')
        .select('reminder_time')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
      const t = data?.[0]?.reminder_time
      if (t) {
        setReminderOn(true)
        setReminderTime(t.slice(0, 5))
      }
    })()
  }, [user])

  async function saveName() {
    if (!user || !name.trim()) return
    setSavingName(true)
    await supabase.from('profiles').update({ display_name: name.trim() }).eq('id', user.id)
    await refreshProfile()
    setSavingName(false)
  }

  async function enableReminders() {
    if (!user) return
    setPushBusy(true)
    setPushMsg(null)
    try {
      const perm = await requestNotificationPermission()
      setPermission(perm)
      if (perm !== 'granted') {
        setPushMsg('Notifications were blocked. Enable them in your browser settings to get reminders.')
        return
      }
      await subscribeToPush(user.id, { time: reminderTime, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
      setReminderOn(true)
      setPushMsg('Reminders on! We’ll nudge you daily and when your brother logs a set.')
    } catch (e) {
      setPushMsg(e instanceof Error ? e.message : 'Could not enable notifications.')
    } finally {
      setPushBusy(false)
    }
  }

  async function changeTime(t: string) {
    setReminderTime(t)
    if (reminderOn) {
      try {
        await updateReminderTime(t)
      } catch {
        /* ignore — will resync on next enable */
      }
    }
  }

  async function turnOff() {
    setPushBusy(true)
    try {
      await unsubscribePush()
      setReminderOn(false)
      setPushMsg('Reminders off.')
    } finally {
      setPushBusy(false)
    }
  }

  const needsInstall = isIOS && !isStandalone

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center gap-3">
        <Avatar profile={profile} size={48} ring="flame" />
        <div>
          <h1 className="text-2xl font-extrabold">Settings</h1>
          <p className="text-sm text-ink-dim">{user?.email}</p>
        </div>
      </header>

      {/* Display name */}
      <Card className="p-4">
        <label className="text-sm font-bold tracking-wide text-ink-dim uppercase">Display name</label>
        <div className="mt-2 flex gap-2">
          <input
            value={name}
            maxLength={20}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-ink outline-none focus:border-flame"
          />
          <Button
            variant="surface"
            onClick={saveName}
            disabled={savingName || !name.trim() || name.trim() === profile?.display_name}
          >
            {savingName ? '…' : 'Save'}
          </Button>
        </div>
      </Card>

      {/* Reminders */}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold tracking-wide text-ink-dim uppercase">Daily reminder</h2>
            <p className="mt-0.5 text-sm text-ink-dim">“Did you do your pushups today?”</p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-2 text-ink-dim">
            <BellIcon size={18} />
          </span>
        </div>

        {!pushSupported ? (
          <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm text-ink-dim">
            This browser doesn’t support push notifications.
          </p>
        ) : needsInstall ? (
          <IosInstallHint />
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-xl bg-surface-2 p-3">
              <span className="text-sm font-semibold">Remind me at</span>
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => changeTime(e.target.value)}
                className="rounded-lg border border-line bg-bg px-3 py-1.5 text-ink outline-none focus:border-flame"
              />
            </div>

            {reminderOn && permission === 'granted' ? (
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-good">
                  <span className="h-2 w-2 rounded-full bg-good" /> Reminders on
                </span>
                <button onClick={turnOff} disabled={pushBusy} className="text-sm font-semibold text-ink-dim">
                  Turn off
                </button>
              </div>
            ) : (
              <Button onClick={enableReminders} disabled={pushBusy} fullWidth>
                {pushBusy ? 'Enabling…' : 'Enable notifications'}
              </Button>
            )}
            {pushMsg && <p className="text-xs text-ink-dim">{pushMsg}</p>}
            <p className="text-xs text-ink-faint">
              You’ll also get a “your move” push when your brother logs a set.
            </p>
          </div>
        )}
      </Card>

      {/* Feedback */}
      <Card className="p-4">
        <h2 className="text-sm font-bold tracking-wide text-ink-dim uppercase">Feel</h2>
        <div className="mt-3 flex flex-col gap-3">
          <FeedbackToggle
            label="Sound effects"
            desc="Chimes on record, submit, and approve"
            get={soundEnabled}
            set={setSoundEnabled}
          />
          <FeedbackToggle
            label="Haptics"
            desc="Vibration on supported devices"
            get={hapticsEnabled}
            set={setHapticsEnabled}
          />
        </div>
      </Card>

      {/* About */}
      <Card className="p-4">
        <h2 className="text-sm font-bold tracking-wide text-ink-dim uppercase">Scoring</h2>
        <p className="mt-1 text-sm text-ink-dim">
          Daily winner = highest <span className="text-ink">sum of all sets</span> that day. The weekly
          crown goes to the higher Mon–Sun total. Your streak counts consecutive days with a confirmed
          set.
        </p>
      </Card>

      <Button variant="ghost" fullWidth onClick={signOut}>
        Sign out
      </Button>
      <p className="pb-4 text-center text-xs text-ink-faint">Pushup Duel · v1.0</p>
    </div>
  )
}

function FeedbackToggle({
  label,
  desc,
  get,
  set,
}: {
  label: string
  desc: string
  get: () => boolean
  set: (on: boolean) => void
}) {
  const [on, setOn] = useState(get())
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-ink-faint">{desc}</p>
      </div>
      <button
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => {
          const next = !on
          setOn(next)
          set(next)
          if (next) feedback('tap', 12) // demo the thing you just enabled
        }}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-flame' : 'bg-surface-2'}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  )
}

function IosInstallHint() {
  return (
    <div className="mt-3 rounded-xl border border-volt/30 bg-volt/5 p-4 text-sm">
      <p className="font-semibold text-volt">Install to enable notifications</p>
      <p className="mt-1 text-ink-dim">On iPhone, push only works from the installed app:</p>
      <ol className="mt-2 space-y-1 text-ink-dim">
        <li>1. Tap the <span className="text-ink">Share</span> button in Safari.</li>
        <li>2. Choose <span className="text-ink">Add to Home Screen</span>.</li>
        <li>3. Open Pushup Duel from your home screen, then come back here.</li>
      </ol>
    </div>
  )
}
