// READ-ONLY. Saves the current imageUrl (and a snapshot of the other fields)
// of all 12 products to backup-imageUrls.json. Changes nothing in the database.
//   node scripts/image-migration/backup.js [--force]
const fs = require('node:fs')
const lib = require('./lib')

async function run({ argv = process.argv.slice(2), log = console.log } = {}) {
  const force = argv.includes('--force')

  if (fs.existsSync(lib.BACKUP_FILE) && !force) {
    throw new Error('A backup already exists and will not be overwritten. Delete it or use --force.')
  }

  const actions = lib.loadActions()
  const products = await lib.fetchAllProducts(actions)
  const byId = Object.fromEntries(products.map(p => [p.productId, p]))

  const missing = lib.PRODUCT_IDS.filter(id => !byId[id])
  if (missing.length) throw new Error('Products not found: ' + missing.join(', '))

  const imageUrls = {}
  const snapshot = {}
  for (const id of lib.PRODUCT_IDS) {
    const p = byId[id]
    imageUrls[id] = p.imageUrl
    snapshot[id] = Object.fromEntries(lib.COMPARE_FIELDS.map(f => [f, p[f]]))
  }

  fs.writeFileSync(lib.BACKUP_FILE, JSON.stringify({
    createdAt: new Date().toISOString(),
    source: 'getProducts (read-only)',
    imageUrls,
    snapshot
  }, null, 2) + '\n')

  log(`Backup written: ${lib.BACKUP_FILE}`)
  for (const id of lib.PRODUCT_IDS) log(`  ${id}  ${imageUrls[id]}`)
  return { imageUrls }
}

module.exports = { run }
if (require.main === module) run().catch(e => { console.error('ERROR:', e.message); process.exit(1) })
