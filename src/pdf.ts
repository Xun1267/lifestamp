import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = pdfWorker;

export type PdfPagePreview = {
  pageNumber: number;
  image: string;
};

export type PdfMetadata = {
  title?: string;
  author?: string;
  pages: PdfPagePreview[];
};

function usefulMetadata(value: unknown) {
  if (typeof value !== "string") return undefined;
  const cleaned = value.trim().replace(/^Microsoft Word\s*-\s*/i, "");
  return cleaned && !/^untitled$/i.test(cleaned) ? cleaned : undefined;
}

async function renderPage(document: Awaited<ReturnType<typeof getDocument>["promise"]>, pageNumber: number) {
  const page = await document.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = 560 / base.width;
  const viewport = page.getViewport({ scale });
  const canvas = window.document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("无法生成 PDF 页面预览");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport }).promise;
  page.cleanup();
  return canvas.toDataURL("image/webp", 0.84);
}

export async function parsePdf(file: File): Promise<PdfMetadata> {
  const loadingTask = getDocument({ data: await file.arrayBuffer() });
  const document = await loadingTask.promise;
  try {
    const rawMetadata = await document.getMetadata().catch(() => undefined);
    const info = rawMetadata?.info as Record<string, unknown> | undefined;
    const pageCount = Math.min(document.numPages, 6);
    const pages: PdfPagePreview[] = [];
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      pages.push({ pageNumber, image: await renderPage(document, pageNumber) });
    }
    return {
      title: usefulMetadata(info?.Title),
      author: usefulMetadata(info?.Author),
      pages,
    };
  } finally {
    await document.destroy();
  }
}
