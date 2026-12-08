/// <reference types="bun" />
const INTERNAL_PORT = process.env.INTERNAL_NEXT_PORT ?? '3001';
const PUBLIC_PORT = process.env.PORT ?? '3000';
const HOSTNAME = process.env.HOSTNAME ?? '0.0.0.0';

async function runStep(script: string) {
  const proc = Bun.spawn(['bun', script], {
    stdout: 'inherit',
    stderr: 'inherit',
    env: process.env,
  });
  const code = await proc.exited;
  if (code !== 0) {
    throw new Error(`Startup script failed (${code}): ${script}`);
  }
}

await runStep('dist-runtime/generate-config.mjs');
await runStep('dist-runtime/generate-image-domains.mjs');
await runStep('dist-runtime/banner.mjs');

const nextProc = Bun.spawn(['bun', 'server.js'], {
  stdout: 'inherit',
  stderr: 'inherit',
  env: {
    ...process.env,
    PORT: INTERNAL_PORT,
    HOSTNAME: '127.0.0.1',
  },
});

const gatewayProc = Bun.spawn(['bun', 'dist-runtime/bun-gateway.mjs'], {
  stdout: 'inherit',
  stderr: 'inherit',
  env: {
    ...process.env,
    PORT: PUBLIC_PORT,
    HOSTNAME,
    INTERNAL_NEXT_ORIGIN: `http://127.0.0.1:${INTERNAL_PORT}`,
  },
});

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return;
  shuttingDown = true;
  gatewayProc.kill(signal);
  nextProc.kill(signal);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

const exitCode = await Promise.race([nextProc.exited, gatewayProc.exited]);
shutdown('SIGTERM');
await Promise.allSettled([nextProc.exited, gatewayProc.exited]);
process.exit(exitCode);
