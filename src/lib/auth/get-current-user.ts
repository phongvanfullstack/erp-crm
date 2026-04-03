import { createClient } from '@/lib/supabase/server'
import { prisma } from '@/lib/prisma'
import { cookies } from 'next/headers'
import type { User } from '@prisma/client'

export class AuthError extends Error {
  status: number
  constructor(message: string, status = 401) {
    super(message)
    this.name = 'AuthError'
    this.status = status
  }
}

/**
 * Get the current authenticated user from Supabase session + Prisma DB.
 * Use in API routes. Throws AuthError if not authenticated.
 */
export async function getCurrentUser(): Promise<User> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const useLocalDevAuth =
    process.env.NODE_ENV !== 'production' &&
    (!supabaseUrl ||
      !supabaseKey ||
      supabaseUrl.includes('your-project.supabase.co') ||
      supabaseKey.includes('your-anon-key') ||
      supabaseKey.includes('placeholder'))

  if (useLocalDevAuth) {
    const cookieStore = await cookies()
    const devUserId = cookieStore.get('dev_user_id')?.value
    if (!devUserId) {
      throw new AuthError('Unauthorized')
    }

    const user = await prisma.user.findUnique({ where: { id: devUserId } })
    if (!user) {
      throw new AuthError('User not found in database', 404)
    }
    return user
  }

  const supabase = await createClient()
  const { data: { user: authUser }, error } = await supabase.auth.getUser()

  if (error || !authUser) {
    throw new AuthError('Unauthorized')
  }

  // If a record exists with matching email but wrong ID (e.g. from dev seed),
  // sync the ID to match Supabase before upserting.
  const byEmail = await prisma.user.findUnique({ where: { email: authUser.email! } })
  if (byEmail && byEmail.id !== authUser.id) {
    await prisma.$executeRaw`UPDATE "User" SET id = ${authUser.id} WHERE email = ${authUser.email!}`
  }

  const user = await prisma.user.upsert({
    where: { id: authUser.id },
    update: {},
    create: {
      id: authUser.id,
      email: authUser.email!,
      name: authUser.user_metadata?.full_name ?? authUser.email!.split('@')[0],
      role: 'MEMBER',
    },
  })

  return user
}

/**
 * Convenience wrapper: get current user or return null (no throw).
 */
export async function getCurrentUserOrNull(): Promise<User | null> {
  try {
    return await getCurrentUser()
  } catch {
    return null
  }
}
