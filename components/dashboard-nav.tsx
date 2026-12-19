'use client'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { createClient } from '@/lib/supabase/client'
import { Key, Link2, LogOut, Network, Settings, User } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { usePathname, useRouter } from 'next/navigation'

const TABS = [
  { href: '/dashboard', label: 'Links', icon: Link2 },
  { href: '/dashboard/map', label: 'Map', icon: Network },
  { href: '/dashboard/api-key', label: 'API Key', icon: Key },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
]

export function DashboardNav() {
  const router = useRouter()
  const pathname = usePathname()

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/auth/login')
    router.refresh()
  }

  return (
    <>
    <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50 pt-safe">
      <div className="container mx-auto px-4 max-w-6xl">
        <div className="flex items-center justify-between h-14">
          <Link href="/dashboard" className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-primary" />
            <span className="font-semibold text-foreground">LinkSaver</span>
          </Link>

          <nav className="flex items-center gap-2">
            {/* Desktop links; phones use the bottom tab bar below. */}
            <div className="hidden sm:flex items-center gap-2">
              {TABS.map(tab => (
                <Button key={tab.href} variant="ghost" size="sm" asChild>
                  <Link href={tab.href} className="flex items-center gap-1.5">
                    {tab.href === '/dashboard/map' && <tab.icon className="h-4 w-4" />}
                    {tab.label}
                  </Link>
                </Button>
              ))}
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="sm:ml-2" aria-label="Account">
                  <User className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/api-key" className="flex items-center gap-2">
                    <Key className="h-4 w-4" />
                    API Key
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/settings" className="flex items-center gap-2">
                    <Settings className="h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut} className="text-destructive">
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
        </div>
      </div>
    </header>

    {/* Phone tab bar, padded for the home indicator. */}
    <nav className="sm:hidden fixed bottom-0 inset-x-0 z-50 border-t border-border bg-card/80 backdrop-blur-md pb-safe">
      <div className="grid grid-cols-4">
        {TABS.map(tab => {
          const active = pathname === tab.href
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors',
                active ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              <tab.icon className="h-5 w-5" />
              {tab.label}
            </Link>
          )
        })}
      </div>
    </nav>
    </>
  )
}
