import type { MediaItem, MediaKind } from "./types";

export type CollectableMediaKind = Extract<MediaKind, "video" | "audio">;
export type MediaKindFilter = "all" | CollectableMediaKind;

export const MEDIA_KIND_FILTERS: Array<{ value: MediaKindFilter; label: string }> = [
  { value: "all", label: "全部" },
  { value: "video", label: "视频" },
  { value: "audio", label: "音频" }
];

const MEDIA_KIND_PRIORITY: Record<MediaKind, number> = {
  video: 0,
  image: 1,
  audio: 2
};
const STREAMING_MANIFEST_PATTERN = /\.(?:m3u8|m3u|mpd)(?:[?#]|$)/i;
const MEDIA_SEGMENT_PATTERN = /\.(?:ts|m4s|cmfv|cmfa)(?:[?#]|$)/i;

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

export function sortMediaItemsByPriority(mediaItems: MediaItem[]): MediaItem[] {
  return mediaItems
    .map((item, index) => ({ item, index }))
    .sort((left, right) => getMediaItemPriority(left.item) - getMediaItemPriority(right.item) || left.index - right.index)
    .map(({ item }) => item);
}

export function filterMediaItemsByKind(mediaItems: MediaItem[], filter: MediaKindFilter): MediaItem[] {
  return filter === "all" ? mediaItems : mediaItems.filter((item) => item.kind === filter);
}

export function isCollectableMediaItem(item: MediaItem): boolean {
  return item.kind === "video" || item.kind === "audio";
}

export function filterCollectableMediaItems(mediaItems: MediaItem[]): MediaItem[] {
  return mediaItems.filter(isCollectableMediaItem);
}
