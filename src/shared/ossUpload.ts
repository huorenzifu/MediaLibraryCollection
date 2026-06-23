import OSS from "ali-oss";
import type { MediaItem, MediaKind } from "./types";
import { buildMaterialAuthHeaders, type MaterialLibraryType } from "./middleMaterial";

export interface OssUploadConfig {
  apiBaseUrl: string;
  token: string;
  categoryType: number;
  categoryId: string;
  libraryType?: MaterialLibraryType;
  bmId?: string;
  accountId?: string;
}

export interface OssStsCredentials {
  region: string;
  bucketName: string;
  accessKeyId: string;
  accessKeySecret: string;
  securityToken: string;
  endpoint?: string;
  domain?: string;
  expiration?: string;
}

export interface UploadedObject {
  ossUrl: string;
  objectKey: string;
  uploadedAt: string;
  size: number;
}

type MaterialType = "Image" | "Video" | "Audio";

export interface MaterialCommitFile {
  id: string;
  materialName: string;
  materialType: MaterialType;
  materialUrl: string;
  size: number;
  relativePath?: string;
}

export interface MaterialCommitResult {
  successCount?: number;
  failCount?: number;
  materials?: Array<{
    id?: string | number;
    materialId?: string | number;
    materialName?: string;
    materialUrl?: string;
  }>;
  failures?: Array<{
    materialName?: string;
    materialUrl?: string;
    reason?: string;
  }>;
}

interface MaterialPageItem {
  materialName?: string;
}

const DEFAULT_EXTENSION: Record<MediaKind, string> = {
  image: "jpg",
  video: "mp4",
  audio: "mp3"
};

const DEFAULT_CONTENT_TYPE: Record<MediaKind, string> = {
  image: "image/jpeg",
  video: "video/mp4",
  audio: "audio/mpeg"
};

export function getMaterialType(kind: MediaKind): MaterialType {
  const typeMap: Record<MediaKind, MaterialType> = {
    image: "Image",
    video: "Video",
    audio: "Audio"
  };

  return typeMap[kind];
}

export function normalizeApiBaseUrl(apiBaseUrl: string): string {
  return apiBaseUrl.trim().replace(/\/+$/, "");
}

export function normalizeCategoryId(categoryId: string): string {
  return categoryId.trim();
}

export function unwrapApiData<T>(value: unknown): T {
  if (value && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, "data")) {
    return (value as { data: T }).data;
  }

  return value as T;
}

export function extractUploadPrefix(value: unknown): string {
  const data = unwrapApiData<unknown>(value);

  if (typeof data === "string") {
    return data;
  }

  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    const prefix = record.prefix ?? record.path ?? record.uploadPath ?? record.string;

    if (typeof prefix === "string") {
      return prefix;
    }
  }

  throw new Error("上传路径接口返回格式不正确");
}

export function getFileExtension(item: MediaItem): string {
  try {
    const extension = new URL(item.url).pathname.split(".").pop()?.toLowerCase();

    if (extension && extension.length <= 5) {
      return extension;
    }
  } catch {
    // URL 可能来自导入 JSON，格式异常时按媒体类型兜底。
  }

  return DEFAULT_EXTENSION[item.kind];
}

export function buildObjectKey(prefix: string, item: MediaItem, index: number): string {
  const normalizedPrefix = prefix.replace(/^\/+/, "").replace(/\/?$/, "/");
  const extension = getFileExtension(item);
  const suffix = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "") : `${Date.now()}${index}`;

  return `${normalizedPrefix}${String(index + 1).padStart(4, "0")}-${suffix}.${extension}`;
}

export function buildIndexObjectKey(prefix: string): string {
  const normalizedPrefix = prefix.replace(/^\/+/, "").replace(/\/?$/, "/");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

  return `${normalizedPrefix}media-library-index-${timestamp}.json`;
}

export function getContentType(item: MediaItem, blob: Blob): string {
  return blob.type || DEFAULT_CONTENT_TYPE[item.kind];
}

function buildOssClient(sts: OssStsCredentials) {
  return new OSS({
    region: sts.region,
    bucket: sts.bucketName,
    accessKeyId: sts.accessKeyId,
    accessKeySecret: sts.accessKeySecret,
    stsToken: sts.securityToken,
    secure: true
  });
}

export async function fetchStsCredentials(config: OssUploadConfig): Promise<OssStsCredentials> {
  const response = await fetch(`${normalizeApiBaseUrl(config.apiBaseUrl)}/smart-media-hub/material/upload/sts`, {
    headers: buildConfigHeaders(config)
  });

  if (!response.ok) {
    throw new Error(`获取 STS 临时凭证失败：${response.status}`);
  }

  const data = unwrapApiData<Partial<OssStsCredentials>>(await response.json());

  if (!data.region || !data.bucketName || !data.accessKeyId || !data.accessKeySecret || !data.securityToken) {
    throw new Error("STS 临时凭证字段不完整");
  }

  return data as OssStsCredentials;
}

export async function fetchUploadPrefix(config: OssUploadConfig, materialType: MaterialType): Promise<string> {
  const query = new URLSearchParams({
    materialType,
    categoryType: String(config.categoryType)
  });
  const response = await fetch(`${normalizeApiBaseUrl(config.apiBaseUrl)}/smart-media-hub/material/upload/path?${query}`, {
    headers: buildConfigHeaders(config)
  });

  if (!response.ok) {
    throw new Error(`获取上传路径失败：${response.status}`);
  }

  return extractUploadPrefix(await response.json());
}

