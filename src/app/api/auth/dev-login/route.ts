import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

const DEFAULT_DEV_PASSWORDS: Record<string, string> = {
  'admin@your-domain.com': 'Admin@123456',
  'manager@your-domain.com': 'Manager@123456',
  'member@your-domain.com': 'Member@123456',
  'admin@test.rtr.com': 'TestAdmin123!',
  'manager@test.rtr.com': 'TestManager123!',
  'member@test.rtr.com': 'TestMember123!',
  'viewer@test.rtr.com': 'TestViewer123!',
}

function getDevPasswords(): Record<string, string> {
  const merged = { ...DEFAULT_DEV_PASSWORDS }
  const raw = process.env.DEV_LOGIN_CREDENTIALS

  if (!raw) return merged

  // Format: email:password,email2:password2
  for (const pair of raw.split(',')) {
    const [emailRaw, ...passwordParts] = pair.split(':')
    const email = String(emailRaw || '').toLowerCase().trim()
    const password = passwordParts.join(':').trim()

    if (!email || !password) continue
    merged[email] = password
  }

  return merged
}

export async function POST(req: NextRequest) {
  const isDev = process.env.NODE_ENV !== 'production'
  if (!isDev) {
    return NextResponse.json({ error: 'Not Found' }, { status: 404 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const supabaseConfigured =
    !!supabaseUrl &&
    !!supabaseKey &&
    !supabaseUrl.includes('your-project.supabase.co') &&
    !supabaseKey.includes('your-anon-key') &&
    !supabaseKey.includes('placeholder')

  if (supabaseConfigured) {
    return NextResponse.json({ error: 'Supabase is configured. Use normal login.' }, { status: 400 })
  }

  const body = await req.json().catch(() => ({}))
  const email = String(body?.email || '').toLowerCase().trim()
  const password = String(body?.password || '')
  const devPasswords = getDevPasswords()

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required' }, { status: 400 })
  }

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    return NextResponse.json({ error: 'User not found in database. Run seed first.' }, { status: 404 })
  }

  const expectedPassword = devPasswords[email]
  const knownDevPasswords = new Set(Object.values(devPasswords))
  const isPasswordValid = expectedPassword
    ? expectedPassword === password
    : knownDevPasswords.has(password)

  if (!isPasswordValid) {
    return NextResponse.json({ error: 'Invalid login credentials' }, { status: 401 })
  }

  const res = NextResponse.json({ ok: true, userId: user.id })
  res.cookies.set('dev_user_id', user.id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  })

  return res
}
