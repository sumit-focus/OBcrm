import { NextResponse } from 'next/server';

const resolveCommitSha = () =>
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.GITHUB_SHA ||
  process.env.RELEASE_COMMIT_SHA ||
  process.env.NEXT_PUBLIC_APP_VERSION ||
  null;

export async function GET() {
  return NextResponse.json({
    status: 'healthy',
    service: 'frontend',
    version: process.env.NEXT_PUBLIC_APP_VERSION || '1.0.0',
    commitSha: resolveCommitSha(),
    environment:
      process.env.VERCEL_TARGET_ENV ||
      process.env.VERCEL_ENV ||
      process.env.NODE_ENV ||
      'development',
    deploymentUrl: process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
    timestamp: new Date().toISOString(),
  });
}
