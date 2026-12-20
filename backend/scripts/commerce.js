const pool=require('../src/config/database')
const admin=require('../src/modules/admin/admin.service')
const {reconcile,refresh,resolveReview}=require('../src/modules/orders/order-service')

const [command,...args]=process.argv.slice(2)
const integer=(value,min,max)=>{
  if(!/^\d+$/.test(value||'')||Number(value)<min||Number(value)>max)throw Error('Invalid numeric value')
  return Number(value)
}
const sku=(source,id)=>{
  if(!['accessories','gifting'].includes(source))throw Error('Invalid product source')
  return [source,integer(id,1,2147483647)]
}
async function run() {
  if(command==='list') {
    const {rows}=await pool.query('SELECT source,id,name,price_minor,stock_on_hand,stock_reserved,active FROM shop_products ORDER BY source,id')
    console.table(rows)
    return
  }
  if(command==='stock') {
    const [source,id,quantity,...reasonParts]=args
    const [productSource,productId]=sku(source,id)
    const stock=integer(quantity,0,1000000)
    const reason=reasonParts.join(' ').trim()
    if(!reason||reason.length>300)throw Error('A stock adjustment reason is required (max 300 characters)')
    await admin.updateProduct(null,productSource,productId,{stockOnHand:stock,reason})
    return
  }
  if(command==='price') {
    const [source,id,minor]=args
    const [productSource,productId]=sku(source,id)
    const price=integer(minor,100,100000000)
    await admin.updateProduct(null,productSource,productId,{priceMinor:price,reason:'Operator price adjustment'})
    return
  }
  if(command==='shipping') {
    const [pincode,minor]=args
    if(!/^[1-9]\d{5}$/.test(pincode||''))throw Error('Invalid Indian PIN code')
    const price=integer(minor,0,100000000)
    await admin.updateShipping(null,pincode,{priceMinor:price,active:true})
    return
  }
  if(command==='shipping-disable') {
    if(!/^[1-9]\d{5}$/.test(args[0]||''))throw Error('Invalid Indian PIN code')
    await admin.updateShipping(null,args[0],{active:false})
    return
  }
  if(command==='orders') {
    const {rows}=await pool.query('SELECT id,status,total_minor,currency,gateway_mode,created_at,paid_at FROM orders ORDER BY id DESC LIMIT 100')
    console.table(rows)
    return
  }
  if(command==='order') {
    const id=integer(args[0],1,2147483647)
    const {rows}=await pool.query('SELECT id,status,items,address,total_minor,currency,gateway_mode,gateway_order_id,gateway_payment_id,gateway_refund_id,reservation_active,created_at,paid_at FROM orders WHERE id=$1',[id])
    if(!rows.length)throw Error('Order not found')
    console.log(JSON.stringify(rows[0],null,2))
    return
  }
  if(command==='fulfil') {
    const id=integer(args[0],1,2147483647),status=args[1]
    await admin.fulfil(null,id,status)
    return
  }
  if(command==='reconcile'||command==='resolve-review') {
    if(command==='reconcile'&&!args.length)return reconcile()
    const id=integer(args[0],1,2147483647)
    const {rows}=await pool.query('SELECT user_id FROM orders WHERE id=$1',[id])
    if(!rows.length)throw Error('Order not found')
    const row=command==='resolve-review'?await resolveReview(id,rows[0].user_id):await refresh(id,rows[0].user_id)
    console.log('Order',row.id,row.status)
    return
  }
  throw Error('Commands: list | stock SOURCE ID QUANTITY REASON | price SOURCE ID PAISE | shipping PIN PAISE | shipping-disable PIN | orders | order ID | fulfil ID shipped|delivered | reconcile [ID] | resolve-review ID')
}
run().catch(error=>{console.error(error.message);process.exitCode=1}).finally(()=>pool.end())
