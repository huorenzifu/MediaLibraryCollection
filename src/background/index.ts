import type { GetNetworkMediaResponse, MediaItem, MediaKind, RuntimeMessage } from "../shared/types";

const MAX_NETWORK_ITEMS_PER_TAB = 500;
const networkItemsByTab = new Map<number, MediaItem[]>();

const MEDIA_EXTENSIONS: Record<MediaKind, RegExp> = {
  image: /\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)(?:[?#]|$)/i,
  video: /\.(?:mp4|webm|mov|m4v|avi|mkv|f4v|3gp|ogv|mpg|mpeg|m3u8|m3u|mpd|ts|m4s|cmfv|cmfa)(?:[?#]|$)/i,
  audio: /\.(?:mp3|wav|ogg|oga|opus|aac|flac|m4a|weba)(?:[?#]|$)/i
};

const STREAMING_MANIFEST_PATTERN = /\.(?:m3u8|m3u|mpd)(?:[?#]|$)/i;
const MEDIA_SEGMENT_PATTERN = /\.(?:ts|m4s|cmfv|cmfa)(?:[?#]|$)/i;

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ installedAt: new Date().toISOString() });
});

interface CapturedRequestDetails {
  tabId: number;
  type: string;
  url: string;
  initiator?: string;
}

function classifyNetworkUrl(url: string, resourceType: string): MediaKind | null {
  if (resourceType === "image") {
    return null;
  }

  if (resourceType === "media") {
    return MEDIA_EXTENSIONS.audio.test(url) ? "audio" : "video";
  }

  if (MEDIA_EXTENSIONS.video.test(url)) {
    return "video";
  }

  if (MEDIA_EXTENSIONS.audio.test(url)) {
    return "audio";
  }

  return null;
}

function getSegmentGroupUrl(url: string): string {
  const parsedUrl = new URL(url);
  const directoryPath = parsedUrl.pathname.replace(/\/[^/]*$/, "/");

  return `${parsedUrl.origin}${directoryPath}`;
}

function getNetworkItemId(kind: MediaKind, url: string): string {
  if (kind === "video" && MEDIA_SEGMENT_PATTERN.test(url)) {
    return `video-segment:${getSegmentGroupUrl(url)}`;
  }

  return `${kind}:${url}`;
}

function getNetworkItemNote(url: string): string | undefined {
  if (url.startsWith("blob:")) {
    return "blob 地址通常只能在原页面上下文使用，可能无法下载或上传";
  }

  if (STREAMING_MANIFEST_PATTERN.test(url)) {
    return "流媒体清单地址，需要后续解析分片才能合成为单个文件";
  }

  if (MEDIA_SEGMENT_PATTERN.test(url)) {
    return "检测到视频分片请求，已按同一路径归并；需要清单或分片合成后才能得到完整视频";
  }

  return undefined;
}

function isDirectlyProcessableMedia(url: string): boolean {
  return !url.startsWith("blob:") && !STREAMING_MANIFEST_PATTERN.test(url) && !MEDIA_SEGMENT_PATTERN.test(url);
}

function createNetworkItem(details: CapturedRequestDetails): MediaItem | null {
  const kind = classifyNetworkUrl(details.url, details.type);

  if (!kind || details.url.startsWith("data:") || details.url.startsWith("chrome-extension:")) {
    return null;
  }

  return {
    id: getNetworkItemId(kind, details.url),
    kind,
    url: details.url,
    source: "network",
    downloadable: isDirectlyProcessableMedia(details.url),
    note: getNetworkItemNote(details.url),
    pageUrl: details.initiator || details.url,
    title: "网络请求资源",
    createdAt: new Date().toISOString()
  };
}

function rememberNetworkItem(tabId: number, item: MediaItem) {
  const currentItems = networkItemsByTab.get(tabId) ?? [];

  if (currentItems.some((currentItem) => currentItem.id === item.id)) {
    return;
  }

  networkItemsByTab.set(tabId, [...currentItems, item].slice(-MAX_NETWORK_ITEMS_PER_TAB));
}

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.tabId < 0) {
      return;
    }

    const item = createNetworkItem(details);

    if (item) {
      rememberNetworkItem(details.tabId, item);
    }
  },
  { urls: ["<all_urls>"] }
);

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    networkItemsByTab.delete(tabId);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  networkItemsByTab.delete(tabId);
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse: (response: GetNetworkMediaResponse) => void) => {
  if (message.type !== "MEDIA_LIBRARY_GET_NETWORK_MEDIA") {
    return false;
  }

  sendResponse({
    type: "MEDIA_LIBRARY_NETWORK_MEDIA_RESULT",
    items: networkItemsByTab.get(message.tabId) ?? []
  });

  return true;
});
