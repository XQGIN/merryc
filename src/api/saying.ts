// UAPI「一言」接入：类型、参数校验、响应解析，以及两条调用入口。
// - 浏览器：fetchSaying() 请求本地 /api/saying，由 Vite 服务端中间件携带密钥转发（见 server/uapi-saying.ts）。
// - 服务端：requestSaying() 直接调用 UAPI 完整地址，密钥放在 Authorization 请求头中。
// 本文件不依赖 DOM 专属能力，浏览器与 Node 18+ 通用。

/** 文档给出的完整 API 地址 */
export const UAPI_SAYING_URL = 'https://uapis.cn/api/v1/saying/random'

export const SAYING_MODES = ['random', 'daily', 'recommend', 'moment'] as const
export type SayingMode = (typeof SAYING_MODES)[number]

/** 推荐场景：仅 mode=recommend 时生效且必填 */
export const SAYING_SCENES = [
  'dawn',
  'morning',
  'noon',
  'afternoon',
  'evening',
  'night',
  'deep-night',
  'work',
  'coding',
  'meeting',
  'relax',
  'emo',
  'philosophy',
] as const
export type SayingScene = (typeof SAYING_SCENES)[number]

export const SAYING_SOURCES = [
  'caoxingyu sentence',
  'english historical quotes',
  'quotable',
  'sentences bundle',
] as const

export const SAYING_CATEGORIES = [
  '诗词',
  '古诗文',
  '文学',
  '哲学',
  '影视',
  '动画',
  '漫画',
  '游戏',
  '网络',
  '网易云',
  '抖机灵',
  '原创',
  '其他',
] as const

export const SAYING_TAGS = [
  'emo',
  '上午',
  '下午',
  '人生',
  '会议',
  '傍晚',
  '励志',
  '午间',
  '历史',
  '友情',
  '哲学',
  '坚定',
  '夜晚',
  '工作',
  '希望',
  '幽默',
  '怀旧',
  '成长',
  '技术',
  '放松',
  '时间',
  '死亡',
  '治愈',
  '浪漫',
  '深夜',
  '清晨',
  '清醒',
  '温柔',
  '热血',
  '爱情',
  '独处',
  '现实',
  '理想',
  '相思',
  '真理',
  '禅意',
  '离别',
  '编码',
  '自由',
  '轻松',
  '释然',
  '锋利',
] as const

export interface SayingAuthorInfo {
  id: string
  name: string
  description: string
  bio: string
  link: string
}

export interface Saying {
  uuid: string
  content: string
  source: string
  author: string
  /** 作者扩展信息，部分语料返回 */
  authorinfo?: SayingAuthorInfo
  corpus: string
  category: string
  /** 命中的标签，部分模式返回 */
  matchedTags?: string[]
  /** 语料入库时间戳（秒），部分语料返回 */
  createdAt?: string
  contentLength: number
}

export interface SayingSceneProfile {
  key: string
  name: string
  description: string
}

/** 统一后的结果：random 模式的语录本体与包装对象里的 item 归一到 item 字段 */
export interface SayingResult {
  mode: SayingMode
  item: Saying
  /** 仅 daily 模式返回，格式 YYYY-MM-DD */
  date?: string
  /** 仅 recommend 模式返回 */
  scene?: SayingSceneProfile
  /** 仅 moment 模式返回 */
  timeSegment?: string
  /** 仅 moment 模式返回，ISO 8601 */
  currentTime?: string
  seed?: string
}

export interface SayingParams {
  mode?: SayingMode
  scene?: SayingScene
  /** 语料来源过滤，多值用数组或逗号/分号分隔的字符串 */
  source?: string | string[]
  /** 分类过滤，多值用数组或逗号/分号分隔的字符串 */
  category?: string | string[]
  /** 标签过滤，多值用数组或逗号/分号分隔的字符串 */
  tag?: string | string[]
}

export class SayingError extends Error {
  /** 机器可读错误码：UAPI 返回的 code，或本地分类（TIMEOUT、NETWORK_ERROR、BAD_RESPONSE 等） */
  readonly code: string
  /** HTTP 状态码；本地校验或网络层错误为 0 */
  readonly status: number
  /** 限流时服务端给出的建议等待时间（来自 Retry-After） */
  readonly retryAfterMs?: number
  /** 响应头 X-Request-ID，排查问题时提供给 UAPI */
  readonly requestId?: string

  constructor(
    code: string,
    message: string,
    status = 0,
    extra: { retryAfterMs?: number; requestId?: string } = {},
  ) {
    super(message)
    this.name = 'SayingError'
    this.code = code
    this.status = status
    this.retryAfterMs = extra.retryAfterMs
    this.requestId = extra.requestId
  }
}

export const DEFAULT_TIMEOUT_MS = 10_000

