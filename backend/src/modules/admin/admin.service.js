const pool=require('../../config/database')
const {transaction}=require('../orders/inventory')
const {error}=require('../orders/razorpay')
const {refresh,resolveReview}=require('../orders/order-service')
const {notifyOrder}=require('../notifications/notification.service')

async function audit(client,actor,action,resource,id,details={}) {
  await client.query('INSERT INTO admin_activity(actor_user_id,action,resource,resource_id,details) VALUES ($1,$2,$3,$4,$5)',[actor??null,action,resource,String(id),JSON.stringify(details)])
}
async function inventoryList() {
  const {rows}=await pool.query(`SELECT source,id,name,price_minor AS "priceMinor",original_price_minor AS "originalPriceMinor",
    stock_on_hand AS "stockOnHand",stock_reserved AS "stockReserved",active,updated_at::text AS version
    FROM shop_products ORDER BY source,id`)
  return rows
}
async function updateProduct(actor,source,id,changes) {
  return transaction(async client=>{
    const row=(await client.query('SELECT *,updated_at::text AS version FROM shop_products WHERE source=$1 AND id=$2 FOR UPDATE',[source,id])).rows[0]
    if(!row)throw error(404,'Product not found')
    if(changes.version!==undefined&&changes.version!==row.version)throw error(409,'Product changed. Refresh inventory and try again.')
    const stock=changes.stockOnHand??row.stock_on_hand
    const price=changes.priceMinor??row.price_minor
    const active=changes.active??row.active
    if(stock<row.stock_reserved)throw error(409,'Stock cannot be below reserved quantity')
    if(stock!==row.stock_on_hand)await client.query('INSERT INTO commerce_inventory_log(source,product_id,old_stock,new_stock,reason) VALUES ($1,$2,$3,$4,$5)',[source,id,row.stock_on_hand,stock,changes.reason])
    const updated=(await client.query(`UPDATE shop_products SET stock_on_hand=$3,price_minor=$4,active=$5,
      original_price_minor=CASE WHEN price_minor<>$4 THEN NULL ELSE original_price_minor END,updated_at=now()
      WHERE source=$1 AND id=$2 RETURNING source,id,name,price_minor AS "priceMinor",original_price_minor AS "originalPriceMinor",
      stock_on_hand AS "stockOnHand",stock_reserved AS "stockReserved",active,updated_at::text AS version`,[source,id,stock,price,active])).rows[0]
    await audit(client,actor,'product.update','product',source+':'+id,{
      previous:{stock:row.stock_on_hand,priceMinor:row.price_minor,active:row.active},
      current:{stock,priceMinor:price,active},reason:changes.reason,
    })
    return updated
  })
}
async function shippingList(after='',search='') {
  const {rows}=await pool.query(`SELECT pincode,price_minor AS "priceMinor",active,updated_at::text AS version
    FROM shipping_rates WHERE pincode>$1 AND pincode LIKE $2 ORDER BY pincode LIMIT 51`,[after,search+'%'])
  return {rates:rows.slice(0,50),next:rows.length>50?rows[49].pincode:null}
}
async function updateShipping(actor,pincode,changes) {
  return transaction(async client=>{
    await client.query('SELECT pg_advisory_xact_lock(824002,$1)',[Number(pincode)])
    const row=(await client.query('SELECT *,updated_at::text AS version FROM shipping_rates WHERE pincode=$1 FOR UPDATE',[pincode])).rows[0]
    if(changes.version!==undefined&&(row?.version??null)!==changes.version)throw error(409,'Delivery rate changed. Refresh and try again.')
    if(!row&&changes.priceMinor===undefined)throw error(404,'Delivery rate not found')
    const price=changes.priceMinor??row.price_minor
    const active=changes.active??row?.active??true
    const {rows}=await client.query(`INSERT INTO shipping_rates(pincode,price_minor,active) VALUES ($1,$2,$3)
      ON CONFLICT(pincode) DO UPDATE SET price_minor=EXCLUDED.price_minor,active=EXCLUDED.active,updated_at=now()
      RETURNING pincode,price_minor AS "priceMinor",active,updated_at::text AS version`,[pincode,price,active])
    await audit(client,actor,'shipping.update','shipping',pincode,{previous:row?{priceMinor:row.price_minor,active:row.active}:null,current:{priceMinor:price,active}})
    return rows[0]
  })
}
const orderFields=`o.id,o.status,o.total_minor AS "totalMinor",o.currency,o.gateway_mode AS "paymentMode",
  o.created_at AS "createdAt",o.paid_at AS "paidAt",u.name AS "customerName"`
