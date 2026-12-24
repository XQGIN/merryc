// Cloudflare Pages Functions：线上站点的 /api/saying 路由。
// 本地开发与预览仍由 Vite 插件（server/uapi-saying.ts）提供同一个路由。
// 密钥从 Cloudflare Pages 的环境变量 UAPI_KEY 读取，不会进入前端产物。
import {
  requestSaying,
  SayingError,
  type SayingMode,
  type SayingParams,
  type SayingScene,
} from '../../src/api/saying.ts'

interface Env {
  UAPI_KEY?: string
}

interface Context {
  request: Request
  env: Env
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

function sendJson(status: number, body: unknown, error?: SayingError): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  if (error?.retryAfterMs !== undefined) {
    headers.set('Retry-After', String(Math.ceil(error.retryAfterMs / 1000)))
  }
  if (error?.requestId) headers.set('X-Request-ID', error.requestId)
  return new Response(JSON.stringify(body), { status, headers })
}

export async function onRequestGet(context: Context): Promise<Response> {
  const key = context.env.UAPI_KEY?.trim() ?? ''
  if (!key) {
    return sendJson(500, {
      code: 'CONFIG_ERROR',
      message: '未配置 UAPI_KEY：请在 Cloudflare Pages 的环境变量中添加 UAPI_KEY',
    })
  }
  if (!key.startsWith('uapi-')) {
    return sendJson(500, { code: 'CONFIG_ERROR', message: 'UAPI_KEY 格式不正确：应以 uapi- 开头' })
  }
  try {
    const result = await requestSaying(
      readParams(new URL(context.request.url).searchParams),
      { apiKey: key },
    )
    return sendJson(200, result)
  } catch (err) {
    const error = err instanceof SayingError ? err : new SayingError('SERVER_ERROR', '服务端内部错误')
    return sendJson(toHttpStatus(error), { code: error.code, message: error.message }, error)
  }
}
