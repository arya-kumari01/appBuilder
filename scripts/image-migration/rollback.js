// Restores the ORIGINAL imageUrl values saved by backup.js (updateProduct,
// admin only). Changes ONLY imageUrl (updatedAt changes automatically).
//
//   node scripts/image-migration/rollback.js                dry run
//   node scripts/image-migration/rollback.js --apply        restore all 12
//   node scripts/image-migration/rollback.js --apply --only MUG005
const lib = require('./lib')

async function run({ argv = process.argv.slice(2), log = console.log, getCredentials = lib.promptCredentials } = {}) {
  const apply = argv.includes('--apply')
  const onlyArg = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null
  const targets = onlyArg ? onlyArg.split(',').map(s => s.trim()) : lib.PRODUCT_IDS

  for (const id of targets) if (!lib.PRODUCT_IDS.includes(id)) throw new Error(`Unknown product: ${id}`)

  const actions = lib.loadActions()
  const backup = lib.loadBackup()

  for (const id of targets) {
    if (!lib.isAcceptedImageUrl(backup.imageUrls[id])) {
      throw new Error(`${id}: backed-up value "${backup.imageUrls[id]}" would be rejected by updateProduct.`)
    }
  }

  log(apply ? 'MODE: APPLY ROLLBACK' : 'MODE: DRY RUN (nothing will be written)')

  const current = Object.fromEntries((await lib.fetchAllProducts(actions)).map(p => [p.productId, p]))
  const plan = []
  for (const id of targets) {
    if (!current[id]) throw new Error(`${id}: product not found`)
    const to = backup.imageUrls[id]
    plan.push(current[id].imageUrl === to
      ? { id, action: 'skip (already original)' }
      : { id, action: 'restore', from: current[id].imageUrl, to })
  }

  log('Plan:')
  for (const p of plan) log(`  ${p.id}  ${p.action}${p.to ? `\n      ${p.from}\n   -> ${p.to}` : ''}`)

  if (!apply) { log('Dry run complete. Add --apply to restore.'); return { plan, restored: [] } }

  const token = await lib.loginAsAdmin(actions, getCredentials)
  const restored = []
  for (const p of plan.filter(x => x.action === 'restore')) {
    await lib.setImageUrl(actions, token, p.id, p.to)
    const after = await lib.readProduct(actions, p.id)
    if (after.imageUrl !== p.to) throw new Error(`${p.id}: imageUrl not restored as expected`)
    restored.push(p.id)
    log(`  restored ${p.id}`)
  }
  log(`Done. Restored ${restored.length} product(s).`)
  return { plan, restored }
}

module.exports = { run }
if (require.main === module) run().catch(e => { console.error('ERROR:', e.message); process.exit(1) })
