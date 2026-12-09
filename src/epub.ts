import JSZip, { type JSZipObject } from "jszip";

export type EpubMetadata = {
  title?: string;
  author?: string;
  publisher?: string;
  isbn?: string;
  coverImage?: string;
};

function xmlElements(document: XMLDocument, localName: string) {
  return Array.from(document.getElementsByTagName("*")).filter(
    (element) => element.localName.toLowerCase() === localName.toLowerCase(),
  );
}

function parseXml(source: string, label: string) {
  const document = new DOMParser().parseFromString(source, "application/xml");
  if (document.querySelector("parsererror")) {
    throw new Error(`${label} 格式无效`);
  }
  return document;
}

function normalizePath(path: string) {
  const decoded = decodeURIComponent(path.split("#")[0].split("?")[0]);
  const parts: string[] = [];
  decoded.replace(/^\//, "").split("/").forEach((part) => {
    if (!part || part === ".") return;
    if (part === "..") parts.pop();
    else parts.push(part);
  });
  return parts.join("/");
}

function resolvePath(baseFile: string, relativePath: string) {
  const baseDirectory = baseFile.split("/").slice(0, -1).join("/");
  return normalizePath(baseDirectory ? `${baseDirectory}/${relativePath}` : relativePath);
}

function findEntry(zip: JSZip, requestedPath: string): JSZipObject | null {
  const normalized = normalizePath(requestedPath);
  const direct = zip.file(normalized);
  if (direct) return direct;
  const lowerPath = normalized.toLowerCase();
  return Object.values(zip.files).find(
    (entry) => !entry.dir && normalizePath(entry.name).toLowerCase() === lowerPath,
  ) ?? null;
}

function textOf(document: XMLDocument, localName: string) {
  return xmlElements(document, localName)[0]?.textContent?.trim() || undefined;
}

function cleanTitle(title?: string) {
  if (!title) return undefined;
  return title.split(/[_＿]/)[0].trim() || title.trim();
}

function findIsbn(document: XMLDocument) {
  const identifiers = xmlElements(document, "identifier");
  const explicit = identifiers.find((element) =>
    Array.from(element.attributes).some(
      (attribute) => attribute.localName.toLowerCase() === "scheme" && attribute.value.toLowerCase() === "isbn",
    ),
  );
  const candidate = explicit?.textContent?.trim()
    ?? identifiers.map((element) => element.textContent?.trim() ?? "").find((value) => /(?:97[89])?\d[\d-]{8,}/.test(value));
  const normalized = candidate?.replace(/[^0-9Xx]/g, "");
  return normalized && (normalized.length === 10 || normalized.length === 13) ? normalized.toUpperCase() : undefined;
}

async function blobToDataUrl(blob: Blob) {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function optimizeCover(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 720 / bitmap.width, 1080 / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法处理封面");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const optimized = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.84));
    if (!optimized) throw new Error("无法处理封面");
    return blobToDataUrl(optimized);
  } finally {
    bitmap.close();
  }
}

async function imagePathFromDocument(zip: JSZip, documentPath: string) {
  const entry = findEntry(zip, documentPath);
  if (!entry) return undefined;
  const document = parseXml(await entry.async("text"), "封面页面");
  const imageElement = xmlElements(document, "img")[0] ?? xmlElements(document, "image")[0];
  const source = imageElement?.getAttribute("src")
    ?? imageElement?.getAttribute("href")
    ?? imageElement?.getAttribute("xlink:href");
  return source ? resolvePath(documentPath, source) : undefined;
}

export async function parseEpub(file: File): Promise<EpubMetadata> {
  const zip = await JSZip.loadAsync(file);
  const containerEntry = findEntry(zip, "META-INF/container.xml");
  if (!containerEntry) throw new Error("缺少 EPUB 容器信息");

  const container = parseXml(await containerEntry.async("text"), "EPUB 容器");
  const packagePath = xmlElements(container, "rootfile")[0]?.getAttribute("full-path");
  if (!packagePath) throw new Error("找不到 EPUB 内容清单");

  const packageEntry = findEntry(zip, packagePath);
  if (!packageEntry) throw new Error("无法读取 EPUB 内容清单");
  const packageDocument = parseXml(await packageEntry.async("text"), "EPUB 内容清单");
  const manifestItems = xmlElements(packageDocument, "item");
  const coverId = xmlElements(packageDocument, "meta")
    .find((element) => element.getAttribute("name")?.toLowerCase() === "cover")
    ?.getAttribute("content");

  let coverItem = manifestItems.find((item) => coverId && item.getAttribute("id") === coverId)
    ?? manifestItems.find((item) => item.getAttribute("properties")?.split(/\s+/).includes("cover-image"))
    ?? manifestItems.find((item) => {
      const id = item.getAttribute("id")?.toLowerCase() ?? "";
      const mediaType = item.getAttribute("media-type")?.toLowerCase() ?? "";
      return id.includes("cover") && mediaType.startsWith("image/");
    });

  const guideCover = xmlElements(packageDocument, "reference")
    .find((element) => element.getAttribute("type")?.toLowerCase() === "cover")
    ?.getAttribute("href");
  let coverPath = coverItem?.getAttribute("href")
    ? resolvePath(packagePath, coverItem.getAttribute("href")!)
    : guideCover
      ? resolvePath(packagePath, guideCover)
      : undefined;
  let mediaType = coverItem?.getAttribute("media-type") ?? "";

  if (coverPath && /(?:xhtml|html|xml)$/i.test(mediaType)) {
    coverPath = await imagePathFromDocument(zip, coverPath);
    coverItem = coverPath ? manifestItems.find((item) => resolvePath(packagePath, item.getAttribute("href") ?? "") === coverPath) : undefined;
    mediaType = coverItem?.getAttribute("media-type") ?? "";
  }

  if (!coverPath) {
    const fallback = Object.values(zip.files)
      .filter((entry) => !entry.dir && /(?:^|\/)(?:cover|front)[^/]*\.(?:jpe?g|png|webp|gif)$/i.test(entry.name))
      .sort((a, b) => a.name.length - b.name.length)[0];
    coverPath = fallback?.name;
  }

  const coverEntry = coverPath ? findEntry(zip, coverPath) : null;
  const coverBlob = coverEntry ? await coverEntry.async("blob") : undefined;
  const typedCover = coverBlob && !coverBlob.type && mediaType
    ? new Blob([coverBlob], { type: mediaType })
    : coverBlob;

  return {
    title: cleanTitle(textOf(packageDocument, "title")),
    author: textOf(packageDocument, "creator"),
    publisher: textOf(packageDocument, "publisher"),
    isbn: findIsbn(packageDocument),
    coverImage: typedCover ? await optimizeCover(typedCover).catch(() => blobToDataUrl(typedCover)) : undefined,
  };
}
