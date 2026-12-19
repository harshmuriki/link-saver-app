'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { categoryLabel } from '@/lib/categories'
import { decodeEntities } from '@/lib/text'
import { GraphEdge, GraphNode, GraphNodeType, LinkEnrichment } from '@/lib/types'
import { cn } from '@/lib/utils'
import { ExternalLink, Maximize2, Minus, Plus, Search, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ForceGraph2D, { ForceGraphMethods, NodeObject } from 'react-force-graph-2d'

// Node objects handed to the force graph. The engine mutates these in place
// (adds x/y/vx/vy and swaps link source/target for node refs), so we always
// build fresh shallow copies from the snapshot rather than the props.
interface GraphNodeObject {
  id: string
  type: GraphNodeType
  label: string
  degree: number
  x?: number
  y?: number
}

interface GraphLinkObject {
  source: string | GraphNodeObject
  target: string | GraphNodeObject
  rel: string
}

const NODE_TYPES: GraphNodeType[] = ['source', 'topic', 'concept', 'entity']

/** Plain names for the snapshot's node types. */
const TYPE_LABELS: Record<GraphNodeType, { plural: string; singular: string }> = {
  source: { plural: 'Links', singular: 'Link' },
  topic: { plural: 'Topics', singular: 'Topic' },
  concept: { plural: 'Concepts', singular: 'Concept' },
  entity: { plural: 'People & orgs', singular: 'Person or org' },
}

// Fixed palette (the canvas can't read CSS variables reliably): links blue,
// topics brand green, concepts amber, people & orgs pink.
const TYPE_COLORS: Record<GraphNodeType, string> = {
  source: '#60a5fa',
  topic: '#00c483',
  concept: '#f0a43a',
  entity: '#e879c7',
}

const CANVAS_COLORS = {
  text: '#e5e7eb',
  textHalo: 'rgba(6, 6, 6, 0.85)',
  link: 'rgba(148, 163, 184, 0.14)',
  linkHighlight: 'rgba(226, 232, 240, 0.85)',
  dimNode: 'rgba(148, 163, 184, 0.12)',
  dimLink: 'rgba(148, 163, 184, 0.04)',
}

/** The biggest hubs keep their labels even when zoomed out. */
const ALWAYS_LABELLED = 30
const HUB_SOURCE_LIMIT = 30
const FOCUS_ZOOM = 2.5
const MAX_RESULTS = 8

function nodeKey(type: GraphNodeType, label: string): string {
  return `${type}:${label.trim().toLowerCase()}`
}

function nodeVal(n: GraphNodeObject): number {
  if (n.type === 'source') return 1.2
  // Square-root growth so a 100-link topic is big but doesn't swallow the view.
  return 1.5 + Math.sqrt(Math.max(1, n.degree)) * 1.1
}

function nodeRadius(n: GraphNodeObject): number {
  return 4 * Math.sqrt(nodeVal(n))
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function domainFromUrl(url?: string): string | undefined {
  if (!url) return undefined
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return undefined
  }
}

function formatDate(dateString?: string): string | undefined {
  if (!dateString) return undefined
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return undefined
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** id of a link endpoint, whether it's still an id or a mutated node ref. */
function endpointId(end: string | GraphNodeObject): string {
  return typeof end === 'object' ? end.id : end
}

function TypeDot({ type, className }: { type: GraphNodeType; className?: string }) {
  return (
    <span
      className={cn('inline-block h-2.5 w-2.5 shrink-0 rounded-full', className)}
      style={{ backgroundColor: TYPE_COLORS[type] }}
    />
  )
}

// ---------------------------------------------------------------------------
// Details panel
// ---------------------------------------------------------------------------

interface SourcePanelData {
  kind: 'source'
  node: GraphNode
  label: string
  enrichment?: LinkEnrichment
}

interface HubPanelData {
  kind: 'hub'
  node: GraphNode
  label: string
  degree: number
  /** Connected links currently visible under the active filters. */
  sources: { id: string; label: string; url?: string }[]
  /** Connected links that exist but are hidden by the active filters. */
  hiddenByFilterCount: number
}

type PanelData = SourcePanelData | HubPanelData

function TermChips({
  label,
  type,
  items,
  onPick,
  canPick,
}: {
  label: string
  type: GraphNodeType
  items?: string[]
  onPick: (type: GraphNodeType, label: string) => void
  canPick: (type: GraphNodeType, label: string) => boolean
}) {
  if (!items || items.length === 0) return null
  return (
    <div>
      <p className="mb-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <TypeDot type={type} className="h-2 w-2" />
        {label}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item, i) =>
          canPick(type, item) ? (
            <button
              key={`${item}-${i}`}
              type="button"
              onClick={() => onPick(type, item)}
              className="rounded border border-border px-1.5 py-0.5 text-xs text-foreground/90 transition-colors hover:border-foreground/40 hover:bg-secondary"
              title={`Show “${item}” on the map`}
            >
              {item}
            </button>
          ) : (
            <span
              key={`${item}-${i}`}
              className="rounded border border-border px-1.5 py-0.5 text-xs text-muted-foreground"
            >
              {item}
            </span>
          )
        )}
      </div>
    </div>
  )
}

