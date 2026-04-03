import { NextResponse } from 'next/server'

export async function POST() {
  const isDev = process.env.NODE_ENV !== 'production'
  if (!isDev) {
    return NextResponse.json({ error: 'Not Found' }, { status: 404 })
  }

  const res = NextResponse.json({ ok: true })
  res.cookies.set('dev_user_id', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    path: '/',
    maxAge: 0,
  })

  return res
}
