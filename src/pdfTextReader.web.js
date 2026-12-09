const MAX_TEXT_CHARACTERS = 2_000_000;

export default async function readPdfText(_asset, bytes) {
  if (typeof Promise.withResolvers !== 'function') {
    Promise.withResolvers = function withResolvers() {
      let resolve;
      let reject;
      const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
      return { promise, resolve, reject };
    };
  }

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    const basePath = document.querySelector('meta[name="pace-base-path"]')?.content || '';
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(`${basePath}/pdf.worker.min.mjs`, window.location.origin).toString();
  }
  const task = pdfjs.getDocument({
    data: bytes,
    isEvalSupported: false,
    useSystemFonts: true,
    disableFontFace: true,
  });
  const pdf = await task.promise;
  const pages = [];
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items
        .filter((item) => typeof item.str === 'string')
        .map((item) => `${item.str}${item.hasEOL ? '\n' : ' '}`)
        .join(''));
      if (pages.join('\n').length > MAX_TEXT_CHARACTERS) break;
    }
    const metadata = await pdf.getMetadata().catch(() => null);
    return { text: pages.join('\n\n'), title: metadata?.info?.Title || '' };
  } finally {
    await task.destroy().catch(() => {});
  }
}
