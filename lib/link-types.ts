/**
 * What a link *is* (paper, article, codebase, ...), as opposed to its
 * category, which is what the user intends to do with it. Each type gets its
 * own content source and its own set of triage questions in the digest.
 *
 * This file is safe to import from client components (no server-only code).
 */
export const LINK_TYPES = ['paper', 'article', 'codebase', 'video', 'other'] as const

export type LinkType = (typeof LINK_TYPES)[number]

export interface LinkTypeSpec {
  label: string
  /** The questions the digest answers for this type, in display order. */
  points: readonly string[]
  /** Extra guidance for the model on how to triage this type. */
  guidance: string
}

export const LINK_TYPE_SPECS: Record<LinkType, LinkTypeSpec> = {
  paper: {
    label: 'Paper',
    points: ['Problem', 'Method', 'Result', 'Limits'],
    guidance:
      'This is a research paper. State the concrete problem, the core idea of the method, and the headline result with numbers when the text gives them. Under Limits, say what the evidence does not show.',
  },
  article: {
    label: 'Article',
    points: ['Claim', "What's new"],
    guidance:
      "This is an article or blog post. State the main claim plainly and what in it is new compared with common knowledge. If it is mostly opinion or a rehash, say so.",
  },
  codebase: {
    label: 'Codebase',
    points: ['What it does', 'Stack', 'Activity', 'Time to try'],
    guidance:
      'This is a code repository or package. Say what it does in practice, the language and main dependencies, how actively it is maintained (use the stars and last-push date when given), and roughly how long a first run would take judging by the install steps.',
  },
  video: {
    label: 'Video',
    points: ['Length', 'Takeaways'],
    guidance:
      'This is a video or talk. Usually only the title, channel and description are available, not the transcript. Summarize what it covers from those and say when the length or content is unknown rather than guessing.',
  },
  other: {
    label: 'Link',
    points: ['What it is', 'Key point'],
    guidance:
      'This link fits none of the other types (a product page, documentation, a thread, a tool). Say what it is and the single most useful point.',
  },
}

const PAPER_HOSTS = [
  'arxiv.org',
  'openreview.net',
  'biorxiv.org',
  'medrxiv.org',
  'aclanthology.org',
  'dl.acm.org',
  'ieeexplore.ieee.org',
  'proceedings.mlr.press',
  'proceedings.neurips.cc',
  'papers.nips.cc',
  'semanticscholar.org',
  'pubmed.ncbi.nlm.nih.gov',
  'nature.com',
  'science.org',
  'sciencedirect.com',
  'link.springer.com',
  'openaccess.thecvf.com',
  'roboticsproceedings.org',
  'paperswithcode.com',
  'doi.org',
]

const CODE_HOSTS = [
  'github.com',
  'gitlab.com',
  'bitbucket.org',
  'codeberg.org',
  'huggingface.co',
  'pypi.org',
  'npmjs.com',
  'crates.io',
]

const VIDEO_HOSTS = ['youtube.com', 'youtu.be', 'vimeo.com', 'twitch.tv']

function hostMatches(host: string, list: string[]): boolean {
  return list.some(h => host === h || host.endsWith(`.${h}`))
}

/**
 * Guess the type from the URL alone. Anything unrecognized is an article;
 * the digest step may refine that once it has read the page.
 */
export function detectLinkType(url: string): LinkType {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return 'other'
  }
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
  const path = parsed.pathname.toLowerCase()

  if (hostMatches(host, PAPER_HOSTS)) return 'paper'
  if (hostMatches(host, VIDEO_HOSTS)) return 'video'
  if (hostMatches(host, CODE_HOSTS)) {
    // github.com/<owner> alone is a profile, and gists/blog posts are not repos.
    if (host === 'github.com' && path.split('/').filter(Boolean).length < 2) return 'other'
    return 'codebase'
  }
  if (path.endsWith('.pdf')) return 'paper'
  return 'article'
}

export function isLinkType(value: unknown): value is LinkType {
  return typeof value === 'string' && (LINK_TYPES as readonly string[]).includes(value)
}
