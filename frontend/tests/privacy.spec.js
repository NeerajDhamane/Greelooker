import {test,expect} from '@playwright/test'

test('privacy notice and explicit AI consent are accessible on every device',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('gl_user',JSON.stringify({id:42,name:'Gardener',token:'test'})))
  let enabled=false
  let updates=0
  await page.route('**/api/**',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname!=='localhost'||!url.pathname.startsWith('/api/'))return route.continue()
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, PUT, DELETE, OPTIONS'}
    const method=route.request().method()
    if(method==='OPTIONS')return route.fulfill({status:204,headers})
    let data=[]
    if(url.pathname.endsWith('/ai-consent')){
      if(method==='PUT'){
        const body=route.request().postDataJSON()
        expect(body.noticeVersion).toBe('2026-12-v1')
        enabled=body.enabled
        updates++
      }
      data={enabled,noticeVersion:'2026-12-v1'}
    }
    return route.fulfill({headers,json:{success:true,data}})
  })
  await page.goto('/settings')
  const toggle=page.getByRole('checkbox',{name:'Allow optional AI personalization and learning'})
  await expect(toggle).toBeEnabled()
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(toggle).toBeChecked()
  await expect(page.getByText('AI learning enabled.',{exact:true})).toBeVisible()
  await page.reload()
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(page.getByText('AI learning disabled.',{exact:true})).toBeVisible()
  expect(updates).toBe(2)
  await page.getByRole('link',{name:'Read how GreeLooker handles your data'}).click()
  await expect(page.getByRole('heading',{name:'Privacy and data use'})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
})
