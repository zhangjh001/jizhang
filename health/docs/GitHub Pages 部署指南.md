# GitHub Pages 部署指南（家庭病例本）

本应用是纯静态 PWA，免费部署到 GitHub Pages 即可拿到固定网址，手机打开后"添加到主屏幕"就能像 App 一样用。**代码公开不影响隐私**——你的健康数据和照片只存在自己手机浏览器里，永远不会上传到 GitHub。

预计耗时：5 分钟。

---

## 前提条件

- 一个 GitHub 账号（没有先去 [github.com](https://github.com) 注册，免费即可）
- 解压 `family-health.zip`，得到 `family-health/` 文件夹

---

## 第一步：创建仓库

1. 打开 <https://github.com/new>
2. **Repository name** 填：`family-health`
3. 可见性选 **Public**（公开）
4. **不要**勾选 "Add a README file"、".gitignore"、"license" 等任何选项——保持空仓库
5. 点 **Create repository**

---

## 第二步：上传文件

### 方式 A：网页直接上传（推荐，无需装 git）

1. 在新建的空仓库页面，点 **uploading an existing file**（或 "Add file → Upload files"）
2. 打开解压后的 `family-health/` 文件夹，**全选里面的所有文件和 icons 文件夹**（注意：是文件夹**里面**的内容，不是文件夹本身）
3. 拖拽到上传区域，或点选择文件
4. 底部填提交信息如 `init: 家庭病例本`，点 **Commit changes**

> 需上传的文件清单：`index.html`、`styles.css`、`app.js`、`manifest.json`、`sw.js`、`README.md`、`.nojekyll`（隐藏文件，可能需在文件管理器开启显示隐藏文件）、`icons/` 文件夹（含两张 png）。

### 方式 B：git 命令行（适合要经常更新的场景）

```bash
# 进入解压后的目录
cd family-health

git init
git add .
git commit -m "init: 家庭病例本"
git branch -M main
git remote add origin https://github.com/<你的用户名>/family-health.git
git push -u origin main
```

> 把 `<你的用户名>` 换成你自己的 GitHub 用户名。推送时若弹出登录，用浏览器 OAuth 授权，或填 Personal Access Token（需 repo 权限）。

---

## 第三步：开启 GitHub Pages

1. 进入仓库 → 顶部 **Settings** 标签
2. 左侧栏点 **Pages**
3. **Build and deployment** → Source 选择 **Deploy from a branch**
4. Branch 选 **main**，目录选 **/(root)**
5. 点 **Save**
6. 等 1-2 分钟刷新，页面顶部会出现绿色提示：**Your site is live at https://<用户名>.github.io/family-health/**

---

## 第四步：访问与安装

1. 手机浏览器访问 `https://<你的用户名>.github.io/family-health/`
2. 确认页面能打开、能添加成员
3. 添加到主屏幕：
   - **iPhone（Safari）**：底部分享按钮 → 添加到主屏幕
   - **安卓（Chrome）**：右上角菜单 → 添加到主屏幕 / 安装应用

> 首次打开需联网加载页面；之后 Service Worker 会缓存，断网也能用。

---

## 更新应用

以后我如果给你新版 `family-health.zip`：

- **方式 A**：在仓库页面把对应文件重新上传覆盖（同名文件会替换）
- **方式 B**：解压新版覆盖本地文件后 `git add . && git commit -m "update" && git push`

> 更新后手机可能仍显示旧版（Service Worker 缓存）。强制刷新一次，或在应用"设置"里没有缓存清除入口时，用浏览器设置清除该站点数据后重新打开。通常新版本我会升级 sw.js 缓存版本号，会自动更新。

---

## 常见问题

| 现象 | 原因 / 解决 |
|------|------------|
| 页面 404 | Pages 还没生效，等 1-2 分钟；或仓库名/用户名拼错 |
| 页面能开但样式乱、按钮没反应 | 上传时漏了文件或 icons 文件夹；确认 `.nojekyll` 已上传（隐藏文件容易漏） |
| 资源加载失败 | 确认上传的是文件夹**里面的内容**到仓库根目录，不是把 family-health 文件夹整个传进去形成两层目录 |
| 添加到主屏幕后空白 | 确认用 https 网址访问；清缓存后重试 |
| 照片存不下 / 提示存储失败 | 手机浏览器存储空间不足，或开了无痕模式（无痕模式不持久保存 IndexedDB） |
| 换手机数据没了 | 数据在旧手机浏览器里，需先在旧机"设置 → 导出备份"，再在新机"导入备份" |

---

## 关于隐私（重要）

- 仓库设为 **Public** 只意味着**应用代码**公开，任何人都能看到这些 html/js 源码
- 但**你录入的成员信息、就诊记录、照片全部存在你自己手机的浏览器里**，不会写入仓库、不经过 GitHub
- 即便如此，仍建议：给手机设锁屏密码、在应用里设置 4 位 PIN 应用锁、定期导出备份妥善保存

如果你对"代码公开"也不放心，可选私有仓库，但免费账号的 GitHub Pages 对私有仓库支持有限；那种情况更推荐用 Vercel / Netlify（可设私有且免费）或腾讯云 COS。
