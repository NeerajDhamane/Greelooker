const pool = require('../../config/database')
const { createHash, randomUUID } = require('node:crypto')
const gateway = require('./razorpay')
const {transaction,normalizeItems,quote,changeReservation} = require('./inventory')
const {error}=gateway
const {notifyOrder}=require('../notifications/notification.service')

const RESERVATION_MINUTES=30
const validId=id=>/^\d+$/.test(String(id))&&Number(id)>0&&Number(id)<=2147483647

function publicOrder(row) {
  return {
    id:row.id,status:row.status,items:row.items,subtotalMinor:row.subtotal_minor,
    shippingMinor:row.shipping_minor,totalMinor:row.total_minor,currency:row.currency,paymentMode:row.gateway_mode,
    legacyTotal:row.checkout_key?null:row.total,address:row.address,expiresAt:row.expires_at,
    createdAt:row.created_at,paidAt:row.paid_at,
  }
}

async function owned(id,userId,client=pool,lock=false) {
  if(!validId(id))throw error(400,'Invalid order')
  const {rows}=await client.query('SELECT * FROM orders WHERE id=$1 AND user_id=$2'+(lock?' FOR UPDATE':''),[id,userId])
  if(!rows.length)throw error(404,'Order not found')
  return rows[0]
}

async function reserve(userId,input) {
  const {mode}=gateway.requireConfig()
  const items=normalizeItems(input.items)
  const requestHash=createHash('sha256').update(JSON.stringify({items,address:input.address,expectedTotalMinor:input.expectedTotalMinor})).digest('hex')
  return transaction(async client=>{
    // Serialize retries for the same customer, then lock inventory in stable SKU order.
    await client.query('SELECT pg_advisory_xact_lock(824001,$1)',[userId])
    const previous=(await client.query('SELECT * FROM orders WHERE user_id=$1 AND checkout_key=$2',[userId,input.checkoutKey])).rows[0]
    if(previous) {
      if(previous.request_hash!==requestHash || previous.gateway_mode!==mode)throw error(409,'Checkout details changed. Request a new quote.')
      return previous
    }
    const existing=(await client.query("SELECT id FROM orders WHERE user_id=$1 AND status='pending_payment' AND reservation_active LIMIT 1",[userId])).rows[0]
    if(existing)throw error(409,'You have a pending order. Open My Orders to complete or cancel it.')
    const priced=await quote(client,items,input.address,true)
    if(priced.totalMinor!==input.expectedTotalMinor)throw error(409,'Price or shipping changed. Request a new quote.')
    await changeReservation(client,priced.items,'reserve')
    const type=new Set(items.map(item=>item.source)).size>1?'mixed':items[0].source
    const {rows}=await client.query(`INSERT INTO orders(user_id,items,total,type,status,checkout_key,request_hash,address,
      subtotal_minor,shipping_minor,total_minor,currency,gateway_mode,receipt,expires_at,reservation_active)
      VALUES ($1,$2,$3,$4,'pending_payment',$5,$6,$7,$8,$9,$10,'INR',$11,$12,now()+$13*interval '1 minute',true) RETURNING *`,
    [userId,JSON.stringify(priced.items),priced.totalMinor/100,type,input.checkoutKey,requestHash,JSON.stringify(input.address),
      priced.subtotalMinor,priced.shippingMinor,priced.totalMinor,mode,'gl_'+randomUUID(),RESERVATION_MINUTES])
    return rows[0]
  })
}

async function release(client,row,status) {
  if(row.reservation_active) await changeReservation(client,row.items,'release')
  return (await client.query('UPDATE orders SET status=$2,reservation_active=false,updated_at=now() WHERE id=$1 RETURNING *',[row.id,status])).rows[0]
}

async function paymentSession(id,userId) {
  const config=gateway.requireConfig()
  const existing=await owned(id,userId)
  if(existing.status==='pending_payment'&&existing.gateway_mode!==config.mode)throw error(409,'This order belongs to a different payment environment')
  if(existing.status==='pending_payment'&&existing.gateway_order_id)await syncPayment(existing)
  return transaction(async client=>{
    let row=await owned(id,userId,client,true)
    if(row.status==='pending_payment' && new Date(row.expires_at)<=new Date()) {
      row=await release(client,row,'expired')
    }
    if(row.status!=='pending_payment')return {order:publicOrder(row),payment:null}
    if(row.gateway_mode!==config.mode)throw error(409,'This order belongs to a different payment environment')
    if(!row.gateway_order_id) {
      const gatewayId=await gateway.getOrCreateOrder(row)
      row=(await client.query('UPDATE orders SET gateway_order_id=$2,updated_at=now() WHERE id=$1 RETURNING *',[row.id,gatewayId])).rows[0]
    }
    return {order:publicOrder(row),payment:{key:config.keyId,orderId:row.gateway_order_id,amount:row.total_minor,currency:row.currency}}
  })
}

