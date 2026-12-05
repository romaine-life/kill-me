#!/usr/bin/env node
// Migration guard for the auth.romaine.life delegation cutover.
// Per tank-operator/docs/migration-policy.md: the old MSAL path is deleted
// end-to-end and must not creep back via copy-paste or new code. If any of
// these patterns appears in source after the migration, fail CI so the
// reintroduction is caught at PR time.
//
// To add an exception (e.g. a doc that describes the historical pattern),
// add the file's repo-relative path to `ignoredRelativePaths`.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ignoredDirs = new Set([
  '.claude',
  '.git',
  '.terraform',
  '.vite',
  '.venv',
  '__pycache__',
  '_ci', // CI's own checkout of pipeline-templates' suites, not this repository's code
  'build',
  'coverage',
  'dist',
  'node_modules',
  'snapshot',
  'venv',
]);

const ignoredFiles = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  // .env is gitignored and per-developer; the guard only checks committed
  // surface. A stale local .env is the developer's problem, not CI's.
  '.env',
  '.env.local',
]);

const ignoredRelativePaths = new Set([
  'scripts/check-removed-msal.mjs',
]);

const blocked = [
  { name: 'MSAL browser package', pattern: /@azure\/msal-browser/ },
  { name: 'MSAL PublicClientApplication', pattern: /\bPublicClientApplication\b/ },
  { name: 'loginRedirect MSAL flow', pattern: /\bloginRedirect\b/ },
  { name: 'handleRedirectPromise MSAL flow', pattern: /\bhandleRedirectPromise\b/ },
  { name: 'legacy microsoft login route', pattern: /\/auth\/microsoft\/login\b/ },
  { name: 'legacy createMicrosoftRoutes', pattern: /\bcreateMicrosoftRoutes\b/ },
  { name: 'per-app email allowlist', pattern: /\bALLOWED_EMAILS?\b/ },
  { name: 'shared api JWT secret', pattern: /\bapi-jwt-signing-secret\b/ },
  { name: 'per-app JWT signing secret', pattern: /\bkill-me-jwt-signing-secret\b/ },
  { name: 'jsonwebtoken dep / use', pattern: /\bjsonwebtoken\b/ },
  { name: 'jose dep / use', pattern: /\bfrom\s+['"]jose['"]/ },
  { name: 'jwt.sign / jwt.verify', pattern: /\bjwt\.(sign|verify)\b/ },
  { name: 'createRemoteJWKSet', pattern: /\bcreateRemoteJWKSet\b/ },
  { name: 'createRequireAuth jwtSecret param', pattern: /createRequireAuth\s*\(\s*\{\s*jwtSecret/ },
  { name: 'POST /api/auth/exchange', pattern: /\/api\/auth\/exchange\b/ },
  { name: 'localStorage token', pattern: /localStorage\.(get|set|remove)Item\(['"]token['"]/ },
  { name: 'Microsoft client ID build arg', pattern: /\bVITE_MICROSOFT_CLIENT_ID\b/ },
  { name: 'App Config microsoft client ID key', pattern: /microsoft_oauth_client_id/ },
  { name: 'jwks-rsa Microsoft JWKS client', pattern: /\bjwks-rsa\b/ },
  { name: 'Microsoft login JWKS URL', pattern: /login\.microsoftonline\.com.*discovery/ },
];

const failures = [];

for await (const filePath of walk(repoRoot)) {
  const relativePath = toRepoPath(filePath);
  if (ignoredRelativePaths.has(relativePath)) continue;
  const bytes = await fs.readFile(filePath);
  if (bytes.includes(0)) continue;
  const text = bytes.toString('utf8');
  for (const rule of blocked) {
    const match = rule.pattern.exec(text);
    if (!match) continue;
    const { line, column } = lineAndColumn(text, match.index);
    failures.push(`${relativePath}:${line}:${column} ${rule.name}: ${JSON.stringify(match[0])}`);
  }
}

if (failures.length > 0) {
  console.error('Retired MSAL/auth surface detected:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('No retired MSAL/auth surfaces found.');

async function* walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!ignoredDirs.has(entry.name)) yield* walk(absolutePath);
      continue;
    }
    if (!entry.isFile()) continue;
    if (ignoredFiles.has(entry.name)) continue;
    yield absolutePath;
  }
}

function toRepoPath(filePath) {
  return path.relative(repoRoot, filePath).split(path.sep).join('/');
}

function lineAndColumn(text, index) {
  const before = text.slice(0, index);
  const lines = before.split(/\r\n|\r|\n/);
  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
  };
}
