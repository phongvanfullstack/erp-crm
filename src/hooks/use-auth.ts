'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { User as SupabaseUser } from '@supabase/supabase-js'

export interface AuthUser {
  id: string
  email: string
  name: string | null
  avatarUrl: string | null
  role: string
}

export function useAuth() {
  const router = useRouter()
  const [authUser, setAuthUser] = useState<SupabaseUser | null>(null)
  const [dbUser, setDbUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const useLocalDevAuth =
    process.env.NODE_ENV !== 'production' &&
    (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_URL.includes('your-project.supabase.co') ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY.includes('your-anon-key') ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY.includes('placeholder'))

  // Fetch DB user profile
  const fetchProfile = useCallback(async (userId: string) => {
    try {
      const res = await fetch('/api/auth/me')
      if (res.ok) {
        const data = await res.json()
        setDbUser(data)
      }
    } catch {
      // Profile fetch failed silently
    }
  }, [])

  useEffect(() => {
    if (useLocalDevAuth) {
      fetch('/api/auth/me')
        .then(async (res) => {
          if (!res.ok) return null
          return res.json()
        })
        .then((data) => {
          if (data?.id) {
            setDbUser(data)
            setAuthUser({ id: data.id, email: data.email } as SupabaseUser)
          } else {
            setDbUser(null)
            setAuthUser(null)
          }
        })
        .finally(() => setIsLoading(false))
      return
    }

    const supabase = createClient()

    // Get initial session
    supabase.auth.getUser().then(({ data: { user } }) => {
      setAuthUser(user)
      if (user) {
        fetchProfile(user.id)
      }
      setIsLoading(false)
    })

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const user = session?.user ?? null
        setAuthUser(user)
        if (user) {
          fetchProfile(user.id)
        } else {
          setDbUser(null)
        }
        setIsLoading(false)
      }
    )

    return () => subscription.unsubscribe()
  }, [fetchProfile, useLocalDevAuth])

  const logout = useCallback(async () => {
    if (useLocalDevAuth) {
      await fetch('/api/auth/dev-logout', { method: 'POST' })
      setAuthUser(null)
      setDbUser(null)
      router.push('/login')
      router.refresh()
      return
    }

    const supabase = createClient()
    await supabase.auth.signOut()
    setAuthUser(null)
    setDbUser(null)
    router.push('/login')
    router.refresh()
  }, [router, useLocalDevAuth])

  return {
    user: dbUser,
    authUser,
    isLoading,
    isAuthenticated: !!authUser,
    logout,
  }
}