export async function putObjectToOss(sts: OssStsCredentials, objectKey: string, body: Blob, contentType: string): Promise<string> {
  const result = await buildOssClient(sts).put(objectKey, body, {
    headers: {
      "Content-Type": contentType
    }
  });

  return buildOssObjectUrl(sts, objectKey, result?.url);
}

export async function uploadMediaItemToOss(config: OssUploadConfig, sts: OssStsCredentials, item: MediaItem, index: number): Promise<UploadedObject> {
  const [blob, prefix] = await Promise.all([
    fetchMediaBlob(item.url),
    fetchUploadPrefix(config, getMaterialType(item.kind))
  ]);
  const objectKey = buildObjectKey(prefix, item, index);
  const ossUrl = await putObjectToOss(sts, objectKey, blob, getContentType(item, blob));

  return {
    ossUrl,
    objectKey,
    uploadedAt: new Date().toISOString(),
    size: blob.size
  };
}

export async function uploadIndexJsonToOss(config: OssUploadConfig, sts: OssStsCredentials, items: MediaItem[]): Promise<UploadedObject> {
  const prefix = await fetchUploadPrefix(config, "Image");
  const objectKey = buildIndexObjectKey(prefix);
  const body = new Blob(
    [
      JSON.stringify(
        {
          version: 1,
          exportedAt: new Date().toISOString(),
          items
        },
        null,
        2
      )
    ],
    { type: "application/json" }
  );
  const ossUrl = await putObjectToOss(sts, objectKey, body, "application/json");

  return {
    ossUrl,
    objectKey,
    uploadedAt: new Date().toISOString(),
    size: body.size
  };
}

export async function commitUploadedMaterialsToLibrary(
  config: OssUploadConfig,
  files: MaterialCommitFile[]
): Promise<MaterialCommitResult> {
  const response = await fetch(`${normalizeApiBaseUrl(config.apiBaseUrl)}/smart-media-hub/material/upload/commit`, {
    method: "POST",
    headers: {
      ...buildConfigHeaders(config),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      categoryType: config.categoryType,
      categoryId: normalizeCategoryId(config.categoryId),
      bmId: config.bmId?.trim() || undefined,
      accountId: config.accountId?.trim() || undefined,
      structuredLabels: [],
      customTagIds: [],
      files: files.map(({ id: _id, ...file }) => file)
    })
  });

  if (!response.ok) {
    throw new Error(`保存到素材库失败：${response.status}`);
  }

  return unwrapApiData<MaterialCommitResult>(await response.json());
}

export async function fetchExistingMaterialNames(config: OssUploadConfig, namePrefix: string): Promise<Set<string>> {
  const query = new URLSearchParams({
    pageNum: "1",
    pageSize: "200",
    categoryId: normalizeCategoryId(config.categoryId),
    materialName: namePrefix
  });
  const response = await fetch(`${normalizeApiBaseUrl(config.apiBaseUrl)}/smart-media-hub/material/page?${query.toString()}`, {
    headers: buildConfigHeaders(config)
  });

  if (!response.ok) {
    throw new Error(`查询已有素材名称失败：${response.status}`);
  }

  const data = unwrapApiData<unknown>(await response.json());
  const records = extractMaterialRecords(data);

  return new Set(
    records
      .map((record) => record.materialName)
      .filter((materialName): materialName is string => typeof materialName === "string" && materialName.startsWith(namePrefix))
  );
}

function buildApiHeaders(token: string): HeadersInit {
  return token.trim() ? buildMaterialAuthHeaders(token, "personal") : {};
}

function buildConfigHeaders(config: OssUploadConfig): HeadersInit {
  return config.token.trim() ? buildMaterialAuthHeaders(config.token, config.libraryType || (config.categoryType === 1 ? "bm" : "personal")) : {};
}

function extractMaterialRecords(value: unknown): MaterialPageItem[] {
  if (Array.isArray(value)) {
    return value as MaterialPageItem[];
  }

  if (!value || typeof value !== "object") {
    return [];
  }

  const record = value as Record<string, unknown>;
  const list = record.records || record.rows || record.list || record.items;

  return Array.isArray(list) ? (list as MaterialPageItem[]) : [];
}

async function fetchMediaBlob(url: string): Promise<Blob> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`拉取媒体失败：${response.status}`);
  }

  return response.blob();
}

function buildOssObjectUrl(sts: OssStsCredentials, objectKey: string, fallbackUrl?: string): string {
  if (fallbackUrl) {
    return fallbackUrl.split("?")[0];
  }

  const baseUrl = sts.domain ? sts.domain.replace(/\/+$/, "") : resolveOssEndpoint(sts);
  return `${baseUrl}/${encodeObjectKey(objectKey)}`;
}

function resolveOssEndpoint(sts: OssStsCredentials): string {
  if (sts.endpoint) {
    const endpoint = sts.endpoint.replace(/^https?:\/\//, "").replace(/\/+$/, "");
    return `https://${sts.bucketName}.${endpoint}`;
  }

  return `https://${sts.bucketName}.${sts.region}.aliyuncs.com`;
}

function encodeObjectKey(objectKey: string): string {
  return objectKey.split("/").map(encodeURIComponent).join("/");
}
