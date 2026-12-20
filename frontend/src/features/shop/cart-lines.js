export const cartLineKey = item => JSON.stringify([item.source,item.id,item.personalMessage || ''])
export const checkoutItems = cart => cart.map(item=>({
  source:item.source,id:item.id,qty:item.qty,...(item.source==='gifting'?{personalMessage:item.personalMessage||''}:{})
}))
export const money = minor => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(minor/100)
