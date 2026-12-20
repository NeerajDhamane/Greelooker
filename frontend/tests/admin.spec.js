import {test,expect} from '@playwright/test'

async function setup(page,allowed=true){
  await page.addInitScript(()=>localStorage.setItem('gl_user',JSON.stringify({id:42,name:'Operations',role:'admin',token:'test'})))
  let product={source:'accessories',id:1,name:'Monstera',priceMinor:49900,stockOnHand:3,stockReserved:1,active:true,version:'v1'}
  let rate=null
  let order={id:12,customerName:'Test buyer',status:'paid',paymentMode:'live',totalMinor:49900,createdAt:'2026-12-20T10:00:00Z',items:[{name:'Monstera',qty:1,lineTotalMinor:49900}],address:{name:'Test buyer',phone:'9876543210',line1:'123 Example Street',city:'Pune',state:'Maharashtra',pincode:'411001'}}
  const writes=[]
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname==='localhost'&&url.pathname.startsWith('/api/')){
      const method=route.request().method()
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,PUT,POST,OPTIONS'}
      if(method==='OPTIONS')return route.fulfill({status:204,headers})
      if(url.pathname.startsWith('/api/admin/')&&!allowed)return route.fulfill({status:403,json:{success:false,message:'Administrator access required'},headers})
      let data=[]
      if(url.pathname.endsWith('/admin/summary'))data={outOfStock:1,awaitingShipment:1,serviceablePins:rate?.active?1:0,paymentAttention:0,newEnquiries:0,notificationAttention:0}
      if(url.pathname.endsWith('/admin/inventory'))data=[product]
      if(url.pathname.endsWith('/admin/inventory/accessories/1')&&method==='PUT'){
        const body=route.request().postDataJSON();writes.push(body)
        product={...product,...body,version:'v2'};data=product
      }
      if(url.pathname.endsWith('/admin/delivery'))data={rates:rate?[rate]:[],next:null}
      if(url.pathname.endsWith('/admin/delivery/411001')&&method==='PUT'){
        const body=route.request().postDataJSON();writes.push(body)
        rate={pincode:'411001',...body,version:'v2'};data=rate
      }
      if(url.pathname.endsWith('/admin/orders'))data={orders:[order],next:null}
      if(url.pathname.endsWith('/admin/orders/12'))data=order
      if(url.pathname.endsWith('/admin/orders/12/status')&&method==='PUT'){
        const body=route.request().postDataJSON();writes.push(body)
        order={...order,status:body.status};data=order
      }
      if(url.pathname.endsWith('/admin/notifications'))data={jobs:[{id:'test',kind:'order_paid',status:'delivered',attempts:1,provider:'msg91',updatedAt:'2026-12-20T10:00:00Z'}],counts:[{status:'delivered',count:1}]}
      return route.fulfill({json:{success:true,data},headers})
    }
    return url.hostname==='127.0.0.1'?route.continue():route.abort()
  })
  return writes
}

test('admin updates inventory, delivery and fulfilment and monitors notifications',async({page})=>{
  const writes=await setup(page)
  await page.goto('/admin')
  await expect(page.getByRole('heading',{name:'Admin dashboard'})).toBeVisible()
  await page.getByRole('button',{name:'Edit Monstera'}).click()
  await page.getByLabel('On-hand quantity').fill('8')
  await page.getByLabel('Sale price (INR)').fill('450')
  await page.getByLabel('Adjustment reason').fill('Warehouse count')
  await page.getByRole('button',{name:'Save product'}).click()
  await expect(page.getByRole('cell',{name:'₹450.00'})).toBeVisible()
  expect(writes[0]).toEqual({stockOnHand:8,priceMinor:45000,active:true,version:'v1',reason:'Warehouse count'})
  await page.getByRole('button',{name:'Delivery rates'}).click()
  await page.getByRole('button',{name:'Add PIN code'}).click()
  await page.getByLabel('PIN code',{exact:true}).fill('411001')
  await page.getByLabel('Delivery charge (INR)').fill('60')
  await page.getByRole('button',{name:'Save rate'}).click()
  await expect(page.getByRole('cell',{name:'411001',exact:true})).toBeVisible()
  expect(writes[1]).toEqual({priceMinor:6000,active:true,version:null})
  await page.getByRole('button',{name:'Orders',exact:true}).click()
  await page.getByRole('button',{name:'View order 12'}).click()
  await page.getByRole('button',{name:'Mark shipped'}).click()
  await expect(page.getByRole('button',{name:'Mark delivered'})).toBeVisible()
  expect(writes[2]).toEqual({status:'shipped'})
  await page.getByRole('button',{name:'Notifications',exact:true}).click()
  await expect(page.getByRole('cell',{name:'delivered'})).toBeVisible()
})

test('server denial blocks the admin dashboard even with cached admin role',async({page})=>{
  await setup(page,false)
  await page.goto('/admin')
  await expect(page.getByRole('alert')).toContainText('Administrator access is required')
  await expect(page.getByRole('button',{name:'Add PIN code'})).toHaveCount(0)
})
