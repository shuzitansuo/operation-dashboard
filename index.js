/**
 * dsh-marketing-dashboard — Host half.
 *
 * Periodically pulls two Feishu workbooks (公众号 / 知乎) through the local
 * `lark-cli`, parses the six sheets into structured snapshots, stores a
 * snapshot history at `$DSH_HOME/marketing-dashboard/data.json`, and serves
 * the dashboard JSON on `/marketing-dashboard-api`.
 *
 * The source sheets are hand-built report tables (title + section rows), not
 * database exports, so the parsers are defensive: a missing column or renamed
 * label degrades to a null metric instead of crashing the whole sync.
 */

import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants, readFileSync } from 'node:fs'
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

/** Cordis plugin name shown in the loader tree. */
export const name = 'marketing-dashboard'

const API_PATH = '/marketing-dashboard-api'
const DATA_VERSION = 1
const PLUGIN_VERSION = (() => {
  try {
    const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
    return typeof manifest.version === 'string' && manifest.version ? manifest.version : '0.0.1'
  } catch {
    return '0.0.1'
  }
})()
const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))
const UPDATE_REPO = process.env.MARKETING_UPDATE_REPO || 'shuzitansuo/operation-dashboard'
const UPDATE_BRANCH = process.env.MARKETING_UPDATE_BRANCH || 'main'
const UPDATE_FILES = [
  'package.json',
  'index.js',
  'client.js',
  'cordis.patch.yml',
  'icon.svg',
  'README.md',
  'sources.json',
  'sources.example.json',
  'locale/zh.json',
  'locale/en.json',
]
const DEFAULT_SYNC_MINUTES = 360
const SYNC_TICK_MS = 60 * 1000
const RETRY_AFTER_FAILURE_MS = 2 * 60 * 1000
const LARK_TIMEOUT_MS = 90 * 1000
const STATUS_TIMEOUT_MS = 30 * 1000
const HISTORY_MAX = 2000
const HISTORY_KEEP_DAYS = 800
const FEISHU_AUTH_SCOPES = 'sheets:spreadsheet:read wiki:node:read'

const DAY_MS = 24 * 60 * 60 * 1000

function compareVersions(a, b) {
  function parts(value) {
    const match = String(value ?? '').trim().replace(/^v/i, '')
      .match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?$/)
    if (!match) return null
    return {
      numbers: [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)],
      pre: match[4] ?? '',
    }
  }
  const pa = parts(a)
  const pb = parts(b)
  if (!pa || !pb) return 0
  for (let i = 0; i < 3; i++) {
    if (pa.numbers[i] !== pb.numbers[i]) return pa.numbers[i] > pb.numbers[i] ? 1 : -1
  }
  if (pa.pre === pb.pre) return 0
  if (!pa.pre) return 1
  if (!pb.pre) return -1
  return pa.pre > pb.pre ? 1 : -1
}

function extractUpdateFilesFromArchive(archive) {
  let tar
  try {
    tar = gunzipSync(archive)
  } catch {
    throw new Error('远端更新包无法解压')
  }
  const files = new Map()
  let offset = 0
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every(byte => byte === 0)) break
    const rawName = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '')
    const rawSize = header.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim()
    const size = parseInt(rawSize, 8)
    if (!rawName || !Number.isFinite(size) || size < 0) throw new Error('远端更新包格式无效')
    const type = String.fromCharCode(header[156] || 48)
    const dataStart = offset + 512
    const dataEnd = dataStart + size
    if (dataEnd > tar.length) throw new Error('远端更新包内容不完整')
    const parts = rawName.replace(/^\.?\//, '').split('/')
    const relPath = parts.slice(1).join('/')
    if ((type === '0' || type === '\0' || type === '') && UPDATE_FILES.includes(relPath)) {
      files.set(relPath, tar.subarray(dataStart, dataEnd).toString('utf8'))
    }
    offset = dataStart + Math.ceil(size / 512) * 512
  }
  for (const relPath of UPDATE_FILES) {
    if (!files.has(relPath)) throw new Error(`远端更新包缺少文件：${relPath}`)
  }
  return files
}

async function fetchLatestCommit() {
  const url = `https://github.com/${UPDATE_REPO}/commits/${encodeURIComponent(UPDATE_BRANCH)}.atom`
  const response = await fetch(url, {
    headers: {
      accept: 'application/atom+xml',
      'cache-control': 'no-cache',
    },
    signal: AbortSignal.timeout(20 * 1000),
  })
  if (!response.ok) {
    throw new Error(`GitHub 提交信息获取失败（${response.status}）`)
  }
  const text = await response.text()
  const match = text.match(/Grit::Commit\/([0-9a-f]{40})/i)
  if (!match) throw new Error('无法解析 GitHub 最新提交')
  return match[1]
}

async function fetchRemoteBundle() {
  const commit = await fetchLatestCommit()
  const url = `https://codeload.github.com/${UPDATE_REPO}/tar.gz/${commit}`
  const response = await fetch(url, {
    headers: {
      'user-agent': 'dsh-marketing-dashboard',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(30 * 1000),
  })
  if (!response.ok) {
    throw new Error(`GitHub 更新包下载失败（${response.status}）`)
  }
  const archive = Buffer.from(await response.arrayBuffer())
  if (archive.length === 0 || archive.length > 20 * 1024 * 1024) {
    throw new Error('远端更新包大小异常')
  }
  const files = extractUpdateFilesFromArchive(archive)
  const text = files.get('package.json')
  let manifest
  try {
    manifest = JSON.parse(text)
  } catch {
    throw new Error('远端 package.json 无法解析')
  }
  if (manifest?.name !== '@local/dsh-marketing-dashboard' || typeof manifest.version !== 'string' || !manifest.version) {
    throw new Error('远端不是营销看板插件')
  }
  return { version: manifest.version, text, files }
}

async function fetchRemotePackage() {
  const { version, text } = await fetchRemoteBundle()
  return { version, text }
}

async function writeUpdateFiles(destDir, files) {
  for (const [relPath, text] of files) {
    const target = join(destDir, relPath)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(`${target}.update.tmp`, text, 'utf8')
  }
  for (const relPath of files.keys()) {
    const target = join(destDir, relPath)
    await rename(`${target}.update.tmp`, target)
  }
}

/**
 * Sources default to the bundled `sources.json`, overridden by
 * `$DSH_HOME/marketing-dashboard/sources.json` or MARKETING_SOURCES_JSON.
 * Sheet IDs are optional when the workbook-info lookup can find sheets by name.
 */
const SOURCE_DEFAULTS = [
  {
    platform: 'wechat',
    label: '公众号',
    sheetNames: {
      posts: '公众号',
      overview: '公众号-账号概览',
      insights: '公众号-分析洞察',
    },
  },
  {
    platform: 'zhihu',
    label: '知乎',
    sheetNames: {
      posts: '知乎',
      overview: '知乎-账号概览',
      insights: '知乎-分析洞察',
    },
  },
]

/** @returns {string} */
function dashboardDir() {
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME.trim()
    : join(homedir(), '.dsh')
  return join(home, 'marketing-dashboard')
}

function readSourcesConfig() {
  const fromEnv = process.env.MARKETING_SOURCES_JSON
  let raw = ''
  let origin = ''
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') {
    raw = fromEnv
    origin = 'MARKETING_SOURCES_JSON'
  } else {
    const file = join(dashboardDir(), 'sources.json')
    try {
      raw = readFileSync(file, 'utf8')
      origin = file
    } catch (error) {
      if (/** @type {{ code?: unknown }} */ (error).code === 'ENOENT') {
        try {
          raw = readFileSync(new URL('./sources.json', import.meta.url), 'utf8')
          origin = 'bundled sources.json'
        } catch (bundledError) {
          if (/** @type {{ code?: unknown }} */ (bundledError).code !== 'ENOENT') {
            console.error('marketing-dashboard: reading bundled sources.json failed:', bundledError)
          }
          return []
        }
      } else {
        console.error('marketing-dashboard: reading sources.json failed:', error)
        return []
      }
    }
  }

  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    console.error(`marketing-dashboard: invalid sources config (${origin}):`, error)
    return []
  }
  const entries = Array.isArray(parsed)
    ? parsed
    : parsed !== null && typeof parsed === 'object' && Array.isArray(parsed.sources)
      ? parsed.sources
      : []
  const byPlatform = new Map()
  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object') continue
    const platform = typeof entry.platform === 'string' ? entry.platform.trim() : ''
    const defaults = SOURCE_DEFAULTS.find(item => item.platform === platform)
    if (!defaults || byPlatform.has(platform)) continue
    const sheetNames = { ...defaults.sheetNames }
    if (entry.sheetNames !== null && typeof entry.sheetNames === 'object' && !Array.isArray(entry.sheetNames)) {
      for (const kind of ['posts', 'overview', 'insights']) {
        if (typeof entry.sheetNames[kind] === 'string' && entry.sheetNames[kind].trim() !== '') {
          sheetNames[kind] = entry.sheetNames[kind].trim()
        }
      }
    }
    const sheetIds = {}
    if (entry.sheetIds !== null && typeof entry.sheetIds === 'object' && !Array.isArray(entry.sheetIds)) {
      for (const kind of ['posts', 'overview', 'insights']) {
        if (typeof entry.sheetIds[kind] === 'string' && entry.sheetIds[kind].trim() !== '') {
          sheetIds[kind] = entry.sheetIds[kind].trim()
        }
      }
    }
    byPlatform.set(platform, {
      platform,
      label: typeof entry.label === 'string' && entry.label.trim() !== '' ? entry.label.trim() : defaults.label,
      url: typeof entry.url === 'string' ? entry.url.trim() : '',
      spreadsheetToken: typeof entry.spreadsheetToken === 'string' ? entry.spreadsheetToken.trim() : '',
      sheetNames,
      sheetIds,
    })
  }
  return SOURCE_DEFAULTS.map(item => byPlatform.get(item.platform)).filter(Boolean)
}