async function listOrders(before,status) {
  const {rows}=await pool.query(`SELECT ${orderFields} FROM orders o JOIN users u ON u.id=o.user_id
    WHERE ($1::integer IS NULL OR o.id<$1) AND ($2::text IS NULL OR o.status=$2) ORDER BY o.id DESC LIMIT 51`,[before??null,status??null])
  return {orders:rows.slice(0,50),next:rows.length>50?rows[49].id:null}
}
async function orderDetail(id) {
  const {rows}=await pool.query(`SELECT ${orderFields},o.user_id AS "userId",o.items,o.address,
    o.gateway_order_id AS "gatewayOrderId",o.gateway_payment_id AS "gatewayPaymentId",o.gateway_refund_id AS "gatewayRefundId",
    o.reservation_active AS "reservationActive",o.total AS "historicalTotal",o.shipping_minor AS "shippingMinor"
    FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=$1`,[id])
  if(!rows.length)throw error(404,'Order not found')
  return rows[0]
}
async function fulfil(actor,id,status) {
  const previous={shipped:'paid',delivered:'shipped'}[status]
  if(!previous)throw error(400,'Invalid fulfilment status')
  await transaction(async client=>{
    const {rows}=await client.query("UPDATE orders SET status=$2,updated_at=now() WHERE id=$1 AND status=$3 AND gateway_mode='live' RETURNING *",[id,status,previous])
    if(!rows.length)throw error(409,'Only paid live orders can be shipped and shipped orders delivered')
    await notifyOrder(client,rows[0],status)
    await audit(client,actor,'order.fulfil','order',id,{previous,status})
  })
  return orderDetail(id)
}
async function reconcileOrder(actor,id,review=false) {
  const original=await orderDetail(id)
  const updated=review?await resolveReview(id,original.userId):await refresh(id,original.userId)
  await audit(pool,actor,review?'order.resolve-review':'order.reconcile','order',id,{previous:original.status,status:updated.status})
  return orderDetail(id)
}
const leadTables={commercial:'commercial_enquiries',gifting:'gifting_enquiries'}
async function listLeads(kind,before,status) {
  const table=Object.hasOwn(leadTables,kind)?leadTables[kind]:null
  if(!table)throw error(400,'Invalid enquiry type')
  const {rows}=await pool.query(`SELECT e.*,u.name AS "customerName",u.phone AS "customerPhone"
    FROM ${table} e LEFT JOIN users u ON u.id=e.user_id
    WHERE ($1::integer IS NULL OR e.id<$1) AND ($2::text IS NULL OR e.status=$2)
    ORDER BY e.id DESC LIMIT 51`,[before??null,status??null])
  return {leads:rows.slice(0,50),next:rows.length>50?rows[49].id:null}
}
async function updateLead(actor,kind,id,status,expectedStatus) {
  const table=Object.hasOwn(leadTables,kind)?leadTables[kind]:null
  if(!table)throw error(400,'Invalid enquiry type')
  return transaction(async client=>{
    const row=(await client.query(`UPDATE ${table} SET status=$2 WHERE id=$1 AND status=$3 RETURNING *`,[id,status,expectedStatus])).rows[0]
    if(!row)throw error(409,'Enquiry changed or no longer exists')
    await audit(client,actor,'enquiry.update',kind,id,{previous:expectedStatus,status})
    return row
  })
}
async function summary() {
  const {rows}=await pool.query(`SELECT
    (SELECT count(*)::int FROM shop_products WHERE active AND stock_on_hand=stock_reserved) AS "outOfStock",
    (SELECT count(*)::int FROM orders WHERE status='paid' AND gateway_mode='live') AS "awaitingShipment",
    (SELECT count(*)::int FROM shipping_rates WHERE active) AS "serviceablePins",
    (SELECT count(*)::int FROM orders WHERE status IN ('payment_review','refund_pending')) AS "paymentAttention",
    (SELECT count(*)::int FROM notification_outbox WHERE status IN ('failed','uncertain')) AS "notificationAttention",
    ((SELECT count(*) FROM commercial_enquiries WHERE status='new')+(SELECT count(*) FROM gifting_enquiries WHERE status='new'))::int AS "newEnquiries"`)
  return rows[0]
}
async function listNotifications(status) {
  const {rows}=await pool.query(`SELECT id,kind,status,attempts,provider,provider_message_id AS "providerId",last_error_code AS "errorCode",
    created_at AS "createdAt",updated_at AS "updatedAt"
    FROM notification_outbox WHERE ($1::text IS NULL OR status=$1) ORDER BY created_at DESC,id DESC LIMIT 100`,[status??null])
  const counts=(await pool.query('SELECT status,count(*)::int AS count FROM notification_outbox GROUP BY status ORDER BY status')).rows
  return {jobs:rows,counts}
}
async function setRole(id,role) {
  return transaction(async client=>{
    const row=(await client.query('SELECT id,role FROM users WHERE id=$1 FOR UPDATE',[id])).rows[0]
    if(!row)throw error(404,'User not found')
    await client.query('UPDATE users SET role=$2,session_version=session_version+1 WHERE id=$1',[id,role])
    await audit(client,null,'role.update','user',id,{previous:row.role,role})
    return {id,role}
  })
}

module.exports={audit,inventoryList,updateProduct,shippingList,updateShipping,listOrders,orderDetail,fulfil,reconcileOrder,listLeads,updateLead,summary,listNotifications,setRole}
