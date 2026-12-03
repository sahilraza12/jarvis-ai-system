import fs from 'node:fs';
import { createWorker } from 'tesseract.js';

export async function extractPdfPagesWithOcr(filePath, fileName, existingDocs = []) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { createCanvas } = await import('@napi-rs/canvas');
  const pdf = await getDocument({
    data: new Uint8Array(fs.readFileSync(filePath)),
    verbosity: 0,
  }).promise;
  const textByPage = new Map();

  for (const doc of existingDocs) {
    const pageNumber = doc.metadata?.loc?.pageNumber || doc.metadata?.pageNumber || 1;
    textByPage.set(pageNumber, doc.pageContent || '');
  }

  const pagesToOcr = Array.from({ length: pdf.numPages }, (_, index) => index + 1)
    .filter(pageNumber => (textByPage.get(pageNumber) || '').trim().length < 40);
  let worker;

  try {
    if (pagesToOcr.length > 0) {
      console.log(`🔎 Running local OCR on ${pagesToOcr.length} page(s) of "${fileName}"...`);
      worker = await createWorker('eng');

      for (const pageNumber of pagesToOcr) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));

        try {
          await page.render({
            canvasContext: canvas.getContext('2d'),
            viewport,
          }).promise;

          const { data } = await worker.recognize(canvas.toBuffer('image/png'));
          const existingText = (textByPage.get(pageNumber) || '').trim();
          const ocrText = (data.text || '').trim();
          textByPage.set(pageNumber, [existingText, ocrText].filter(Boolean).join('\n'));
        } finally {
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
        }
      }
    }

    return Array.from(textByPage.entries())
      .sort(([leftPage], [rightPage]) => leftPage - rightPage)
      .map(([pageNumber, pageContent]) => ({
        pageContent,
        metadata: { source: fileName, loc: { pageNumber } },
      }));
  } finally {
    try {
      if (worker) await worker.terminate();
    } finally {
      await pdf.destroy();
    }
  }
}
