import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const protectedRoutes = ['/tenant', '/admin', '/platform', '/counselor', '/superadmin'];
const publicRoutes = ['/login', '/register'];

const decodeTokenPayload = (token?: string | null) => {
  if (!token) {
    return null;
  }

  try {
    const [, payload = ''] = token.split('.');
    const normalizedPayload = payload.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(normalizedPayload));
  } catch (error) {
    return null;
  }
};

const isPlatformRole = (role: string) =>
  ['super_admin', 'super_admin_manager'].includes(String(role || '').toLowerCase());

const getWorkspaceDestination = (payload: any) =>
  isPlatformRole(payload?.primaryRoleKey || payload?.role)
    ? '/platform/dashboard'
    : '/tenant/dashboard';

export function middleware(request: NextRequest) {
  const token = request.cookies.get('token')?.value;
  const payload = decodeTokenPayload(token);
  const { pathname } = request.nextUrl;

  const isProtectedRoute = protectedRoutes.some((route) => pathname.startsWith(route));
  const isPublicRoute = publicRoutes.some((route) => pathname.startsWith(route));
  const isPlatformRoute = pathname.startsWith('/platform');
  const isSuperAdminRoute = pathname.startsWith('/superadmin');
  const isTenantRoute = pathname.startsWith('/tenant');
  const workspaceDestination = getWorkspaceDestination(payload);

  if (token && !payload) {
    const response = isProtectedRoute
      ? NextResponse.redirect(new URL('/login', request.url))
      : NextResponse.next();

    response.cookies.delete('token');
    return response;
  }

  if (isProtectedRoute && !token) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  if (isPublicRoute && token) {
    const url = request.nextUrl.clone();
    url.pathname = workspaceDestination;
    return NextResponse.redirect(url);
  }

  if (token && payload) {
    if (isPlatformRoute && !isPlatformRole(payload?.primaryRoleKey || payload?.role)) {
      const url = request.nextUrl.clone();
      url.pathname = '/tenant/dashboard';
      return NextResponse.redirect(url);
    }

    if (isTenantRoute && isPlatformRole(payload?.primaryRoleKey || payload?.role)) {
      const url = request.nextUrl.clone();
      url.pathname = '/platform/dashboard';
      return NextResponse.redirect(url);
    }

    if (isSuperAdminRoute && !isPlatformRole(payload?.primaryRoleKey || payload?.role)) {
      const url = request.nextUrl.clone();
      url.pathname = '/tenant/dashboard';
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.jpg$).*)'],
};
