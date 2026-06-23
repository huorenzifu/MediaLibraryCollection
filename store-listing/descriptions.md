# Edge 商店描述文案

## 扩展名称

- 中文：**媒体库采集**
- 英文：**Media Library Collection**

---

## 简短描述（≤ 132 字符，用于商店摘要）

### 中文（132 字以内）

扫描网页中的图片、视频、音频资源，保存到本地媒体库，支持下载归档与上传至企业素材库。

### 英文（132 chars max）

Scan images, videos, and audio from web pages. Save locally, download archives, or upload to your material library.

---

## 详细描述

### 中文

**媒体库采集** 是一款面向内容运营与素材管理人员的浏览器扩展，帮助您快速发现并整理当前网页中的媒体资源。

#### 核心功能

**1. 智能扫描**
- 一键扫描当前页面的图片、视频、音频
- 支持 DOM 元素、懒加载属性、meta/link 标签、Performance 资源记录
- 后台监听网络请求，发现 m3u8、mp4、mp3 等媒体 URL
- 视频分片自动归并，避免列表刷屏

**2. 本地媒体库**
- 将扫描结果保存到浏览器本地存储
- 按类型筛选（全部 / 图片 / 视频 / 音频）
- 支持查看、选择、删除与清空
- 索引 JSON 导入/导出，方便备份与迁移

**3. 本地归档**
- 批量下载媒体文件到本地（默认目录：Downloads/MediaLibraryCollection/日期/）
- 导出媒体库索引 JSON

**4. 企业素材库上传（可选）**
- 登录中台账号后，通过 STS 临时凭证直传阿里云 OSS
- 支持「我的素材库」与「BM 素材库」
- 上传完成后自动入库至中台素材管理系统

#### 适用场景

- 从竞品页面、素材网站快速采集参考媒体
- 整理网页中的音视频资源用于二次创作
- 将采集结果归档到团队统一的素材库

#### 数据与隐私

- 扫描与本地存储均在您的浏览器内完成
- 不会自动上传任何数据；仅当您主动登录并点击「上传并保存到素材库」时，才会将选定资源上传
- 详细说明请参阅隐私政策

#### 已知限制

以下资源可能只能发现，无法直接下载或上传：
- blob: 地址
- m3u8 / m3u / mpd 流媒体清单
- ts / m4s 等视频分片
- 需要登录态、防盗链或 DRM 加密的资源

---

### English

**Media Library Collection** is a browser extension for content operators and asset managers to quickly discover and organize media resources on the current web page.

#### Key Features

**1. Smart Scanning**
- One-click scan for images, videos, and audio on the current page
- Detects DOM elements, lazy-load attributes, meta/link tags, and Performance API entries
- Background network monitoring for media URLs (mp4, mp3, m3u8, etc.)
- Video segments are grouped to keep the list clean

**2. Local Media Library**
- Save scan results to browser local storage
- Filter by type (All / Image / Video / Audio)
- View, select, delete, or clear saved items
- Import/export index JSON for backup and migration

**3. Local Archive**
- Batch download media files (default: Downloads/MediaLibraryCollection/YYYY-MM-DD/)
- Export media library index as JSON

**4. Enterprise Material Library Upload (Optional)**
- Sign in to your platform account
- Upload via STS temporary credentials to Alibaba Cloud OSS
- Supports personal and BM material libraries
- Commits uploaded files to the material management system

#### Use Cases

- Collect reference media from competitor pages or asset websites
- Organize page media for creative workflows
- Archive collected assets into a team material library

#### Data & Privacy

- Scanning and local storage happen entirely in your browser
- No automatic uploads; data is only sent when you sign in and click "Upload to Material Library"
- See our Privacy Policy for details

#### Known Limitations

Some resources may be detected but not directly downloadable:
- blob: URLs
- m3u8 / m3u / mpd streaming manifests
- ts / m4s video segments
- Resources requiring auth, hotlink protection, or DRM

---

## 商店分类建议

- 主分类：**Productivity（生产力工具）**
- 副分类：**Developer Tools** 或 **Accessibility**

## 关键词 / Tags

媒体采集, 视频下载, 音频采集, 素材管理, 媒体库, media collector, video scanner, asset library

## 支持语言

- 中文（简体）
- English

## 支持 URL（如有官网）

- 隐私政策：见 `privacy-policy.html`（需部署到可公开访问的 HTTPS URL）
- 支持邮箱：请填写您的团队联系邮箱
