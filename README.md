# Media Library Collection

浏览器媒体库采集插件，用于扫描当前页面中的视频和音频资源，并保存到浏览器本地存储。

## 开发命令

```powershell
npm install
npm run build
```

## 本地加载

1. 执行 `npm run build` 生成 `dist` 目录。
2. 打开 Chrome 或 Edge 的扩展管理页面。
3. 开启开发者模式。
4. 选择“加载已解压的扩展程序”，选择项目里的 `dist` 目录。

## 当前功能

- 扫描当前页面的视频、音频资源。
- 通过 DOM、meta/link、Performance 资源和 Network 请求缓存尽量发现更多音视频 URL。
- 在 Popup 中展示扫描结果。
- 将扫描结果保存到 `chrome.storage.local`。
- 在 Popup 的“媒体库”页查看、删除或清空已保存资源。
- 在 Popup 的“归档”页下载媒体文件、下载/导入索引 JSON，并通过后端 STS 临时凭证直传阿里云 OSS 后保存到中台素材库。

## 本地归档

浏览器扩展不能读取用户的 Downloads 目录，因此“下载全部媒体”只负责创建浏览器下载任务，不能再从下载目录二次读取文件上传。

1. 在“媒体库”页确认已保存资源。
2. 在“归档”页点击“下载全部媒体”。
3. 点击“下载索引 JSON”保存媒体库索引。
4. 如需恢复媒体库，可点击“导入 JSON”导入之前保存的索引。

默认下载到浏览器下载目录下的 `MediaLibraryCollection/YYYY-MM-DD/`。

## 采集范围说明

插件会尽量采集页面中暴露出来的视频、音频资源，包括：

- `video/audio/source`。
- 常见懒加载属性，如 `data-src`、`data-original`、`data-video`、`data-audio`。
- `meta`、`link`、页面链接中的媒体 URL。
- 页面 Performance 资源记录。
- Background 监听到的音视频、`m3u8`、`m3u`、`mpd`、`ts`、`m4s` 等网络请求。
- 视频分片会按同一路径归并，避免大量分片刷屏；分片和清单地址需要后续解析或合成才能得到完整视频。

以下资源可能只能发现，不能直接下载或上传：

- `blob:` 地址。
- `m3u8`、`m3u`、`mpd` 等流媒体清单。
- `ts`、`m4s`、`cmfv`、`cmfa` 等视频分片。
- 需要登录态、防盗链或特殊请求头的资源。
- DRM 或加密媒体。

## OSS 直传并保存到素材库

归档页支持通过中台接口获取 STS 临时凭证后直传 OSS，再调用中台素材库保存接口入库，不会把主账号 AK/SK 写入扩展。

1. 在“归档”页输入中台账号和密码登录。
2. 登录成功后选择“我的素材库”或“BM 素材库”。
3. 在“保存文件夹”下拉框中选择素材文件夹。
4. 点击“保存归档配置”，配置会保存到 `chrome.storage.local`。
5. 点击“上传并保存到素材库”，扩展会从已保存的媒体 URL 重新 `fetch` 为 `Blob`，再使用后端 STS 临时凭证和上传路径接口逐个 `PUT` 到 OSS。
6. OSS 上传成功后会调用中台 `/smart-media-hub/material/upload/commit` 保存到素材库。
7. 每个媒体上传成功后会写回 `ossUrl`、`objectKey`、`uploadedAt`；入库成功后会写回 `committedAt` 和 `materialId`。
8. 媒体处理完成后会自动上传索引 JSON，也可以单独点击“上传索引 JSON 到 OSS”。

接口契约：

- `GET {apiBaseUrl}/smart-media-hub/material/upload/sts`
- `GET {apiBaseUrl}/smart-media-hub/material/upload/path?materialType=Image|Video|Audio&categoryType=0`
- `POST {apiBaseUrl}/smart-media-hub/material/upload/commit`
- `GET {apiBaseUrl}/smart-media-hub/category/list`
- `GET {apiBaseUrl}/smart-media-hub/category/bm_list`

归档功能需要先登录中台。插件会调用：

- `POST {apiBaseUrl}/system/login`
- `GET {apiBaseUrl}/system/employee/getInfo`

OSS Bucket CORS 需要允许扩展 origin，并至少允许：

- Methods: `PUT`
- Headers: `Authorization`, `x-oss-security-token`, `x-oss-date`, `Content-Type`
