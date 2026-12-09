const fs = require('node:fs');
const path = require('node:path');

const source = require.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs');
const publicDirectory = path.join(__dirname, '..', 'public');
fs.mkdirSync(publicDirectory, { recursive: true });
fs.copyFileSync(source, path.join(publicDirectory, 'pdf.worker.min.mjs'));
