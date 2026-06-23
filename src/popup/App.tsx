import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { loginToMiddlePlatform, type MiddleAuthSession } from "../shared/middleAuth";
import {
  filterCollectableMediaItems,
  filterMediaItemsByKind,
  MEDIA_KIND_FILTERS,
  sortMediaItemsByPriority,
  type MediaKindFilter
} from "../shared/mediaFilters";
import { buildMaterialNamePrefix, getNextMaterialName } from "../shared/materialNaming";
import { fetchMaterialFolderOptions, type MaterialFolderOption, type MaterialLibraryType } from "../shared/middleMaterial";
import {
  commitUploadedMaterialsToLibrary,
  fetchExistingMaterialNames,
  fetchStsCredentials,
  getMaterialType,
  uploadIndexJsonToOss,
  uploadMediaItemToOss,
  type MaterialCommitFile,
  type OssUploadConfig
} from "../shared/ossUpload";
import type { GetNetworkMediaRequest, GetNetworkMediaResponse, MediaItem, ScanMediaRequest, ScanMediaResponse } from "../shared/types";

const STORAGE_KEY = "mediaItems";
const OSS_CONFIG_STORAGE_KEY = "ossUploadConfig";
const AUTH_SESSION_STORAGE_KEY = "middleAuthSession";
const ARCHIVE_FOLDER = "MediaLibraryCollection";
const MIDDLE_API_BASE_URL = "https://m2api-prod.hehe-middle.com";
const DEFAULT_OSS_CONFIG: OssUploadConfig = {
  apiBaseUrl: MIDDLE_API_BASE_URL,
  token: "",
  categoryType: 0,
  categoryId: "",
  libraryType: "personal",
  bmId: "",
  accountId: ""
};
type LoginForm = {
  loginName: string;
  password: string;
};
type ViewMode = "scanner" | "library" | "archive";

function getKindLabel(kind: MediaItem["kind"]): string {
  const labels: Record<MediaItem["kind"], string> = {
    image: "图片",
    video: "视频",
    audio: "音频"
  };

  return labels[kind];
}

function getGroupedCount(mediaItems: MediaItem[]) {
  return mediaItems.reduce<Record<MediaItem["kind"], number>>(
    (counts, item) => ({
      ...counts,
      [item.kind]: counts[item.kind] + 1
    }),
    { image: 0, video: 0, audio: 0 }
  );
}

function getTitle(viewMode: ViewMode): string {
  const titles: Record<ViewMode, string> = {
    scanner: "媒体采集",
    library: "本地媒体库",
    archive: "本地归档"
  };

  return titles[viewMode];
}

function mergeMediaItems(currentItems: MediaItem[], nextItems: MediaItem[]): MediaItem[] {
  return Array.from(new Map([...currentItems, ...nextItems].map((item) => [item.id, item])).values());
}

function isMediaItem(value: unknown): value is MediaItem {
  if (!value || typeof value !== "object") {
    return false;
  }

  const item = value as Partial<MediaItem>;
  return typeof item.id === "string" && typeof item.url === "string" && ["image", "video", "audio"].includes(item.kind ?? "");
}

function normalizeImportedItems(value: unknown): MediaItem[] {
  const maybeItems = Array.isArray(value)
    ? value
    : value && typeof value === "object" && Array.isArray((value as { items?: unknown }).items)
      ? (value as { items: unknown[] }).items
      : [];

  return filterCollectableMediaItems(maybeItems.filter(isMediaItem));
}

function getArchiveDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeFileName(value: string): string {
  return value.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80) || "media";
}

function getExtension(item: MediaItem): string {
  try {
    const extension = new URL(item.url).pathname.split(".").pop()?.toLowerCase();

    if (extension && extension.length <= 5) {
      return extension;
    }
  } catch {
    // Ignore malformed URLs and fall back by media kind.
  }

  const fallback: Record<MediaItem["kind"], string> = {
    image: "jpg",
    video: "mp4",
    audio: "mp3"
  };

  return fallback[item.kind];
}