const SOURCES = readSourcesConfig()

/* ------------------------------------------------------------------------- *
 * Small utilities
 * ------------------------------------------------------------------------- */

function dataFile() {
  return join(dashboardDir(), 'data.json')
}

function syncIntervalMinutes() {
  const raw = Number(process.env.MARKETING_SYNC_MINUTES)
  if (Number.isFinite(raw) && raw >= 5) return Math.round(raw)
  return DEFAULT_SYNC_MINUTES
}

function round(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function formatNumber(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return Number.isInteger(value) ? String(value) : String(round(value, 2))
}

function emptyStore() {
  return {
    version: DATA_VERSION,
    lastAttemptAt: null,
    lastSyncAt: null,
    lastError: null,
    latest: null,
    history: [],
  }
}

function createStore(file) {
  let cache = null
  return {
    async read() {
      if (cache !== null) return cache
      try {
        const raw = await readFile(file, 'utf8')
        const parsed = JSON.parse(raw)
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
          cache = { ...emptyStore(), ...parsed }
          if (!Array.isArray(cache.history)) cache.history = []
          return cache
        }
      } catch (error) {
        if (/** @type {{ code?: unknown }} */ (error).code !== 'ENOENT') {
          console.error('marketing-dashboard: reading the data file failed:', error)
        }
      }
      cache = emptyStore()
      return cache
    },
    async save(data) {
      await mkdir(dirname(file), { recursive: true })
      const tmp = `${file}.${process.pid}.tmp`
      await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
      await rename(tmp, file)
      cache = data
    },
  }
}

/* ------------------------------------------------------------------------- *
 * lark-cli discovery and execution
 * ------------------------------------------------------------------------- */

async function isExecutable(path) {
  if (typeof path !== 'string' || path.trim() === '') return false
  try {
    await access(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

async function findLarkCli() {
  const explicit = typeof process.env.MARKETING_LARK_CLI === 'string' ? process.env.MARKETING_LARK_CLI.trim() : ''
  const home = homedir()
  const candidates = [
    explicit,
    join(home, '.workbuddy', 'binaries', 'node', 'cli-connector-packages', 'lib', 'node_modules', '@larksuite', 'cli', 'bin', 'lark-cli'),
    join(home, '.npm-global', 'bin', 'lark-cli'),
    join(home, '.local', 'bin', 'lark-cli'),
    '/opt/homebrew/bin/lark-cli',
    '/usr/local/bin/lark-cli',
  ]
  const dirs = (process.env.PATH || '').split(':').filter(Boolean)
  for (const dir of dirs) candidates.push(join(dir, 'lark-cli'))
  for (const candidate of candidates) {
    if (candidate && await isExecutable(candidate)) return candidate
  }
  return null
}

function summarizeCliError(text) {
  const cleaned = String(text || '').replace(/\u001b\[[0-9;]*m/g, '').trim()
  if (cleaned === '') return ''
  try {
    const parsed = JSON.parse(cleaned)
    const msg = parsed.error?.message || parsed.message || parsed.error || parsed.msg
    if (typeof msg === 'string' && msg.trim() !== '') return msg.trim()
  } catch {
    /* not JSON */
  }
  const lines = cleaned.split('\n').map(line => line.trim()).filter(Boolean)
  return (lines[lines.length - 1] || cleaned).slice(0, 400)
}

function parseJsonDocument(text) {
  const cleaned = String(text || '').replace(/\u001b\[[0-9;]*m/g, '').trim()
  if (cleaned === '') return null
  try {
    const parsed = JSON.parse(cleaned)
    return parsed !== null && typeof parsed === 'object' ? parsed : null
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      const parsed = JSON.parse(cleaned.slice(start, end + 1))
      return parsed !== null && typeof parsed === 'object' ? parsed : null
    } catch {
      return null
    }
  }
}

function userCodeFromUrl(url) {
  try {
    return new URL(url).searchParams.get('user_code') || ''
  } catch {
    return ''
  }
}

function captureLark(cli, args, timeoutMs = STATUS_TIMEOUT_MS) {
  return new Promise(resolve => {
    let child
    try {
      child = spawn(cli, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env },
        cwd: homedir(),
      })
    } catch (error) {
      resolve({ code: -1, stdout: '', stderr: String(error?.message || error) })
      return
    }
    let stdout = ''
    let stderr = ''
    let done = false
    const finish = (code, extraError = '') => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve({ code, stdout, stderr: extraError || stderr })
    }
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL') } catch { /* already gone */ }
      finish(-1, '飞书命令执行超时')
    }, timeoutMs)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', chunk => { stdout += chunk })
    child.stderr.on('data', chunk => { stderr += chunk })
    child.on('error', error => finish(-1, String(error?.message || error)))
    child.on('close', code => finish(code ?? -1))
  })
}

function runLark(cli, args) {
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(cli, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env },
        cwd: homedir(),
      })
    } catch (error) {
      reject(error)
      return
    }
    let stdout = ''
    let stderr = ''
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      try { child.kill('SIGKILL') } catch { /* already gone */ }
      reject(new Error('飞书接口请求超时'))
    }, LARK_TIMEOUT_MS)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', chunk => { stdout += chunk })
    child.stderr.on('data', chunk => { stderr += chunk })
    child.on('error', error => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(new Error(error.message || '无法启动 lark-cli'))
    })
    child.on('close', code => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code !== 0) {
        const detail = summarizeCliError(stderr) || summarizeCliError(stdout) || `lark-cli 退出码 ${code}`
        reject(new Error(detail))
        return
      }
      let parsed
      try {
        parsed = JSON.parse(stdout)
      } catch {
        const start = stdout.indexOf('{')
        const end = stdout.lastIndexOf('}')
        try {
          parsed = JSON.parse(start >= 0 && end > start ? stdout.slice(start, end + 1) : stdout)
        } catch {
          reject(new Error('lark-cli 返回内容不是合法 JSON'))
          return
        }
      }
      if (parsed === null || typeof parsed !== 'object' || parsed.ok !== true) {
        reject(new Error(summarizeCliError(stdout) || '飞书接口返回失败'))
        return
      }
      resolve(parsed.data ?? {})
    })
  })
}

/* ------------------------------------------------------------------------- *
 * CSV / sheet parsing
 * ------------------------------------------------------------------------- */

/**
 * Parse Feishu's annotated CSV (`[row=N] cell,cell,…` per line, quoting aware).
 * @param {string} text - annotated CSV text.
 * @returns {string[][]} non-empty rows.
 */
