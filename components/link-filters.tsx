'use client'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { categoryLabel } from '@/lib/categories'
import { cn } from '@/lib/utils'
import { Download, Search, X } from 'lucide-react'

/** Status filters; any other filter value is a category slug. */
const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' },
  { value: 'favorites', label: 'Favorites' },
]

interface LinkFiltersProps {
  search: string
  onSearchChange: (value: string) => void
  filter: string
  onFilterChange: (value: string) => void
  categorySlugs: string[]
  sortBy: string
  onSortChange: (value: string) => void
  onExport: (format: 'json' | 'csv' | 'html') => void
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'shrink-0 rounded-full border px-3 py-1 text-sm transition-colors',
        active
          ? 'border-primary/50 bg-primary/15 text-foreground'
          : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground'
      )}
    >
      {children}
    </button>
  )
}

export function LinkFilters({
  search,
  onSearchChange,
  filter,
  onFilterChange,
  categorySlugs,
  sortBy,
  onSortChange,
  onExport,
}: LinkFiltersProps) {
  return (
    <div className="mb-6 space-y-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search links"
            aria-label="Search links"
            value={search}
            onChange={e => onSearchChange(e.target.value)}
            className="pl-9 pr-9"
          />
          {search && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <Select value={sortBy} onValueChange={onSortChange}>
          <SelectTrigger className="w-[7.75rem] shrink-0 sm:w-[8.5rem]" aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="created_at:desc">Newest first</SelectItem>
            <SelectItem value="created_at:asc">Oldest first</SelectItem>
            <SelectItem value="title:asc">Title A–Z</SelectItem>
            <SelectItem value="title:desc">Title Z–A</SelectItem>
          </SelectContent>
        </Select>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" className="shrink-0" aria-label="Export">
              <Download className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              Export the links shown
            </DropdownMenuLabel>
            <DropdownMenuItem onClick={() => onExport('csv')}>CSV spreadsheet</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExport('json')}>JSON</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExport('html')}>Browser bookmarks</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
        role="group"
        aria-label="Filter links"
      >
        {STATUS_FILTERS.map(f => (
          <FilterChip key={f.value} active={filter === f.value} onClick={() => onFilterChange(f.value)}>
            {f.label}
          </FilterChip>
        ))}
        {categorySlugs.length > 0 && (
          <span className="mx-1 w-px shrink-0 self-stretch bg-border" aria-hidden="true" />
        )}
        {categorySlugs.map(slug => (
          <FilterChip key={slug} active={filter === slug} onClick={() => onFilterChange(slug)}>
            {categoryLabel(slug)}
          </FilterChip>
        ))}
      </div>
    </div>
  )
}
