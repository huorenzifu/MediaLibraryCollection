# 权限说明（Edge 商店审核用）

提交扩展时，Microsoft 会要求解释每项权限的用途。以下内容可直接复制到 Partner Center 对应字段。

---

## 权限总览

| 权限 | 类型 | 用途摘要 |
|------|------|----------|
| `activeTab` | permission | 获取当前活动标签页，用于扫描该页面的媒体资源 |
| `tabs` | permission | 读取标签页 ID 与状态，关联网页扫描与网络监听结果 |
| `storage` | permission | 在浏览器本地保存媒体库索引、登录会话与归档配置 |
| `downloads` | permission | 将用户选定的媒体文件下载到本地 Downloads 目录 |
| `webRequest` | permission | 监听页面发出的网络请求，发现音视频等媒体 URL |
| `<all_urls>` | host_permission | 允许在任意网站上运行内容脚本并监听网络请求 |

---

## 逐项说明（中文 — 复制到审核表单）

### activeTab

**用途：** 在用户点击扩展图标或触发「扫描当前页面」时，访问当前活动标签页，向 Content Script 发送扫描指令并读取页面 DOM 中的媒体元素。

**数据访问：** 仅访问用户当前正在浏览的页面，不会在后台静默扫描未激活的标签页。

**是否上传：** 否。扫描结果默认保存在浏览器本地 `chrome.storage.local`。

---

### tabs

**用途：** 获取当前标签页的 `tabId`，将 Background 监听到的网络媒体请求与对应标签页关联，确保扫描结果归属正确的页面。

**数据访问：** 仅读取标签页 ID 和加载状态（用于页面刷新时清空缓存的网络请求列表）。

**是否上传：** 否。

---

### storage

**用途：** 持久化保存以下本地数据：
- 媒体库索引（媒体 URL、类型、标题、来源等元数据）
- 用户归档配置（素材库类型、文件夹 ID）
- 中台登录会话 token（仅当用户主动登录后保存）

**数据访问：** 所有数据存储在用户本机浏览器中，扩展不将 storage 数据同步到自有服务器。

**是否上传：** 本地存储本身不上传。用户主动上传媒体时，仅上传选定的媒体文件及索引 JSON 至用户配置的企业 OSS/中台。

---

### downloads

**用途：** 当用户在「归档」页点击「下载到本地」时，创建浏览器下载任务，将选中的媒体文件保存到用户 Downloads 目录下的 `MediaLibraryCollection/` 文件夹。

**数据访问：** 仅下载用户明确选择的媒体 URL，不批量下载未选中项。

**是否上传：** 否。下载是写入用户本地磁盘。

---

### webRequest

**用途：** 在 Background Service Worker 中监听 `onBeforeRequest` 事件，识别页面加载过程中的音视频、流媒体清单（m3u8/m3u/mpd）及分片（ts/m4s）请求 URL，补充 DOM 扫描未能发现的媒体资源。

**数据访问：** 仅读取请求的 URL 和 resourceType，**不读取、不修改、不拦截** 请求体或响应内容。

**是否上传：** 否。URL 仅缓存在内存中（每标签页最多 500 条），随标签页关闭或刷新清除。

---

### host_permissions: \<all_urls\>

**用途：**
1. Content Script 注入到用户访问的任意页面，扫描 DOM 中的 `<video>`、`<audio>`、`<img>` 及懒加载属性中的媒体 URL
2. 配合 `webRequest` 在任意域名下监听媒体类网络请求

**为何需要全站权限：** 用户可能从任意网站采集媒体（新闻站、社交平台、素材站等），无法在 manifest 中预先枚举所有域名。扩展仅在用户主动打开 Popup 并点击「扫描」时处理当前页面，不会后台批量爬取。

**是否上传：** 否。

---

## 逐项说明（English — for store listing）

### activeTab

Accesses the currently active tab when the user clicks the extension icon or triggers "Scan Current Page", to scan DOM media elements via Content Script.

### tabs

Reads tab IDs and loading state to associate background network detections with the correct page.

### storage

Persists the local media library index, archive settings, and optional platform login session in the user's browser. No sync to our servers.

### downloads

Creates download tasks when the user explicitly clicks "Download to Local" for selected media items.

### webRequest

Observes network request URLs (not bodies/responses) to detect media resources such as mp4, mp3, m3u8. Cached in memory per tab (max 500 items), cleared on tab close/refresh.

### host_permissions: \<all_urls\>

Required because users may collect media from any website. Content scripts and network monitoring only run in context of user-initiated scanning on the active page.

---

## 远程代码 / 外部服务说明

| 服务 | 何时连接 | 传输数据 |
|------|----------|----------|
| 中台 API (`m2api-prod.hehe-middle.com`) | 用户主动登录、获取 STS、上传入库 | 账号密码（仅登录时）、token、媒体文件、素材元数据 |
| 阿里云 OSS | 用户主动上传 | 媒体文件 Blob、STS 临时凭证 |

**说明：** 扩展不包含远程托管的可执行代码（符合 Manifest V3 要求）。所有业务逻辑打包在扩展内，仅通过 HTTPS 调用用户企业自有后端 API。

---

## 单一用途说明（Single Purpose）

本扩展的单一用途是：**帮助用户发现并管理当前网页中的媒体资源（图片、视频、音频）**。

所有权限均服务于：扫描、本地存储、下载归档、可选上传至企业素材库。不用于广告追踪、密码窃取、加密货币挖矿或其他无关目的。