export function parseCsvRecords(text) {
  const records = []
  let row = []
  let field = ''
  let inQuotes = false
  let atLineStart = true
  let i = 0
  const source = String(text ?? '')
  while (i < source.length) {
    const ch = source[i]
    if (atLineStart && !inQuotes && ch === '[') {
      const head = source.slice(i, i + 24)
      const match = /^\[row=\d+\]\s?/.exec(head)
      if (match !== null) {
        i += match[0].length
        atLineStart = false
        continue
      }
    }
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
        i++
        continue
      }
      field += ch
      i++
      continue
    }
    if (ch === '"') {
      inQuotes = true
      i++
      continue
    }
    if (ch === ',') {
      row.push(field)
      field = ''
      i++
      continue
    }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++
      row.push(field)
      field = ''
      records.push(row)
      row = []
      i++
      atLineStart = true
      continue
    }
    field += ch
    atLineStart = false
    i++
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    records.push(row)
  }
  return records
    .map(cells => cells.map(cell => cell.trim()))
    .filter(cells => cells.some(cell => cell !== ''))
}

function toNumber(raw) {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  const text = String(raw).replace(/[,，\s]/g, '')
  if (text === '' || text === '—' || text === '-' || text === '/' || text === 'N/A') return null
  const percent = /%$/.test(text)
  const value = Number(percent ? text.slice(0, -1) : text)
  if (!Number.isFinite(value)) return null
  return percent ? round(value, 2) : value
}

function extractCollectedAt(rowSets) {
  for (const rows of rowSets) {
    for (const row of rows.slice(0, 4)) {
      for (const cell of row) {
        const match = /采集[^\d]*(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})/.exec(cell || '')
        if (match !== null) return `${match[1]} ${match[2]}`
      }
    }
  }
  return null
}

const WECHAT_POST_HEADERS = {
  期数: 'issue',
  类型: 'type',
  发布日期: 'date',
  发布时间: 'time',
  标题: 'title',
  作者: 'author',
  阅读: 'read',
  点赞: 'like',
  分享: 'share',
  在看: 'wow',
  留言: 'comment',
  点赞率: 'likeRate',
  分享率: 'shareRate',
  在看率: 'wowRate',
  留言率: 'commentRate',
  原创: 'original',
  观察: 'note',
}

/** @param {string[][]} rows */
function parseWechatPosts(rows) {
  const headerIndex = rows.findIndex(row => row.includes('期数') && row.includes('标题'))
  if (headerIndex < 0) return []
  const mapping = rows[headerIndex].map(cell => WECHAT_POST_HEADERS[cell] || null)
  const posts = []
  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r]
    const item = {}
    mapping.forEach((key, index) => {
      if (key !== null) item[key] = row[index] ?? ''
    })
    if (!item.title) continue
    const post = {
      key: `${item.issue || ''}|${item.date || ''}|${item.title}`,
      issue: item.issue || '',
      type: item.type || '',
      date: item.date || '',
      time: item.time || '',
      publishedAt: [item.date, item.time].filter(Boolean).join(' '),
      title: item.title,
      author: String(item.author || '').trim(),
      read: toNumber(item.read),
      like: toNumber(item.like),
      share: toNumber(item.share),
      wow: toNumber(item.wow),
      comment: toNumber(item.comment),
      likeRate: toNumber(item.likeRate),
      shareRate: toNumber(item.shareRate),
      wowRate: toNumber(item.wowRate),
      commentRate: toNumber(item.commentRate),
      original: item.original === '是' || item.original === '原创',
      note: item.note || '',
    }
    post.interaction = (post.like ?? 0) + (post.share ?? 0) + (post.wow ?? 0) + (post.comment ?? 0)
    post.provisional = /未稳定|复核|发布仅|小时/.test(post.note)
    posts.push(post)
  }
  return posts
}

/** @param {string[][]} rows */
function parseWechatOverview(rows) {
  const overview = []
  const sources = []
  let mode = ''
  for (const row of rows) {
    const label = row[0] || ''
    const value = row[1] || ''
    if (label === '账号整体指标') {
      mode = 'metrics'
      continue
    }
    if (label === '流量来源') {
      mode = 'sources'
      continue
    }
    if (label === '') continue
    if (mode === 'metrics') {
      if (value === '' || value === '数值') continue
      overview.push({ label, value })
    } else if (mode === 'sources') {
      const numeric = toNumber(value)
      if (numeric !== null) sources.push({ label, value: numeric })
    }
  }
  const pick = (prefix) => overview.find(item => item.label.startsWith(prefix) || item.label.includes(prefix))
  const num = (prefix) => {
    const hit = pick(prefix)
    return hit ? toNumber(hit.value) : null
  }
  const account = {
    originalCount: num('原创内容'),
    followers: num('总用户'),
    read30d: num('近30天阅读'),
    openRate: num('平均打开率'),
    readYesterday: num('昨日阅读'),
    shareYesterday: num('昨日分享'),
    followersYesterday: num('昨日新增关注'),
  }
  return { account, overview, sources }
}

/** @param {string[][]} rows */
function parseInsights(rows) {
  const insights = []
  for (const row of rows) {
    const first = (row[0] || '').trim()
    const match = /^(\d+)\s*[.、)]\s*(.*)$/.exec(first)
    if (match === null) continue
    const title = match[2].trim()
    const text = (row[1] || '').trim()
    if (title === '' && text === '') continue
    insights.push({ index: Number(match[1]), title, text })
  }
  return insights
}

const ZH_WINDOW_HEADERS = {
  时间维度: 'label',
  阅读: 'read',
  赞同: 'agree',
  喜欢: 'like',
  评论: 'comment',
  收藏: 'collect',
  分享: 'share',
  转发: 'repost',
}

const ZH_TYPE_HEADERS = {
  阅读: 'read',
  占比: 'sharePercent',
  赞同: 'agree',
  收藏: 'collect',
  分享: 'share',
  篇数: 'count',
  篇均阅读: 'avgRead',
}

/** @param {string[][]} rows */
function parseZhihuOverview(rows) {
  const overview = []
  const windows = []
  const types = []
  let mode = ''
  let windowHeader = null
  let typeHeader = null
  for (const row of rows) {
    const first = (row[0] || '').trim()
    if (first === '账号概览') {
      mode = 'account'
      continue
    }
    if (first === '时间维度') {
      mode = 'windows'
      windowHeader = row.map(cell => cell.trim())
      continue
    }
    if (first.startsWith('内容类型对比')) {
      mode = 'types'
      typeHeader = row.map(cell => cell.trim())
      continue
    }
    if (first === '') continue
    if (mode === 'account') {
      if (first === '数值') continue
      overview.push({ label: first, value: row[1] ?? '', note: row[2] ?? '' })
    } else if (mode === 'windows') {
      if (windowHeader === null || first === windowHeader[0]) continue
      const item = { label: first }
      windowHeader.forEach((header, index) => {
        const key = ZH_WINDOW_HEADERS[header]
        if (index > 0 && key) item[key] = toNumber(row[index])
      })
      if (item.read !== undefined) windows.push(item)
    } else if (mode === 'types') {
      if (typeHeader === null || first === typeHeader[0]) continue
      const item = { name: first }
      typeHeader.forEach((header, index) => {
        const key = ZH_TYPE_HEADERS[header]
        if (index > 0 && key) item[key] = toNumber(row[index])
      })
      if (item.read !== undefined) types.push(item)
    }
  }
  const find = (label) => overview.find(item => item.label === label)
  const valueOf = (label) => {
    const hit = find(label)
    return hit ? hit.value : ''
  }
  const numOf = (label) => toNumber(valueOf(label))
  const deltaOf = (label) => {
    const hit = find(label)
    if (!hit) return null
    const match = /([+-]?\d+(?:\.\d+)?)/.exec(hit.note || '')
    return match ? Number(match[1]) : null
  }
  const account = {
    followers: numOf('关注者总数'),
    followersDelta: deltaOf('关注者总数'),
    readTotal: numOf('累计阅读总量'),
    readToday: deltaOf('累计阅读总量'),
    agree: numOf('累计赞同'),
    like: numOf('累计喜欢'),
    comment: numOf('累计评论'),
    collect: numOf('累计收藏'),
    collectToday: deltaOf('累计收藏'),
    share: numOf('累计分享'),
    repost: numOf('累计转发'),
    answers: numOf('回答数'),
    articles: numOf('文章数'),
    videos: numOf('视频数'),
    saltLevel: valueOf('知乎盐值等级'),
    verifiedNote: find('知乎盐值等级')?.note || '',
  }
  return { account, overview, windows, types }
}

const ZH_POST_HEADERS = {
  发布日期: 'date',
  类型: 'type',
  作者: 'author',
  标题: 'title',
  阅读: 'read',
  赞同: 'agree',
  收藏: 'collect',
}