function validPayment(payment,row) {
  return payment && /^pay_[a-zA-Z0-9]+$/.test(payment.id||'') &&
    payment.order_id===row.gateway_order_id && payment.amount===row.total_minor && payment.currency===row.currency
}

async function applyPayment(payment) {
  if(!payment || !/^order_[a-zA-Z0-9]+$/.test(payment.order_id||'') || payment.status!=='captured' || payment.captured!==true)return null
  const updated=await transaction(async client=>{
    let row=(await client.query('SELECT * FROM orders WHERE gateway_order_id=$1 AND gateway_mode=$2 FOR UPDATE',[payment.order_id,gateway.requireConfig().mode])).rows[0]
    if(!row)return null
    if(!validPayment(payment,row) || (payment.amount_refunded||0)>0 || (row.gateway_payment_id && row.gateway_payment_id!==payment.id)) {
      if(!['paid','shipped','delivered','refunded','refund_pending'].includes(row.status)) {
        row=(await client.query("UPDATE orders SET status='payment_review',updated_at=now() WHERE id=$1 RETURNING *",[row.id])).rows[0]
      }
      return row
    }
    if(row.gateway_payment_id===payment.id) return row
    if(row.status==='pending_payment'&&row.reservation_active) {
      await changeReservation(client,row.items,'consume')
      const paid=(await client.query("UPDATE orders SET status='paid',reservation_active=false,gateway_payment_id=$2,paid_at=now(),updated_at=now() WHERE id=$1 RETURNING *",[row.id,payment.id])).rows[0]
      await notifyOrder(client,paid,'paid')
      return paid
    }
    if(['expired','cancelled'].includes(row.status)) {
      return (await client.query("UPDATE orders SET status='refund_pending',gateway_payment_id=$2,paid_at=now(),updated_at=now() WHERE id=$1 RETURNING *",[row.id,payment.id])).rows[0]
    }
    return row
  })
  if(updated?.status==='refund_pending')await processRefund(updated)
  return updated
}

async function applyRefund(refund) {
  if(!refund || !/^rfnd_[a-zA-Z0-9]+$/.test(refund.id||'') || !/^pay_[a-zA-Z0-9]+$/.test(refund.payment_id||''))return
  await transaction(async client=>{
    const row=(await client.query('SELECT * FROM orders WHERE gateway_payment_id=$1 AND gateway_mode=$2 FOR UPDATE',[refund.payment_id,gateway.requireConfig().mode])).rows[0]
    if(!row || row.status==='refunded')return
    if(row.gateway_refund_id && row.gateway_refund_id!==refund.id)return
    if(refund.amount!==row.total_minor || refund.currency!=='INR') {
      if(refund.status==='processed')await client.query("UPDATE orders SET status='payment_review',updated_at=now() WHERE id=$1",[row.id])
      return
    }
    if(refund.status==='processed') {
      await client.query("UPDATE orders SET status='refunded',gateway_refund_id=$2,updated_at=now() WHERE id=$1",[row.id,refund.id])
      await notifyOrder(client,row,'refunded')
    } else if(row.status==='refund_pending') {
      const status=refund.status==='failed'?'payment_review':'refund_pending'
      await client.query('UPDATE orders SET status=$2,gateway_refund_id=$3,updated_at=now() WHERE id=$1',[row.id,status,refund.id])
    }
  })
}

async function processRefund(row) {
  const refund=row.gateway_refund_id
    ?await gateway.fetchRefund(row.gateway_payment_id,row.gateway_refund_id)
    :await gateway.refundExpired(row)
  if(refund.payment_id!==row.gateway_payment_id || refund.amount!==row.total_minor || refund.currency!=='INR')throw error(503,'Refund requires review')
  await applyRefund(refund)
}

async function verify(id,userId,details) {
  const row=await owned(id,userId)
  const config=gateway.requireConfig()
  if(row.gateway_mode!==config.mode || !row.gateway_order_id || row.gateway_order_id!==details.razorpay_order_id ||
    !gateway.verifySignature(row.gateway_order_id+'|'+details.razorpay_payment_id,details.razorpay_signature,config.keySecret)) {
    throw error(400,'Invalid payment verification')
  }
  const payment=await gateway.fetchPayment(details.razorpay_payment_id)
  if(!validPayment(payment,row) || payment.id!==details.razorpay_payment_id)throw error(409,'Payment details require review')
  await recordProviderPayment(payment)
  return publicOrder(await owned(id,userId))
}

async function applyRefundedPayment(payment) {
  await transaction(async client=>{
    const row=(await client.query('SELECT * FROM orders WHERE gateway_order_id=$1 AND gateway_mode=$2 FOR UPDATE',[payment.order_id,gateway.requireConfig().mode])).rows[0]
    if(!row||!validPayment(payment,row)||row.status==='refunded'||(row.gateway_payment_id&&row.gateway_payment_id!==payment.id))return
    if(row.reservation_active)await changeReservation(client,row.items,'release')
    await client.query("UPDATE orders SET status='refunded',reservation_active=false,gateway_payment_id=$2,updated_at=now() WHERE id=$1",[row.id,payment.id])
    await notifyOrder(client,row,'refunded')
  })
}

