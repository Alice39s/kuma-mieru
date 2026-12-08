import { apiApp } from '@/server/app';

export const runtime = 'nodejs';

export function GET(request: Request) {
  return apiApp.fetch(request);
}
