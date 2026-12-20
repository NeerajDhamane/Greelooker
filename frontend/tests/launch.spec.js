import {test,expect} from '@playwright/test'

test('guest checkout preserves cart through password login and reload',async({page})=>{
  await page.addInitScript(()=>{
    if(!sessionStorage.getItem('cart-fixture')){
      localStorage.setItem('gl_cart',JSON.stringify([{id:1,source:'accessories',name:'Snake Plant',price:499,qty:2}]))
      sessionStorage.setItem('cart-fixture','yes')
    }
  })
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname==='localhost'&&url.pathname.startsWith('/api/')){
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
      const data=url.pathname.endsWith('/auth/login')?{id:42,name:'Gardener',phone:'9876543210',token:'test'}:[]
      return route.fulfill({headers,json:{success:true,data}})
    }
    return url.hostname==='127.0.0.1'?route.continue():route.abort()
  })
  await page.goto('/checkout')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByPlaceholder('98765 43210').fill('9876543210')
  await page.locator('input[type=password]').fill('ExamplePassword123')
  await page.getByRole('button',{name:'Log in →'}).click()
  await expect(page).toHaveURL(/\/checkout$/)
  await expect(page.getByText('Snake Plant × 2')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Snake Plant × 2')).toBeVisible()
})
