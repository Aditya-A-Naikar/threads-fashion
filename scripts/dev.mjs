import { spawn } from 'node:child_process';

const api = spawn('node', ['--no-warnings', 'server/index.mjs'], {
  stdio: 'inherit',
  env: process.env,
});

const web = spawn('npx', ['vite'], {
  stdio: 'inherit',
  env: process.env,
});

function shutdown(signal) {
  api.kill(signal);
  web.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

api.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    web.kill('SIGTERM');
    process.exit(code);
  }
});

web.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    api.kill('SIGTERM');
    process.exit(code);
  }
});
