'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Check, ChevronRight, Copy, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = useCallback(async (id: string, text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(id)
    setTimeout(() => setCopied(c => (c === id ? null : c)), 2000)
  }, [])
  return { copied, copy }
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="font-semibold text-foreground">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

export default function ApiKeyPage() {
  const [apiKey, setApiKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [regenerating, setRegenerating] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [baseUrl, setBaseUrl] = useState('')
  const { copied, copy } = useCopy()

  useEffect(() => {
    setBaseUrl(window.location.origin)
  }, [])

  const fetchApiKey = useCallback(async () => {
    try {
      const res = await fetch('/api/user/api-key')
      if (res.ok) {
        const data = await res.json()
        setApiKey(data.api_key)
      }
    } catch {
      // Leave the key empty; the page shows the loading placeholder's fallback.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchApiKey()
  }, [fetchApiKey])

  const regenerateApiKey = async () => {
    const ok = window.confirm(
      'Create a new API key?\n\nThe current key stops working immediately. Update your iPhone Shortcut and the link-ingestor with the new key.'
    )
    if (!ok) return
    setRegenerating(true)
    try {
      const res = await fetch('/api/user/api-key', { method: 'POST' })
      if (res.ok) {
        const data = await res.json()
        setApiKey(data.api_key)
        setShowKey(true)
      }
    } catch {
      // Keep showing the old key; nothing changed.
    } finally {
      setRegenerating(false)
    }
  }

  const maskedKey = apiKey ? `${apiKey.slice(0, 6)}${'•'.repeat(20)}${apiKey.slice(-4)}` : ''
  const saveUrl = `${baseUrl}/api/links`

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">API Key</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your key lets the iPhone Shortcut and scripts save links to your account.
        </p>
      </div>

      <Section
        title="Your key"
        description="Keep it private: anyone with this key can read and change your links."
      >
        {loading ? (
          <div className="h-10 animate-pulse rounded-md bg-muted" />
        ) : (
          <div className="space-y-3">
            <div className="relative">
              <Input
                value={showKey ? apiKey || '' : maskedKey}
                readOnly
                aria-label="API key"
                className="pr-10 font-mono text-sm"
              />
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
                onClick={() => setShowKey(!showKey)}
                aria-label={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => apiKey && copy('key', apiKey)} disabled={!apiKey}>
                {copied === 'key' ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
                {copied === 'key' ? 'Copied' : 'Copy key'}
              </Button>
              <Button size="sm" variant="outline" onClick={regenerateApiKey} disabled={regenerating}>
                <RefreshCw className={`mr-1.5 h-4 w-4 ${regenerating ? 'animate-spin' : ''}`} />
                New key
              </Button>
            </div>
          </div>
        )}
      </Section>

      <Section
        title="Save links from your iPhone"
        description="Set up a Shortcut once, then save any link from the share sheet."
      >
        <ol className="space-y-4 text-sm">
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium">1</span>
            <p className="pt-0.5 text-muted-foreground">
              In the Shortcuts app, create a shortcut and turn on{' '}
              <span className="text-foreground">Show in Share Sheet</span> (accepting URLs).
            </p>
          </li>
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium">2</span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-muted-foreground">
                Add a <span className="text-foreground">Get Contents of URL</span> action with these
                settings:
              </p>
              <dl className="mt-3 divide-y divide-border rounded-md border border-border text-sm">
                <div className="flex items-center gap-3 px-3 py-2">
                  <dt className="w-16 shrink-0 text-muted-foreground">URL</dt>
                  <dd className="min-w-0 flex-1 truncate font-mono text-foreground">{saveUrl}</dd>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => copy('url', saveUrl)}
                    aria-label="Copy URL"
                  >
                    {copied === 'url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
                <div className="flex gap-3 px-3 py-2">
                  <dt className="w-16 shrink-0 text-muted-foreground">Method</dt>
                  <dd className="font-mono text-foreground">POST</dd>
                </div>
                <div className="flex gap-3 px-3 py-2">
                  <dt className="w-16 shrink-0 text-muted-foreground">Header</dt>
                  <dd className="min-w-0 font-mono text-foreground">
                    x-api-key <span className="text-muted-foreground">=</span> your key
                  </dd>
                </div>
                <div className="flex gap-3 px-3 py-2">
                  <dt className="w-16 shrink-0 text-muted-foreground">Body</dt>
                  <dd className="min-w-0 text-foreground">
                    JSON, with a <span className="font-mono">url</span> field set to{' '}
                    <span className="text-muted-foreground">Shortcut Input</span>
                  </dd>
                </div>
              </dl>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium">3</span>
            <p className="pt-0.5 text-muted-foreground">
              Share any page to the shortcut. It appears at the top of your Links list.
            </p>
          </li>
        </ol>
      </Section>

      <details className="group rounded-lg border border-border bg-card">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-5 font-semibold text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-90" />
          API reference
          <span className="text-sm font-normal text-muted-foreground">for scripts and other apps</span>
        </summary>
        <div className="space-y-3 border-t border-border p-5">
          <p className="text-sm text-muted-foreground">
            Send your key in the{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">x-api-key</code> header.
            Responses are JSON shaped <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">{'{ data }'}</code>.
          </p>
          <ApiEndpoint method="POST" path="/api/links" description="Save a link (an existing URL is updated)" body={`{"url": "https://example.com", "title": "optional", "is_favorite": false}`} />
          <ApiEndpoint method="GET" path="/api/links" description="List links" params="?page=1&limit=20&is_read=false&is_favorite=true&category=slug&search=word&sort_by=created_at&sort_order=desc" />
          <ApiEndpoint method="GET" path="/api/links/:id" description="Get one link" />
          <ApiEndpoint method="PATCH" path="/api/links/:id" description="Update a link" body={`{"title": "New title", "is_read": true, "is_favorite": true, "category": "slug"}`} />
          <ApiEndpoint method="DELETE" path="/api/links/:id" description="Delete a link" />
          <ApiEndpoint method="POST" path="/api/links/:id/read" description="Mark as read (DELETE marks unread)" />
          <ApiEndpoint method="POST" path="/api/links/:id/favorite" description="Add to favorites (DELETE removes)" />
          <ApiEndpoint method="GET" path="/api/links/export" description="Export links" params="?format=json|csv|html&from=2026-01-01&to=2026-12-31" />
          <ApiEndpoint method="GET" path="/api/links/stats" description="Counts: total, unread, favorites, this week" />
        </div>
      </details>
    </div>
  )
}

const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-green-500/15 text-green-400',
  POST: 'bg-blue-500/15 text-blue-400',
  PATCH: 'bg-yellow-500/15 text-yellow-400',
  DELETE: 'bg-red-500/15 text-red-400',
}

function ApiEndpoint({
  method,
  path,
  description,
  body,
  params,
}: {
  method: string
  path: string
  description: string
  body?: string
  params?: string
}) {
  return (
    <div className="rounded-md border border-border p-3">
      <div className="flex items-center gap-2">
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${METHOD_COLORS[method]}`}>{method}</span>
        <code className="text-sm text-foreground">{path}</code>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      {params && <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{params}</p>}
      {body && <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{body}</p>}
    </div>
  )
}
