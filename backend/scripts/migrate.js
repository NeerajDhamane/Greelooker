const fs = require('node:fs')
const path = require('node:path')
const pool = require('../src/config/database')
const catalog = require('../../ai/data/plants.json')

async function migrate() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(624103)')
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now())')
    const { rows } = await client.query('SELECT version FROM schema_migrations')
    const applied = new Set(rows.map(row => row.version))
    const migrations = [ ['001', 'schema.sql'], ['002', 'migrations/002-ai-foundation.sql'], ['004', 'migrations/004-feedback.sql'] ]
    for (const [version, file] of migrations) {
      if (applied.has(version)) continue
      await client.query(fs.readFileSync(path.join(__dirname, '../db', file), 'utf8'))
      await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [version])
    }
    if (!applied.has('003-catalog')) {
      for (const facts of catalog) {
        const existing = await client.query('SELECT id FROM plants WHERE lower(scientific_name) = lower($1) OR lower(name) = lower($2) ORDER BY id LIMIT 1', [facts.scientific_name, facts.name])
        let id = existing.rows[0]?.id
        if (!id) {
          const inserted = await client.query(`INSERT INTO plants (name, scientific_name, category, emoji, water_freq, sunlight)
            VALUES ($1,$2,$3,'🌿',$4,$5) RETURNING id`, [facts.scientific_name, facts.scientific_name, facts.category, facts.water_requirement.slice(0,100), facts.sun_requirement.slice(0,100)])
          id = inserted.rows[0].id
        }
        await client.query('INSERT INTO plant_knowledge (source_key, scientific_name, facts, plant_id) VALUES ($1,$2,$3,$4)', [facts.url, facts.scientific_name, JSON.stringify(facts), id])
      }
      await client.query("INSERT INTO schema_migrations(version) VALUES ('003-catalog')")
    }
    if (!applied.has('005-acquisition')) {
      await client.query(fs.readFileSync(path.join(__dirname, '../db/migrations/005-acquisition.sql'), 'utf8'))
      await client.query("INSERT INTO schema_migrations(version) VALUES ('005-acquisition')")
    }
    if (!applied.has('006-commerce')) {
      await client.query(fs.readFileSync(path.join(__dirname, '../db/migrations/006-commerce.sql'), 'utf8'))
      const products = require('../db/shop-catalog.json')
      for (const product of products) {
        await client.query(`INSERT INTO shop_products(source,id,name,price_minor,original_price_minor,details)
          VALUES ($1,$2,$3,$4,$5,$6)`, [product.source,product.id,product.name,product.priceMinor,product.originalPriceMinor,JSON.stringify(product.details)])
      }
      await client.query("INSERT INTO schema_migrations(version) VALUES ('006-commerce')")
    }
    if (!applied.has('007-admin')) {
      await client.query(fs.readFileSync(path.join(__dirname, '../db/migrations/007-admin.sql'), 'utf8'))
      await client.query("INSERT INTO schema_migrations(version) VALUES ('007-admin')")
    }
    if (!applied.has('008-notifications')) {
      await client.query(fs.readFileSync(path.join(__dirname, '../db/migrations/008-notifications.sql'), 'utf8'))
      await client.query("INSERT INTO schema_migrations(version) VALUES ('008-notifications')")
    }
    if (!applied.has('009-care-management')) {
      await client.query(fs.readFileSync(path.join(__dirname, '../db/migrations/009-care-management.sql'), 'utf8'))
      await client.query("INSERT INTO schema_migrations(version) VALUES ('009-care-management')")
    }
    if (!applied.has('010-launch')) {
      await client.query(fs.readFileSync(path.join(__dirname, '../db/migrations/010-launch.sql'), 'utf8'))
      await client.query("INSERT INTO schema_migrations(version) VALUES ('010-launch')")
    }
    if (!applied.has('011-ai-consent')) {
      await client.query(fs.readFileSync(path.join(__dirname, '../db/migrations/011-ai-consent.sql'), 'utf8'))
      await client.query("INSERT INTO schema_migrations(version) VALUES ('011-ai-consent')")
    }
    if (!applied.has('012-rate-limits')) {
      await client.query(fs.readFileSync(path.join(__dirname, '../db/migrations/012-rate-limits.sql'), 'utf8'))
      await client.query("INSERT INTO schema_migrations(version) VALUES ('012-rate-limits')")
    }
    await client.query('COMMIT')
    console.log('Database migrations applied.')
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('Migration failed:', error.message)
    process.exitCode = 1
  } finally {
    client.release()
    await pool.end()
  }
}

migrate().catch(error => { console.error('Migration connection failed:', error.message); process.exitCode = 1 })
