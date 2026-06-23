import { detectPageMedia } from "../shared/mediaDetector";
import type { MediaItem, MediaKind, RuntimeMessage, ScanMediaResponse } from "../shared/types";

const SCAN_RETRY_INTERVALS = [0, 500, 1500, 3000, 5000];
const MEDIA_KIND_PRIORITY: Record<MediaKind, number> = {
  video: 0,
  image: 1,
  audio: 2
};
const STREAMING_MANIFEST_PATTERN = /\.(?:m3u8|m3u|mpd)(?:[?#]|$)/i;
const MEDIA_SEGMENT_PATTERN = /\.(?:ts|m4s|cmfv|cmfa)(?:[?#]|$)/i;

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });
}

function uniqueMediaItems(mediaItems: MediaItem[]): MediaItem[] {
  return Array.from(new Map(mediaItems.map((item) => [item.id, item])).values());
}

function getMediaItemPriority(item: MediaItem): number {
  const kindPriority = MEDIA_KIND_PRIORITY[item.kind] * 10;

  if (item.kind !== "video") {
    return kindPriority;
  }

  if (MEDIA_SEGMENT_PATTERN.test(item.url)) {
    return kindPriority + 3;
  }

  if (item.url.startsWith("blob:")) {
    return kindPriority + 2;
  }

  if (STREAMING_MANIFEST_PATTERN.test(item.url)) {
    return kindPriority + 1;
  }

  return kindPriority;
}

function sortMediaItemsByPriority(mediaItems: MediaItem[]): MediaItem[] {
  return mediaItems
    .map((item, index) => ({ item, index }))
    .sort((left, right) => getMediaItemPriority(left.item) - getMediaItemPriority(right.item) || left.index - right.index)
    .map(({ item }) => item);
}

async function detectPageMediaWithRetries(): Promise<MediaItem[]> {
  const collectedItems: MediaItem[] = [];

  for (const interval of SCAN_RETRY_INTERVALS) {
    if (interval > 0) {
      await wait(interval);
    }

    collectedItems.push(...detectPageMedia());
  }

  return sortMediaItemsByPriority(uniqueMediaItems(collectedItems));
}

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, _sender, sendResponse: (response: ScanMediaResponse) => void) => {
    if (message.type !== "MEDIA_LIBRARY_SCAN") {
      return false;
    }

    detectPageMediaWithRetries()
      .then((items) => {
        sendResponse({
          type: "MEDIA_LIBRARY_SCAN_RESULT",
          items
        });
      })
      .catch(() => {
        sendResponse({
          type: "MEDIA_LIBRARY_SCAN_RESULT",
          items: []
        });
      });

    return true;
  }
);
