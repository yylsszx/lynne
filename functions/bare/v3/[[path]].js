// Lynne 的内置代理：TompHTTP Bare v3 协议的服务端（Cloudflare Pages Function）。
//
// 路径 /bare/v3/* 是 Ultraviolet（Service Worker 代理）的传输层后端：
//   请求   x-bare-url     要访问的目标网址
//          x-bare-headers 发给目标的请求头（JSON；超过 3072 字节时被客户端拆成
//                          x-bare-headers-0..N，每段以 ";" 开头，这里重新拼起来）
//          x-bare-pass-status / x-bare-pass-headers 指定哪些状态码/响应头按原样透传
//   响应   目标的原始字节，加上
//          x-bare-status / x-bare-status-text / x-bare-headers（JSON，set-cookie 为数组）
//
// 协议参考：TompHTTP Bare 规范（github.com/tomphttp/specifications）与
// bare-as-module3 客户端（@mercuryworkshop/bare-as-module3）的实现。本文件是按协议
// 行为独立实现的，不包含上游代码。
//
// 隐私：这个代理跑在 Lynne 自己的 Cloudflare 账号里，只有你自己的浏览器在用它；
// 它对整个互联网是开放的（没有鉴权方式，Ultraviolet 的请求不带凭据），请知悉。

const MAX_HEADER_VALUE = 3072

/** 多值响应头（保留全部取值，除 set-cookie 外都按逗号连接） */
const HEADER_MULTIPLE = new Set(['set-cookie', 'www-authenticate', 'proxy-authenticate', 'retry-after'])

function errorResponse(status, code, id, message) {
  return new Response(JSON.stringify({ code, id, message }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/** 把 x-bare-headers 的 JSON 变成要发给目标的 Headers */
function headersFromJson(json) {
  const raw = JSON.parse(json)
  const headers = new Headers()
  for (const [name, value] of Object.entries(raw)) {
    if (value === null || value === undefined) continue
    if (Array.isArray(value)) {
      for (const v of value) headers.append(name, String(v))
    } else {
      headers.set(name, String(value))
    }
  }
  return headers
}

/** 客户端拆开的 x-bare-headers-N 重新拼成 JSON 字符串 */
function rejoinSplitHeaders(requestHeaders) {
  const parts = []
  for (const [name, value] of requestHeaders.entries()) {
    if (!name.startsWith('x-bare-headers-')) continue
    if (!value.startsWith(';')) throw new Error('split header value did not begin with ;')
    const id = parseInt(name.slice('x-bare-headers-'.length), 10)
    parts[id] = value.slice(1)
  }
  if (parts.some((p) => p === undefined)) throw new Error('split headers had a gap')
  return parts.join('')
}

/**
 * 目标的响应头 → x-bare-headers 的 JSON（set-cookie 等多值头用数组，必要时按协议拆段）。
 * 注意：Workers 的 Headers.getAll() 只允许 set-cookie，多值头一律靠 entries() 的重复项收集。
 */
function bareHeadersJson(upstream) {
  const out = {}
  const setCookies = upstream.headers.getSetCookie ? upstream.headers.getSetCookie() : []
  if (setCookies.length) out['set-cookie'] = setCookies
  for (const [name, value] of upstream.headers.entries()) {
    if (name.toLowerCase() === 'set-cookie') continue
    if (out[name] === undefined) {
      out[name] = HEADER_MULTIPLE.has(name) ? [value] : value
    } else if (Array.isArray(out[name])) {
      out[name].push(value)
    } else {
      out[name] += ', ' + value
    }
  }
  // Workers 的 fetch 已经把 gzip/br 解掉并移除了 content-encoding；不要再声明它
  const json = JSON.stringify(out)
  const headers = new Headers()
  if (json.length > MAX_HEADER_VALUE) {
    for (let i = 0, split = 0; i < json.length; i += MAX_HEADER_VALUE, split++) {
      headers.set(`x-bare-headers-${split}`, ';' + json.slice(i, i + MAX_HEADER_VALUE))
    }
  } else {
    headers.set('x-bare-headers', json)
  }
  return headers
}

export async function onRequest(context) {
  try {
    return await handle(context)
  } catch (err) {
    // 自诊断：把异常信息带回响应（1101 之外能直接看到原因）
    return new Response('bare/v3 error: ' + ((err && (err.message || String(err))) || 'unknown'), {
      status: 500,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    })
  }
}

async function handle(context) {
  const { request } = context
  const method = request.method.toUpperCase()

  // 客户端约定的元数据接口（bare-mux 不会 ping，但保留约定行为）
  if (method === 'GET' && new URL(request.url).searchParams.has('meta')) {
    return new Response(JSON.stringify({ versions: ['v3'] }), { headers: { 'content-type': 'application/json' } })
  }

  const target = request.headers.get('x-bare-url')
  if (!target) return errorResponse(400, 'MISSING_BARE_URL', 'request.headers.x-bare-url', 'Header was requested.')
  let remote
  try {
    remote = new URL(target)
  } catch {
    return errorResponse(400, 'INVALID_BARE_URL', 'request.headers.x-bare-url', 'Invalid URL.')
  }
  if (remote.protocol !== 'http:' && remote.protocol !== 'https:') {
    return errorResponse(400, 'FORBIDDEN_BARE_URL', 'request.headers.x-bare-url', 'Only http and https are supported.')
  }

  let requestHeadersJson = request.headers.get('x-bare-headers')
  if (!requestHeadersJson) {
    try {
      requestHeadersJson = rejoinSplitHeaders(request.headers)
    } catch (err) {
      return errorResponse(400, 'INVALID_BARE_HEADER', 'request.headers.x-bare-headers', err.message)
    }
  }
  let outgoing
  try {
    outgoing = headersFromJson(requestHeadersJson)
  } catch {
    return errorResponse(400, 'INVALID_BARE_HEADER', 'request.headers.x-bare-headers', 'Failed to parse header values.')
  }

  const listOf = (name) =>
    (request.headers.get(name) || '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)
  const passStatus = listOf('x-bare-pass-status')
  const passHeaders = listOf('x-bare-pass-headers')
  const forwardHeaders = listOf('x-bare-forward-headers')

  const init = {
    method,
    headers: outgoing,
    redirect: 'manual',
    credentials: 'omit',
  }
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = request.body
    init.duplex = 'half'
  }

  let upstream
  try {
    upstream = await fetch(remote, init)
  } catch (err) {
    return errorResponse(500, 'ERROR_CONNECTING', 'fetch', 'Unable to connect to the remote server.')
  }

  // Cloudflare Workers 对 redirect:'manual' 会返回真正的 3xx（不是浏览器那套 opaque redirect）
  const headers = bareHeadersJson(upstream)
  headers.set('x-bare-status', String(upstream.status))
  if (upstream.statusText) headers.set('x-bare-status-text', upstream.statusText)

  const passed = passStatus.includes(String(upstream.status))
  const outHeaders = new Headers()
  for (const [name, value] of headers) outHeaders.set(name, value)
  if (passed) {
    for (const name of passHeaders) {
      const value = upstream.headers.get(name)
      if (value !== null) outHeaders.set(name, value)
    }
  }
  for (const name of forwardHeaders) {
    const value = upstream.headers.get(name)
    if (value !== null) outHeaders.set(name, value)
  }

  const status = passed ? upstream.status : 200
  const body = method === 'HEAD' ? null : upstream.body
  return new Response(body, { status, headers: outHeaders })
}
