// Shared helpers for the image-URL migration scripts.
// SAFETY: admin credentials are typed at a hidden prompt, held in memory only,
// and are never written to disk or printed. Tokens/passwords are never logged.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const ROOT = path.resolve(__dirname, '..', '..')
const BACKUP_FILE = path.join(__dirname, 'backup-imageUrls.json')
const MAP_FILE = path.join(__dirname, 'image-url-map.json')
const PRODUCT_IDS = Array.from({ length: 12 }, (_, i) => 'MUG' + String(i + 1).padStart(3, '0'))
const COMPARE_FIELDS = ['name', 'description', 'category', 'price', 'currency', 'stock']

function loadActions() {
  const file = process.env.ACTIONS_CONFIG || path.join(ROOT, 'web-src', 'src', 'config.json')
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

async function postJson(url, body, headers = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  })
  let data = null
  try { data = await res.json() } catch { /* non-JSON body */ }
  return { status: res.status, data }
}

// Read-only: every product currently listed (public getProducts action)
async function fetchAllProducts(actions) {
  const { status, data } = await postJson(actions.getProducts, {
    page: 1, limit: 50, sortBy: 'name', sortOrder: 'asc'
  })
  if (status !== 200 || !data?.products) throw new Error(`getProducts failed (HTTP ${status})`)
  if (data.pagination.totalPages > 1) throw new Error('More than 50 products; script expects 12.')
  return data.products
}

function loadBackup() {
  if (!fs.existsSync(BACKUP_FILE)) {
    throw new Error('No backup found. Run: node scripts/image-migration/backup.js')
  }
  const backup = JSON.parse(fs.readFileSync(BACKUP_FILE, 'utf8'))
  for (const id of PRODUCT_IDS) {
    if (typeof backup.imageUrls?.[id] !== 'string') throw new Error(`Backup is missing ${id}`)
  }
  return backup
}

function loadMap() {
  const map = JSON.parse(fs.readFileSync(MAP_FILE, 'utf8')).products
  for (const id of PRODUCT_IDS) {
    if (!map[id]?.url) throw new Error(`Map is missing ${id}`)
  }
  return map
}

// Same rule as actions/validators.js isValidImageUrl (https or legacy path)
function isAcceptedImageUrl(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 500) return false
  if (/^\/images\/[A-Za-z0-9._-]+$/.test(value)) return true
  if (/\s/.test(value)) return false
  try {
    const u = new URL(value)
    return u.protocol === 'https:' && u.hostname.length > 0
  } catch { return false }
}

const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex')

// Hidden-input prompt (works in a real terminal only)
function ask(question, { hidden = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) return reject(new Error('Run this in an interactive terminal (credentials are prompted).'))
    const stdin = process.stdin
    process.stdout.write(question)
    let value = ''
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    const onData = ch => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') {
          stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData)
          process.stdout.write('\n'); return resolve(value)
        }
        if (c === '\u0003') { stdin.setRawMode(false); process.stdout.write('\n'); return reject(new Error('Cancelled')) }
        if (c === '\u007f' || c === '\b') { value = value.slice(0, -1); continue }
        value += c
        if (!hidden) process.stdout.write(c)
      }
    }
    stdin.on('data', onData)
  })
}

async function promptCredentials() {
  const email = (await ask('Admin email: ')).trim()
  const password = await ask('Admin password (hidden): ', { hidden: true })
  return { email, password }
}

// Logs in with the existing login action; returns the JWT (memory only)
async function loginAsAdmin(actions, getCredentials) {
  const { email, password } = await getCredentials()
  const { status, data } = await postJson(actions.login, { email, password })
  if (status !== 200 || typeof data?.token !== 'string') {
    throw new Error(`Login failed (HTTP ${status}). Check the admin email and password.`)
  }
  return data.token
}

// Changes ONLY imageUrl, through the existing admin-protected updateProduct action
async function setImageUrl(actions, token, productId, imageUrl) {
  const { status, data } = await postJson(
    actions.updateProduct,
    { productId, updates: { imageUrl } },
    { 'x-customer-token': `Bearer ${token}` }
  )
  if (status !== 200 || data?.success !== true) {
    throw new Error(`updateProduct ${productId} failed (HTTP ${status}${data?.error ? ': ' + data.error : ''})`)
  }
}

// Read one product back (public getProductDetails)
async function readProduct(actions, productId) {
  const { status, data } = await postJson(actions.getProductDetails, { productId })
  if (status !== 200 || !data?.product) throw new Error(`getProductDetails ${productId} failed (HTTP ${status})`)
  return data.product
}

module.exports = {
  ROOT, BACKUP_FILE, MAP_FILE, PRODUCT_IDS, COMPARE_FIELDS,
  loadActions, postJson, fetchAllProducts, loadBackup, loadMap,
  isAcceptedImageUrl, sha256, promptCredentials, loginAsAdmin, setImageUrl, readProduct
}
