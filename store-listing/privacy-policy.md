# Media Library Collection 隐私政策

**生效日期：** 2026-06-22  
**版本：** 1.0

> 商店提交需将 `privacy-policy.html` 部署到可公开访问的 HTTPS 地址，并在 Partner Center 填写该 URL。

---

## 1. 概述

「Media Library Collection」是一款浏览器扩展，用于扫描网页媒体资源、本地管理与可选上传至企业素材库。本扩展不会在后台自动上传您的浏览数据。

## 2. 收集的数据

| 数据 | 何时产生 | 存储 | 用途 |
|------|----------|------|------|
| 媒体元数据（URL、类型、标题等） | 用户点击扫描 | 浏览器本地 | 媒体库管理 |
| 归档配置 | 用户保存配置 | 浏览器本地 | 记住上传目标 |
| 登录 token、账号名 | 用户登录中台 | 浏览器本地 | 调用企业 API |
| 密码 | 用户登录 | **不持久保存** | 单次登录 |
| 媒体文件 | 用户下载/上传 | 本地/OSS | 归档入库 |

## 3. 数据使用

- 扫描：分析当前页面 DOM 与网络请求 URL
- 下载：保存用户选定的文件到 Downloads
- 上传：仅用户主动操作后上传至 OSS 并入库

不用于广告、画像、出售数据或与功能无关的目的。

## 4. 第三方服务

- 中台 API（默认 m2api-prod.hehe-middle.com）
- 阿里云 OSS（STS 临时凭证上传）

## 5. 权限

activeTab、tabs、storage、downloads、webRequest、全站 host 权限均仅用于扫描、本地存储、下载与可选上传。

## 6. 删除数据

- 扩展内：清空媒体库、退出登录
- 浏览器：清除扩展数据
- OSS/中台：在对应管理界面删除已上传文件

## 7. 联系

**邮箱：** support@hehe-middle.com（提交前请替换为实际邮箱）

---

## Privacy Policy (English)

Media Library Collection processes media metadata locally when you scan, stores settings locally, and only uploads files when you explicitly sign in and upload. Passwords are not persisted. Contact: support@hehe-middle.com (replace before submission).
