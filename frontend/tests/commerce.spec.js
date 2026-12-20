import {test,expect} from '@playwright/test'
import {shopCatalog} from './fixtures/shop-catalog'

const initialCart=[
  {...shopCatalog('accessories')[0],source:'accessories',qty:1,price:1},
  {...shopCatalog('gifting')[0],source:'gifting',qty:1,price:2,personalMessage:'Happy birthday'},
]
const serverItems=[
  {source:'accessories',id:1,name:'Monstera Deliciosa',qty:1,priceMinor:49900,lineTotalMinor:49900,personalMessage:''},
  {source:'gifting',id:1,name:'Monstera Love Gift',qty:1,priceMinor:69900,lineTotalMinor:69900,personalMessage:'Happy birthday'},
]

async function setup(page,mode='success') {
  await page.addInitScript(({cart,mode})=>{
    localStorage.setItem('gl_user',JSON.stringify({id:42,name:'Test Gardener',phone:'9876543210',token:'test'}))
    if(!localStorage.getItem('gl_cart'))localStorage.setItem('gl_cart',JSON.stringify(cart))
    window.testCheckoutOptions=null
    window.Razorpay=class {
      constructor(options){window.testCheckoutOptions={amount:options.amount,currency:options.currency,orderId:options.order_id};this.options=options}
      open(){
        if(mode==='dismiss')this.options.modal.ondismiss()
        else this.options.handler({razorpay_order_id:'order_Test1',razorpay_payment_id:'pay_Test1',razorpay_signature:'0'.repeat(64)})
      }
    }
  },{cart:initialCart,mode})
  let order=null
  let createCount=0
  let verifyCount=0
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname==='localhost'&&url.pathname.startsWith('/api/')){
      const method=route.request().method()
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}
      if(method==='OPTIONS')return route.fulfill({status:204,headers})
      let data=[]
      if(url.pathname.includes('/orders/products/'))data=shopCatalog(url.pathname.split('/').at(-1))
      if(url.pathname.endsWith('/orders/quote')) {
        const body=route.request().postDataJSON()
        expect(body.items).toEqual([{source:'accessories',id:1,qty:1},{source:'gifting',id:1,qty:1,personalMessage:'Happy birthday'}])
        expect(body.address).toMatchObject({pincode:'411001',country:'IN'})
        data={items:serverItems,subtotalMinor:119800,shippingMinor:5000,totalMinor:124800,currency:'INR',paymentsAvailable:true}
      }
      if(url.pathname.endsWith('/orders')&&method==='POST') {
        const body=route.request().postDataJSON()
        expect(body.expectedTotalMinor).toBe(124800)
        expect(body.checkoutKey).toMatch(/^[a-f0-9-]{36}$/)
        expect(body.items[0]).not.toHaveProperty('price')
        createCount++
        order={id:10,status:'pending_payment',items:serverItems,totalMinor:124800,address:body.address,createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+1800000).toISOString()}
        data={order,payment:{key:'rzp_test_Test',orderId:'order_Test1',amount:124800,currency:'INR'}}
      }
      if(url.pathname.endsWith('/orders/10/verify')){
        verifyCount++
        expect(route.request().postDataJSON()).toMatchObject({razorpay_order_id:'order_Test1',razorpay_payment_id:'pay_Test1'})
        order={...order,status:'paid'}
        data=order
      }
      if(url.pathname.endsWith('/orders')&&method==='GET')data={orders:order?[order]:[],next:null}
      if(url.pathname.endsWith('/orders/10/cancel')){order={...order,status:'cancelled'};data=order}
      return route.fulfill({json:{success:true,data},headers})
    }
    return url.hostname==='127.0.0.1'?route.continue():route.abort()
  })
  return ()=>({createCount,verifyCount})
}

async function quote(page,fromCart=false) {
  if(fromCart){
    await page.goto('/accessories')
    await page.getByRole('button',{name:'Open shopping cart'}).click()
    await page.getByRole('button',{name:'Continue to checkout'}).click()
    await expect(page).toHaveURL(/\/checkout$/)
  }else await page.goto('/checkout')
  await page.getByLabel('Address line 1').fill('123 Green Road')
  await page.getByLabel('City',{exact:true}).fill('Pune')
  await page.getByLabel('State / Union territory').fill('Maharashtra')
  await page.getByLabel('PIN code').fill('411001')
  await page.getByRole('button',{name:'Calculate order total'}).click()
  await expect(page.getByRole('button',{name:'Pay ₹1,248.00'})).toBeVisible()
}

test('mixed cart uses server quote and verified payment, preserving gift message',async({page})=>{
  const counts=await setup(page)
  await quote(page,true)
  await page.getByRole('button',{name:'Pay ₹1,248.00'}).click()
  await expect(page).toHaveURL(/\/orders$/)
  await expect(page.getByText('Paid',{exact:true})).toBeVisible()
  await expect(page.getByText('Gift message — Happy birthday')).toBeVisible()
  expect(counts()).toEqual({createCount:1,verifyCount:1})
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('gl_cart')).length)).toBe(0)
})

test('closing payment keeps pending order and cart, cancellation remains available',async({page})=>{
  const counts=await setup(page,'dismiss')
  await quote(page)
  await page.getByRole('button',{name:'Pay ₹1,248.00'}).click()
  await expect(page).toHaveURL(/\/orders$/)
  await expect(page.getByText('Awaiting payment',{exact:true})).toBeVisible()
  expect(counts()).toEqual({createCount:1,verifyCount:0})
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('gl_cart')).length)).toBe(2)
  await page.getByRole('button',{name:'Cancel pending order'}).click()
  await expect(page.getByText('Cancelled',{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('gl_cart')).length)).toBe(2)
})