async function recordProviderPayment(payment) {
  if(payment?.status==='refunded'&&payment.amount_refunded===payment.amount)await applyRefundedPayment(payment)
  else await applyPayment(payment)
}

async function webhookPayment(eventPayment) {
  if(!eventPayment || !/^pay_[a-zA-Z0-9]+$/.test(eventPayment.id||'') || !/^order_[a-zA-Z0-9]+$/.test(eventPayment.order_id||''))return
  const {rows}=await pool.query('SELECT id FROM orders WHERE gateway_order_id=$1 AND gateway_mode=$2',[eventPayment.order_id,gateway.requireConfig().mode])
  if(!rows.length)return
  const payment=await gateway.fetchPayment(eventPayment.id)
  if(payment.id!==eventPayment.id||payment.order_id!==eventPayment.order_id)throw error(503,'Payment verification failed')
  await recordProviderPayment(payment)
}

async function syncPayment(row) {
  if(row.gateway_mode!==gateway.requireConfig().mode)throw error(409,'This order belongs to a different payment environment')
  if(row.status==='refund_pending') {
    const payment=await gateway.fetchPayment(row.gateway_payment_id)
    if(validPayment(payment,row)&&payment.status==='refunded'&&payment.amount_refunded===row.total_minor)return applyRefundedPayment(payment)
    return processRefund(row)
  }
  if(!row.gateway_order_id)return
  const payments=await gateway.fetchOrderPayments(row.gateway_order_id)
  const captured=payments.find(payment=>payment.status==='captured'&&payment.captured===true)
  if(captured)await applyPayment(captured)
  else {
    const refunded=payments.find(payment=>validPayment(payment,row)&&payment.status==='refunded'&&payment.amount_refunded===row.total_minor)
    if(refunded)await applyRefundedPayment(refunded)
  }
}

async function cancel(id,userId) {
  const original=await owned(id,userId)
  if(original.status==='pending_payment' && original.gateway_order_id)await syncPayment(original)
  return transaction(async client=>{
    const row=await owned(id,userId,client,true)
    if(row.status!=='pending_payment')return publicOrder(row)
    return publicOrder(await release(client,row,'cancelled'))
  })
}

async function refresh(id,userId) {
  const row=await owned(id,userId)
  if(['pending_payment','expired','cancelled','refund_pending','payment_review'].includes(row.status))await syncPayment(row)
  return publicOrder(await owned(id,userId))
}

// Operator-only recovery after the gateway confirms that no money is held.
async function resolveReview(id,userId) {
  const original=await owned(id,userId)
  if(original.status!=='payment_review'||!original.gateway_order_id||original.gateway_mode!==gateway.requireConfig().mode)throw error(409,'Order is not eligible for review resolution')
  const payments=await gateway.fetchOrderPayments(original.gateway_order_id)
  const fullyRefunded=payment=>payment.status==='refunded'&&payment.amount_refunded===payment.amount
  if(payments.some(payment=>['authorized','captured'].includes(payment.status)&&!fullyRefunded(payment)))throw error(409,'Resolve the outstanding payment or refund in Razorpay before closing the review')
  return transaction(async client=>{
    const row=await owned(id,userId,client,true)
    if(row.status!=='payment_review')throw error(409,'The order status changed during review')
    if(row.gateway_payment_id&&!payments.some(payment=>payment.id===row.gateway_payment_id&&fullyRefunded(payment)))throw error(409,'The recorded payment has not been fully refunded')
    const status=payments.some(fullyRefunded)?'refunded':'cancelled'
    const updated=await release(client,row,status)
    if(status==='refunded')await notifyOrder(client,updated,status)
    return publicOrder(updated)
  })
}

async function reconcile() {
  const config=gateway.requireConfig()
  const {rows}=await pool.query(`SELECT * FROM orders WHERE gateway_mode=$1 AND (
    (status='pending_payment' AND (expires_at<=now() OR gateway_order_id IS NOT NULL))
    OR status='refund_pending'
    OR (status IN ('expired','cancelled') AND gateway_order_id IS NOT NULL AND created_at>now()-interval '7 days'))
    ORDER BY payment_checked_at NULLS FIRST,id LIMIT 25`,[config.mode])
  for(const row of rows) {
    try {
      await pool.query('UPDATE orders SET payment_checked_at=now() WHERE id=$1',[row.id])
      await syncPayment(row)
      if(row.status==='pending_payment'&&new Date(row.expires_at)<=new Date()) {
        await transaction(async client=>{
          const current=(await client.query('SELECT * FROM orders WHERE id=$1 FOR UPDATE',[row.id])).rows[0]
          if(current?.status==='pending_payment')await release(client,current,'expired')
        })
      }
    } catch { console.error('Commerce reconciliation needs retry for order',row.id) }
  }
}

module.exports={publicOrder,owned,reserve,paymentSession,applyPayment,webhookPayment,applyRefund,verify,cancel,refresh,resolveReview,reconcile,validId}