function getDownloadFileName(item: MediaItem, index: number): string {
  const title = sanitizeFileName(item.title);
  const extension = getExtension(item);
  const folder: Record<MediaItem["kind"], string> = {
    image: "images",
    video: "videos",
    audio: "audios"
  };

  return `${ARCHIVE_FOLDER}/${getArchiveDate()}/${folder[item.kind]}/${String(index + 1).padStart(4, "0")}-${title}.${extension}`;
}

function downloadFile(url: string, filename: string): Promise<number> {
  return new Promise((resolve, reject) => {
    chrome.downloads.download(
      {
        url,
        filename,
        conflictAction: "uniquify",
        saveAs: false
      },
      (downloadId) => {
        const error = chrome.runtime.lastError;

        if (error) {
          reject(new Error(error.message));
          return;
        }

        resolve(downloadId);
      }
    );
  });
}

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function readSavedItems(): Promise<MediaItem[]> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : [];
}

async function writeSavedItems(items: MediaItem[]): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: items });
}

function uniqueMediaItems(mediaItems: MediaItem[]): MediaItem[] {
  return Array.from(new Map(mediaItems.map((item) => [item.id, item])).values());
}

async function readOssConfig(): Promise<OssUploadConfig> {
  const result = await chrome.storage.local.get(OSS_CONFIG_STORAGE_KEY);
  const config = result[OSS_CONFIG_STORAGE_KEY] as Partial<OssUploadConfig> | undefined;

  return {
    apiBaseUrl: typeof config?.apiBaseUrl === "string" ? config.apiBaseUrl : DEFAULT_OSS_CONFIG.apiBaseUrl,
    token: typeof config?.token === "string" ? config.token : DEFAULT_OSS_CONFIG.token,
    categoryType: typeof config?.categoryType === "number" ? config.categoryType : DEFAULT_OSS_CONFIG.categoryType,
    categoryId: typeof config?.categoryId === "string" ? config.categoryId : DEFAULT_OSS_CONFIG.categoryId,
    libraryType: config?.libraryType === "bm" || config?.libraryType === "personal" ? config.libraryType : DEFAULT_OSS_CONFIG.libraryType,
    bmId: typeof config?.bmId === "string" ? config.bmId : DEFAULT_OSS_CONFIG.bmId,
    accountId: typeof config?.accountId === "string" ? config.accountId : DEFAULT_OSS_CONFIG.accountId
  };
}

async function writeOssConfig(config: OssUploadConfig): Promise<void> {
  await chrome.storage.local.set({ [OSS_CONFIG_STORAGE_KEY]: config });
}

async function readAuthSession(): Promise<MiddleAuthSession | null> {
  const result = await chrome.storage.local.get(AUTH_SESSION_STORAGE_KEY);
  const session = result[AUTH_SESSION_STORAGE_KEY] as Partial<MiddleAuthSession> | undefined;

  if (!session?.apiBaseUrl || !session.token || !session.loginName) {
    return null;
  }

  return session as MiddleAuthSession;
}

async function writeAuthSession(session: MiddleAuthSession): Promise<void> {
  await chrome.storage.local.set({ [AUTH_SESSION_STORAGE_KEY]: session });
}

