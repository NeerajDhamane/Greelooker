const { createHmac, timingSafeEqual } = require('node:crypto')

function error(status, message) {
  return Object.assign(new Error(message),{status})
}

function config() {
  if (process.env.RAZORPAY_ENABLED !== 'true') return null
  const keyId = process.env.RAZORPAY_KEY_ID
  const keySecret = process.env.RAZORPAY_KEY_SECRET
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!/^rzp_(test|live)_[a-zA-Z0-9]+$/.test(keyId || '') || !keySecret || keySecret.length < 16 ||
    !webhookSecret || webhookSecret.length < 16 || webhookSecret === keySecret) {
    throw error(503,'Payment gateway configuration is incomplete')
  }
  return {keyId,keySecret,webhookSecret,mode:keyId.startsWith('rzp_live_')?'live':'test'}
}

function requireConfig() {
  const settings = config()
  if (!settings) throw error(503,'Online payments are currently unavailable')
  return settings
}

function verifySignature(payload, signature, secret) {
  if (typeof signature !== 'string' || !/^[a-fA-F0-9]{64}$/.test(signature)) return false
  const expected = createHmac('sha256',secret).update(payload).digest()
  return timingSafeEqual(expected,Buffer.from(signature,'hex'))
}

async function request(path, method='GET', body, extraHeaders={}) {
  const {keyId,keySecret} = requireConfig()
  try {
    const response = await fetch('https://api.razorpay.com/v1'+path, {
      method,redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{authorization:'Basic '+Buffer.from(keyId+':'+keySecret).toString('base64'),'content-type':'application/json',...extraHeaders},
      body:body === undefined ? undefined : JSON.stringify(body),
    })
    if (!response.ok) throw Error('Gateway request failed')
    return await response.json()
  } catch {
    throw error(503,'Payment provider temporarily unavailable. Check your order and retry.')
  }
}

async function getOrCreateOrder(order) {
  const collection = await request('/orders?receipt='+encodeURIComponent(order.receipt)+'&count=2')
  if (!Array.isArray(collection.items) || collection.items.length > 1) throw error(503,'Payment order requires review')
  const result = collection.items[0] || await request('/orders','POST',{
    amount:order.total_minor,currency:'INR',receipt:order.receipt,partial_payment:false,
  })
  if (!/^order_[a-zA-Z0-9]+$/.test(result.id || '') || result.amount !== order.total_minor ||
    result.currency !== 'INR' || result.receipt !== order.receipt) throw error(503,'Payment order requires review')
  return result.id
}

const fetchPayment = id => request('/payments/'+encodeURIComponent(id))
const fetchOrderPayments = async id => {
  const result = await request('/orders/'+encodeURIComponent(id)+'/payments')
  if(!Array.isArray(result.items)) throw error(503,'Payment verification is temporarily unavailable')
  return result.items
}
const fetchRefund = (paymentId,refundId) => request('/payments/'+encodeURIComponent(paymentId)+'/refunds/'+encodeURIComponent(refundId))
async function refundExpired(order) {
  const key = 'gl-refund-'+order.receipt
  return request('/payments/'+encodeURIComponent(order.gateway_payment_id)+'/refund','POST',{
    amount:order.total_minor,speed:'normal',receipt:order.receipt,
  },{'X-Refund-Idempotency':key})
}

module.exports={config,requireConfig,verifySignature,getOrCreateOrder,fetchPayment,fetchOrderPayments,fetchRefund,refundExpired,error}
