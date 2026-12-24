# 集卡册 001–999（GitHub Pages + GitHub Gist 免费云同步版）

专为竖屏手机打造的 **001–999 编号集卡查询与分页录入网页工具**。纯静态零依赖，可免费部署在 **GitHub Pages**，并通过你个人账号下的 **GitHub 私有 Gist** 实现手机与电脑多端自动云同步（永久免费、不休眠、不依赖第三方服务器）。

## 核心功能

- **快速查号**：顶部直接输入 `7`、`07`、`007` 自动补齐识别，即时显示「已收集 / 未收集」与所在页，支持一键切换状态或定位；支持空格/区间一次查多个（如 `1 5 10-15`）。
- **独立「录入」模式**：浏览态防误触；点击底部蓝色 **「录入」** 进入勾选态，支持 **20/页（4×5 舒展卡）**、**50/页（5×10 一屏尽览）** 与 **100/页（5×20 批量核对）** 无缝切换，用瑞幸经典蓝与冰奶白纯色清晰标注收集状态，支持左右滑翻页、百位速跳（`001`–`901`）、页码/编号直达及「本页全选 / 本页清空（带撤销）」。
- **GitHub Gist 免费自动云同步**：
  - 本地优先写入（点选 0 延迟、离线照常录卡）；
  - 联网自动防抖上传到你的私有 Gist，切回页面/打开自动拉取最新数据；
  - 遇到两台设备离线同时修改时，弹出冲突选择（支持一键**合并两边已收集**，永不丢卡）；
  - 生成 **一键配对码（`JKP1:...`）**，第二台设备粘贴即可秒连同步。
- **本地备份与批量工具**：内置紧凑校验备份码（`JK1:...`）、JSON 导入/导出、批量粘贴录卡，以及一键复制「缺卡清单 / 已有清单」。

---

## 3 分钟免费部署与手机同步教程

### 第 1 步：免费发布到 GitHub Pages

1. 登录 [GitHub](https://github.com)，右上角 `+` → **New repository**，新建一个公开仓库（例如命名为 `card-binder-999`）。
2. 将本目录的全部文件（`index.html`、`styles.css`、`app.js`、`manifest.webmanifest`、`sw.js`、`icon.svg`、`README.md`）上传或 `git push` 到仓库根目录：
   ```powershell
   git init
   git add .
   git commit -m "init card binder 001-999"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/card-binder-999.git
   git push -u origin main
   ```
3. 打开仓库 **Settings → Pages**：
   - **Source** 选 `Deploy from a branch`
   - **Branch** 选 `main`、文件夹选 `/ (root)` → 点击 **Save**
4. 等待约 1 分钟，刷新 Pages 页面即可获得你的永久免费网址：
   `https://<你的用户名>.github.io/card-binder-999/`

### 第 2 步：30 秒生成仅限 `gist` 权限的免费 Token

1. 在浏览器打开预填好权限的官方链接：
   `https://github.com/settings/tokens/new?scopes=gist&description=CardBinder999`
2. 确认只勾选了 **`gist`** 一项权限，**Expiration** 推荐选 `No expiration`（或 1 年）。
3. 滑到底部点击绿色 **Generate token**，复制生成的 `ghp_...` 字符串。

### 第 3 步：连接云同步 & 手机秒连

1. **第一台设备（电脑或手机）**：
   - 打开你的 GitHub Pages 网址 → 点右上角 **「云同步」**；
   - 粘贴刚才的 `ghp_...` Token（Gist ID 留空即可）→ 点 **「连接并同步云端」**；
   - 工具会自动在你的 GitHub 账号下创建一个 **Secret（私密）Gist** 并完成首次同步。
2. **第二台设备（手机）**：
   - 在第一台设备的「云同步」面板里点 **「复制手机配对码」**，通过微信「文件传输助手」发给自己；
   - 手机打开同一个 GitHub Pages 网址 → 点 **「云同步」** → 粘贴 `JKP1:...` 配对码 → 点 **「使用配对码连接」**，立刻拉取全部进度并开启永久双向自动同步！

> **安全提示**：`ghp_...` Token 和 `JKP1:...` 配对码都只保存在你自己的手机/电脑浏览器本地，**切勿写入公开仓库代码或发给他人**。

---

## 添加到手机主屏幕（像原生 App 一样全屏打开）

- **iPhone（Safari）**：打开网址 → 点击底部「分享」按钮 → **「添加到主屏幕」**。
- **Android（Chrome / Edge / 系统浏览器）**：打开网址 → 右上角菜单 → **「添加到主屏幕 / 安装应用」**。

## 本地快速预览

```powershell
npx serve -l 8080 .
```
