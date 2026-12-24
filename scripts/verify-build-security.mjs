import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST_DIR = resolve('dist');
const MAX_INITIAL_JS_GZIP_BYTES = 220 * 1024;
const FORBIDDEN_SECRET_MARKERS = [/service_role/i, /SUPABASE_SERVICE_ROLE_KEY/];

function walkFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      files.push(...walkFiles(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

function fail(message) {
  console.error(`[verify:build] FAIL: ${message}`);
  process.exit(1);
}

if (!existsSync(DIST_DIR)) {
  fail('dist/ directory does not exist. Run npm run build first.');
}

// 1. Secret leak scan across all built text/JS/HTML/JSON assets
const allFiles = walkFiles(DIST_DIR);
for (const file of allFiles) {
  if (!/\.(js|mjs|cjs|css|html|json|webmanifest|txt|svg)$/i.test(file)) {
    continue;
  }
  const content = readFileSync(file, 'utf8');
  for (const marker of FORBIDDEN_SECRET_MARKERS) {
    if (marker.test(content)) {
      fail(`Forbidden secret marker ${marker} found in ${file}`);
    }
  }
}
console.log('[verify:build] PASS: Zero secret markers across dist/.');

// 2. Initial JS bundle gzipped budget (< 220 KB)
const indexHtmlPath = join(DIST_DIR, 'index.html');
if (!existsSync(indexHtmlPath)) {
  fail('dist/index.html is missing.');
}
const indexHtml = readFileSync(indexHtmlPath, 'utf8');
const scriptMatches = [
  ...indexHtml.matchAll(/<script[^>]+src="([^"]+\.js)"/gi),
  ...indexHtml.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/gi),
];
const uniqueEntryJs = [...new Set(scriptMatches.map((m) => m[1]))];
if (uniqueEntryJs.length === 0) {
  fail('No initial JS scripts found in dist/index.html.');
}

let totalGzipBytes = 0;
for (const relSrc of uniqueEntryJs) {
  const cleanRel = relSrc.replace(/^\//, '');
  const absPath = join(DIST_DIR, cleanRel);
  if (!existsSync(absPath)) {
    fail(`Referenced initial script missing: ${cleanRel}`);
  }
  const gzipped = gzipSync(readFileSync(absPath)).byteLength;
  totalGzipBytes += gzipped;
  console.log(`  - ${cleanRel}: ${(gzipped / 1024).toFixed(1)} KB gzipped`);
}

if (totalGzipBytes >= MAX_INITIAL_JS_GZIP_BYTES) {
  fail(
    `Initial gzipped JS bundle is ${(totalGzipBytes / 1024).toFixed(1)} KB (budget: < 220 KB).`,
  );
}
console.log(
  `[verify:build] PASS: Initial JS bundle ${(totalGzipBytes / 1024).toFixed(1)} KB gzipped (< 220 KB budget).`,
);

// 3. PWA Manifest & icon existence check
const manifestPath = join(DIST_DIR, 'manifest.webmanifest');
if (!existsSync(manifestPath)) {
  fail('dist/manifest.webmanifest is missing.');
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (manifest.display !== 'standalone') {
  fail(`Expected manifest.display = "standalone", got "${manifest.display}".`);
}
if (manifest.short_name !== 'OJT Flow') {
  fail(`Expected manifest.short_name = "OJT Flow", got "${manifest.short_name}".`);
}
if (!Array.isArray(manifest.icons) || manifest.icons.length < 3) {
  fail('Manifest must define at least 3 icon entries.');
}
for (const icon of manifest.icons) {
  const iconFile = join(DIST_DIR, String(icon.src).replace(/^\//, ''));
  if (!existsSync(iconFile)) {
    fail(`Manifest icon asset missing in dist/: ${icon.src}`);
  }
}
console.log('[verify:build] PASS: manifest.webmanifest and icon assets verified.');

// 4. Workbox Service Worker NetworkOnly audit for Supabase APIs
const swPath = join(DIST_DIR, 'sw.js');
if (!existsSync(swPath)) {
  fail('dist/sw.js is missing.');
}
const swSource = readFileSync(swPath, 'utf8');
const hasSupabaseNetworkOnly =
  /supabase\\?\.co[\s\S]{0,160}NetworkOnly/i.test(swSource) ||
  /NetworkOnly[\s\S]{0,160}supabase\\?\.co/i.test(swSource);

if (!hasSupabaseNetworkOnly) {
  fail('dist/sw.js does not enforce NetworkOnly caching for *.supabase.co.');
}
if (/supabase\\?\.co[\s\S]{0,160}(CacheFirst|NetworkFirst|StaleWhileRevalidate)/i.test(swSource)) {
  fail('dist/sw.js must NEVER cache *.supabase.co API responses.');
}
console.log('[verify:build] PASS: Service Worker enforces NetworkOnly for *.supabase.co.');
