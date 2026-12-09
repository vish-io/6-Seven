const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const outputDirectory = path.join(projectRoot, 'dist');
const app = JSON.parse(fs.readFileSync(path.join(projectRoot, 'app.json'), 'utf8')).expo;
const packageInfo = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));

function normalizeBasePath(value) {
  const raw = String(value || '').trim();
  if (!raw || raw === '/') return '';
  if (!raw.startsWith('/') || /[?#"'<>\\]/.test(raw) || raw.split('/').includes('..')) {
    throw new Error('PACE_BASE_URL must be a URL path such as /6-Seven, without a trailing slash.');
  }
  return raw.replace(/\/+$/, '');
}

function requireFile(filePath, label) {
  if (!fs.existsSync(filePath)) throw new Error(`Missing ${label}: ${path.relative(projectRoot, filePath)}`);
}

const basePath = normalizeBasePath(process.env.PACE_BASE_URL ?? app.experiments?.baseUrl ?? '');
const buildId = String(process.env.PACE_BUILD_ID || `${packageInfo.version}-${Date.now()}`)
  .replace(/[^a-zA-Z0-9._-]/g, '-')
  .slice(0, 80);
if (!buildId) throw new Error('Could not create a PWA build ID.');

const htmlPath = path.join(outputDirectory, 'index.html');
const workerPath = path.join(outputDirectory, 'sw.js');
const manifestPath = path.join(outputDirectory, 'manifest.webmanifest');
const updateScriptPath = path.join(outputDirectory, 'pwa', 'update.js');
for (const [filePath, label] of [
  [htmlPath, 'Expo web export'],
  [workerPath, 'service worker'],
  [manifestPath, 'PWA manifest'],
  [updateScriptPath, 'PWA update script'],
  [path.join(outputDirectory, 'pwa', 'icon-192.png'), '192px PWA icon'],
  [path.join(outputDirectory, 'pwa', 'icon-512.png'), '512px PWA icon'],
  [path.join(outputDirectory, 'pwa', 'apple-touch-icon.png'), 'Apple touch icon'],
]) requireFile(filePath, label);

let worker = fs.readFileSync(workerPath, 'utf8');
if (!worker.includes('__PACE_BUILD_ID__') || !worker.includes('__PACE_BASE_PATH__') || !worker.includes('__PACE_PRECACHE_URLS__')) {
  throw new Error('PWA service-worker placeholders were not found; check public/sw.js.');
}

let html = fs.readFileSync(htmlPath, 'utf8');
const pwaBlockPattern = /<!-- pace-pwa:start -->[\s\S]*?<!-- pace-pwa:end -->\s*/g;
html = html.replace(pwaBlockPattern, '');
if (!/<\/head>/i.test(html)) throw new Error('Could not find </head> in the Expo web export.');

const assetUrl = (assetPath) => `${basePath}/${assetPath}`;
const headMarkup = [
  '<!-- pace-pwa:start -->',
  `<meta name="application-name" content="${app.web?.shortName || 'Pace'}">`,
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  `<meta name="apple-mobile-web-app-title" content="${app.web?.shortName || 'Pace'}">`,
  `<meta name="pace-base-path" content="${basePath}">`,
  `<meta name="pace-build-id" content="${buildId}">`,
  `<link rel="manifest" href="${assetUrl('manifest.webmanifest')}">`,
  `<link rel="icon" type="image/png" sizes="192x192" href="${assetUrl('pwa/icon-192.png')}">`,
  `<link rel="apple-touch-icon" href="${assetUrl('pwa/apple-touch-icon.png')}">`,
  `<script src="${assetUrl('pwa/update.js')}" defer></script>`,
  '<!-- pace-pwa:end -->',
].join('\n');
html = html.replace(/<\/head>/i, `${headMarkup}\n</head>`);
fs.writeFileSync(htmlPath, html);

function collectWebBundles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return collectWebBundles(entryPath);
    return /\.(?:js|css)$/.test(entry.name) ? [entryPath] : [];
  });
}

const assetsToCache = new Set([
  'manifest.webmanifest',
  'pwa/update.js',
  'pwa/icon-192.png',
  'pwa/icon-512.png',
  'pwa/apple-touch-icon.png',
  'pdf.worker.min.mjs',
  ...collectWebBundles(path.join(outputDirectory, '_expo', 'static'))
    .map((filePath) => path.relative(outputDirectory, filePath).split(path.sep).join('/')),
]);
const precacheUrls = [...assetsToCache].map((assetPath) => `${basePath}/${assetPath}`);
worker = worker
  .replaceAll('__PACE_BUILD_ID__', buildId)
  .replaceAll('__PACE_BASE_PATH__', basePath)
  .replaceAll('__PACE_PRECACHE_URLS__', JSON.stringify(precacheUrls));
if (worker.includes('__PACE_')) throw new Error('A PWA service-worker placeholder was not replaced.');
fs.writeFileSync(workerPath, worker);

console.log(`Prepared installable Pace PWA ${packageInfo.version} (${buildId}) at ${basePath || '/'}; precaching ${precacheUrls.length} release assets.`);
