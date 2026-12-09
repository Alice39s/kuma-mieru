import { apiApp } from '@/server/app';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return apiApp.fetch(request);
}

export function POST(request: Request) {
  return apiApp.fetch(request);
}
