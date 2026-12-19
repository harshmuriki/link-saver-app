'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { categoryLabel } from '@/lib/categories'
import { detectLinkType, LINK_TYPE_SPECS, LinkType } from '@/lib/link-types'
import { decodeEntities } from '@/lib/text'
import { DigestVerdict, Link, LinkCategory, LinkEnrichment } from '@/lib/types'
import { cn } from '@/lib/utils'
import {
  Check,
  ChevronDown,
  Code2,
  FileText,
  GraduationCap,
  Link2,
  Loader2,
  type LucideIcon,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Star,
  Tag,
  Trash2,
} from 'lucide-react'
import Image from 'next/image'
import { memo, useCallback, useState } from 'react'

const TYPE_ICONS: Record<LinkType, LucideIcon> = {
  paper: GraduationCap,
  article: FileText,
  codebase: Code2,
  video: PlayCircle,
  other: Link2,
}

const VERDICTS: Record<DigestVerdict, { label: string; className: string }> = {
  read: { label: 'Worth a read', className: 'border-primary/40 text-primary' },
  skim: { label: 'Skim', className: 'border-amber-400/40 text-amber-400' },
  reference: { label: 'Reference', className: 'border-blue-400/40 text-blue-400' },
  skip: { label: 'Skip', className: 'text-muted-foreground' },
}

/** Text colour for a category label; built-ins keep their familiar colours. */
function categoryTone(slug: string): string {
  if (slug === 'general_info') return 'text-blue-400'
  if (slug === 'try_implementing') return 'text-amber-400'
  return 'text-violet-400'
}

const MAX_TOPICS = 4

function formatDate(dateString: string): string {
  const date = new Date(dateString)
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  })
}

/** "example.com/some/path" for links saved without a title. */
function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
}

interface LinkCardProps {
  link: Link
  categoryOptions: string[]
  onToggleRead: (id: string, isRead: boolean) => void
  onSetCategory: (id: string, category: LinkCategory) => void
  onDelete: (id: string) => void
  /** Generate the AI digest for this link; rejects with a readable message. */
  onDigest: (id: string) => Promise<void>
  /** AI enrichment for this link, when a graph snapshot has processed it. */
  enrichment?: LinkEnrichment
  /** Kept for callers; the card no longer shows a "not processed" note. */
  hasSnapshot?: boolean
}

