import { cn } from '@/lib/utils'

/**
 * LinkSaver mark: a bookmark ribbon (a saved link) with a node punched
 * through it (the memory map). Drawn in currentColor with an even-odd hole,
 * so it sits on any background. The same shape, on a dark tile, is used for
 * the app icons in public/ (see scripts/render-icons.sh).
 */
export const LOGO_PATH =
  'M18 10h28a4 4 0 0 1 4 4v40.5a1.5 1.5 0 0 1-2.4 1.2L32 44 16.4 55.7a1.5 1.5 0 0 1-2.4-1.2V14a4 4 0 0 1 4-4Z' +
  'M26 25.5a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={cn('h-5 w-5 text-primary', className)}
    >
      <path d={LOGO_PATH} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <LogoMark />
      <span className="font-semibold tracking-tight text-foreground">LinkSaver</span>
    </span>
  )
}
