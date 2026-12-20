import api from '../../api/client'

let scriptPromise
function loadCheckout() {
  if(window.Razorpay)return Promise.resolve()
  if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://checkout.razorpay.com/v1/checkout.js'
    script.async=true
    script.onload=()=>window.Razorpay?resolve():reject(new Error('Payment form could not load'))
    script.onerror=()=>reject(new Error('Payment form could not load'))
    document.head.appendChild(script)
  }).catch(error=>{scriptPromise=null;throw error})
  return scriptPromise
}

export async function openPayment(session) {
  if(!session.payment)return session.order
  await loadCheckout()
  const {payment,order}=session
  return new Promise((resolve,reject)=>{
    const checkout=new window.Razorpay({
      key:payment.key,order_id:payment.orderId,amount:payment.amount,currency:payment.currency,
      name:'GreeLooker',description:'Order #'+order.id,
      prefill:{name:order.address?.name,contact:order.address?.phone},
      timeout:Math.max(1,Math.floor((new Date(order.expiresAt)-Date.now())/1000)),
      modal:{confirm_close:true,ondismiss:()=>resolve(order)},
      handler:async details=>{
        try {
          const response=await api.post('/orders/'+order.id+'/verify',details)
          resolve(response.data.data)
        } catch(error) {reject(error)}
      },
    })
    checkout.open()
  })
}

const cartOrderKey=userId=>'gl_checkout_order_'+userId
export function trackCartOrder(userId,id) {
  try {sessionStorage.setItem(cartOrderKey(userId),String(id))} catch { /* Order history remains available. */ }
}
export function completeCartOrder(userId,order,removePurchased) {
  if(!['paid','shipped','delivered'].includes(order.status))return
  try {
    const key=cartOrderKey(userId)
    if(sessionStorage.getItem(key)!==String(order.id))return
    sessionStorage.removeItem(key)
    removePurchased(order.items)
  } catch { /* Cart can still be managed manually. */ }
}