export const LinkCard = memo(function LinkCard({
  link,
  categoryOptions,
  onToggleRead,
  onSetCategory,
  onDelete,
  onDigest,
  enrichment,
}: LinkCardProps) {
  const digest = link.digest ?? null
  const linkType: LinkType = digest?.type ?? detectLinkType(link.url)
  const TypeIcon = TYPE_ICONS[linkType]
  const title = decodeEntities(link.title)?.trim() || shortUrl(link.url)
  // The digest is written for triage, so it wins over the map summary, which
  // wins over the page's own description.
  const summary = decodeEntities(
    digest?.gist || enrichment?.summary?.trim() || link.description
  )
  const topics = enrichment?.topics ?? []
  const [digesting, setDigesting] = useState(false)
  const [digestError, setDigestError] = useState<string | null>(null)

  const handleDigest = useCallback(async () => {
    setDigesting(true)
    setDigestError(null)
    try {
      await onDigest(link.id)
    } catch (err) {
      setDigestError(err instanceof Error ? err.message : 'Could not summarize.')
    } finally {
      setDigesting(false)
    }
  }, [link.id, onDigest])

  const toggleRead = useCallback(
    () => onToggleRead(link.id, !link.is_read),
    [link.id, link.is_read, onToggleRead]
  )

  const pickCategory = useCallback(
    (value: string) => onSetCategory(link.id, value === '' ? null : value),
    [link.id, onSetCategory]
  )

  const handleDelete = useCallback(() => onDelete(link.id), [link.id, onDelete])

  return (
    <article className="rounded-lg border border-border bg-card p-4 transition-colors hover:border-foreground/20">
      <div className="flex gap-3">
        {link.image_url ? (
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md bg-muted">
            <Image
              src={link.image_url}
              alt=""
              width={56}
              height={56}
              className="h-full w-full object-cover"
              unoptimized
            />
          </div>
        ) : (
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground"
            title={LINK_TYPE_SPECS[linkType].label}
          >
            <TypeIcon className="h-4 w-4" />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              'line-clamp-2 break-words font-medium leading-snug transition-colors hover:text-primary',
              link.is_read ? 'text-muted-foreground' : 'text-foreground'
            )}
          >
            {!link.is_read && (
              <span
                className="mr-2 inline-block h-2 w-2 -translate-y-px rounded-full bg-primary align-middle"
                aria-label="Unread"
              />
            )}
            {title}
          </a>

          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            {link.domain && <span>{link.domain}</span>}
            {link.domain && <span aria-hidden="true">·</span>}
            <span>{LINK_TYPE_SPECS[linkType].label}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={link.created_at}>{formatDate(link.created_at)}</time>
            {link.category && (
              <>
                <span aria-hidden="true">·</span>
                <span className={cn('inline-flex items-center gap-1', categoryTone(link.category))}>
                  <Tag className="h-3 w-3" />
                  {categoryLabel(link.category)}
                </span>
              </>
            )}
            {link.is_favorite && (
              <Star className="ml-0.5 h-3 w-3 fill-yellow-500 text-yellow-500" aria-label="Favorite" />
            )}
          </p>

          {summary && (
            <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-foreground/80">
              {summary}
            </p>
          )}

          {digest && (
            <div className="mt-2 space-y-1.5 text-sm text-muted-foreground">
              <p>
                <Badge
                  variant="outline"
                  className={cn('mr-1.5 font-normal', VERDICTS[digest.verdict].className)}
                >
                  {VERDICTS[digest.verdict].label}
                </Badge>
                {digest.why}
              </p>
              {digest.points.length > 0 && (
                <dl className="space-y-0.5 border-l border-border pl-3">
                  {digest.points.map(point => (
                    <div key={point.label}>
                      <dt className="inline font-medium text-foreground/80">{point.label}: </dt>
                      <dd className="inline">{point.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {digest.partial && (
                <p className="text-xs italic text-muted-foreground/70">
                  Based on limited text from the page.
                </p>
              )}
            </div>
          )}

          {topics.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {topics.slice(0, MAX_TOPICS).map((topic, i) => (
                <span
                  key={`${topic}-${i}`}
                  className="rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground"
                >
                  {topic}
                </span>
              ))}
              {topics.length > MAX_TOPICS && (
                <span className="px-1 py-0.5 text-xs text-muted-foreground">
                  +{topics.length - MAX_TOPICS}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="-mx-2 mt-3 flex items-center gap-0.5 border-t border-border px-0 pt-2 sm:mx-0 sm:gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 px-2 text-xs"
          onClick={toggleRead}
        >
          {link.is_read ? (
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          ) : (
            <Check className="mr-1.5 h-3.5 w-3.5" />
          )}
          {link.is_read ? 'Mark unread' : 'Mark as read'}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs">
              <Tag className="mr-1.5 h-3.5 w-3.5" />
              <span className="max-w-[7rem] truncate">
                {link.category ? categoryLabel(link.category) : 'Category'}
              </span>
              <ChevronDown className="ml-1 h-3 w-3 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              Category
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup value={link.category ?? ''} onValueChange={pickCategory}>
              <DropdownMenuRadioItem value="">None</DropdownMenuRadioItem>
              {categoryOptions.map(slug => (
                <DropdownMenuRadioItem key={slug} value={slug}>
                  {categoryLabel(slug)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {!digest && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={handleDigest}
            disabled={digesting}
            aria-label="Summarize with AI"
            title="Summarize with AI"
          >
            {digesting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin sm:mr-1.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 sm:mr-1.5" />
            )}
            {/* Icon-only on phones so the row fits one line. */}
            <span className="hidden sm:inline">{digesting ? 'Summarizing…' : 'Summarize'}</span>
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="ml-auto h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          onClick={handleDelete}
          aria-label="Delete link"
          title="Delete link"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {digestError && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {digestError}
        </p>
      )}
    </article>
  )
})