function DetailsPanel({
  data,
  onClose,
  onFocus,
  onPickTerm,
  canPickTerm,
}: {
  data: PanelData
  onClose: () => void
  onFocus: (id: string) => void
  onPickTerm: (type: GraphNodeType, label: string) => void
  canPickTerm: (type: GraphNodeType, label: string) => boolean
}) {
  const type = data.node.type

  return (
    <aside
      className={cn(
        'absolute z-20 flex flex-col overflow-hidden rounded-lg border border-border bg-card/95 shadow-xl shadow-black/50 backdrop-blur',
        // Bottom sheet on phones, side panel on larger screens.
        'inset-x-2 bottom-2 max-h-[58%]',
        'sm:inset-x-auto sm:bottom-auto sm:right-3 sm:top-3 sm:max-h-[calc(100%-1.5rem)] sm:w-80'
      )}
      aria-label="Details"
    >
      <div className="flex items-start gap-2 border-b border-border p-4">
        <div className="min-w-0 flex-1">
          <p className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <TypeDot type={type} className="h-2 w-2" />
            {TYPE_LABELS[type].singular}
            {data.kind === 'hub' && (
              <span>
                · {data.degree} linked {data.degree === 1 ? 'link' : 'links'}
              </span>
            )}
          </p>
          <h2 className="break-words text-sm font-semibold leading-snug text-foreground">
            {data.label}
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="-mr-2 -mt-1 shrink-0"
          onClick={onClose}
          aria-label="Close details"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        {data.kind === 'source' ? (
          <SourceDetails data={data} onPickTerm={onPickTerm} canPickTerm={canPickTerm} />
        ) : (
          <HubDetails data={data} onFocus={onFocus} />
        )}
      </div>
    </aside>
  )
}

