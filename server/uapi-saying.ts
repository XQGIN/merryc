// 服务端接入：以 Vite 插件形式提供 /api/saying 路由，密钥只存在于服务端。
// 浏览器只请求本地路由，由这里携带 UAPI_KEY 调用 UAPI 完整地址；UAPI 文档同样推荐这种后端转发方式。
import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadEnv, type Plugin } from 'vite'
import {
  requestSaying,
  SayingError,
  type SayingMode,
  type SayingParams,
  type SayingScene,
} from '../src/api/saying.js'

const ROUTE = '/api/saying'

/** 从环境变量读取密钥：.env / .env.[mode] 文件或进程环境均可。变量名用 UAPI_KEY，不要加 VITE_ 前缀，否则会被打进前端产物 */
function resolveApiKey(mode: string, root: string): string {
  const key = (loadEnv(mode, root, '').UAPI_KEY ?? '').trim()
  if (!key) {
    throw new SayingError('CONFIG_ERROR', '未配置 UAPI_KEY：请在项目根目录的 .env 中设置 UAPI_KEY=uapi-你的密钥')
  }
  if (!key.startsWith('uapi-')) {
    throw new SayingError('CONFIG_ERROR', 'UAPI_KEY 格式不正确：应以 uapi- 开头')
  }
  return key
}

function readParams(query: URLSearchParams): SayingParams {
  const list = (name: string) => {
    const values = query.getAll(name)
    return values.length > 0 ? values : undefined
  }
  // 取值合法性由 requestSaying 内部的参数校验统一处理
  return {
    mode: (query.get('mode') ?? undefined) as SayingMode | undefined,
    scene: (query.get('scene') ?? undefined) as SayingScene | undefined,
    source: list('source'),
    category: list('category'),
    tag: list('tag'),
  }
}

function toHttpStatus(error: SayingError): number {
  if (error.status > 0) return error.status
  switch (error.code) {
    case 'INVALID_PARAMETER':
      return 400
    case 'TIMEOUT':
      return 504
    case 'NETWORK_ERROR':
      return 502
    default:
      return 500
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown, error?: SayingError): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  if (error?.retryAfterMs !== undefined) {
    res.setHeader('Retry-After', String(Math.ceil(error.retryAfterMs / 1000)))
  }
  if (error?.requestId) res.setHeader('X-Request-ID', error.requestId)
  res.end(JSON.stringify(body))
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
  mode: string,
  root: string,
): Promise<void> {
  let url: URL
  try {
    url = new URL(req.url ?? '/', 'http://localhost')
  } catch {
    sendJson(res, 400, { code: 'INVALID_PARAMETER', message: '请求地址无效' })
    return
  }
  if (url.pathname !== ROUTE) {
    next()
    return
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { code: 'METHOD_NOT_ALLOWED', message: '仅支持 GET 请求' })
    return
  }
  try {
    const result = await requestSaying(readParams(url.searchParams), {
      apiKey: resolveApiKey(mode, root),
    })
    sendJson(res, 200, result)
  } catch (err) {
    const error = err instanceof SayingError ? err : new SayingError('SERVER_ERROR', '服务端内部错误')
    sendJson(res, toHttpStatus(error), { code: error.code, message: error.message }, error)
  }
}

/** 在 Vite 开发服务器和预览服务器上挂载 /api/saying 路由 */
export function uapiSaying(): Plugin {
  let mode = 'development'
  let root = process.cwd()
  const middleware = (
    req: IncomingMessage,
    res: ServerResponse,
    next: (err?: unknown) => void,
  ) => {
    void handleRequest(req, res, next, mode, root)
  }
  return {
    name: 'uapi-saying',
    configResolved(config) {
      mode = config.mode
      root = config.root
    },
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
