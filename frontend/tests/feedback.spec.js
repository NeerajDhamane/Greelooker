import { test, expect } from '@playwright/test'

test('chat feedback and 30-day check-in can be submitted and plant removed', async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem('gl_user',JSON.stringify({id:42,name:'Gardener',token:'test'})))
  let vote=0, survival=null, removed=false
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname==='localhost'&&url.pathname.startsWith('/api/')) {
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, PUT, DELETE, OPTIONS'}
      const method=route.request().method()
      if(method==='OPTIONS') return route.fulfill({status:204,headers})
      let data=[]
      if(url.pathname.endsWith('/chat')) data={reply:'Your match',flowState:null,recommendations:[{id:7,name:'Snake Plant',score:98,recommendationRequestId:'12'}]}
      if(url.pathname.endsWith('/recommend/feedback')) { vote=route.request().postDataJSON().vote; data={vote} }
      if(url.pathname.endsWith('/user-plants/me')) data=removed?[]:[{id:9,name:'Snake Plant',emoji:'🌿',room:'Bedroom',healthScore:100,careText:'Healthy',checkInDue:true,survival}]
      if(url.pathname.endsWith('/check-in')) { survival=route.request().postDataJSON().status; data={status:survival} }
      if(method==='DELETE'&&url.pathname.endsWith('/user-plants/9')) { removed=true; data={removed:true} }
      return route.fulfill({json:{success:true,data},headers})
    }
    return url.hostname==='127.0.0.1'?route.continue():route.abort()
  })
  await page.goto('/chatbot')
  await page.getByRole('textbox',{name:'Chat message'}).fill('Recommend a plant')
  await page.getByRole('button',{name:'Send message'}).click()
  const helpful=page.getByRole('button',{name:'Helpful for Snake Plant',exact:true})
  await helpful.click()
  await expect(helpful).toHaveAttribute('aria-pressed','true')
  expect(vote).toBe(1)
  await helpful.click()
  await expect(helpful).toHaveAttribute('aria-pressed','false')
  expect(vote).toBe(0)
  await page.goto('/myplants')
  await page.getByRole('button',{name:'Yes, alive'}).click()
  await expect(page.getByRole('button',{name:'Yes, alive'})).toHaveAttribute('aria-pressed','true')
  expect(survival).toBe('alive')
  page.once('dialog',dialog=>dialog.accept())
  await page.getByRole('button',{name:'Remove plant',exact:true}).click()
  await expect(page.getByText('No plants yet')).toBeVisible()
  expect(removed).toBe(true)
})
