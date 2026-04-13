import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  LEGACY_FRONTEND_TOKEN_COOKIE,
  WORKSPACE_SESSION_COOKIE,
  getAuthRouteDecision,
  getWorkspaceDestination,
  resolveWorkspaceSession,
} from '@/services/authWorkspace';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const workspaceCookieValue =
    request.cookies.get(WORKSPACE_SESSION_COOKIE)?.value || '';
  const legacyToken = request.cookies.get(LEGACY_FRONTEND_TOKEN_COOKIE)?.value || '';
  const session = resolveWorkspaceSession({
    workspaceCookieValue,
    legacyToken,
  });

  const applyCookieUpdates = (response: NextResponse) => {
    if (session.source === 'legacy-token' && session.workspace) {
      response.cookies.set(WORKSPACE_SESSION_COOKIE, session.workspace, {
        path: '/',
        sameSite: 'lax',
        secure: request.nextUrl.protocol === 'https:',
        maxAge: 60 * 60 * 24 * 7,
      });
      response.cookies.delete(LEGACY_FRONTEND_TOKEN_COOKIE);
    }

    if (session.hasInvalidLegacyToken) {
      response.cookies.delete(LEGACY_FRONTEND_TOKEN_COOKIE);
      response.cookies.delete(WORKSPACE_SESSION_COOKIE);
    }

    return response;
  };

  const decision = getAuthRouteDecision({
    pathname,
    workspace: session.workspace,
  });

  if (decision.action === 'redirect' && decision.destination) {
    const url = request.nextUrl.clone();
    url.pathname = decision.destination;
    return applyCookieUpdates(NextResponse.redirect(url));
  }

  if (session.hasInvalidLegacyToken) {
    const fallbackUrl = request.nextUrl.clone();
    fallbackUrl.pathname = '/login';
    return applyCookieUpdates(NextResponse.redirect(fallbackUrl));
  }

  if (!session.isAuthenticated && pathname === '/') {
    return applyCookieUpdates(NextResponse.next());
  }

  if (session.isAuthenticated && pathname === '/') {
    const url = request.nextUrl.clone();
    url.pathname = getWorkspaceDestination(session.workspace);
    return applyCookieUpdates(NextResponse.redirect(url));
  }

  return applyCookieUpdates(NextResponse.next());
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.jpg$).*)'],
};
