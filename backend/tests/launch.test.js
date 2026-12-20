const assert=require('node:assert/strict')
const {test}=require('node:test')
const {getDatabaseConfig}=require('../src/config/database-config')

test('production PostgreSQL verifies server certificates by default',()=>{
  const config=getDatabaseConfig({NODE_ENV:'production',DATABASE_URL:'postgresql://test:sample@db.example.com/db'})
  assert.equal(config.ssl.rejectUnauthorized,true)
  assert.equal(config.max,10)
  assert.throws(()=>getDatabaseConfig({NODE_ENV:'production',DB_SSL_MODE:'disable'}),/Production databases/)
  assert.throws(()=>getDatabaseConfig({NODE_ENV:'production',DATABASE_URL:'postgresql://test:sample@db.example.com/db?sslmode=disable'}),/database TLS/)
  assert.throws(()=>getDatabaseConfig({NODE_ENV:'production',DATABASE_URL:'postgresql://test:sample@db.example.com/db',DB_POOL_MAX:'1000'}),/DB_POOL_MAX/)
})

test('Render private self-signed TLS cannot be selected for arbitrary hosts',()=>{
  const base={NODE_ENV:'production',DB_SSL_MODE:'render-private',RENDER:'true'}
  assert.equal(getDatabaseConfig({...base,DATABASE_URL:'postgresql://test:sample@dpg-abcdef123-a/db'}).ssl.rejectUnauthorized,false)
  assert.throws(()=>getDatabaseConfig({...base,DATABASE_URL:'postgresql://test:sample@public.example.com/db'}),/internal database hosts/)
  assert.throws(()=>getDatabaseConfig({...base,RENDER:'false',DATABASE_URL:'postgresql://test:sample@dpg-abcdef123-a/db'}),/internal database hosts/)
})

test('bcrypt password validation rejects truncation after 72 UTF-8 bytes',()=>{
  const {registerSchema,resetPasswordSchema}=require('../src/modules/auth/auth.validators')
  const password='あ'.repeat(25)
  assert.equal(registerSchema.safeParse({name:'A',phone:'9876543210',password,confirmPassword:password}).success,false)
  assert.equal(resetPasswordSchema.safeParse({token:'token',password,confirmPassword:password}).success,false)
})
