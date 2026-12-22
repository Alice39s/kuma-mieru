import { applyFramePolicy } from '@/utils/frame-policy';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

export function proxy(_request: NextRequest) {
  const response = NextResponse.next();
  applyFramePolicy(response.headers, process.env.ALLOW_EMBEDDING);
  return response;
}

export const config = {
  matcher: '/:path*',
};
