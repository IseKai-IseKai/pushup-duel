import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav'

/** Mobile-first frame: scrollable content + fixed bottom nav. */
export default function AppShell() {
  return (
    <div className="mx-auto min-h-dvh max-w-md">
      <main className="safe-top px-4 pt-4 pb-28">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