/** @param {string[][]} rows */
function parseZhihuPosts(rows) {
  const headerIndex = rows.findIndex(row => row.includes('发布日期') && row.includes('标题'))
  if (headerIndex < 0) return []
  const mapping = rows[headerIndex].map(cell => ZH_POST_HEADERS[cell] || null)
  const posts = []
  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r]
    const item = {}
    mapping.forEach((key, index) => {
      if (key !== null) item[key] = row[index] ?? ''
    })
    if (!item.title) continue
    posts.push({
      key: `${item.date || ''}|${item.type || ''}|${item.title}`,
      date: item.date || '',
      type: item.type || '',
      title: item.title,
      author: String(item.author || '').trim(),
      read: toNumber(item.read),
      agree: toNumber(item.agree),
      collect: toNumber(item.collect),
    })
  }
  return posts
}

/* ------------------------------------------------------------------------- *
 * Platform assembly
 * ------------------------------------------------------------------------- */

function parsePlatform(source, tables, workbookTitle) {
  const collectedAt = extractCollectedAt([tables.overview, tables.insights, tables.posts])
  const insights = parseInsights(tables.insights)
  if (source.platform === 'wechat') {
    const body = parseWechatOverview(tables.overview)
    return {
      platform: 'wechat',
      label: source.label,
      url: source.url,
      workbookTitle,
      collectedAt,
      account: body.account,
      overview: body.overview,
      sources: body.sources,
      posts: parseWechatPosts(tables.posts),
      insights,
    }
  }
  const body = parseZhihuOverview(tables.overview)
  return {
    platform: 'zhihu',
    label: source.label,
    url: source.url,
    workbookTitle,
    collectedAt,
    account: body.account,
    overview: body.overview,
    windows: body.windows,
    types: body.types,
    posts: parseZhihuPosts(tables.posts),
    insights,
  }
}

async function loadPlatform(cli, source) {
  let info = {}
  try {
    info = await runLark(cli, ['sheets', '+workbook-info', '--spreadsheet-token', source.spreadsheetToken])
  } catch (error) {
    console.error(`marketing-dashboard: workbook-info failed for ${source.platform}:`, error?.message || error)
  }
  const discovered = {}
  for (const sheet of Array.isArray(info.sheets) ? info.sheets : []) {
    if (sheet && typeof sheet.sheet_name === 'string') discovered[sheet.sheet_name] = sheet.sheet_id
  }
  const tables = {}
  for (const kind of ['posts', 'overview', 'insights']) {
    const sheetId = discovered[source.sheetNames[kind]] || source.sheetIds[kind]
    const data = await runLark(cli, [
      'sheets', '+csv-get',
      '--spreadsheet-token', source.spreadsheetToken,
      '--sheet-id', sheetId,
      '--max-chars', '200000',
    ])
    const csv = typeof data.annotated_csv === 'string' ? data.annotated_csv : ''
    tables[kind] = parseCsvRecords(csv)
  }
  return parsePlatform(source, tables, typeof info.title === 'string' ? info.title : '')
}

/* ------------------------------------------------------------------------- *
 * Compact history + comparisons + derived analysis
 * ------------------------------------------------------------------------- */

function compactOf(snapshot) {
  const wechat = snapshot.platforms.wechat
  const zhihu = snapshot.platforms.zhihu
  return {
    wechat: {
      followers: wechat.account.followers,
      originalCount: wechat.account.originalCount,
      read30d: wechat.account.read30d,
      openRate: wechat.account.openRate,
      readYesterday: wechat.account.readYesterday,
      shareYesterday: wechat.account.shareYesterday,
      followersYesterday: wechat.account.followersYesterday,
      posts: wechat.posts.map(post => ({
        key: post.key,
        issue: post.issue,
        title: post.title,
        date: post.date,
        time: post.time,
        type: post.type,
        author: post.author || '',
        read: post.read,
        like: post.like,
        share: post.share,
        wow: post.wow,
        comment: post.comment,
      })),
      sources: wechat.sources,
    },
    zhihu: {
      followers: zhihu.account.followers,
      followersDelta: zhihu.account.followersDelta,
      readTotal: zhihu.account.readTotal,
      readToday: zhihu.account.readToday,
      agree: zhihu.account.agree,
      like: zhihu.account.like,
      comment: zhihu.account.comment,
      collect: zhihu.account.collect,
      collectToday: zhihu.account.collectToday,
      share: zhihu.account.share,
      repost: zhihu.account.repost,
      answers: zhihu.account.answers,
      articles: zhihu.account.articles,
      videos: zhihu.account.videos,
      windows: zhihu.windows,
      types: zhihu.types,
      posts: zhihu.posts.map(post => ({
        key: post.key,
        date: post.date,
        type: post.type,
        title: post.title,
        author: post.author || '',
        read: post.read,
        agree: post.agree,
        collect: post.collect,
      })),
    },
  }
}

function signatureOf(compact) {
  return createHash('sha1').update(JSON.stringify(compact)).digest('hex')
}

function compareMetric(current, previous) {
  if (current === null || current === undefined) {
    return { current: null, previous: previous ?? null, delta: null, pct: null }
  }
  if (previous === null || previous === undefined) {
    return { current, previous: null, delta: null, pct: null }
  }
  const delta = round(current - previous, 2)
  const pct = previous !== 0 ? round(((current - previous) / Math.abs(previous)) * 100, 1) : null
  return { current, previous, delta, pct }
}

function seriesCompare(posts) {
  const sorted = [...posts].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
  const map = new Map()
  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i]
    const previous = sorted[i - 1]
    if (current.read === null || current.read === undefined || previous.read === null || previous.read === undefined) continue
    const delta = current.read - previous.read
    const pct = previous.read !== 0 ? round((delta / previous.read) * 100, 1) : null
    map.set(current.key, {
      previousIssue: previous.issue || previous.title,
      previousRead: previous.read,
      readDelta: delta,
      readPct: pct,
    })
  }
  return posts.map(post => {
    const compare = map.get(post.key)
    return compare === undefined ? post : { ...post, seriesCompare: compare }
  })
}

function findYoY(history, nowIso) {
  const now = Date.parse(nowIso)
  if (!Number.isFinite(now)) return null
  const target = now - 365 * DAY_MS
  let best = null
  let bestDiff = Infinity
  for (const entry of history) {
    const time = Date.parse(entry.at)
    if (!Number.isFinite(time)) continue
    const age = now - time
    if (age < 300 * DAY_MS) continue
    const diff = Math.abs(time - target)
    if (diff <= 60 * DAY_MS && diff < bestDiff) {
      best = entry
      bestDiff = diff
    }
  }
  return best
}

function decorateWechatPosts(posts, previousWechat) {
  const previousByKey = new Map((previousWechat?.posts || []).map(post => [post.key, post]))
  const withSeries = seriesCompare(posts)
  const withComparisons = withSeries.map(post => {
    const before = previousByKey.get(post.key)
    return {
      ...post,
      previousSnapshot: before
        ? {
            read: compareMetric(post.read, before.read),
            like: compareMetric(post.like, before.like),
            share: compareMetric(post.share, before.share),
            wow: compareMetric(post.wow, before.wow),
            comment: compareMetric(post.comment, before.comment),
          }
        : null,
    }
  })
  return [...withComparisons].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
}

function decorateZhihuPosts(posts, previousZhihu) {
  const previousByKey = new Map((previousZhihu?.posts || []).map(post => [post.key, post]))
  return [...posts].sort((a, b) => b.date.localeCompare(a.date)).map(post => {
    const before = previousByKey.get(post.key)
    return {
      ...post,
      previousSnapshot: before
        ? {
            read: compareMetric(post.read, before.read),
            agree: compareMetric(post.agree, before.agree),
            collect: compareMetric(post.collect, before.collect),
          }
        : null,
    }
  })
}

function deriveWechat(wechat, posts) {
  const ranked = [...posts].filter(post => typeof post.read === 'number').sort((a, b) => b.read - a.read)
  const best = ranked[0] || null
  const second = ranked[1] || null
  const commentTotal = posts.reduce((sum, post) => sum + (post.comment || 0), 0)
  const sources = [...wechat.sources].sort((a, b) => b.value - a.value)
  const top2 = sources.slice(0, 2)
  const top2Share = round(top2.reduce((sum, item) => sum + item.value, 0), 1)
  return {
    bestPost: best ? { key: best.key, title: best.title, issue: best.issue, read: best.read } : null,
    secondPost: second ? { key: second.key, title: second.title, issue: second.issue, read: second.read } : null,
    bestVsSecondRatio: best && second && second.read > 0 ? round(best.read / second.read, 1) : null,
    commentTotal,
    sourceTop2Share: top2Share,
    topSourceShare: sources[0]?.value ?? null,
  }
}

