# Edge 扩展商店上架清单

本目录包含 **Media Library Collection** 上架 Microsoft Edge Add-ons 所需的全部材料。

## 目录结构

```
store-listing/
├── SUBMISSION.md          ← 本文件（上架步骤）
├── descriptions.md        ← 简短/详细描述（中/英）
├── permissions.md         ← 权限说明（审核用）
├── privacy-policy.html    ← 隐私政策（需部署到 HTTPS）
├── privacy-policy.md      ← 隐私政策 Markdown 版
├── icons/
│   ├── icon.svg           ← 矢量源文件
│   ├── icon128.png        ← 商店图标 128×128
│   ├── icon48.png         ← 扩展图标 48×48
│   └── icon16.png         ← 扩展图标 16×16
└── screenshots/
    ├── 01-scanner.html    ← 截图 mockup：媒体采集
    ├── 02-library.html    ← 截图 mockup：本地媒体库
    └── 03-archive.html    ← 截图 mockup：归档上传
```

扩展 `public/icons/` 已同步图标，`manifest.json` 已引用。

---

## 上架前检查清单

- [ ] 替换隐私政策中的联系邮箱（`support@hehe-middle.com` → 实际邮箱）
- [ ] 将 `privacy-policy.html` 部署到 HTTPS 可访问地址
- [ ] 生成商店截图 PNG（见下方说明）
- [ ] 执行 `npm run build` 并打包 ZIP
- [ ] 注册 Microsoft Partner Center 开发者账号
- [ ] 在 Partner Center 填写所有商店字段并提交审核

---

## 第 1 步：生成商店截图

Edge 要求至少 **1 张**截图，建议 **1280×800** 或 **640×400** PNG/JPEG。

### 方法一：使用 mockup HTML（推荐）

1. 用浏览器打开以下文件（全屏或缩放至 100%）：
   - `screenshots/01-scanner.html`
   - `screenshots/02-library.html`
   - `screenshots/03-archive.html`
2. 按 `Win + Shift + S` 截取整个 1280×800 画面
3. 保存为 PNG 到 `store-listing/screenshots/`：
   - `screenshot-01-scanner.png`
   - `screenshot-02-library.png`
   - `screenshot-03-archive.png`

### 方法二：真实扩展截图

1. `npm run build` → Edge 加载 `dist` 目录
2. 打开含媒体的测试页面，分别截图三个 Tab 的 Popup
3. 用画图工具拼成 1280×800 或使用 mockup 背景

---

## 第 2 步：部署隐私政策

Partner Center **必须**填写隐私政策 URL。

```powershell
# 示例：复制到公司静态站点后访问
# https://your-domain.com/media-library-collection/privacy-policy.html
```

部署 `privacy-policy.html` 后，在商店表单填写完整 HTTPS URL。

---

## 第 3 步：构建并打包

```powershell
cd E:\MediaLibraryCollection
npm run build
Compress-Archive -Path dist\* -DestinationPath store-listing\media-library-collection-v0.1.0.zip -Force
```

确认 ZIP 根目录直接包含 `manifest.json`（不是 `dist/manifest.json` 套一层）。

---

## 第 4 步：Partner Center 填表对照

| 字段 | 填写内容 | 文件来源 |
|------|----------|----------|
| 包文件 | ZIP | `media-library-collection-v0.1.0.zip` |
| 名称 | Media Library Collection / 媒体库采集 | descriptions.md |
| 简短描述 | 见 descriptions.md「简短描述」 | descriptions.md |
| 详细描述 | 见 descriptions.md「详细描述」 | descriptions.md |
| 图标 128×128 | icon128.png | icons/icon128.png |
| 截图 | 至少 1 张 1280×800 | screenshots/*.png |
| 类别 | Productivity | descriptions.md |
| 隐私政策 URL | HTTPS 链接 | 部署 privacy-policy.html |
| 权限 justification | 复制 permissions.md 内容 | permissions.md |
| 支持邮箱 | 团队联系邮箱 | 自行填写 |
| 网站（可选） | 产品页或文档 | 自行填写 |

---

## 第 5 步：发布范围选择

| 选项 | 适用场景 |
|------|----------|
| **Public（公开）** | 所有 Edge 用户可搜索安装 |
| **Hidden（非公开）** | 仅持有链接的用户可安装，适合内部团队 |

---

## 第 6 步：审核注意事项

1. **webRequest + all_urls** 审核较严 — 在「备注/权限说明」中粘贴 `permissions.md` 全文
2. **单一用途** — 强调仅用于媒体采集与管理，见 permissions.md 末尾
3. **登录功能** — 说明为企业内部素材库，非面向公众的账号系统
4. **远程代码** — 声明无远程托管 JS，仅 HTTPS API 调用

审核通常 **1–3 个工作日**。

---

## 版本更新流程

1. 修改 `public/manifest.json` 中的 `version`
2. `npm run build`
3. 重新打 ZIP（更新文件名版本号）
4. Partner Center → 上传新版本 → 提交

---

## 快速复制区

### 简短描述（中文）

```
扫描网页中的图片、视频、音频资源，保存到本地媒体库，支持下载归档与上传至企业素材库。
```

### 简短描述（English）

```
Scan images, videos, and audio from web pages. Save locally, download archives, or upload to your material library.
```

### 隐私政策 URL（提交前替换）

```
https://YOUR-DOMAIN.com/media-library-collection/privacy-policy.html
```

### 支持邮箱（提交前替换）

```
your-team@company.com
```
