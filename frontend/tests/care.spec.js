import {test,expect} from '@playwright/test'

test('manage individual plants, schedules and care history',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('gl_user',JSON.stringify({id:42,name:'Gardener',token:'test'})))
  const species={id:7,name:'Snake Plant',scientificName:'Dracaena trifasciata'}
  let plants=[{...species,id:9,plantId:7,room:'Living Room',revision:0,schedules:[]}]
  let logs=[]
  let saved
  await page.route('**/api/**',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname!=='localhost'||!url.pathname.startsWith('/api/'))return route.continue()
    const method=route.request().method()
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, PUT, DELETE, OPTIONS'}
    if(method==='OPTIONS')return route.fulfill({status:204,headers})
    const path=url.pathname
    let data=[]
    if(path.endsWith('/catalog/search'))data=[species]
    if(path.endsWith('/user-plants/me'))data=plants
    if(path.endsWith('/user-plants')&&method==='POST'){
      const body=route.request().postDataJSON()
      if(!body.allow_duplicate)return route.fulfill({status:409,headers,json:{success:false,message:'Duplicate',errors:[{code:'duplicate_plant'}]}})
      plants=[...plants,{...species,id:10,room:body.room,nickname:body.nickname,revision:0,schedules:[]}]
      data=plants.at(-1)
    }
    if(path.endsWith('/user-plants/10')&&method==='PUT'){
      saved=route.request().postDataJSON()
      plants=plants.map(plant=>plant.id===10?{...plant,...saved,revision:1,schedules:Object.entries(saved.schedules).map(([action,intervalDays])=>({action,intervalDays,state:'upcoming'}))}:plant)
      data=plants.at(-1)
    }
    if(path.endsWith('/care-log')&&method==='GET')data=logs
    if(path.endsWith('/care-log')&&method==='POST'){
      const body=route.request().postDataJSON()
      logs=[{id:11,action:body.action,note:body.note,logged_at:body.performed_at,nickname:'Window plant',room:'Bedroom',revision:0}]
      data=logs[0]
    }
    if(path.endsWith('/care-log/11')&&method==='PUT'){
      const body=route.request().postDataJSON()
      logs=[{...logs[0],note:body.note,revision:1}]
      data=logs[0]
    }
    if(path.endsWith('/care-log/11')&&method==='DELETE'){logs=[];data={removed:true}}
    return route.fulfill({headers,json:{success:true,data}})
  })
  await page.goto('/myplants')
  await page.getByRole('button',{name:'Add plant',exact:true}).click()
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('textbox',{name:'Search plant catalog'}).fill('Snake')
  await dialog.getByRole('button',{name:/Snake Plant/}).click()
  await dialog.getByRole('button',{name:'Add to My Plants'}).click()
  await expect(dialog.getByRole('alert')).toContainText('similar plant')
  await dialog.getByRole('button',{name:'Add another plant'}).click()
  await expect(dialog).toHaveCount(0)
  const cards=page.locator('.care-plant-card')
  await expect(cards).toHaveCount(2)
  await cards.last().getByRole('button',{name:'Edit',exact:true}).click()
  await dialog.getByLabel('Nickname (optional)').fill('Window plant')
  await dialog.getByLabel('Room or location').fill('Bedroom')
  await dialog.getByLabel('Fertilise every (days)').fill('30')
  await dialog.getByRole('button',{name:'Save plant details'}).click()
  await expect(cards.last().getByRole('heading')).toHaveText('Window plant')
  expect(saved.schedules.fertilised).toBe(30)
  expect(saved.schedules.watered).toBe('default')
  await cards.last().getByRole('button',{name:'Log care'}).click()
  await dialog.getByLabel('Care action').selectOption('repotted')
  await dialog.getByLabel('Notes (optional)').fill('New pot')
  await dialog.getByRole('button',{name:'Record care'}).click()
  await expect(page.getByText('New pot',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Edit care entry 11'}).click()
  await dialog.getByLabel('Notes (optional)').fill('Larger pot')
  await dialog.getByRole('button',{name:'Save care entry'}).click()
  await expect(page.getByText('Larger pot',{exact:true})).toBeVisible()
  page.once('dialog',dialog=>dialog.accept())
  await page.getByRole('button',{name:'Delete care entry 11'}).click()
  await expect(page.getByText('No care entries yet.',{exact:false})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)
  if(page.viewportSize().width<768){
    await page.getByRole('button',{name:'More navigation'}).click()
    await expect(page.getByRole('dialog').getByRole('link',{name:'Settings'})).toBeVisible()
    await page.getByRole('button',{name:'Close navigation'}).click()
  }
})