function deriveZhihu(zhihu) {
  const windowByLabel = new Map(zhihu.windows.map(item => [item.label, item]))
  const week = windowByLabel.get('最近7天') || null
  const month = windowByLabel.get('最近30天') || null
  const avgDaily7d = week && typeof week.read === 'number' ? round(week.read / 7, 1) : null
  const avgDaily30d = month && typeof month.read === 'number' ? round(month.read / 30, 1) : null
  const momentumPct = avgDaily7d !== null && avgDaily30d !== null && avgDaily30d !== 0
    ? round(((avgDaily7d - avgDaily30d) / Math.abs(avgDaily30d)) * 100, 1)
    : null
  const typeByName = new Map(zhihu.types.map(item => [item.name, item]))
  const answers = typeByName.get('回答') || null
  const articles = typeByName.get('文章') || null
  const ratio = answers && articles && articles.avgRead > 0 && typeof answers.avgRead === 'number'
    ? round(answers.avgRead / articles.avgRead, 1)
    : null
  const readTotal = zhihu.account.readTotal
  const rate = (part) => (part !== null && part !== undefined && readTotal ? round((part / readTotal) * 100, 2) : null)
  return {
    avgDaily7d,
    avgDaily30d,
    momentumPct,
    answerSharePct: answers?.sharePercent ?? null,
    answerAvgRead: answers?.avgRead ?? null,
    articleAvgRead: articles?.avgRead ?? null,
    answerVsArticleRatio: ratio,
    collectRate: rate(zhihu.account.collect),
    agreeRate: rate(zhihu.account.agree),
    commentRate: rate(zhihu.account.comment),
    followConversion: rate(zhihu.account.followers),
  }
}

function fmtOne(value) {
  return value === null || value === undefined ? '—' : Number(value).toFixed(1)
}

function truncateTitle(text, max) {
  const value = String(text || '')
  return value.length > max ? `${value.slice(0, max)}…` : value
}

/** Aggregate per-author (team member) performance from post-level rows only. */
function buildMembers(wechatPosts, zhihuPosts) {
  const map = new Map()
  const add = (platform, post) => {
    const name = String(post.author || '').trim()
    const key = name === '' ? '__unassigned__' : `name:${name}`
    let member = map.get(key)
    if (!member) {
      member = {
        key,
        name,
        posts: [],
        wechatCount: 0,
        zhihuCount: 0,
        wechatRead: 0,
        zhihuRead: 0,
        read: 0,
        readCount: 0,
        interaction: 0,
        matchedPosts: 0,
        matchedRead: 0,
        matchedPreviousRead: 0,
      }
      map.set(key, member)
    }
    const read = typeof post.read === 'number' ? post.read : null
    const interaction = platform === 'wechat'
      ? (post.like || 0) + (post.share || 0) + (post.wow || 0) + (post.comment || 0)
      : (post.agree || 0) + (post.collect || 0)
    const beforeRead = post.previousSnapshot?.read
    const previousRead = beforeRead && typeof beforeRead.previous === 'number' ? beforeRead.previous : null
    const previousPct = beforeRead && typeof beforeRead.pct === 'number' ? beforeRead.pct : null

    if (platform === 'wechat') member.wechatCount += 1
    else member.zhihuCount += 1
    if (read !== null) {
      member.read = round(member.read + read, 2)
      member.readCount += 1
      if (platform === 'wechat') member.wechatRead = round(member.wechatRead + read, 2)
      else member.zhihuRead = round(member.zhihuRead + read, 2)
    }
    member.interaction += interaction
    if (read !== null && previousRead !== null) {
      member.matchedPosts += 1
      member.matchedRead = round(member.matchedRead + read, 2)
      member.matchedPreviousRead = round(member.matchedPreviousRead + previousRead, 2)
    }
    member.posts.push({
      platform,
      key: post.key,
      title: post.title,
      date: post.date || '',
      type: post.type || '',
      read,
      interaction,
      previousRead,
      previousPct,
      provisional: Boolean(post.provisional),
    })
  }
  for (const post of wechatPosts) add('wechat', post)
  for (const post of zhihuPosts) add('zhihu', post)

  const totalPosts = wechatPosts.length + zhihuPosts.length
  const totalRead = round(Array.from(map.values()).reduce((sum, member) => sum + member.read, 0), 2)
  const totalReadCount = Array.from(map.values()).reduce((sum, member) => sum + member.readCount, 0)
  const teamAvgRead = totalReadCount > 0 ? round(totalRead / totalReadCount, 1) : null

  const list = Array.from(map.values()).map(member => {
    const sortedPosts = member.posts.sort((a, b) => {
      const byDate = String(b.date).localeCompare(String(a.date))
      if (byDate !== 0) return byDate
      return (b.read ?? -1) - (a.read ?? -1)
    })
    const best = sortedPosts
      .filter(post => typeof post.read === 'number')
      .sort((a, b) => b.read - a.read)[0] || null
    const avgRead = member.readCount > 0 ? round(member.read / member.readCount, 1) : null
    const interactionRate = member.read > 0 ? round((member.interaction / member.read) * 100, 1) : null
    const readSharePct = totalRead > 0 ? round((member.read / totalRead) * 100, 1) : null
    const compare = member.matchedPosts > 0 && member.matchedPreviousRead > 0
      ? {
          posts: member.matchedPosts,
          currentRead: member.matchedRead,
          previousRead: member.matchedPreviousRead,
          readPct: round(((member.matchedRead - member.matchedPreviousRead) / Math.abs(member.matchedPreviousRead)) * 100, 1),
        }
      : null
    return {
      key: member.key,
      name: member.name,
      posts: sortedPosts,
      postCount: sortedPosts.length,
      wechatCount: member.wechatCount,
      zhihuCount: member.zhihuCount,
      wechatRead: member.wechatRead,
      zhihuRead: member.zhihuRead,
      read: member.read,
      avgRead,
      interaction: member.interaction,
      interactionRate,
      readSharePct,
      bestPost: best
        ? {
            key: best.key,
            title: best.title,
            platform: best.platform,
            read: best.read,
          }
        : null,
      compare,
      insights: [],
    }
  }).sort((a, b) => b.read - a.read || b.postCount - a.postCount || a.name.localeCompare(b.name))

  const namedCount = list.filter(member => member.name !== '').length
  for (const member of list) {
    const insights = []
    if (member.name === '') {
      insights.push('这些文章的“作者”列为空，无法归属到具体成员；补全后会自动更新。')
      member.insights = insights
      continue
    }
    if (member.bestPost) {
      insights.push(`最高阅读：《${truncateTitle(member.bestPost.title, 24)}》${formatNumber(member.bestPost.read)} 次，可作为该成员的选题参考。`)
    }
    if (member.posts.length === 1) {
      insights.push('目前仅 1 篇标注了该作者，样本较少，暂不做稳定性判断。')
    } else if (member.avgRead !== null && teamAvgRead !== null && member.avgRead < teamAvgRead * 0.8) {
      insights.push(`篇均阅读 ${fmtOne(member.avgRead)}，低于团队均值 ${fmtOne(teamAvgRead)}，建议复盘选题与标题结构。`)
    } else if (member.avgRead !== null && teamAvgRead !== null && member.avgRead > teamAvgRead * 1.2) {
      insights.push(`篇均阅读 ${fmtOne(member.avgRead)}，高于团队均值 ${fmtOne(teamAvgRead)}，可沉淀为团队模板。`)
    }
    if (member.compare && member.compare.readPct !== null) {
      const pct = member.compare.readPct
      if (pct >= 10) insights.push(`已追踪文章阅读较上次 +${pct}%，保持当前节奏。`)
      else if (pct <= -10) insights.push(`已追踪文章阅读较上次 ${pct}%，建议检查近期选题与推送节奏。`)
    }
    member.insights = insights.slice(0, 3)
  }

  return {
    totalMembers: namedCount,
    totalPosts,
    totalRead,
    avgRead: teamAvgRead,
    unassigned: list.some(member => member.name === ''),
    list,
  }
}