/** 浏览器端请求的本地路由 */
export const SAYING_ROUTE = '/api/saying'

function invalid(message: string): SayingError {
  return new SayingError('INVALID_PARAMETER', message)
}

function normalizeFilter(
  name: string,
  value: string | string[] | undefined,
  allowed: readonly string[],
): string | undefined {
  if (value === undefined) return undefined
  const items = (Array.isArray(value) ? value : [value])
    .flatMap(item => item.split(/[,;]/))
    .map(item => item.trim())
    .filter(Boolean)
  if (items.length === 0) return undefined
  const unknown = items.filter(item => !allowed.includes(item))
  if (unknown.length > 0) {
    throw invalid(`${name} 取值无效：${unknown.join('、')}；可选值：${allowed.join('、')}`)
  }
  return items.join(',')
}

/** 校验参数并生成查询串（不含 ?）。mode 为默认的 random 时不输出。 */
export function buildSayingQuery(params: SayingParams = {}): string {
  const mode = params.mode ?? 'random'
  if (!(SAYING_MODES as readonly string[]).includes(mode)) {
    throw invalid(`mode 取值无效：${String(mode)}；可选值：${SAYING_MODES.join('、')}`)
  }
  const parts: string[] = []
  if (mode !== 'random') parts.push(`mode=${encodeURIComponent(mode)}`)
  if (mode === 'recommend') {
    if (!params.scene) throw invalid('mode=recommend 时必须提供 scene')
    if (!(SAYING_SCENES as readonly string[]).includes(params.scene)) {
      throw invalid(`scene 取值无效：${String(params.scene)}；可选值：${SAYING_SCENES.join('、')}`)
    }
    parts.push(`scene=${encodeURIComponent(params.scene)}`)
  }
  const filters = [
    ['source', SAYING_SOURCES],
    ['category', SAYING_CATEGORIES],
    ['tag', SAYING_TAGS],
  ] as const
  for (const [name, allowed] of filters) {
    const value = normalizeFilter(name, params[name], allowed)
    if (value) parts.push(`${name}=${encodeURIComponent(value)}`)
  }
  return parts.join('&')
}

