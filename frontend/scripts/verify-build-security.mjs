// Run after npm run build. Never print credential values, including on failure.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = fileURLToPath(new URL('../', import.meta.url));
const developmentFile = await readFile(path.join(root, 'src/dev/QuickLogin.dev.tsx'), 'utf8');
const calls = [...developmentFile.matchAll(/handleQuickLogin\((['"])(.*?)\1,\s*(['"])(.*?)\3\)/g)];
assert.equal(calls.length, 4, 'Four development test account options must remain');
const forbidden = [...new Set(calls.flatMap((m, index) => index === 0 ? [m[4]] : [m[2], m[4]])),
  'Quick 1-Click Demo Accounts', 'DevelopmentQuickLogin', 'QuickLogin.dev'];

async function inspectBuild(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) await inspectBuild(target);
    else if (/\.(?:js|mjs|html|json|map|css)$/.test(entry.name)) {
      const text = await readFile(target, 'utf8');
      assert.ok(!forbidden.some((value) => text.includes(value)),
        'Production output contains a development shortcut or test password/credential');
    }
  }
}
await inspectBuild(path.join(root, 'dist'));

// Check the development sign-in page and the retained standalone shortcuts separately.
if (!process.argv.includes('--production-only')) {
  const server = await createServer({ root, server: { middlewareMode: true }, appType: 'custom' });
  try {
    const transformed = await server.transformRequest('/src/views/LoginPage.tsx');
    assert.ok(transformed, 'Development sign-in page could not be transformed');
    assert.ok(!forbidden.some((value) => transformed.code.includes(value)),
      'Development sign-in page contains a shortcut or test credential');
    assert.ok(transformed.code.includes('/api/auth/login'), 'Sign-in page must use backend login');
    assert.ok(!transformed.code.includes('demoAccounts'), 'Frontend account fallback must remain absent');

    const { default: QuickLogin } = await server.ssrLoadModule('/src/dev/QuickLogin.dev.tsx');
    const markup = renderToStaticMarkup(React.createElement(QuickLogin, { loading: false, onLogin: async () => {} }));
    assert.equal((markup.match(/<button\b/g) || []).length, 4, 'Development button options changed');
    assert.ok(markup.includes('Quick 1-Click Demo Accounts'), 'Standalone development shortcuts are not rendered');
  } finally {
    await server.close();
  }
}
console.log('PASS: build security checks passed (production artifacts exclude development credentials, UI, and helper module).');
