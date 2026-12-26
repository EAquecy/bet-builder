'use client'

import { useCallback, useEffect, useState } from 'react'

interface Loaded<T> {
  key: string
  data: T | null
  error: string | null
}

/** Loads JSON for a URL. Changing the URL shows a loading state; `retry` refetches in place. */
export function useJson<T>(url: string | null) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<Loaded<T> | null>(null)
  const key = `${url}#${attempt}`

  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        const body = await res.json()
        if (!res.ok) throw new Error(body?.error ?? 'Something went wrong.')
        setState({ key, data: body as T, error: null })
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        const message = e instanceof TypeError || e instanceof SyntaxError ? 'The server could not be reached.' : (e as Error).message
        setState({ key, data: null, error: message })
      })
    return () => controller.abort()
  }, [url, key])

  const current = state?.key === key ? state : null
  return { data: current?.data ?? null, error: current?.error ?? null, retry: useCallback(() => setAttempt((n) => n + 1), []) }
}
