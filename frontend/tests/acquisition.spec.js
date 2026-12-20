import { test, expect } from '@playwright/test'
import path from 'node:path'
import { shopCatalog } from './fixtures/shop-catalog'

test('chat photo preview, collection, wishlist and exact shop cart', async ({ page }) => {
  test.setTimeout(60000)
  await page.addInitScript(()=>localStorage.setItem('gl_user',JSON.stringify({id:42,name:'Gardener',token:'test'})))
  let uploads=0
  let saved=false
  let added=false
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname==='localhost' && url.pathname.startsWith('/api/')) {
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,DELETE,OPTIONS'}
      const method=route.request().method()
      if(method==='OPTIONS') return route.fulfill({status:204,headers})
      let data=[]
      if(url.pathname.endsWith('/plants/identify')) {
        expect(route.request().postDataBuffer().length).toBeGreaterThan(100)
        uploads++
        data=uploads===1 ? {status:'identified',predictions:[{name:'Guava',scientificName:'Psidium guajava',confidence:.98,plantId:7,purchaseAvailable:false}]} : {status:'unknown',predictions:[]}
      }
      if(url.pathname.endsWith('/plants/user-plants') && method==='POST') {
        expect(route.request().postDataJSON()).toMatchObject({plant_id:7,room:'Balcony',acquisition_key:expect.any(String)})
        added=true
      }
      if(url.pathname.endsWith('/plants/wishlist/7') && method==='PUT') saved=true
      if(url.pathname.endsWith('/plants/wishlist')) data=saved ? [{id:7,name:'Guava',scientificName:'Psidium guajava',purchaseAvailable:false}] : []
      if(url.pathname.endsWith('/chat')) data={reply:'A plant for you',flowState:null,recommendations:[{id:9,name:'Monstera',purchaseAvailable:true}]}
      if(url.pathname.endsWith('/orders/products/accessories'))data=shopCatalog('accessories')
      if(url.pathname.endsWith('/plants/9/shop')) data={plantId:9,name:'Monstera',productId:1,purchaseAvailable:true}
      return route.fulfill({json:{success:true,data},headers})
    }
    return url.hostname==='127.0.0.1'?route.continue():route.abort()
  })
  await page.goto('/chatbot')
  const file=page.locator('input[type=file]').first()
  await file.setInputFiles(path.resolve('../ai/tests/fixtures/vision/747.jpg'))
  await expect(page.getByAltText('Selected plant photo')).toBeVisible()
  expect(uploads).toBe(0)
  await page.getByRole('button',{name:'Send photo'}).click()
  await expect(page.getByText('98% model confidence',{exact:false})).toBeVisible()
  await page.getByLabel('Room for Guava').selectOption('Balcony')
  await page.getByRole('button',{name:'Add to My Plants'}).click()
  await expect(page.getByRole('button',{name:'Added',exact:true})).toBeDisabled()
  expect(added).toBeTruthy()
  await page.getByRole('button',{name:'Add to wishlist'}).click()
  await expect(page.getByRole('button',{name:'Saved to wishlist'})).toBeDisabled()
  expect(saved).toBeTruthy()
  expect(await page.evaluate(()=>sessionStorage.getItem('gl_chat_42'))).not.toContain('blob:')
  await file.setInputFiles(path.resolve('../ai/tests/fixtures/vision/1657.jpg'))
  await page.getByRole('button',{name:'Send photo'}).click()
  await expect(page.getByText('I could not confidently identify',{exact:false})).toBeVisible()
  await expect(page.getByLabel('Room for Guava')).toHaveCount(1)
  await page.getByRole('textbox',{name:'Chat message'}).fill('recommend')
  await page.getByRole('button',{name:'Send message'}).click()
  await page.getByRole('link',{name:'Buy plant'}).click()
  await expect(page).toHaveURL(/accessories\?plant=9$/)
  await expect(page.getByText('Monstera Deliciosa',{exact:true})).toBeVisible()
  await expect(page.getByText('Snake Plant',{exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Add to cart',exact:true}).click()
  await expect(page.getByText('Monstera Deliciosa added to cart!',{exact:false})).toBeVisible()
  await page.goto('/myplants')
  await expect(page.getByRole('region',{name:'Plant wishlist'})).toContainText('Guava')
})
