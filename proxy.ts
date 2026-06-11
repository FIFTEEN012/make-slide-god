import { getToken } from 'next-auth/jwt';
import { NextRequest, NextResponse } from 'next/server';

export async function proxy(request: NextRequest) {
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });

  // Protect /classroom routes — redirect unauthenticated users to home
  if (!token && request.nextUrl.pathname.startsWith('/classroom')) {
    return NextResponse.redirect(new URL('/?login=required', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/auth).*)',],
};
