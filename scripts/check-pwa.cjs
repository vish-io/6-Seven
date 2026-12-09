const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const outputDirectory = path.join(projectRoot, 'dist');
const errors = [];
const required = (relativePath) => path.join(outputDirectory, relativePath);
const checkFile = (relativePath) => {
  if (!fs.existsSync(required(relativePath))) errors.push(`Missing dist/${relativePath}`);
};

for (const relativePath of [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'pwa/update.js',
  'pwa/icon-192.png',
  'pwa/icon-512.png',
  'pwa/apple-touch-icon.png',
  'pdf.worker.min.mjs',
]) checkFile(relativePath);

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const html = fs.readFileSync(required('index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(required('manifest.webmanifest'), 'utf8'));
const worker = fs.readFileSync(required('sw.js'), 'utf8');
const updateScript = fs.readFileSync(required('pwa/update.js'), 'utf8');

for (const marker of [
  'rel="manifest"',
  'name="apple-mobile-web-app-capable"',
  'name="pace-base-path"',
  'name="pace-build-id"',
  'pwa/update.js',
]) {
  if (!html.includes(marker)) errors.push(`HTML is missing ${marker}`);
}
if ((html.match(/pace-pwa:start/g) || []).length !== 1) errors.push('Expected one PWA head block in index.html.');
if (!manifest.name || manifest.short_name !== 'Pace') errors.push('Manifest name or short_name is missing.');
if (manifest.display !== 'standalone') errors.push('Manifest must use standalone display mode.');
if (!manifest.start_url || !manifest.scope || !Array.isArray(manifest.icons)) errors.push('Manifest is missing start URL, scope, or icons.');
if (worker.includes('__PACE_')) errors.push('Service worker still contains an unreplaced build placeholder.');
if (!worker.includes('skipWaiting') || !worker.includes('clients.claim')) errors.push('Service worker is missing immediate activation behavior.');
if (!worker.includes('PRECACHE_URLS') || !worker.includes('APP_SHELL_URL')) errors.push('Service worker is missing the offline app-shell cache.');
if (!updateScript.includes('registration.update()') || !updateScript.includes('window.location.reload()')) errors.push('Update checker or reload action is missing.');

const expectedBasePath = String(process.env.PACE_BASE_URL || '').trim().replace(/\/+$/, '');
const actualBasePath = html.match(/name="pace-base-path" content="([^"]*)"/)?.[1] || '';
const workerBasePath = worker.match(/const BASE_PATH = '([^']*)'/)?.[1];
if (actualBasePath !== expectedBasePath || workerBasePath !== expectedBasePath) {
  errors.push(`PWA base path mismatch: expected ${expectedBasePath || '/'}, found ${actualBasePath || '/'} in HTML and ${workerBasePath ?? 'missing'} in service worker.`);
}
const precacheMatch = worker.match(/const PRECACHE_URLS = (\[[^;]*\]);/);
if (!precacheMatch) {
  errors.push('Could not read the service-worker precache list.');
} else {
  for (const url of JSON.parse(precacheMatch[1])) {
    const pathname = new URL(url, 'https://pace.invalid').pathname;
    const relativePath = pathname.slice(expectedBasePath.length).replace(/^\//, '');
    if (!fs.existsSync(path.join(outputDirectory, relativePath))) errors.push(`Precache resource is missing: ${url}`);
  }
}

for (const icon of manifest.icons || []) {
  const iconPath = path.resolve(path.dirname(required('manifest.webmanifest')), icon.src);
  if (!iconPath.startsWith(`${outputDirectory}${path.sep}`) || !fs.existsSync(iconPath)) {
    errors.push(`Manifest icon does not resolve: ${icon.src}`);
    continue;
  }
  const png = fs.readFileSync(iconPath);
  const isPng = png.length >= 24 && png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const width = isPng ? png.readUInt32BE(16) : 0;
  const height = isPng ? png.readUInt32BE(20) : 0;
  if (!isPng || !String(icon.sizes).split(/\s+/).includes(`${width}x${height}`)) {
    errors.push(`Manifest icon dimensions do not match ${icon.sizes}: ${icon.src}`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const buildId = html.match(/name="pace-build-id" content="([^"]+)"/)?.[1] || 'unknown';
const basePath = html.match(/name="pace-base-path" content="([^"]*)"/)?.[1] || '';
console.log(`PWA checks passed: install metadata, ${manifest.icons.length} icons, offline shell, and update flow (build ${buildId}, base ${basePath || '/'}).`);