function buildAdvice(platforms) {
  const wechat = platforms.wechat
  const zhihu = platforms.zhihu
  const wd = wechat.derived
  const zd = zhihu.derived

  let wechatAdvice
  if (wd.bestPost) {
    const title = truncateTitle(wd.bestPost.title, 20)
    wechatAdvice = `复用《${title}》的选题和标题结构做系列，并在文末加提问引导留言。`
  } else if (wechat.posts.length > 0) {
    wechatAdvice = '固定发布节奏，围绕高阅读选题做系列，并在文末加提问引导留言。'
  } else {
    wechatAdvice = '同步更多文章数据后，再确定下一轮选题。'
  }

  let zhihuAdvice
  if (zd.answerAvgRead !== null && zd.articleAvgRead !== null && zd.answerAvgRead > zd.articleAvgRead) {
    const share = zd.answerSharePct !== null ? `（回答贡献 ${zd.answerSharePct}% 阅读）` : ''
    zhihuAdvice = `优先选高关注问题产出回答${share}，再把高赞回答改写成文章承接长尾流量。`
  } else if (zd.momentumPct !== null && zd.momentumPct > 0) {
    zhihuAdvice = '延续近 7 天的增长节奏，优先发布带来增量阅读的选题。'
  } else if (zhihu.posts.length > 0) {
    zhihuAdvice = '增加高关注问题的回答，并重新推广历史高阅读内容。'
  } else {
    zhihuAdvice = '同步更多内容数据后，再确定下一轮选题。'
  }

  let overall = '把高阅读内容系列化，统一在文末增加互动引导，并固定更新节奏。'
  if (wd.bestPost && zd.answerAvgRead !== null && zd.articleAvgRead !== null && zd.answerAvgRead > zd.articleAvgRead) {
    overall = '先把公众号高阅读选题做成系列，同时把知乎高赞回答改写成文章，统一在文末加互动引导。'
  } else if (wd.bestPost) {
    overall = '把公众号高阅读选题做成系列，并在每篇文末加一个互动问题。'
  } else if (zd.momentumPct !== null && zd.momentumPct > 0) {
    overall = '延续近期高阅读选题，固定更新节奏，并在文末加互动引导。'
  }

  return { wechat: wechatAdvice, zhihu: zhihuAdvice, overall }
}

function buildDashboard(data, options = {}) {
  const syncing = options.syncing === true
  const intervalMinutes = options.intervalMinutes ?? syncIntervalMinutes()
  const base = {
    ok: true,
    empty: true,
    version: PLUGIN_VERSION,
    syncing,
    intervalMinutes,
    lastAttemptAt: data.lastAttemptAt || null,
    lastSyncAt: data.lastSyncAt || null,
    lastError: data.lastError || null,
    sources: SOURCES.map(source => ({
      platform: source.platform,
      label: source.label,
      url: source.url,
    })),
  }
  const latest = data.latest
  if (!latest || !latest.platforms) {
    return { ...base, platforms: null, members: null, comparison: null, advice: null, trend: [] }
  }

  const history = Array.isArray(data.history) ? data.history : []
  const current = compactOf(latest)
  const previous = history.length >= 2 ? history[history.length - 2] : null
  const yoy = findYoY(history, latest.fetchedAt)

  const compareSet = (nowMetrics, beforeMetrics) => {
    const out = {}
    for (const key of Object.keys(nowMetrics)) {
      if (key === 'posts' || key === 'sources' || key === 'windows' || key === 'types') continue
      out[key] = compareMetric(nowMetrics[key], beforeMetrics?.[key])
    }
    return out
  }

  const comparison = {
    previousAt: previous?.at ?? null,
    yoyAt: yoy?.at ?? null,
    wechat: {
      previous: compareSet(current.wechat, previous?.wechat),
      yoy: compareSet(current.wechat, yoy?.wechat),
    },
    zhihu: {
      previous: compareSet(current.zhihu, previous?.zhihu),
      yoy: compareSet(current.zhihu, yoy?.zhihu),
    },
  }

  const wechatRaw = latest.platforms.wechat
  const zhihuRaw = latest.platforms.zhihu
  const wechatPosts = decorateWechatPosts(wechatRaw.posts, previous?.wechat)
  const zhihuPosts = decorateZhihuPosts(zhihuRaw.posts, previous?.zhihu)
  const wechatDerived = deriveWechat(wechatRaw, wechatPosts)
  const zhihuDerived = deriveZhihu(zhihuRaw)
  const members = buildMembers(wechatPosts, zhihuPosts)

  const platforms = {
    wechat: {
      ...wechatRaw,
      posts: wechatPosts,
      derived: wechatDerived,
    },
    zhihu: {
      ...zhihuRaw,
      posts: zhihuPosts,
      derived: zhihuDerived,
    },
  }

  return {
    ...base,
    empty: false,
    fetchedAt: latest.fetchedAt,
    platforms,
    members,
    comparison,
    advice: buildAdvice(platforms),
    trend: history.slice(-60).map(entry => ({
      at: entry.at,
      wechat: { followers: entry.wechat?.followers ?? null, read30d: entry.wechat?.read30d ?? null },
      zhihu: { followers: entry.zhihu?.followers ?? null, readTotal: entry.zhihu?.readTotal ?? null },
    })),
  }
}

/* ------------------------------------------------------------------------- *
 * Sync
 * ------------------------------------------------------------------------- */

async function fetchSnapshot() {
  const cli = await findLarkCli()
  if (cli === null) {
    throw new Error('未找到 lark-cli，请安装飞书 CLI 或设置 MARKETING_LARK_CLI')
  }
  const missing = ['wechat', 'zhihu'].filter(platform => {
    const source = SOURCES.find(item => item.platform === platform)
    return !source || !source.spreadsheetToken || /^(<|REPLACE_)/i.test(source.spreadsheetToken)
  })
  if (missing.length > 0) {
    throw new Error('数据源配置不完整：请在 sources.json 或 $DSH_HOME/marketing-dashboard/sources.json 中配置公众号和知乎表格（参考 sources.example.json）后再同步')
  }
  const sources = ['wechat', 'zhihu'].map(platform => SOURCES.find(item => item.platform === platform))
  const results = await Promise.all(sources.map(source => loadPlatform(cli, source)))
  const platforms = {}
  for (const result of results) platforms[result.platform] = result
  if (!platforms.wechat || !platforms.zhihu) {
    throw new Error('飞书返回的数据不完整')
  }
  return {
    fetchedAt: new Date().toISOString(),
    platforms,
  }
}

function applySnapshot(data, snapshot) {
  const compact = compactOf(snapshot)
  const signature = signatureOf(compact)
  const history = Array.isArray(data.history) ? data.history : []
  const last = history[history.length - 1]
  if (!last || last.signature !== signature) {
    history.push({ ...compact, at: snapshot.fetchedAt, signature })
  }
  const cutoff = Date.now() - HISTORY_KEEP_DAYS * DAY_MS
  data.history = history
    .filter(entry => {
      const time = Date.parse(entry.at)
      return !Number.isFinite(time) || time >= cutoff
    })
    .slice(-HISTORY_MAX)
  data.latest = snapshot
  data.lastSyncAt = snapshot.fetchedAt
  data.lastError = null
  data.version = DATA_VERSION
}

/* ------------------------------------------------------------------------- *
 * HTTP helpers
 * ------------------------------------------------------------------------- */

function isLoopbackHostname(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const parts = hostname.split('.')
  return parts.length === 4
    && parts[0] === '127'
    && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

function portOf(url) {
  if (url.port !== '') return url.port
  if (url.protocol === 'http:') return '80'
  if (url.protocol === 'https:') return '443'
  return ''
}

function isTrustedRequest(req) {
  const host = req.headers.host
  if (typeof host !== 'string' || host === '' || host.includes('/')) return false
  let hostUrl
  try {
    hostUrl = new URL(`http://${host}`)
  } catch {
    return false
  }
  if (!isLoopbackHostname(hostUrl.hostname)) return false
  const fetchSite = req.headers['sec-fetch-site']
  if (fetchSite === 'cross-site') return false
  const origin = req.headers.origin
  if (origin === undefined) return true
  let originUrl
  try {
    originUrl = new URL(origin)
  } catch {
    return false
  }
  if (!isLoopbackHostname(originUrl.hostname)) return false
  return portOf(originUrl) === portOf(hostUrl)
}

function sendJson(res, status, payload) {
  const body = `${JSON.stringify(payload)}\n`
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(Buffer.byteLength(body)),
  })
  res.end(body)
}

/* ------------------------------------------------------------------------- *
 * Plugin entry
 * ------------------------------------------------------------------------- */

