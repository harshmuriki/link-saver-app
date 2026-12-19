import type { MetadataRoute } from 'next'

// Web app manifest: lets the site be added to a phone home screen and
// launched full-screen (no browser chrome), straight into the dashboard.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'LinkSaver',
    short_name: 'LinkSaver',
    description: 'Save links from anywhere and triage them later.',
    id: '/dashboard',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0a0a0a',
    theme_color: '#0a0a0a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
