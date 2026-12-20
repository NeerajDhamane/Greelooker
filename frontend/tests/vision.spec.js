import { test, expect } from '@playwright/test'
import path from 'node:path'

test('real photo upload presents identified and unknown responses',async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem('gl_user',JSON.stringify({id:42,name:'Gardener',token:'test'})))
  let count=0
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname==='localhost'&&url.pathname.startsWith('/api/')) {
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}
      if(route.request().method()==='OPTIONS') return route.fulfill({status:204,headers})
      let data=[]
      if(url.pathname.endsWith('/plants/identify')) {
        expect(route.request().headers()['content-type']).toContain('image/jpeg')
        expect(route.request().postDataBuffer().length).toBeGreaterThan(100)
        count++
        data=count===1?{status:'identified',predictions:[{name:'Guava',scientificName:'Psidium guajava',confidence:.98,plantId:7}]}:{status:'unknown',predictions:[]}
      }
      return route.fulfill({json:{success:true,data},headers})
    }
    return url.hostname==='127.0.0.1'?route.continue():route.abort()
  })
  await page.goto('/myplants')
  const input=page.getByLabel('Plant photo',{exact:true})
  await input.setInputFiles(path.resolve('../ai/tests/fixtures/vision/747.jpg'))
  await expect(page.getByText('Psidium guajava',{exact:false})).toBeVisible()
  await input.setInputFiles(path.resolve('../ai/tests/fixtures/vision/1657.jpg'))
  await expect(page.getByText('Not sure which plant this is.',{exact:false})).toBeVisible()
  await expect(page.getByText('Psidium guajava',{exact:false})).toHaveCount(0)
})