async function clearAuthSession(): Promise<void> {
  await chrome.storage.local.remove(AUTH_SESSION_STORAGE_KEY);
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function App() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [savedItems, setSavedItems] = useState<MediaItem[]>([]);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [selectedScanKind, setSelectedScanKind] = useState<MediaKindFilter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("scanner");
  const [savedCount, setSavedCount] = useState(0);
  const [status, setStatus] = useState("准备扫描当前页面媒体资源");
  const [isScanning, setIsScanning] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingIndex, setIsUploadingIndex] = useState(false);
  const [ossConfig, setOssConfig] = useState<OssUploadConfig>(DEFAULT_OSS_CONFIG);
  const [authSession, setAuthSession] = useState<MiddleAuthSession | null>(null);
  const [loginForm, setLoginForm] = useState<LoginForm>({
    loginName: "",
    password: ""
  });
  const [libraryType, setLibraryType] = useState<MaterialLibraryType>("personal");
  const [folderOptions, setFolderOptions] = useState<MaterialFolderOption[]>([]);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const groupedCount = useMemo(() => getGroupedCount(items), [items]);
  const visibleScanItems = useMemo(() => filterMediaItemsByKind(items, selectedScanKind), [items, selectedScanKind]);
  const visibleSavedItems = useMemo(() => filterCollectableMediaItems(savedItems), [savedItems]);
  const savedGroupedCount = useMemo(() => getGroupedCount(visibleSavedItems), [visibleSavedItems]);
  const selectedSavedItems = useMemo(
    () => visibleSavedItems.filter((item) => selectedItemIds.includes(item.id)),
    [visibleSavedItems, selectedItemIds]
  );

  useEffect(() => {
    refreshSavedItems();
    async function restoreArchiveState() {
      const [config, session] = await Promise.all([readOssConfig(), readAuthSession()]);
      const restoredLibraryType: MaterialLibraryType = config.categoryType === 1 ? "bm" : "personal";

      setOssConfig(config);
      setLibraryType(restoredLibraryType);

      if (!session) {
        return;
      }

      setAuthSession(session);
      setOssConfig((current) => ({ ...current, apiBaseUrl: session.apiBaseUrl, token: session.token }));
      setLoginForm((current) => ({
        ...current,
        loginName: session.loginName
      }));
      loadFolderOptions(session, session.apiBaseUrl, session.token, restoredLibraryType);
    }

    restoreArchiveState();
  }, []);

  async function refreshSavedItems() {
    const nextSavedItems = await readSavedItems();
    const nextVisibleSavedItems = filterCollectableMediaItems(nextSavedItems);

    setSavedItems(nextSavedItems);
    setSavedCount(nextVisibleSavedItems.length);
    setSelectedItemIds((currentIds) => currentIds.filter((id) => nextVisibleSavedItems.some((item) => item.id === id)));
  }

  async function scanCurrentPage() {
    setIsScanning(true);
    setStatus("正在扫描当前页面，约 10 秒内会持续补采；如视频需播放后加载，请先播放或滚动页面再扫描");

    try {
      const tab = await getActiveTab();

      if (!tab?.id) {
        setStatus("没有找到当前标签页");
        return;
      }

      const request: ScanMediaRequest = {
        type: "MEDIA_LIBRARY_SCAN"
      };
      const networkRequest: GetNetworkMediaRequest = {
        type: "MEDIA_LIBRARY_GET_NETWORK_MEDIA",
        tabId: tab.id
      };
      const response = (await chrome.tabs.sendMessage(tab.id, request)) as ScanMediaResponse;
      const networkResponse = (await chrome.runtime.sendMessage(networkRequest)) as GetNetworkMediaResponse;
      const mergedItems = sortMediaItemsByPriority(
        filterCollectableMediaItems(uniqueMediaItems([...response.items, ...networkResponse.items]))
      );

      setItems(mergedItems);
      setSelectedScanKind("all");
      setViewMode("scanner");
      setStatus(mergedItems.length > 0 ? `发现 ${mergedItems.length} 个音视频资源` : "当前页面没有发现视频或音频资源");
    } catch (error) {
      setItems([]);
      setStatus(`扫描失败：${getErrorMessage(error, "请确认当前页面允许扩展访问后刷新页面再试")}`);
    } finally {
      setIsScanning(false);
    }
  }

  async function saveDetectedItems() {
    if (visibleScanItems.length === 0) {
      setStatus("当前分类没有可保存的扫描结果");
      return;
    }

    const savedItems = await readSavedItems();
    const merged = mergeMediaItems(savedItems, visibleScanItems);

    await writeSavedItems(merged);
    setSavedItems(merged);
    setSavedCount(filterCollectableMediaItems(merged).length);
    setSelectedItemIds(visibleScanItems.map((item) => item.id));
    setStatus(`已保存 ${visibleScanItems.length} 个扫描结果，本地媒体库共 ${filterCollectableMediaItems(merged).length} 个音视频资源`);
  }

  async function removeSavedItem(id: string) {
    const nextSavedItems = savedItems.filter((item) => item.id !== id);

    await writeSavedItems(nextSavedItems);
    setSavedItems(nextSavedItems);
    setSavedCount(filterCollectableMediaItems(nextSavedItems).length);
    setSelectedItemIds((currentIds) => currentIds.filter((selectedId) => selectedId !== id));
    setStatus(`已删除 1 个资源，本地媒体库剩余 ${filterCollectableMediaItems(nextSavedItems).length} 个音视频资源`);
  }

  async function clearLibrary() {
    await writeSavedItems([]);
    setSavedItems([]);
    setSavedCount(0);
    setSelectedItemIds([]);
    setStatus("本地媒体库已清空");
  }

  async function exportLibrary() {
    if (selectedSavedItems.length === 0) {
      setStatus("请先在媒体库勾选要导出的资源");
      return;
    }

    const backup = {
      version: 1,
      exportedAt: new Date().toISOString(),
      items: selectedSavedItems
    };
    const blobUrl = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));

    try {
      await downloadFile(blobUrl, `${ARCHIVE_FOLDER}/${getArchiveDate()}/media-library-index.json`);
      setStatus(`已下载索引 JSON，包含 ${selectedSavedItems.length} 个媒体资源`);
    } catch {
      setStatus("索引 JSON 下载失败，请检查浏览器下载权限");
    } finally {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    }
  }

  async function importLibrary(file: File) {
    try {
      const importedItems = normalizeImportedItems(JSON.parse(await file.text()));
      const merged = mergeMediaItems(savedItems, importedItems);

      await writeSavedItems(merged);
      setSavedItems(merged);
      setSavedCount(filterCollectableMediaItems(merged).length);
      setSelectedItemIds(importedItems.map((item) => item.id));
      setStatus(`已导入 ${importedItems.length} 个音视频资源，本地媒体库共 ${filterCollectableMediaItems(merged).length} 个音视频资源`);
    } catch {
      setStatus("导入失败，请选择有效的媒体库 JSON 文件");
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function downloadAllMedia() {
    if (selectedSavedItems.length === 0) {
      setStatus("请先在媒体库勾选要下载的资源");
      return;
    }

    const downloadableItems = selectedSavedItems.filter((item) => item.downloadable !== false);
    const skippedCount = selectedSavedItems.length - downloadableItems.length;

    if (downloadableItems.length === 0) {
      setStatus("已选择的资源都是清单、分片或 blob 地址，不能直接下载完整文件");
      return;
    }

    setIsDownloading(true);
    setStatus("正在创建媒体下载任务...");
    let successCount = 0;

    try {
      for (const [index, item] of downloadableItems.entries()) {
        await downloadFile(item.url, getDownloadFileName(item, index));
        successCount += 1;
      }

      setStatus(
        skippedCount > 0
          ? `已创建 ${successCount} 个媒体下载任务，跳过 ${skippedCount} 个清单、分片或 blob 资源`
          : `已创建 ${successCount} 个媒体下载任务，完成后可用 OSS 工具上传下载目录`
      );
    } catch (error) {
      setStatus(`部分下载任务创建失败，已成功创建 ${successCount} 个；原因：${getErrorMessage(error, "请检查资源是否可直接下载")}`);
    } finally {
      setIsDownloading(false);
    }
  }

  async function loginMiddlePlatform() {
    if (!loginForm.loginName.trim() || !loginForm.password) {
      setStatus("请先填写中台账号和密码");
      return;
    }

    setIsLoggingIn(true);
    setStatus("正在登录中台...");

    try {
      const session = await loginToMiddlePlatform({
        apiBaseUrl: MIDDLE_API_BASE_URL,
        loginName: loginForm.loginName,
        password: loginForm.password
      });

      await writeAuthSession(session);
      setAuthSession(session);
      setLoginForm((current) => ({ ...current, password: "", loginName: session.loginName }));
      setOssConfig((current) => ({ ...current, apiBaseUrl: session.apiBaseUrl, token: session.token }));
      await loadFolderOptions(session, session.apiBaseUrl, session.token, libraryType);
      setStatus(`中台登录成功：${session.employeeName || session.loginName}`);
    } catch {
      setStatus("中台登录失败，请检查账号、密码或 API 环境");
    } finally {
      setIsLoggingIn(false);
    }
  }

  async function logoutMiddlePlatform() {
    await clearAuthSession();
    setAuthSession(null);
    setOssConfig((current) => ({ ...current, token: "" }));
    setFolderOptions([]);
    setStatus("已退出中台登录，归档上传功能已锁定");
  }

  async function loadFolderOptions(
    session = authSession,
    apiBaseUrl = authSession?.apiBaseUrl,
    token = authSession?.token,
    nextLibraryType = libraryType
  ) {
    if (!session || !apiBaseUrl || !token) {
      return;
    }

    setIsLoadingFolders(true);
    setStatus("正在加载素材库文件夹...");

    try {
      const nextOptions = await fetchMaterialFolderOptions(apiBaseUrl, token, nextLibraryType);

      setFolderOptions(nextOptions);
      setStatus(nextOptions.length > 0 ? `已加载 ${nextOptions.length} 个素材文件夹` : "当前素材库没有可选择的文件夹");
    } catch (error) {
      setFolderOptions([]);
      const message = error instanceof Error ? error.message : "请确认账号权限";

      if (message.includes("认证失败") || message.includes("401") || message.includes("登录")) {
        await clearAuthSession();
        setAuthSession(null);
        setOssConfig((current) => ({ ...current, token: "" }));
        setStatus(`素材文件夹加载失败：${message}。请重新登录中台`);
        return;
      }

      setStatus(`素材文件夹加载失败：${message}`);
    } finally {
      setIsLoadingFolders(false);
    }
  }

  async function changeLibraryType(nextLibraryType: MaterialLibraryType) {
    setLibraryType(nextLibraryType);
    setOssConfig((current) => ({
      ...current,
      categoryType: nextLibraryType === "bm" ? 1 : 0,
      categoryId: "",
      libraryType: nextLibraryType,
      bmId: ""
    }));
    await loadFolderOptions(authSession, authSession?.apiBaseUrl, authSession?.token, nextLibraryType);
  }

  function selectMaterialFolder(value: string) {
    const option = folderOptions.find((folderOption) => folderOption.value === value);

    if (!option) {
      return;
    }

    setOssConfig((current) => ({
      ...current,
      categoryType: option.categoryType,
      categoryId: option.categoryId,
      libraryType,
      bmId: option.bmId || ""
    }));
  }

  async function saveOssConfig() {
    const nextConfig: OssUploadConfig = {
      apiBaseUrl: authSession?.apiBaseUrl || MIDDLE_API_BASE_URL,
      token: authSession?.token || "",
      categoryType: Number.isFinite(ossConfig.categoryType) ? ossConfig.categoryType : DEFAULT_OSS_CONFIG.categoryType,
      categoryId: ossConfig.categoryId.trim(),
      libraryType,
      bmId: ossConfig.bmId?.trim(),
      accountId: ossConfig.accountId?.trim()
    };

    await writeOssConfig(nextConfig);
    setOssConfig(nextConfig);
    setStatus("OSS 配置已保存到浏览器本地存储");
  }

  function isOssConfigReady() {
    return Boolean(authSession?.token && ossConfig.categoryId.trim());
  }

  function toggleSelectedItem(id: string) {
    setSelectedItemIds((currentIds) =>
      currentIds.includes(id) ? currentIds.filter((currentId) => currentId !== id) : [...currentIds, id]
    );
  }

  function selectAllSavedItems() {
    setSelectedItemIds(visibleSavedItems.map((item) => item.id));
  }

  function clearSelectedItems() {
    setSelectedItemIds([]);
  }

  async function uploadAllMediaToOss() {
    if (!isOssConfigReady()) {
      setStatus("请先登录中台并选择素材文件夹");
      return;
    }

    if (selectedSavedItems.length === 0) {
      setStatus("请先在媒体库勾选要上传入库的资源");
      return;
    }

    const uploadableItems = selectedSavedItems.filter((item) => item.downloadable !== false);
    const skippedCount = selectedSavedItems.length - uploadableItems.length;

    if (uploadableItems.length === 0) {
      setStatus("已选择的资源都是清单、分片或 blob 地址，不能直接上传为完整素材");
      return;
    }

    setIsUploading(true);
    setStatus("正在获取 STS 临时凭证...");
    let successCount = 0;
    let failedCount = 0;
    let lastFailureMessage = "";
    let nextSavedItems = savedItems;
    const commitFiles: MaterialCommitFile[] = [];

    try {
      const sts = await fetchStsCredentials(ossConfig);
      const materialNamePrefix = buildMaterialNamePrefix(authSession?.employeeName || authSession?.loginName || "");
      const usedMaterialNames = await fetchExistingMaterialNames(ossConfig, materialNamePrefix);

      for (const [index, item] of uploadableItems.entries()) {
        setStatus(`正在上传第 ${index + 1}/${uploadableItems.length} 个资源到 OSS...`);

        try {
          const uploaded = await uploadMediaItemToOss(ossConfig, sts, item, index);
          nextSavedItems = nextSavedItems.map((savedItem) => (savedItem.id === item.id ? { ...savedItem, ...uploaded } : savedItem));
          commitFiles.push({
            id: item.id,
            materialName: getNextMaterialName(materialNamePrefix, usedMaterialNames),
            materialType: getMaterialType(item.kind),
            materialUrl: uploaded.ossUrl,
            size: uploaded.size,
            relativePath: item.pageUrl
          });
          await writeSavedItems(nextSavedItems);
          setSavedItems(nextSavedItems);
          successCount += 1;
        } catch (error) {
          failedCount += 1;
          lastFailureMessage = getErrorMessage(error, "资源可能需要登录态、已过期、跨域受限或不是可直接上传的完整文件");
        }
      }

      if (successCount > 0) {
        setStatus("媒体上传完成，正在保存到中台素材库...");
        const commitResult = await commitUploadedMaterialsToLibrary(ossConfig, commitFiles);
        const committedMaterials = Array.isArray(commitResult.materials) ? commitResult.materials : [];
        const committedUrls = new Set(committedMaterials.map((material) => material.materialUrl).filter(Boolean));
        const committedAt = new Date().toISOString();

        nextSavedItems = nextSavedItems.map((item) =>
          item.ossUrl && (committedUrls.size === 0 || committedUrls.has(item.ossUrl))
            ? {
                ...item,
                committedAt,
                materialId: committedMaterials.find((material) => material.materialUrl === item.ossUrl)?.materialId
              }
            : item
        );
        await writeSavedItems(nextSavedItems);
        setSavedItems(nextSavedItems);

        setStatus("素材库保存完成，正在上传索引 JSON...");
        const indexUploaded = await uploadIndexJsonToOss(ossConfig, sts, filterCollectableMediaItems(nextSavedItems));
        const commitSuccessCount = commitResult.successCount ?? committedMaterials.length;
        const commitFailCount = commitResult.failCount ?? 0;
        setStatus(
          failedCount > 0 || commitFailCount > 0
            ? `处理完成：OSS 成功 ${successCount} 个，OSS 失败 ${failedCount} 个，入库成功 ${commitSuccessCount} 个，入库失败 ${commitFailCount} 个，跳过 ${skippedCount} 个不可直接上传资源；索引已上传`
            : `处理完成：OSS 成功 ${successCount} 个，入库成功 ${commitSuccessCount} 个，跳过 ${skippedCount} 个不可直接上传资源；索引已上传到 ${indexUploaded.ossUrl}`
        );
      } else {
        setStatus(`OSS 上传失败，没有资源上传成功；失败 ${failedCount} 个；最近原因：${lastFailureMessage || "请检查资源是否可直接拉取"}`);
      }
    } catch (error) {
      setStatus(`OSS 上传中断，已成功 ${successCount} 个，失败 ${failedCount} 个；原因：${getErrorMessage(error, "请检查 OSS 配置、接口权限或网络")}`);
    } finally {
      setIsUploading(false);
    }
  }

  async function uploadIndexJsonOnly() {
    if (!isOssConfigReady()) {
      setStatus("请先登录中台并选择素材文件夹");
      return;
    }

    if (selectedSavedItems.length === 0) {
      setStatus("请先在媒体库勾选要写入索引的资源");
      return;
    }

    setIsUploadingIndex(true);
    setStatus("正在上传索引 JSON 到 OSS...");

    try {
      const sts = await fetchStsCredentials(ossConfig);
      const uploaded = await uploadIndexJsonToOss(ossConfig, sts, selectedSavedItems);
      setStatus(`索引 JSON 已上传到 OSS：${uploaded.ossUrl}`);
    } catch {
      setStatus("索引 JSON 上传失败，请检查 OSS 配置、Bucket CORS 和接口权限");
    } finally {
      setIsUploadingIndex(false);
    }
  }

  function renderMediaCard(item: MediaItem, action?: ReactNode) {
    return (
      <article className="media-card" key={item.id}>
        {item.kind === "image" ? <img src={item.url} alt="" /> : <div className="media-placeholder">{getKindLabel(item.kind)}</div>}
        <div className="media-info">
          <strong>{getKindLabel(item.kind)}</strong>
          <a href={item.url} title={item.url} target="_blank" rel="noreferrer">
            {item.url}
          </a>
          <span title={item.pageUrl}>{item.title}</span>
          {item.source ? <span>来源：{item.source}</span> : null}
          {item.note ? <span title={item.note}>{item.note}</span> : null}
          {item.ossUrl ? (
            <a href={item.ossUrl} title={item.objectKey} target="_blank" rel="noreferrer">
              OSS：{item.objectKey}
            </a>
          ) : null}
          {item.committedAt ? <span>已保存到素材库{item.materialId ? `：${item.materialId}` : ""}</span> : null}
          {action}
        </div>
      </article>
    );
  }

  return (
    <main className="app">
      <header className="header">
        <div>
          <p className="eyebrow">Media Library</p>
          <h1>{getTitle(viewMode)}</h1>
        </div>
        <span className="badge">{savedCount} 已保存</span>
      </header>

      <nav className="tabs" aria-label="功能切换">
        <button type="button" className={viewMode === "scanner" ? "active" : ""} onClick={() => setViewMode("scanner")}>
          采集
        </button>
        <button type="button" className={viewMode === "library" ? "active" : ""} onClick={() => setViewMode("library")}>
          媒体库
        </button>
        <button type="button" className={viewMode === "archive" ? "active" : ""} onClick={() => setViewMode("archive")}>
          归档
        </button>
      </nav>

      {viewMode === "scanner" ? (
        <>
          <section className="actions">
            <button type="button" onClick={scanCurrentPage} disabled={isScanning}>
              {isScanning ? "扫描中..." : "扫描当前页面"}
            </button>
            <button type="button" className="secondary" onClick={saveDetectedItems} disabled={visibleScanItems.length === 0}>
              保存到媒体库
            </button>
          </section>

          <p className="status">{status}</p>

          <section className="summary filter-summary" aria-label="扫描结果分类筛选">
            {MEDIA_KIND_FILTERS.map((filter) => {
              const count = filter.value === "all" ? items.length : groupedCount[filter.value];

              return (
                <button
                  type="button"
                  key={filter.value}
                  className={selectedScanKind === filter.value ? "active" : ""}
                  onClick={() => setSelectedScanKind(filter.value)}
                  disabled={items.length === 0}
                >
                  {filter.label} {count}
                </button>
              );
            })}
          </section>

          <section className="list" aria-label="扫描结果">
            {visibleScanItems.map((item) => renderMediaCard(item))}
          </section>
        </>
      ) : viewMode === "library" ? (
        <>
          <section className="actions">
            <button type="button" onClick={refreshSavedItems}>
              刷新媒体库
            </button>
            <button type="button" className="secondary" onClick={selectAllSavedItems} disabled={visibleSavedItems.length === 0}>
              全选
            </button>
            <button type="button" className="secondary" onClick={clearSelectedItems} disabled={selectedItemIds.length === 0}>
              清空选择
            </button>
            <button type="button" className="danger" onClick={clearLibrary} disabled={savedItems.length === 0}>
              清空媒体库
            </button>
          </section>

          <p className="status">
            {visibleSavedItems.length > 0
              ? `本地媒体库共有 ${visibleSavedItems.length} 个音视频资源，已选择 ${selectedSavedItems.length} 个`
              : "本地媒体库还没有保存视频或音频资源"}
          </p>

          <section className="summary" aria-label="媒体库统计">
            <span>视频 {savedGroupedCount.video}</span>
            <span>音频 {savedGroupedCount.audio}</span>
          </section>

          <section className="list" aria-label="媒体库资源">
            {visibleSavedItems.map((item) =>
              renderMediaCard(
                item,
                <div className="card-actions">
                  <label className="select-row">
                    <input
                      type="checkbox"
                      checked={selectedItemIds.includes(item.id)}
                      onChange={() => toggleSelectedItem(item.id)}
                    />
                    <span>选择</span>
                  </label>
                  <button type="button" className="link-button" onClick={() => removeSavedItem(item.id)}>
                    删除
                  </button>
                </div>
              )
            )}
          </section>
        </>
      ) : (
        <>
          <section className="settings-panel" aria-label="中台登录">
            {authSession ? (
              <>
                <p className="hint">已登录：{authSession.employeeName || authSession.loginName}</p>
                <button type="button" className="danger" onClick={logoutMiddlePlatform} disabled={isUploading || isUploadingIndex}>
                  退出登录
                </button>
              </>
            ) : (
              <>
                <label>
                  <span>中台账号</span>
                  <input
                    type="text"
                    placeholder="请输入中台账号"
                    value={loginForm.loginName}
                    onChange={(event) => setLoginForm((current) => ({ ...current, loginName: event.target.value }))}
                  />
                </label>
                <label>
                  <span>中台密码</span>
                  <input
                    type="password"
                    placeholder="请输入中台密码"
                    value={loginForm.password}
                    onChange={(event) => setLoginForm((current) => ({ ...current, password: event.target.value }))}
                  />
                </label>
                <button type="button" onClick={loginMiddlePlatform} disabled={isLoggingIn}>
                  {isLoggingIn ? "登录中..." : "登录中台"}
                </button>
              </>
            )}
          </section>

          {authSession ? (
            <section className="settings-panel" aria-label="素材库归档配置">
              <label>
                <span>上传到</span>
                <select value={libraryType} onChange={(event) => changeLibraryType(event.target.value as MaterialLibraryType)}>
                  <option value="personal">我的素材库</option>
                  <option value="bm">BM 素材库</option>
                </select>
              </label>
              <label>
                <span>保存文件夹</span>
                <select
                  value={
                    ossConfig.categoryId
                      ? libraryType === "bm"
                        ? `bm:${ossConfig.bmId}:${ossConfig.categoryId}`
                        : `personal:${ossConfig.categoryId}`
                      : ""
                  }
                  onChange={(event) => selectMaterialFolder(event.target.value)}
                  disabled={isLoadingFolders || folderOptions.length === 0}
                >
                  <option value="">{isLoadingFolders ? "正在加载文件夹..." : "请选择素材文件夹"}</option>
                  {folderOptions.map((folderOption) => (
                    <option key={folderOption.value} value={folderOption.value}>
                      {folderOption.label}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="secondary" onClick={() => loadFolderOptions()} disabled={isLoadingFolders}>
                {isLoadingFolders ? "刷新中..." : "刷新文件夹"}
              </button>
              <button type="button" className="secondary" onClick={saveOssConfig}>
                保存归档配置
              </button>
            </section>
          ) : null}

          <section className="actions">
            <button type="button" onClick={downloadAllMedia} disabled={selectedSavedItems.length === 0 || isDownloading}>
              {isDownloading ? "下载任务创建中..." : "下载到本地"}
            </button>
            <button type="button" onClick={uploadAllMediaToOss} disabled={!authSession || selectedSavedItems.length === 0 || isUploading || isUploadingIndex}>
              {isUploading ? "上传入库中..." : "上传并保存到素材库"}
            </button>
          </section>

          <input
            ref={fileInputRef}
            className="file-input"
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];

              if (file) {
                importLibrary(file);
              }
            }}
          />

          <p className="status">{status}</p>
          <p className="hint">
            已选择 {selectedSavedItems.length} 个资源。本地下载、索引导入/导出不需要登录；只有上传并保存到中台素材库需要先登录中台。
          </p>
        </>
      )}
    </main>
  );
}
