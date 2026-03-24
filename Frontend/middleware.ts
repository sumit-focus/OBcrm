import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Define routes that require authentication
const protectedRoutes = ['/admin', '/platform', '/counselor'];

// Define routes that should redirect to dashboard if ALREADY logged in
const publicRoutes = ['/login', '/register'];

export function middleware(request: NextRequest) {
    const token = request.cookies.get('token')?.value;
    const { pathname } = request.nextUrl;

    const isProtectedRoute = protectedRoutes.some(route => pathname.startsWith(route));
    const isPublicRoute = publicRoutes.some(route => pathname.startsWith(route));

    // 1. Redirect unauthenticated users to /login
    if (isProtectedRoute && !token) {
        const url = request.nextUrl.clone();
        url.pathname = '/login';
        return NextResponse.redirect(url);
    }

    // 2. Redirect authenticated users away from auth pages
    if (isPublicRoute && token) {
        const url = request.nextUrl.clone();
        url.pathname = '/admin'; // Redirect to their dashboard
        return NextResponse.redirect(url);
    }

    return NextResponse.next();
}

// Optimize the middleware to only run on relevant paths (ignore static files, images, etc.)
export const config = {
    matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.jpg$).*)'],
};