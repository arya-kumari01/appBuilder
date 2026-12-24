// Points MUG001-MUG012 at their verified HTTPS image URLs (updateProduct,
// admin only). Changes ONLY imageUrl (updatedAt changes automatically).
//
//   node scripts/image-migration/migrate.js                  dry run: checks everything, writes nothing
//   node scripts/image-migration/migrate.js --apply --only MUG005   canary: one product
//   node scripts/image-migration/migrate.js --apply          all 12 (skips ones already migrated)
//
// Options: --only MUGxxx[,MUGyyy]   --skip-url-check (tests only)
const fs = require('node:fs')
const path = require('node:path')
const lib = require('./lib')

async function verifyUrl(id, entry, log) {
  if (!lib.isAcceptedImageUrl(entry.url) || !entry.url.startsWith('https://')) {
    throw new Error(`${id}: not a valid https image URL`)
  }
  const res = await fetch(entry.url)
  if (res.status !== 200) throw new Error(`${id}: URL returned HTTP ${res.status}`)
  const type = res.headers.get('content-type') || ''
  if (!type.startsWith('image/jpeg')) throw new Error(`${id}: unexpected content-type "${type}"`)
  const bytes = Buffer.from(await res.arrayBuffer())
  if (bytes.subarray(0, 3).toString('hex') !== 'ffd8ff') throw new Error(`${id}: response is not a JPEG`)
  const localPath = path.join(lib.ROOT, entry.localFile)
  if (!fs.existsSync(localPath)) {
    // The original local JPGs were removed after the EDS migration (still in git history).
    log(`  ok  ${id}  ${Math.round(bytes.length / 1024)} KB  valid JPEG (local copy removed, byte comparison skipped)${res.redirected ? '  (via redirect)' : ''}`)
    return
  }
  const local = fs.readFileSync(localPath)
  if (lib.sha256(bytes) !== lib.sha256(local)) throw new Error(`${id}: live image differs from ${entry.localFile}`)
  log(`  ok  ${id}  ${Math.round(bytes.length / 1024)} KB  identical to local file${res.redirected ? '  (via redirect)' : ''}`)
}

async function run({ argv = process.argv.slice(2), log = console.log, getCredentials = lib.promptCredentials } = {}) {
  const apply = argv.includes('--apply')
  const skipUrlCheck = argv.includes('--skip-url-check')
  const onlyArg = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null
  const targets = onlyArg ? onlyArg.split(',').map(s => s.trim()) : lib.PRODUCT_IDS

  for (const id of targets) if (!lib.PRODUCT_IDS.includes(id)) throw new Error(`Unknown product: ${id}`)

  const actions = lib.loadActions()
  const backup = lib.loadBackup()
  const map = lib.loadMap()

  log(apply ? 'MODE: APPLY (will update records)' : 'MODE: DRY RUN (nothing will be written)')

  // 1. Every target URL must be verified before anything is changed
  if (skipUrlCheck) {
    log('URL check SKIPPED (--skip-url-check)')
  } else {
    log('Verifying image URLs...')
    for (const id of targets) await verifyUrl(id, map[id], log)
  }

  // 2. Current records must still match the backup (no surprises)
  const current = Object.fromEntries((await lib.fetchAllProducts(actions)).map(p => [p.productId, p]))
  const plan = []
  for (const id of targets) {
    const cur = current[id]
    if (!cur) throw new Error(`${id}: product not found`)
    for (const f of lib.COMPARE_FIELDS) {
      if (cur[f] !== backup.snapshot[id][f]) throw new Error(`${id}: ${f} changed since the backup. Re-run backup or investigate.`)
    }
    // Recognised states: already on the target, the original legacy value
    // (from the backup), or the previous Parcel-hashed URL. Anything else aborts.
    if (cur.imageUrl === map[id].url) plan.push({ id, action: 'skip (already on target URL)' })
    else if (cur.imageUrl === backup.imageUrls[id]) plan.push({ id, action: 'update  [from original legacy path]', update: true, from: cur.imageUrl, to: map[id].url })
    else if (map[id].previousUrl && cur.imageUrl === map[id].previousUrl) plan.push({ id, action: 'update  [from previous Parcel-hashed URL]', update: true, from: cur.imageUrl, to: map[id].url })
    else throw new Error(`${id}: imageUrl is "${cur.imageUrl}", which is not the original, the previous URL or the target. Aborting.`)
  }

  log('Plan:')
  for (const p of plan) log(`  ${p.id}  ${p.action}${p.to ? `\n      ${p.from}\n   -> ${p.to}` : ''}`)

  if (!apply) { log('Dry run complete. Add --apply to write (try --only MUG005 first).'); return { plan, applied: [] } }

  // 3. Apply, one product at a time, verifying each by reading it back
  const token = await lib.loginAsAdmin(actions, getCredentials)
  const applied = []
  for (const p of plan.filter(x => x.update)) {
    await lib.setImageUrl(actions, token, p.id, p.to)
    const after = await lib.readProduct(actions, p.id)
    if (after.imageUrl !== p.to) throw new Error(`${p.id}: imageUrl not updated as expected`)
    for (const f of lib.COMPARE_FIELDS) {
      if (after[f] !== backup.snapshot[p.id][f]) throw new Error(`${p.id}: ${f} changed unexpectedly. STOP and run rollback.js.`)
    }
    applied.push(p.id)
    log(`  updated ${p.id}`)
  }
  log(`Done. Updated ${applied.length} product(s). To undo: node scripts/image-migration/rollback.js --apply`)
  return { plan, applied }
}

module.exports = { run }
if (require.main === module) run().catch(e => { console.error('ERROR:', e.message); process.exit(1) })
