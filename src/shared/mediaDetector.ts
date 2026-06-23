import type { MediaItem, MediaKind } from "./types";

const MIN_IMAGE_SIZE = 80;
const URL_PATTERN = /https?:\/\/[^\s"'<>\\)]+|\/\/[^\s"'<>\\)]+|\/[^\s"'<>\\)]*\.(?:png|jpe?g|gif|webp|avif|svg|mp4|webm|mov|m4v|avi|mkv|f4v|3gp|ogv|mpg|mpeg|m3u8|m3u|mpd|ts|m4s|cmfv|cmfa|mp3|wav|ogg|oga|opus|aac|flac|m4a|weba)(?:[?#][^\s"'<>\\)]*)?/gi;
const CSS_URL_PATTERN = /url\((?:"([^"]+)"|'([^']+)'|([^'")]+))\)/gi;

const MEDIA_EXTENSIONS: Record<MediaKind, RegExp> = {
  image: /\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)(?:[?#]|$)/i,
  video: /\.(?:mp4|webm|mov|m4v|avi|mkv|f4v|3gp|ogv|mpg|mpeg|m3u8|m3u|mpd|ts|m4s|cmfv|cmfa)(?:[?#]|$)/i,
  audio: /\.(?:mp3|wav|ogg|oga|opus|aac|flac|m4a|weba)(?:[?#]|$)/i
};

const STREAMING_MANIFEST_PATTERN = /\.(?:m3u8|m3u|mpd)(?:[?#]|$)/i;
const MEDIA_SEGMENT_PATTERN = /\.(?:ts|m4s|cmfv|cmfa)(?:[?#]|$)/i;

const LAZY_URL_ATTRIBUTES = [
  "src",
  "href",
  "poster",
  "data-src",
  "data-original",
  "data-url",
  "data-href",
  "data-video",
  "data-audio",
  "data-poster",
  "data-background",
  "data-bg",
  "content"
];

function getSegmentGroupUrl(url: string): string {
  const parsedUrl = new URL(url);
  const directoryPath = parsedUrl.pathname.replace(/\/[^/]*$/, "/");

  return `${parsedUrl.origin}${directoryPath}`;
}

function createId(kind: MediaKind, url: string): string {
  if (kind === "video" && MEDIA_SEGMENT_PATTERN.test(url)) {
    return `video-segment:${getSegmentGroupUrl(url)}`;
  }

  return `${kind}:${url}`;
}

function getMediaNote(url: string): string | undefined {
  if (url.startsWith("blob:")) {
    return "blob 地址通常只能在原页面上下文使用，可能无法下载或上传";
  }

  if (STREAMING_MANIFEST_PATTERN.test(url)) {
    return "流媒体清单地址，需要后续解析分片才能合成为单个文件";
  }

  if (MEDIA_SEGMENT_PATTERN.test(url)) {
    return "检测到视频分片地址，已按同一路径归并；需要清单或分片合成后才能得到完整视频";
  }

  return undefined;
}

function isDirectlyProcessableMedia(url: string): boolean {
  return !url.startsWith("blob:") && !STREAMING_MANIFEST_PATTERN.test(url) && !MEDIA_SEGMENT_PATTERN.test(url);
}

function normalizeUrl(url: string): string | null {
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return null;
  }
}

function createMediaItem(
  kind: MediaKind,
  url: string,
  patch: Partial<MediaItem> = {}
): MediaItem | null {
  const normalizedUrl = normalizeUrl(url);

  if (!normalizedUrl || normalizedUrl.startsWith("data:")) {
    return null;
  }

  return {
    id: createId(kind, normalizedUrl),
    kind,
    url: normalizedUrl,
    source: "dom",
    downloadable: isDirectlyProcessableMedia(normalizedUrl),
    note: getMediaNote(normalizedUrl),
    pageUrl: window.location.href,
    title: document.title || normalizedUrl,
    createdAt: new Date().toISOString(),
    ...patch
  };
}

function uniqueItems(items: MediaItem[]): MediaItem[] {
  return Array.from(new Map(items.map((item) => [item.id, item])).values());
}

function classifyUrl(url: string, fallback?: MediaKind): MediaKind | null {
  if (url.startsWith("blob:")) {
    return fallback ?? "video";
  }

  const normalizedUrl = normalizeUrl(url);

  if (!normalizedUrl) {
    return null;
  }

  if (MEDIA_EXTENSIONS.image.test(normalizedUrl)) {
    return "image";
  }

  if (MEDIA_EXTENSIONS.video.test(normalizedUrl)) {
    return "video";
  }

  if (MEDIA_EXTENSIONS.audio.test(normalizedUrl)) {
    return "audio";
  }

  return fallback ?? null;
}

function parseSrcset(srcset: string): string[] {
  return srcset
    .split(",")
    .map((part) => part.trim().split(/\s+/)[0])
    .filter(Boolean);
}

function extractCssUrls(value: string): string[] {
  const urls: string[] = [];

  for (const match of value.matchAll(CSS_URL_PATTERN)) {
    const url = match[1] || match[2] || match[3];

    if (url) {
      urls.push(url.trim());
    }
  }

  return urls;
}

function createItemFromUrl(url: string, fallback: MediaKind | undefined, patch: Partial<MediaItem>): MediaItem | null {
  const kind = classifyUrl(url, fallback);
  return kind ? createMediaItem(kind, url, patch) : null;
}

function scanElementAttributes(): MediaItem[] {
  return Array.from(document.querySelectorAll("*")).flatMap((element) => {
    const items: Array<MediaItem | null> = [];

    LAZY_URL_ATTRIBUTES.forEach((attributeName) => {
      const value = element.getAttribute(attributeName);

      if (value) {
        items.push(createItemFromUrl(value, undefined, { source: "dom" }));
      }
    });

    const srcset = element.getAttribute("srcset") || element.getAttribute("data-srcset");
    if (srcset) {
      parseSrcset(srcset).forEach((url) => items.push(createItemFromUrl(url, "image", { source: "dom" })));
    }

    Array.from(element.attributes).forEach((attribute) => {
      for (const match of attribute.value.matchAll(URL_PATTERN)) {
        items.push(createItemFromUrl(match[0], undefined, { source: "dom" }));
      }
    });

    return items.filter((item): item is MediaItem => Boolean(item));
  });
}

function scanCssMedia(): MediaItem[] {
  return Array.from(document.querySelectorAll<HTMLElement>("*")).flatMap((element) => {
    const style = window.getComputedStyle(element);
    const urls = [
      ...extractCssUrls(style.backgroundImage),
      ...extractCssUrls(style.borderImageSource),
      ...extractCssUrls(style.listStyleImage),
      ...extractCssUrls(style.cursor)
    ];

    return urls
      .map((url) => createItemFromUrl(url, "image", { source: "css" }))
      .filter((item): item is MediaItem => Boolean(item));
  });
}

function scanMetaAndLinks(): MediaItem[] {
  const metaItems = Array.from(document.querySelectorAll<HTMLMetaElement>("meta[property], meta[name]"))
    .filter((element) => /image|video|audio|media/i.test(`${element.getAttribute("property") || ""} ${element.getAttribute("name") || ""}`))
    .map((element) => createItemFromUrl(element.content, undefined, { source: "meta" }));

  const linkItems = Array.from(document.querySelectorAll<HTMLLinkElement>("link[href]")).map((element) => {
    const rel = element.rel.toLowerCase();
    const as = element.as?.toLowerCase();
    const fallback = as === "image" ? "image" : as === "video" ? "video" : as === "audio" ? "audio" : undefined;

    if (/icon|preload|prefetch|image_src/i.test(rel) || fallback) {
      return createItemFromUrl(element.href, fallback, { source: "link" });
    }

    return createItemFromUrl(element.href, undefined, { source: "link" });
  });

  const anchorItems = Array.from(document.links).map((element) => createItemFromUrl(element.href, undefined, { source: "link" }));

  return [...metaItems, ...linkItems, ...anchorItems].filter((item): item is MediaItem => Boolean(item));
}

function scanPerformanceEntries(): MediaItem[] {
  return performance
    .getEntriesByType("resource")
    .map((entry) => createItemFromUrl(entry.name, undefined, { source: "performance" }))
    .filter((item): item is MediaItem => Boolean(item));
}

export function detectPageMedia(): MediaItem[] {
  const images = Array.from(document.images)
    .filter((image) => image.naturalWidth >= MIN_IMAGE_SIZE || image.naturalHeight >= MIN_IMAGE_SIZE)
    .map((image) =>
      createMediaItem("image", image.currentSrc || image.src, {
        width: image.naturalWidth || undefined,
        height: image.naturalHeight || undefined
      })
    );

  const srcsetImages = Array.from(document.querySelectorAll<HTMLImageElement>("img[srcset]")).flatMap((image) =>
    parseSrcset(image.srcset).map((url) =>
      createMediaItem("image", url, {
        source: "dom",
        width: image.naturalWidth || undefined,
        height: image.naturalHeight || undefined
      })
    )
  );

  const videos = Array.from(document.querySelectorAll("video, video source")).map((element) => {
    const url =
      element instanceof HTMLVideoElement
        ? element.currentSrc || element.src
        : element.getAttribute("src") || "";

    return createMediaItem("video", url);
  });

  const videoPosters = Array.from(document.querySelectorAll<HTMLVideoElement>("video[poster]")).map((element) =>
    createMediaItem("image", element.poster, { source: "dom" })
  );

  const audios = Array.from(document.querySelectorAll("audio, audio source")).map((element) => {
    const url =
      element instanceof HTMLAudioElement
        ? element.currentSrc || element.src
        : element.getAttribute("src") || "";

    return createMediaItem("audio", url);
  });

  return uniqueItems(
    [
      ...images,
      ...srcsetImages,
      ...videos,
      ...videoPosters,
      ...audios,
      ...scanElementAttributes(),
      ...scanCssMedia(),
      ...scanMetaAndLinks(),
      ...scanPerformanceEntries()
    ].filter((item): item is MediaItem => item !== null && item.kind !== "image")
  );
}
