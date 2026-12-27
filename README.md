# Lynne

> 一个住在网页里的浏览器。温馨、浅色复古，界面是 Liquid Glass 画出来的玻璃。

在线版：<https://lynne-bvb.pages.dev>（Cloudflare Pages；`lynne.pages.dev` 已被占用，所以分配到了这个子域名）

![Lynne 开始页](docs/screenshot-start.png)

## 它是什么

Lynne 是一个用 React 写的网页应用，长得像一个浏览器：标签页、地址栏、书签栏、历史记录、设置页都在，网页显示在它的页面框里。
它不能替代真正的浏览器——网页是显示在 iframe 里的，浏览器出于安全考虑不允许外层页面读取另一个站点的内容——但作为一个"打开就能用、带收藏和历史的小浏览器"，它是完整的。

- **界面**：[Liquid Glass UI](https://liquidglass.onemorethink.dev)（MIT）的组件原样放在 `src/components/liquid-glass/`，玻璃由它的 WebGL2 引擎绘制，会折到身后的壁纸。没有 WebGL2 时自动退化为普通的 CSS 外观。
- **风格**：奶油纸色为底，陶土橘做点缀，鼠尾草绿与芥末黄做旧；四张壁纸（晨光、薄荷、黄昏、蔷薇），三种玻璃质感（混合、清透、磨砂）。
- **技术栈**：React 19 · TypeScript · Tailwind CSS 4 · Vite 7 · UI SDK（Liquid Glass 的行为层）· Lucide 图标。

## 功能

- 多标签页：新建、切换、关闭；每个网页的状态在切换时保留；可以恢复上次的会话。
- 地址栏：自动分辨网址和搜索词；聚焦时显示历史和快捷方式的建议；方向键选择、回车打开；右侧的 ↗ 在新窗口打开当前页。
- 导航：后退、前进、重新载入、停止、主页。自己发起的导航有完整的后退/前进；网页里点链接跳转后，只要它是最新的跳转，也能用联合历史退回去。
- 页内跳转的地址读不到（跨域限制），地址栏会保留跳转前已知的地址，后退/前进会跳到最近一个已知地址。
- 书签：地址栏旁的 ★（或 Ctrl+D）收藏；书签栏、书签管理页。
- 历史记录：最多 1000 条，可搜索、可删除、可清空。
- 开始页：问候语、鼓轮时钟、搜索框（可换搜索引擎：百度、搜狗、360、Yandex、必应、自定义）、可编辑的快捷方式、最近访问。
- 页面缩放 50%–200%。
- 安全：网页在沙箱里载入（不能把顶层的 Lynne 带走），用已知名单拦住禁止嵌入的网站并给出说明页。
- 快捷键：见应用内的"关于 Lynne"页。

## 做不到的事

- 有些网站（知乎、GitHub、必应、谷歌、MDN、苹果、微博、头条……）用响应头禁止被嵌入，Lynne 只能显示说明页并提供"在新窗口打开"。名单在 `src/lib/hosts.ts`，设置里可以增删。
- 读不到网页的标题和图标，标签页上显示主机名。
- 网页里"在新标签页打开"的链接会打开浏览器自己的标签页。
- 浏览器自己保留的快捷键（Ctrl+T/W/N、Ctrl+Tab、Ctrl+1…9）页面收不到，所以 Lynne 另配了 Alt+T、Alt+W、Alt+1…9。
- 快捷键只在焦点落在 Lynne 自己的界面上时生效。
- 登录状态取决于浏览器对第三方 Cookie 的设置。

## 开发

```bash
npm install
npm run dev          # http://127.0.0.1:5173
npm run typecheck
npm run build        # 类型检查 + 打包到 dist/
npm run preview      # 预览 dist/
```

## 测试

```bash
python3 tests/site.py            # 本地测试站点（127.0.0.1:4103 / 4104），另开一个终端
python3 tests/serve_dist.py      # 用 Cloudflare Pages 的响应头伺服 dist/（端口 4173），另开一个终端
python3 tests/flow.py http://127.0.0.1:4173 /tmp/lynne-shots
```

`tests/flow.py` 用 headless Chromium（Playwright）走一遍完整流程：输入网址、页内跳转与后退、跨站跳转、停止载入、防嵌入脚本、禁止嵌入的网站、收藏、缩放、标签页、菜单、历史、设置、关于、快捷键、会话恢复、手机宽度；每一步截图并断言，最后汇总控制台错误（引擎读取跨域图标副本被拒、沙箱拦下顶层跳转这类预期内的噪音单独计数）。

对线上站点跑 `python3 tests/flow.py https://lynne-bvb.pages.dev /tmp/shots --live`：公网 https 页面不能嵌入 localhost（Chromium 的本地网络访问限制），所以只跑不依赖本地测试站的部分。`tests/screenshots.py <url> <目录>` 生成 README 里的截图。

`tests/probe_iframe.py` 和 `tests/probe_load.py` 是开发时用来摸清 Chromium 对跨域 iframe 的行为的实验。

> headless Chromium 用软件渲染 WebGL，玻璃引擎在页面变化后的几秒到十几秒里每帧要几百毫秒；真实 GPU 上这是几十毫秒的事。

## 部署

Cloudflare Pages，Direct Upload：

```bash
npm run build
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… npx wrangler pages deploy dist --project-name=lynne
```

第一次要先建项目：`npx wrangler pages project create lynne --production-branch main --force`（wrangler 4.177 会把 Pages 交给 Workers 处理而失败，`--force` 直接建在 Cloudflare Pages 上；之后部署不要再带 `--force`）。

`public/_headers` 会被一并上传：`index.html` 不缓存、带哈希的资源长期缓存，以及 nosniff / Referrer-Policy / Permissions-Policy / CSP 等安全头。

## 目录

```
src/
  components/
    liquid-glass/     Liquid Glass UI 的组件（官方 registry 原样复制，未改动）
    lynne/            Lynne 自己的界面：标签条、工具栏、地址栏、菜单、壁纸、页面框、内部页面
  lib/                网址解析、站点名单、存储、类型
  state/              标签页状态机、导航（useBrowser）、数据与快捷键
tests/                Playwright 流程测试、本地测试站点、生产构建伺服器
public/_headers       Cloudflare Pages 响应头
```

## 许可

MIT。Liquid Glass UI 以 MIT 许可原样引入，版权归其作者。
