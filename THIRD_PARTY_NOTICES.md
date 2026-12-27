# 第三方组件

Lynne 自己的代码（`src/` 里除 `src/vendor/`、`src/components/liquid-glass/` 以外的部分、`functions/`、`tests/`）以 MIT 许可发布（见 LICENSE）。
以下组件按各自的原样引入，未做修改；对应许可证的完整文本在 `third_party/` 下。

## Liquid Glass UI — MIT

- 引入方式：官方 shadcn registry（https://liquidglass.onemorethink.dev/r/liquid-glass.json）原样复制，位于 `src/components/liquid-glass/`（44 个文件）。
- 上游：https://github.com/bilalgursen/liquid-glass
- 作用：整个界面的玻璃质感（WebGL2 引擎 + React 组件）。

## Ultraviolet — AGPL-3.0

- 引入方式：官方构建产物原样复制，位于 `public/`（`uv.bundle.js`、`uv.client.js`、`uv.handler.js`、`uv.sw.js`、`uv.config.js`、`sw.js`），版本 3.2.10（commit 见文件头）。
- 上游：https://github.com/titaniumnetwork-dev/Ultraviolet
- 作用：内置代理的客户端——Service Worker 拦截 `/service/<编码后的网址>`，改写 HTML/CSS/JS 里的地址，剥掉 `x-frame-options`/CSP/COOP 等响应头，让禁止嵌入的网站能显示在 Lynne 里。
- 许可证：仓库 LICENSE 为 AGPL-3.0（`third_party/uv/LICENSE-AGPL-3.0`）。这些文件是未经修改的上游产物，AGPL-3.0 对它们仍然完整适用；要修改它们，请遵循 AGPL-3.0 的要求（开放修改后的源码）。Lynne 的其余代码是独立的 MIT 作品，仅通过固定的 URL 约定与这些文件配合。

## bare-as-module3 — LGPL-3.0

- 引入方式：npm 构建产物原样复制，位于 `public/bare3/index.mjs`（@mercuryworkshop/bare-as-module3 2.2.5）。
- 作用：TompHTTP Bare v3 的客户端传输（跑在 SharedWorker 里），把请求送到 `/bare/v3/`。
- 许可证：LGPL-3.0（`third_party/bare3/LICENSE-LGPL-3.0`）。文件未修改、可独立替换。

## bare-mux — MIT

- 引入方式：npm 构建产物原样复制，位于 `public/bare-mux/`（worker.js）与 `src/vendor/bare-mux/`（index.mjs + 手写的 index.d.ts），版本 2.1.9。
- 上游：https://github.com/MercuryWorkshop/bare-mux
- 作用：传输层选择器，把 SharedWorker 里的传输（bare3）与页面、Service Worker 接通。
- 许可证：MIT（`third_party/bare-mux/LICENSE`）。

## 其他

- React / react-dom — MIT
- @ui-sdk/core、@ui-sdk/react — MIT
- Tailwind CSS — MIT
- Vite — MIT
- Lucide 图标 — ISC