/** 发起请求并把超时、网络异常转成 SayingError */
export async function sendRequest(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs)
  try {
    return await fetch(url, { ...init, signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  } catch (err) {
    if ((err as { name?: string }).name === 'TimeoutError') {
      throw new SayingError('TIMEOUT', `请求超时（${timeoutMs}ms）`)
    }
    if (signal?.aborted) throw new SayingError('ABORTED', '请求已取消')
    throw new SayingError('NETWORK_ERROR', `网络请求失败：${err instanceof Error ? err.message : String(err)}`)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isSayingMode(value: unknown): value is SayingMode {
  return typeof value === 'string' && (SAYING_MODES as readonly string[]).includes(value)
}

/** 状态码对应的错误码兜底，取自 UAPI 错误处理指南的常见错误码表 */
function fallbackCode(status: number): string {
  switch (status) {
    case 400:
      return 'INVALID_PARAMETER'
    case 401:
      return 'UNAUTHORIZED'
    case 402:
      return 'INSUFFICIENT_CREDITS'
    case 403:
      return 'CORS_FORBIDDEN'
    case 404:
      return 'NOT_FOUND'
    case 413:
      return 'REQUEST_ENTITY_TOO_LARGE'
    case 429:
      return 'RATE_LIMIT_EXCEEDED'
    case 500:
      return 'INTERNAL_SERVER_ERROR'
    case 502:
      return 'UPSTREAM_ERROR'
    case 503:
      return 'SERVICE_UNAVAILABLE'
    case 504:
      return 'UPSTREAM_TIMEOUT'
    default:
      return `HTTP_${status}`
  }
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined
  const seconds = Number(header)
  return Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds * 1000) : undefined
}

function toError(response: Response, body: unknown, text: string): SayingError {
  const record = isRecord(body) ? body : undefined
  const rawCode = record?.code
  const code =
    typeof rawCode === 'string' && rawCode
      ? rawCode
      : typeof rawCode === 'number'
        ? String(rawCode)
        : fallbackCode(response.status)
  const message =
    typeof record?.message === 'string' && record.message
      ? record.message
      : text.trim().slice(0, 200) || `HTTP ${response.status}`
  return new SayingError(code, message, response.status, {
    retryAfterMs: parseRetryAfter(response.headers.get('retry-after')),
    requestId: response.headers.get('x-request-id') ?? undefined,
  })
}

// 只校验正文 content，其余字段按文档结构原样透传（authorinfo、matchedTags、createdAt 等并非每条语料都有）
function toResult(body: unknown, requestedMode: SayingMode): SayingResult {
  if (!isRecord(body)) throw new SayingError('BAD_RESPONSE', '响应不是 JSON 对象')
  const wrapper = isRecord(body.item) ? body : undefined
  const item = wrapper ? body.item : body
  if (!isRecord(item) || typeof item.content !== 'string') {
    throw new SayingError('BAD_RESPONSE', '响应缺少语录正文 content')
  }
  const result: SayingResult = {
    mode: wrapper && isSayingMode(wrapper.mode) ? wrapper.mode : requestedMode,
    item: item as unknown as Saying,
  }
  if (wrapper) {
    if (typeof wrapper.date === 'string') result.date = wrapper.date
    if (isRecord(wrapper.scene) && typeof wrapper.scene.key === 'string') {
      result.scene = wrapper.scene as unknown as SayingSceneProfile
    }
    if (typeof wrapper.timeSegment === 'string') result.timeSegment = wrapper.timeSegment
    if (typeof wrapper.currentTime === 'string') result.currentTime = wrapper.currentTime
    if (typeof wrapper.seed === 'string') result.seed = wrapper.seed
  }
  return result
}

/** 读取响应：2xx 解析为 SayingResult，非 2xx 按标准错误模型转成 SayingError */
export async function readSayingResponse(
  response: Response,
  requestedMode: SayingMode = 'random',
): Promise<SayingResult> {
  let text: string
  try {
    text = await response.text()
  } catch (err) {
    throw new SayingError(
      'NETWORK_ERROR',
      `读取响应失败：${err instanceof Error ? err.message : String(err)}`,
      response.status,
      { requestId: response.headers.get('x-request-id') ?? undefined },
    )
  }
  const contentType = response.headers.get('content-type') ?? ''
  let body: unknown
  if (contentType.includes('application/json')) {
    try {
      body = JSON.parse(text)
    } catch {
      body = undefined
    }
  }
  if (!response.ok) throw toError(response, body, text)
  if (body === undefined) {
    throw new SayingError(
      'BAD_RESPONSE',
      `响应不是有效的 JSON（content-type: ${contentType || '未知'}）`,
      response.status,
    )
  }
  return toResult(body, requestedMode)
}

export interface RequestSayingOptions {
  /** UAPI 密钥，放在 Authorization: Bearer 请求头中 */
  apiKey: string
  /** 单次请求超时，默认 10 秒 */
  timeoutMs?: number
  /** 可重试错误的重试次数，默认 2；传 0 关闭重试 */
  maxRetries?: number
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504])
// 额度用尽不是瞬时限流，重试没有意义
const QUOTA_EXHAUSTED_CODES = new Set([
  'VISITOR_MONTHLY_QUOTA_EXHAUSTED',
  'VISITOR_MONTHLY_LIMIT_EXCEEDED',
])
const MAX_RETRY_WAIT_MS = 5_000

function isRetryable(error: SayingError): boolean {
  if (error.code === 'TIMEOUT' || error.code === 'NETWORK_ERROR') return true
  if (QUOTA_EXHAUSTED_CODES.has(error.code)) return false
  return RETRYABLE_STATUS.has(error.status)
}

/** 服务端调用：请求 UAPI 完整地址，密钥放在请求头中；对超时、网络异常和可重试状态码做退避重试 */
export async function requestSaying(
  params: SayingParams = {},
  options: RequestSayingOptions,
): Promise<SayingResult> {
  const query = buildSayingQuery(params)
  const url = query ? `${UAPI_SAYING_URL}?${query}` : UAPI_SAYING_URL
  const init: RequestInit = {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${options.apiKey}` },
  }
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxRetries = options.maxRetries ?? 2
  for (let attempt = 0; ; attempt++) {
    try {
      return await readSayingResponse(await sendRequest(url, init, timeoutMs), params.mode ?? 'random')
    } catch (err) {
      if (!(err instanceof SayingError)) throw err
      if (attempt >= maxRetries || !isRetryable(err)) throw err
      // 限流优先按 Retry-After 等待，否则指数退避 0.5s、1s、2s……
      const waitMs = err.retryAfterMs ?? 500 * 2 ** attempt
      if (waitMs > MAX_RETRY_WAIT_MS) throw err
      await new Promise(resolve => setTimeout(resolve, waitMs))
    }
  }
}

export interface FetchSayingOptions {
  timeoutMs?: number
  signal?: AbortSignal
}

/** 浏览器端调用：请求本地 /api/saying，密钥由 Vite 服务端中间件添加 */
export async function fetchSaying(
  params: SayingParams = {},
  options: FetchSayingOptions = {},
): Promise<SayingResult> {
  const query = buildSayingQuery(params)
  const url = query ? `${SAYING_ROUTE}?${query}` : SAYING_ROUTE
  const response = await sendRequest(
    url,
    { method: 'GET', headers: { Accept: 'application/json' } },
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    options.signal,
  )
  return readSayingResponse(response, params.mode ?? 'random')
}
