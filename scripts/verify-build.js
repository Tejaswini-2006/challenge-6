const fs = require('node:fs');
const path = require('node:path');
const { loadAndValidateEnv } = require('../src/config/env');

const ROOT = path.resolve(__dirname, '..');
const REQUIRED_PATHS = [
  'prompts/system-prompt.md',
  'public/index.html',
  'public/styles.css',
  'public/js/app.js',
  'public/js/api.js',
  'public/js/constants.js',
  'public/js/theme.js',
  'public/js/locationView.js',
  'public/js/planView.js',
  'public/js/simulator.js',
  'public/js/chat.js',
  'public/js/i18n.js',
  'public/js/printPlan.js',
  'src/server.js',
  'vercel.json',
];

for (const relPath of REQUIRED_PATHS) {
  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing required production asset: ${relPath}`);
  }
}

loadAndValidateEnv({ ...process.env, NODE_ENV: 'production' });
const app = require('../src/server');
if (typeof app !== 'function' || typeof app.createApp !== 'function') {
  throw new Error('src/server.js must export an Express app instance.');
}

process.stdout.write('Production build verification passed.\n');
