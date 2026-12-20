const pool = require('../../config/database')
const { error } = require('./razorpay')

const {transaction}=require('../../config/transaction')

function normalizeItems(items) {
  const lines = new Map()
  for(const item of items) {
    const line = {...item,personalMessage:item.personalMessage || ''}
    const key = JSON.stringify([line.source,line.id,line.personalMessage])
    const existing = lines.get(key)
    if(existing) existing.qty+=line.qty
    else lines.set(key,line)
  }
  const sorted = [...lines.values()].sort((a,b)=>a.source.localeCompare(b.source)||a.id-b.id||a.personalMessage.localeCompare(b.personalMessage))
  const quantities = new Map()
  for(const item of sorted) {
    const key=item.source+':'+item.id
    quantities.set(key,(quantities.get(key)||0)+item.qty)
    if(quantities.get(key)>99) throw error(400,'A maximum of 99 units is allowed per product')
  }
  return sorted
}

function stockLines(items) {
  const quantities=new Map()
  for(const item of items) {
    const key=item.source+':'+item.id
    const existing=quantities.get(key)
    if(existing) existing.qty+=item.qty
    else quantities.set(key,{source:item.source,id:item.id,qty:item.qty})
  }
  return [...quantities.values()].sort((a,b)=>a.source.localeCompare(b.source)||a.id-b.id)
}

async function quote(client, items, address, lock=false) {
  const products = new Map()
  for(const line of stockLines(items)) {
    const {rows}=await client.query('SELECT * FROM shop_products WHERE source=$1 AND id=$2'+(lock?' FOR UPDATE':''),[line.source,line.id])
    const product=rows[0]
    if(!product?.active || product.stock_on_hand-product.stock_reserved<line.qty) throw error(409,'Requested quantity is unavailable for '+(product?.name||'a product'))
    products.set(line.source+':'+line.id,product)
  }
  const {rows}=await client.query('SELECT price_minor FROM shipping_rates WHERE pincode=$1 AND active'+(lock?' FOR SHARE':''),[address.pincode])
  if(!rows.length) throw error(422,'Delivery is currently unavailable for this PIN code')
  const lines=items.map(line=>{
    const product=products.get(line.source+':'+line.id)
    return {...line,name:product.name,priceMinor:product.price_minor,lineTotalMinor:product.price_minor*line.qty}
  })
  const subtotalMinor=lines.reduce((sum,line)=>sum+line.lineTotalMinor,0)
  const shippingMinor=rows[0].price_minor
  const totalMinor=subtotalMinor+shippingMinor
  if(totalMinor>100000000) throw error(400,'Order exceeds the maximum checkout amount')
  return {items:lines,subtotalMinor,shippingMinor,totalMinor,currency:'INR'}
}

async function changeReservation(client, items, action) {
  const changes={
    reserve:'stock_reserved=stock_reserved+$3',
    release:'stock_reserved=stock_reserved-$3',
    consume:'stock_reserved=stock_reserved-$3,stock_on_hand=stock_on_hand-$3',
  }
  for(const line of stockLines(items)) {
    const result=await client.query('UPDATE shop_products SET '+changes[action]+',updated_at=now() WHERE source=$1 AND id=$2',[line.source,line.id,line.qty])
    if(result.rowCount!==1) throw Error('Inventory row missing')
  }
}

async function products(source) {
  const {rows}=await pool.query('SELECT * FROM shop_products WHERE active AND source=$1 ORDER BY id',[source])
  return rows.map(product=>({...Object.fromEntries(Object.entries(product.details).filter(([key])=>!['rating','reviews','badge','delivery'].includes(key))),id:product.id,name:product.name,price:product.price_minor/100,
    originalPrice:product.original_price_minor===null?null:product.original_price_minor/100,
    availability:product.stock_on_hand>product.stock_reserved?'instock':'outofstock'}))
}
module.exports={transaction,normalizeItems,stockLines,quote,changeReservation,products}
