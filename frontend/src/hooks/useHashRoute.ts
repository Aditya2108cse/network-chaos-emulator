import { useCallback, useEffect, useState } from 'react'

export type RouteName =
  | 'overview'
  | 'builder'
  | 'live'
  | 'profiles'
  | 'history'
  | 'compare'
  | 'reports'
  | 'settings'
  | 'laptop'

export interface ParsedRoute {
  name: RouteName
  id?: number
  query: Record<string, string>
}

const VALID_ROUTES: ReadonlySet<string> = new Set([
  'overview',
  'builder',
  'live',
  'profiles',
  'history',
  'compare',
  'reports',
  'settings',
  'laptop',
])

export function parseHash(hash: string): ParsedRoute {
  const cleaned = hash.replace(/^#\/?/, '')
  const [pathPart, queryPart] = cleaned.split('?')
  const segments = (pathPart || '').split('/').filter(Boolean)
  const rawName = segments[0] || 'overview'
  const name: RouteName = VALID_ROUTES.has(rawName) ? (rawName as RouteName) : 'overview'

  const id =
    segments[1] && /^\d+$/.test(segments[1]) && Number(segments[1]) > 0
      ? Number(segments[1])
      : undefined

  const query: Record<string, string> = {}
  if (queryPart) {
    const params = new URLSearchParams(queryPart)
    params.forEach((v, k) => {
      query[k] = v
    })
  }

  return { name, id, query }
}

export function buildHash(
  name: RouteName,
  options?: { id?: number; query?: Record<string, string | number | undefined> },
): string {
  const path =
    name === 'overview' && !options?.id
      ? '/'
      : options?.id
        ? `/${name}/${options.id}`
        : `/${name}`

  const params = new URLSearchParams()
  if (options?.query) {
    Object.entries(options.query).forEach(([k, v]) => {
      if (v !== undefined && v !== '') {
        params.set(k, String(v))
      }
    })
  }
  const qs = params.toString()
  return `#${path}${qs ? `?${qs}` : ''}`
}

export function useHashRoute() {
  const [route, setRoute] = useState<ParsedRoute>(() =>
    typeof window !== 'undefined' ? parseHash(window.location.hash) : { name: 'overview', query: {} },
  )

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = useCallback(
    (
      name: RouteName,
      options?: { id?: number; query?: Record<string, string | number | undefined> },
    ) => {
      const next = buildHash(name, options)
      if (window.location.hash !== next) {
        window.location.hash = next
      } else {
        setRoute(parseHash(next))
      }
    },
    [],
  )

  return { route, navigate }
}
