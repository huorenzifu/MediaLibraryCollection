export type MediaKind = "image" | "video" | "audio";

export interface MediaItem {
  id: string;
  kind: MediaKind;
  url: string;
  source?: "dom" | "css" | "link" | "meta" | "performance" | "network";
  downloadable?: boolean;
  note?: string;
  pageUrl: string;
  title: string;
  width?: number;
  height?: number;
  createdAt: string;
  ossUrl?: string;
  objectKey?: string;
  uploadedAt?: string;
  committedAt?: string;
  materialId?: string | number;
}

export interface ScanMediaRequest {
  type: "MEDIA_LIBRARY_SCAN";
}

export interface ScanMediaResponse {
  type: "MEDIA_LIBRARY_SCAN_RESULT";
  items: MediaItem[];
}

export interface GetNetworkMediaRequest {
  type: "MEDIA_LIBRARY_GET_NETWORK_MEDIA";
  tabId: number;
}

export interface GetNetworkMediaResponse {
  type: "MEDIA_LIBRARY_NETWORK_MEDIA_RESULT";
  items: MediaItem[];
}

export type RuntimeMessage = ScanMediaRequest | ScanMediaResponse | GetNetworkMediaRequest | GetNetworkMediaResponse;