function SourceDetails({
  data,
  onPickTerm,
  canPickTerm,
}: {
  data: SourcePanelData
  onPickTerm: (type: GraphNodeType, label: string) => void
  canPickTerm: (type: GraphNodeType, label: string) => boolean
}) {
  const { node, enrichment } = data
  const domain = domainFromUrl(node.url)
  const date = formatDate(node.ingested_on ?? enrichment?.ingested_on)
  const summary = decodeEntities(enrichment?.summary?.trim())

  return (
    <>
      <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
        {domain && <span>{domain}</span>}
        {domain && date && <span aria-hidden="true">·</span>}
        {date && <span>Saved {date}</span>}
        {node.category && (
          <>
            <span aria-hidden="true">·</span>
            <span>{categoryLabel(node.category)}</span>
          </>
        )}
      </p>

      {summary ? (
        <p className="leading-relaxed text-foreground/85">{summary}</p>
      ) : (
        <p className="text-xs italic text-muted-foreground">No summary yet.</p>
      )}

      {enrichment && (
        <div className="space-y-3">
          <TermChips label="Topics" type="topic" items={enrichment.topics} onPick={onPickTerm} canPick={canPickTerm} />
          <TermChips label="Concepts" type="concept" items={enrichment.concepts} onPick={onPickTerm} canPick={canPickTerm} />
          <TermChips label="People & orgs" type="entity" items={enrichment.entities} onPick={onPickTerm} canPick={canPickTerm} />
        </div>
      )}

      {node.url && (
        <Button asChild size="sm" className="w-full">
          <a href={node.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
            Open link
          </a>
        </Button>
      )}
    </>
  )
}

function HubDetails({ data, onFocus }: { data: HubPanelData; onFocus: (id: string) => void }) {
  if (data.sources.length === 0) {
    return (
      <p className="text-xs italic text-muted-foreground">
        {data.hiddenByFilterCount > 0
          ? 'Its links are hidden by the current filters.'
          : 'No links yet.'}
      </p>
    )
  }

  const visible = data.sources.slice(0, HUB_SOURCE_LIMIT)
  const extra = data.sources.length - visible.length

  return (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">Links about this</p>
      <ul className="-mx-2 space-y-0.5">
        {visible.map(source => (
          <li key={source.id} className="flex items-center gap-1 rounded-md hover:bg-secondary">
            <button
              type="button"
              onClick={() => onFocus(source.id)}
              className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-xs"
            >
              <TypeDot type="source" className="h-2 w-2" />
              <span className="truncate">{source.label}</span>
            </button>
            {source.url && (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 p-1.5 text-muted-foreground hover:text-foreground"
                aria-label={`Open ${source.label}`}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </li>
        ))}
      </ul>
      {(extra > 0 || data.hiddenByFilterCount > 0) && (
        <p className="pt-2 text-xs text-muted-foreground">
          {[
            extra > 0 ? `+${extra} more` : null,
            data.hiddenByFilterCount > 0 ? `${data.hiddenByFilterCount} hidden by filters` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Map
// ---------------------------------------------------------------------------

export function MemoryGraph({
  nodes,
  edges,
  enrichment,
}: {
  nodes: GraphNode[]
  edges: GraphEdge[]
  enrichment?: Record<string, LinkEnrichment>
}) {
  const fgRef = useRef<ForceGraphMethods<NodeObject<GraphNodeObject>, GraphLinkObject> | undefined>(
    undefined
  )
  const containerRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<HTMLDivElement | null>(null)
  const fittedRef = useRef(false)

  const [size, setSize] = useState({ width: 0, height: 0 })
  // Links and topics give a readable overview; concepts and people/orgs
  // (most of the 4k+ nodes) are one tap away.
  const [visibleTypes, setVisibleTypes] = useState<Record<GraphNodeType, boolean>>({
    source: true,
    topic: true,
    concept: false,
    entity: false,
  })
  const [category, setCategory] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pendingFocus, setPendingFocus] = useState<string | null>(null)

  // Measure the container so the canvas fills the available area.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => setSize({ width: el.clientWidth, height: el.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Close the search suggestions on outside clicks.
  useEffect(() => {
    if (!searchOpen) return
    const onDown = (e: PointerEvent) => {
      if (!searchRef.current?.contains(e.target as Node)) setSearchOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [searchOpen])

  // Adjacency for highlighting and the details panel, built from raw edges.
  const neighbors = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const e of edges) {
      if (!map.has(e.source)) map.set(e.source, new Set())
      if (!map.has(e.target)) map.set(e.target, new Set())
      map.get(e.source)!.add(e.target)
      map.get(e.target)!.add(e.source)
    }
    return map
  }, [edges])

  const nodeById = useMemo(() => {
    const map = new Map<string, GraphNode>()
    for (const n of nodes) map.set(n.id, n)
    return map
  }, [nodes])

  // "topic:robotics" -> node id, so panel chips can jump to their node.
  const idByKey = useMemo(() => {
    const map = new Map<string, string>()
    for (const n of nodes) map.set(nodeKey(n.type, n.label), n.id)
    return map
  }, [nodes])

  const labelOf = useCallback(
    (n: GraphNode) => decodeEntities(n.label)?.trim() || n.canonical_url || n.id,
    []
  )

  const degreeOf = useCallback(
    (n: GraphNode) => n.degree ?? neighbors.get(n.id)?.size ?? 0,
    [neighbors]
  )

  const typeCounts = useMemo(() => {
    const counts: Record<GraphNodeType, number> = { source: 0, topic: 0, concept: 0, entity: 0 }
    for (const n of nodes) counts[n.type]++
    return counts
  }, [nodes])

  const categoryOptions = useMemo(() => {
    const set = new Set<string>()
    for (const n of nodes) if (n.type === 'source' && n.category) set.add(n.category)
    return [...set].sort()
  }, [nodes])

  const passesFilters = useCallback(
    (n: GraphNode): boolean => {
      if (!visibleTypes[n.type]) return false
      if (n.type === 'source' && category !== 'all' && n.category !== category) return false
      return true
    },
    [visibleTypes, category]
  )

  // Filtered graph data. Rebuilt only when filters or the snapshot change, so
  // the simulation isn't restarted on hover or selection.
  const graphData = useMemo(() => {
    // Biggest hubs first: labels are placed in draw order, so they win overlaps.
    const kept = nodes.filter(passesFilters).sort((a, b) => degreeOf(b) - degreeOf(a))
    const keptIds = new Set(kept.map(n => n.id))
    const graphNodes: GraphNodeObject[] = kept.map(n => ({
      id: n.id,
      type: n.type,
      label: labelOf(n),
      degree: degreeOf(n),
    }))
    const graphLinks: GraphLinkObject[] = edges
      .filter(e => keptIds.has(e.source) && keptIds.has(e.target))
      .map(e => ({ source: e.source, target: e.target, rel: e.rel }))
    return { nodes: graphNodes, links: graphLinks }
  }, [nodes, edges, passesFilters, labelOf, degreeOf])

  const visibleNodeIds = useMemo(() => new Set(graphData.nodes.map(n => n.id)), [graphData])

  // The biggest visible hubs, labelled at every zoom level.
  const labelledHubs = useMemo(() => {
    const hubs = graphData.nodes
      .filter(n => n.type !== 'source')
      .sort((a, b) => b.degree - a.degree)
      .slice(0, ALWAYS_LABELLED)
    return new Set(hubs.map(n => n.id))
  }, [graphData])

  // Refit the view whenever the visible set changes.
  useEffect(() => {
    fittedRef.current = false
  }, [graphData])

  // Drop the selection if its node gets filtered out.
  useEffect(() => {
    if (selectedId && !visibleNodeIds.has(selectedId)) setSelectedId(null)
  }, [visibleNodeIds, selectedId])

  const highlightIds = useMemo(() => {
    if (!selectedId) return null
    const set = new Set<string>([selectedId])
    for (const id of neighbors.get(selectedId) ?? []) set.add(id)
    return set
  }, [selectedId, neighbors])

  const panelData = useMemo((): PanelData | null => {
    if (!selectedId) return null
    const raw = nodeById.get(selectedId)
    if (!raw) return null

    if (raw.type === 'source') {
      return {
        kind: 'source',
        node: raw,
        label: labelOf(raw),
        enrichment: raw.linksaver_id ? enrichment?.[raw.linksaver_id] : undefined,
      }
    }

    const connected = [...(neighbors.get(selectedId) ?? [])]
      .map(id => nodeById.get(id))
      .filter((n): n is GraphNode => !!n && n.type === 'source')
    const sources = connected
      .filter(n => visibleNodeIds.has(n.id))
      .map(n => ({ id: n.id, label: labelOf(n), url: n.url }))
      .sort((a, b) => a.label.localeCompare(b.label))

    return {
      kind: 'hub',
      node: raw,
      label: labelOf(raw),
      degree: degreeOf(raw),
      sources,
      hiddenByFilterCount: connected.length - sources.length,
    }
  }, [selectedId, nodeById, neighbors, enrichment, visibleNodeIds, labelOf, degreeOf])

  // Search suggestions: exact and prefix matches first, then bigger hubs.
  const results = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return []
    const scored: { node: GraphNode; label: string; score: number }[] = []
    for (const n of nodes) {
      const label = labelOf(n)
      const l = label.toLowerCase()
      const at = l.indexOf(q)
      if (at === -1) continue
      const score =
        (l === q ? 0 : at === 0 ? 1 : 2) * 1e6 +
        (n.type === 'source' ? 5e5 : 0) -
        degreeOf(n) * 10 +
        label.length
      scored.push({ node: n, label, score })
    }
    return scored.sort((a, b) => a.score - b.score).slice(0, MAX_RESULTS)
  }, [search, nodes, labelOf, degreeOf])

  /**
   * Select a node and bring it into view, turning on its type (and clearing
   * the category filter) first if it is hidden. Centering waits for the
   * simulation to place the node; see the pendingFocus effect.
   */
  const focusNode = useCallback(
    (id: string) => {
      const raw = nodeById.get(id)
      if (!raw) return
      if (!visibleTypes[raw.type]) setVisibleTypes(prev => ({ ...prev, [raw.type]: true }))
      if (raw.type === 'source' && category !== 'all' && raw.category !== category) setCategory('all')
      setSelectedId(id)
      setPendingFocus(id)
    },
    [nodeById, visibleTypes, category]
  )

  useEffect(() => {
    if (!pendingFocus) return
    let frame = 0
    let tries = 0
    const tick = () => {
      const node = graphData.nodes.find(n => n.id === pendingFocus)
      if (node && node.x != null && node.y != null && fgRef.current) {
        fittedRef.current = true // don't let a pending auto-fit pull the view away
        fgRef.current.centerAt(node.x, node.y, 700)
        fgRef.current.zoom(FOCUS_ZOOM, 700)
        setPendingFocus(null)
        return
      }
      if (++tries < 180) frame = requestAnimationFrame(tick)
      else setPendingFocus(null)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [pendingFocus, graphData])

  const pickResult = (id: string) => {
    setSearchOpen(false)
    setSearch('')
    focusNode(id)
  }

  const canPickTerm = useCallback(
    (type: GraphNodeType, label: string) => idByKey.has(nodeKey(type, label)),
    [idByKey]
  )
  const pickTerm = useCallback(
    (type: GraphNodeType, label: string) => {
      const id = idByKey.get(nodeKey(type, label))
      if (id) focusNode(id)
    },
    [idByKey, focusNode]
  )

  const toggleType = (type: GraphNodeType) =>
    setVisibleTypes(prev => ({ ...prev, [type]: !prev[type] }))

  const handleNodeClick = useCallback((node: NodeObject<GraphNodeObject>) => {
    const n = node as GraphNodeObject
    setSelectedId(prev => (prev === n.id ? null : n.id))
  }, [])

  const zoomBy = (factor: number) => {
    const fg = fgRef.current
    if (fg) fg.zoom(fg.zoom() * factor, 250)
  }
  const fitView = () => fgRef.current?.zoomToFit(500, 40)

  const nodeColor = useCallback(
    (node: NodeObject<GraphNodeObject>): string => {
      const n = node as GraphNodeObject
      if (!highlightIds || highlightIds.has(n.id)) return TYPE_COLORS[n.type]
      return CANVAS_COLORS.dimNode
    },
    [highlightIds]
  )

  const linkColor = useCallback(
    (link: GraphLinkObject): string => {
      if (!selectedId) return CANVAS_COLORS.link
      const touches = endpointId(link.source) === selectedId || endpointId(link.target) === selectedId
      return touches ? CANVAS_COLORS.linkHighlight : CANVAS_COLORS.dimLink
    },
    [selectedId]
  )

  const linkWidth = useCallback(
    (link: GraphLinkObject): number => {
      if (!selectedId) return 0.6
      const touches = endpointId(link.source) === selectedId || endpointId(link.target) === selectedId
      return touches ? 1.5 : 0.4
    },
    [selectedId]
  )

  // Labels: the biggest hubs always; every hub once zoomed in; the selected
  // node and its neighbours (links included) while something is selected.
  const labelRects = useRef<{ x: number; y: number; w: number; h: number }[]>([])
  const nodeCanvasObject = useCallback(
    (node: NodeObject<GraphNodeObject>, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const n = node as GraphNodeObject
      if (n.x == null || n.y == null) return
      const selected = n.id === selectedId
      let show: boolean
      if (highlightIds) {
        show = highlightIds.has(n.id) && (n.type !== 'source' || selected || globalScale >= 1.5)
      } else {
        show = n.type !== 'source' && (labelledHubs.has(n.id) || globalScale >= 1.8)
      }
      if (!show) return

      const fontSize = (selected ? 13 : 11.5) / globalScale
      ctx.font = `${selected ? 600 : 500} ${fontSize}px ui-sans-serif, system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      const text = truncate(n.label, n.type === 'source' ? 42 : 28)
      const y = n.y + nodeRadius(n) + 2 / globalScale
      // Skip a label that would overlap one already drawn this frame.
      const w = ctx.measureText(text).width
      const rect = { x: n.x - w / 2, y, w, h: fontSize * 1.2 }
      const overlaps = labelRects.current.some(
        r => rect.x < r.x + r.w && r.x < rect.x + rect.w && rect.y < r.y + r.h && r.y < rect.y + rect.h
      )
      if (overlaps && !selected) return
      labelRects.current.push(rect)
      ctx.lineWidth = 3 / globalScale
      ctx.strokeStyle = CANVAS_COLORS.textHalo
      ctx.lineJoin = 'round'
      ctx.strokeText(text, n.x, y)
      ctx.fillStyle = CANVAS_COLORS.text
      ctx.fillText(text, n.x, y)

      if (selected) {
        ctx.beginPath()
        ctx.arc(n.x, n.y, nodeRadius(n) + 2.5 / globalScale, 0, 2 * Math.PI)
        ctx.lineWidth = 1.5 / globalScale
        ctx.strokeStyle = '#ffffff'
        ctx.stroke()
      }
    },
    [highlightIds, labelledHubs, selectedId]
  )

  const isEmpty = graphData.nodes.length === 0

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Search + filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div ref={searchRef} className="relative sm:w-60 sm:shrink-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => {
              setSearch(e.target.value)
              setSearchOpen(true)
            }}
            onFocus={() => setSearchOpen(true)}
            onKeyDown={e => {
              if (e.key === 'Enter' && results[0]) pickResult(results[0].node.id)
              if (e.key === 'Escape') setSearchOpen(false)
            }}
            placeholder="Find a topic, person or link"
            aria-label="Find on the map"
            className="pl-9"
          />
          {searchOpen && search.trim() && (
            <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-md border border-border bg-popover shadow-xl">
              {results.length === 0 ? (
                <p className="px-3 py-2 text-sm text-muted-foreground">No matches</p>
              ) : (
                <ul role="listbox" aria-label="Matches">
                  {results.map(({ node, label }) => (
                    <li key={node.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => pickResult(node.id)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-secondary"
                      >
                        <TypeDot type={node.type} />
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {TYPE_LABELS[node.type].singular}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:min-w-0 sm:flex-1 sm:px-0">
          {NODE_TYPES.map(type => {
            const active = visibleTypes[type]
            return (
              <button
                key={type}
                type="button"
                onClick={() => toggleType(type)}
                aria-pressed={active}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors',
                  active
                    ? 'border-foreground/25 bg-secondary text-foreground'
                    : 'border-border text-muted-foreground hover:text-foreground'
                )}
              >
                <TypeDot type={type} className={cn(!active && 'opacity-40')} />
                {TYPE_LABELS[type].plural}
                <span className="text-xs text-muted-foreground">{typeCounts[type].toLocaleString()}</span>
              </button>
            )
          })}

          {categoryOptions.length > 0 && (
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger size="sm" className="ml-auto w-36 shrink-0" aria-label="Link category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">All categories</SelectItem>
                {categoryOptions.map(slug => (
                  <SelectItem key={slug} value={slug}>
                    {categoryLabel(slug)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.03),transparent_70%)]"
      >
        {isEmpty && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
            Nothing to show. Turn on a type above or choose another category.
          </div>
        )}
        {size.width > 0 && size.height > 0 && (
          <ForceGraph2D<GraphNodeObject, GraphLinkObject>
            ref={fgRef}
            graphData={graphData}
            width={size.width}
            height={size.height}
            backgroundColor="rgba(0,0,0,0)"
            nodeRelSize={4}
            nodeVal={nodeVal}
            nodeLabel={(node: NodeObject<GraphNodeObject>) => (node as GraphNodeObject).label}
            nodeColor={nodeColor}
            nodeCanvasObjectMode={() => 'after'}
            nodeCanvasObject={nodeCanvasObject}
            onRenderFramePre={() => {
              labelRects.current = []
            }}
            linkColor={linkColor}
            linkWidth={linkWidth}
            onNodeClick={handleNodeClick}
            onBackgroundClick={() => setSelectedId(null)}
            cooldownTicks={120}
            onEngineStop={() => {
              if (!fittedRef.current) {
                fittedRef.current = true
                fgRef.current?.zoomToFit(600, 40)
              }
            }}
          />
        )}

        {/* View controls */}
        <div
          className={cn(
            'absolute bottom-3 right-3 z-10 flex-col overflow-hidden rounded-md border border-border bg-card/90 backdrop-blur',
            // On phones the details sheet covers the bottom; hide controls then.
            panelData ? 'hidden sm:flex' : 'flex'
          )}
        >
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-none" onClick={() => zoomBy(1.5)} aria-label="Zoom in">
            <Plus className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-none border-y border-border" onClick={() => zoomBy(1 / 1.5)} aria-label="Zoom out">
            <Minus className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-none" onClick={fitView} aria-label="Fit everything">
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
        </div>

        {!panelData && !isEmpty && (
          <p className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md bg-background/70 px-2 py-1 text-xs text-muted-foreground backdrop-blur">
            <span className="hidden sm:inline">Scroll to zoom · drag to move · click a dot for details</span>
            <span className="sm:hidden">Pinch to zoom · tap a dot</span>
          </p>
        )}

        {panelData && (
          <DetailsPanel
            data={panelData}
            onClose={() => setSelectedId(null)}
            onFocus={focusNode}
            onPickTerm={pickTerm}
            canPickTerm={canPickTerm}
          />
        )}
      </div>
    </div>
  )
}