export function apply(ctx) {
  ctx.inject(['webServer'], (scope) => {
    const webServer = scope.webServer
    const store = createStore(dataFile())
    const intervalMinutes = syncIntervalMinutes()
    const intervalMs = intervalMinutes * 60 * 1000
    /** @type {Promise<unknown> | null} */
    let running = null
    /** @type {Promise<unknown> | null} */
    let updateTask = null

    function reloadAfterUpdate() {
      setTimeout(() => {
        try {
          ctx.inject(['hmr'], (scope) => {
            scope.hmr.runExclusive(async () => {
              await scope.hmr.reconcileProfile()
            }).catch(error => {
              console.error('marketing-dashboard: reload after update failed:', error?.message || error)
            })
          })
        } catch (error) {
          console.error('marketing-dashboard: reload after update unavailable:', error?.message || error)
        }
      }, 900)
    }

    async function checkUpdateStatus() {
      const remote = await fetchRemotePackage()
      return {
        ok: true,
        currentVersion: PLUGIN_VERSION,
        latestVersion: remote.version,
        available: compareVersions(remote.version, PLUGIN_VERSION) > 0,
        repo: UPDATE_REPO,
      }
    }

    function installUpdate() {
      if (updateTask !== null) return updateTask
      updateTask = (async () => {
        const remote = await fetchRemoteBundle()
        const currentVersion = PLUGIN_VERSION
        if (compareVersions(remote.version, currentVersion) <= 0) {
          return {
            ok: true,
            updated: false,
            currentVersion,
            latestVersion: remote.version,
            available: false,
          }
        }
        await writeUpdateFiles(PLUGIN_DIR, remote.files)
        reloadAfterUpdate()
        return {
          ok: true,
          updated: true,
          previousVersion: currentVersion,
          currentVersion: remote.version,
          latestVersion: remote.version,
          available: false,
          restarting: true,
        }
      })().finally(() => {
        updateTask = null
      })
      return updateTask
    }

    async function syncNow() {
      if (running !== null) return running
      running = (async () => {
        const startedAt = new Date().toISOString()
        const before = await store.read()
        await store.save({ ...before, lastAttemptAt: startedAt })
        try {
          const snapshot = await fetchSnapshot()
          const data = await store.read()
          applySnapshot(data, snapshot)
          await store.save(data)
          return buildDashboard(data, { syncing: false, intervalMinutes })
        } catch (error) {
          const data = await store.read()
          data.lastError = String(error?.message || error || '同步失败').slice(0, 500)
          data.lastAttemptAt = startedAt
          await store.save(data)
          throw error
        }
      })()
      try {
        return await running
      } finally {
        running = null
      }
    }

    /* ------------------------------------------------------------------ *
     * Feishu CLI onboarding: detect config/auth state, run the device      *
     * flows, and kick off a sync as soon as authorization completes.      *
     * ------------------------------------------------------------------ */

    const onboarding = {
      phase: 'unknown',
      url: null,
      userCode: null,
      error: null,
      child: null,
    }
    let onboardingQueue = Promise.resolve()

    function enqueueOnboarding(task) {
      const run = onboardingQueue.then(task, task)
      onboardingQueue = run.catch(() => {})
      return run
    }

    function setOnboarding(patch) {
      Object.assign(onboarding, patch)
    }

    function onboardingSnapshot() {
      return {
        version: PLUGIN_VERSION,
        status: onboarding.phase,
        url: onboarding.url,
        userCode: onboarding.userCode,
        error: onboarding.error,
      }
    }

    async function detectOnboarding(cli) {
      const result = await captureLark(cli, ['auth', 'status', '--json'], STATUS_TIMEOUT_MS)
      const parsed = parseJsonDocument(result.stdout) || parseJsonDocument(result.stderr)
      if (parsed && parsed.error && (
        parsed.error.type === 'config'
        || parsed.error.subtype === 'not_configured'
      )) {
        setOnboarding({ phase: 'config_required', url: null, userCode: null, error: null })
        return onboardingSnapshot()
      }
      const user = parsed && parsed.identities && parsed.identities.user
      if (user && (user.available === true || user.status === 'ready')
        && (user.tokenStatus === undefined || user.tokenStatus === 'valid')) {
        setOnboarding({ phase: 'ready', url: null, userCode: null, error: null })
        return onboardingSnapshot()
      }
      if (parsed && (parsed.appId || (parsed.error && parsed.error.type === 'auth'))) {
        setOnboarding({ phase: 'auth_required', url: null, userCode: null, error: null })
        return onboardingSnapshot()
      }
      const message = summarizeCliError(result.stderr)
        || summarizeCliError(result.stdout)
        || '无法读取飞书 CLI 状态'
      setOnboarding({ phase: 'error', url: null, userCode: null, error: message })
      return onboardingSnapshot()
    }

    async function checkOnboarding(force) {
      if (onboarding.phase === 'config_pending' || onboarding.phase === 'auth_pending') {
        return onboardingSnapshot()
      }
      if (!force && onboarding.phase !== 'unknown') {
        return onboardingSnapshot()
      }
      return enqueueOnboarding(async () => {
        if (onboarding.phase === 'config_pending' || onboarding.phase === 'auth_pending') {
          return onboardingSnapshot()
        }
        if (!force && onboarding.phase !== 'unknown') {
          return onboardingSnapshot()
        }
        const cli = await findLarkCli()
        if (cli === null) {
          setOnboarding({ phase: 'cli_missing', url: null, userCode: null, error: null })
          return onboardingSnapshot()
        }
        return detectOnboarding(cli)
      })
    }

    async function startAuthFlow(cli) {
      setOnboarding({ phase: 'auth_pending', url: null, userCode: null, error: null })
      const flow = await captureLark(
        cli,
        ['auth', 'login', '--no-wait', '--json', '--scope', FEISHU_AUTH_SCOPES],
        STATUS_TIMEOUT_MS,
      )
      const parsed = parseJsonDocument(flow.stdout) || parseJsonDocument(flow.stderr)
      if (!parsed || typeof parsed.device_code !== 'string' || typeof parsed.verification_url !== 'string') {
        const message = summarizeCliError(flow.stderr)
          || summarizeCliError(flow.stdout)
          || '无法生成飞书授权链接'
        setOnboarding({ phase: 'error', url: null, userCode: null, error: message })
        throw new Error(message)
      }
      const code = typeof parsed.user_code === 'string' && parsed.user_code !== ''
        ? parsed.user_code
        : userCodeFromUrl(parsed.verification_url)
      setOnboarding({
        phase: 'auth_pending',
        url: parsed.verification_url,
        userCode: code || null,
        error: null,
      })

      let child
      try {
        child = spawn(cli, ['auth', 'login', '--device-code', parsed.device_code, '--json'], {
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { ...process.env },
          cwd: homedir(),
        })
      } catch (error) {
        const message = String(error?.message || error)
        setOnboarding({ phase: 'error', url: null, userCode: null, error: message })
        throw error
      }
      onboarding.child = child
      let output = ''
      const collect = chunk => { output = (output + chunk).slice(-2000) }
      child.stdout.setEncoding('utf8')
      child.stderr.setEncoding('utf8')
      child.stdout.on('data', collect)
      child.stderr.on('data', collect)
      child.on('error', error => {
        if (onboarding.child === child) onboarding.child = null
        setOnboarding({ phase: 'error', url: null, userCode: null, error: String(error?.message || error) })
      })
      child.on('close', exitCode => {
        if (onboarding.child === child) onboarding.child = null
        if (exitCode === 0) {
          setOnboarding({ phase: 'ready', url: null, userCode: null, error: null })
          syncNow().catch(error => {
            console.error('marketing-dashboard: post-auth sync failed:', error?.message || error)
          })
        } else {
          setOnboarding({
            phase: 'error',
            url: null,
            userCode: null,
            error: summarizeCliError(output) || '飞书授权未完成',
          })
        }
      })
      return onboardingSnapshot()
    }

    function startConfigFlow(cli) {
      return new Promise((resolve, reject) => {
        setOnboarding({ phase: 'config_pending', url: null, userCode: null, error: null })
        let child
        try {
          child = spawn(cli, ['config', 'init', '--new'], {
            stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env },
            cwd: homedir(),
          })
        } catch (error) {
          const message = String(error?.message || error)
          setOnboarding({ phase: 'error', url: null, userCode: null, error: message })
          reject(error)
          return
        }
        onboarding.child = child
        let buffer = ''
        let settled = false
        let timer
        const fail = message => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          setOnboarding({ phase: 'error', url: null, userCode: null, error: message })
          try { child.kill('SIGTERM') } catch { /* already gone */ }
          if (onboarding.child === child) onboarding.child = null
          reject(new Error(message))
        }
        const onData = chunk => {
          buffer += chunk
          if (onboarding.url) return
          const match = /https:\/\/open\.feishu\.cn\/page\/cli\?[^\s"'<>]+/.exec(buffer)
          if (match) {
            const url = match[0]
            setOnboarding({
              phase: 'config_pending',
              url,
              userCode: userCodeFromUrl(url) || null,
              error: null,
            })
            if (!settled) {
              settled = true
              clearTimeout(timer)
              resolve(onboardingSnapshot())
            }
          }
        }
        timer = setTimeout(() => fail('生成飞书配置链接超时'), 20 * 1000)
        child.stdout.setEncoding('utf8')
        child.stderr.setEncoding('utf8')
        child.stdout.on('data', onData)
        child.stderr.on('data', onData)
        child.on('error', error => {
          const message = String(error?.message || error)
          if (settled) {
            if (onboarding.child === child) onboarding.child = null
            setOnboarding({ phase: 'error', url: null, userCode: null, error: message })
            return
          }
          fail(message)
        })
        child.on('close', exitCode => {
          if (onboarding.child === child) onboarding.child = null
          if (!settled) {
            if (exitCode === 0) {
              settled = true
              clearTimeout(timer)
              startAuthFlow(cli).then(() => resolve(onboardingSnapshot())).catch(error => reject(error))
            } else {
              fail(summarizeCliError(buffer) || '飞书配置未完成')
            }
            return
          }
          if (exitCode === 0) {
            startAuthFlow(cli).catch(error => {
              console.error('marketing-dashboard: starting authorization failed:', error?.message || error)
            })
          } else {
            setOnboarding({
              phase: 'error',
              url: null,
              userCode: null,
              error: summarizeCliError(buffer) || '飞书配置未完成',
            })
          }
        })
      })
    }

    async function startOnboarding() {
      if (onboarding.phase === 'config_pending' || onboarding.phase === 'auth_pending') {
        return onboardingSnapshot()
      }
      return enqueueOnboarding(async () => {
        if (onboarding.phase === 'config_pending' || onboarding.phase === 'auth_pending') {
          return onboardingSnapshot()
        }
        const cli = await findLarkCli()
        if (cli === null) {
          setOnboarding({ phase: 'cli_missing', url: null, userCode: null, error: null })
          return onboardingSnapshot()
        }
        if (onboarding.phase !== 'ready') await detectOnboarding(cli)
        if (onboarding.phase === 'ready') {
          syncNow().catch(error => {
            console.error('marketing-dashboard: sync after onboarding failed:', error?.message || error)
          })
          return onboardingSnapshot()
        }
        if (onboarding.phase === 'config_required') return await startConfigFlow(cli)
        if (onboarding.phase === 'auth_required') return await startAuthFlow(cli)
        return onboardingSnapshot()
      })
    }

    async function ensureFresh() {
      if (onboarding.phase === 'unknown' || onboarding.phase === 'error') {
        try {
          await checkOnboarding(false)
        } catch (error) {
          console.error('marketing-dashboard: onboarding check failed:', error?.message || error)
        }
      }
      if (onboarding.phase !== 'ready') {
        return
      }
      if (running !== null) return
      const data = await store.read()
      const last = Date.parse(data.lastAttemptAt || '')
      const failedRecently = Boolean(data.lastError)
      const due = failedRecently
        ? Date.now() - last >= RETRY_AFTER_FAILURE_MS
        : Date.now() - last >= intervalMs
      if (!data.latest || !Number.isFinite(last) || due) {
        syncNow().catch(error => {
          console.error('marketing-dashboard: sync failed:', error?.message || error)
        })
      }
    }

    async function handleRequest(req, res) {
      if (!isTrustedRequest(req)) {
        sendJson(res, 403, { error: 'forbidden' })
        return
      }
      const method = req.method ?? 'GET'
      const pathname = new URL(req.url ?? '/', 'http://x').pathname
      if (pathname === `${API_PATH}/update/check`) {
        if (method !== 'GET') {
          res.writeHead(405, { allow: 'GET' })
          res.end()
          return
        }
        try {
          sendJson(res, 200, await checkUpdateStatus())
        } catch (error) {
          sendJson(res, 502, {
            ok: false,
            currentVersion: PLUGIN_VERSION,
            error: String(error?.message || error || '检查更新失败'),
          })
        }
        return
      }
      if (pathname === `${API_PATH}/update/install`) {
        if (method !== 'POST') {
          res.writeHead(405, { allow: 'POST' })
          res.end()
          return
        }
        try {
          sendJson(res, 200, await installUpdate())
        } catch (error) {
          sendJson(res, 502, {
            ok: false,
            currentVersion: PLUGIN_VERSION,
            error: String(error?.message || error || '更新失败'),
          })
        }
        return
      }
      if (pathname === `${API_PATH}/onboarding`) {
        if (method !== 'GET') {
          res.writeHead(405, { allow: 'GET' })
          res.end()
          return
        }
        const force = new URL(req.url ?? '/', 'http://x').searchParams.get('force') === '1'
        try {
          const payload = await checkOnboarding(force)
          sendJson(res, 200, { ok: true, ...payload })
        } catch (error) {
          sendJson(res, 200, {
            ok: false,
            status: 'error',
            url: null,
            userCode: null,
            error: String(error?.message || error || '无法读取飞书 CLI 状态'),
          })
        }
        return
      }
      if (pathname === `${API_PATH}/onboarding/start`) {
        if (method !== 'POST') {
          res.writeHead(405, { allow: 'POST' })
          res.end()
          return
        }
        try {
          const payload = await startOnboarding()
          sendJson(res, 200, { ok: true, ...payload })
        } catch (error) {
          sendJson(res, 200, {
            ok: false,
            ...onboardingSnapshot(),
            error: String(error?.message || error || '飞书连接失败'),
          })
        }
        return
      }
      if (pathname === `${API_PATH}/sync`) {
        if (method !== 'POST') {
          res.writeHead(405, { allow: 'POST' })
          res.end()
          return
        }
        try {
          const payload = await syncNow()
          sendJson(res, 200, payload)
        } catch (error) {
          const data = await store.read()
          sendJson(res, 502, {
            ...buildDashboard(data, { syncing: false, intervalMinutes }),
            ok: false,
            error: String(error?.message || error || '同步失败'),
          })
        }
        return
      }
      if (pathname === API_PATH || pathname === `${API_PATH}/data`) {
        if (method !== 'GET') {
          res.writeHead(405, { allow: 'GET' })
          res.end()
          return
        }
        const data = await store.read()
        const payload = buildDashboard(data, { syncing: running !== null, intervalMinutes })
        if (!data.latest && running === null) ensureFresh()
        sendJson(res, 200, payload)
        return
      }
      sendJson(res, 404, { error: 'not found' })
    }

    scope.effect(
      () => webServer.register({
        kind: 'prefix',
        path: API_PATH,
        handler: (req, res) => {
          handleRequest(req, res).catch(error => {
            console.error('marketing-dashboard: api failed:', error)
            try {
              sendJson(res, 500, { ok: false, error: '服务内部错误' })
            } catch {
              // response already owned
            }
          })
        },
      }),
      'marketing-dashboard: api',
    )

    scope.effect(() => {
      const kickTimer = setTimeout(() => {
        ensureFresh().catch(error => {
          console.error('marketing-dashboard: initial sync failed:', error?.message || error)
        })
      }, 800)
      const interval = setInterval(() => {
        ensureFresh().catch(error => {
          console.error('marketing-dashboard: scheduled sync failed:', error?.message || error)
        })
      }, SYNC_TICK_MS)
      if (typeof kickTimer.unref === 'function') kickTimer.unref()
      if (typeof interval.unref === 'function') interval.unref()
      return () => {
        clearTimeout(kickTimer)
        clearInterval(interval)
        if (onboarding.child) {
          try { onboarding.child.kill() } catch { /* already gone */ }
          onboarding.child = null
        }
      }
    }, 'marketing-dashboard: sync schedule')
  })
}

/* Exported for local parser tests only. */
export {
  compactOf,
  buildDashboard,
  parsePlatform,
  parseWechatPosts,
  parseWechatOverview,
  parseZhihuOverview,
  parseZhihuPosts,
  parseInsights,
  signatureOf,
  buildMembers,
  readSourcesConfig,
  compareVersions,
  fetchLatestCommit,
  fetchRemotePackage,
  fetchRemoteBundle,
  writeUpdateFiles,
}
