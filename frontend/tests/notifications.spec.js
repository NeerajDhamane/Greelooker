import {test,expect} from '@playwright/test'

test('notification preferences, mobile verification and inbox persist',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('gl_user',JSON.stringify({id:42,name:'Gardener',phone:'9876543210',role:'customer',token:'test'})))
  let preferences={phone:'919876543210',verified:false,waterReminder:false,weeklyReport:false,orderUpdates:true,deliveryEnabled:true}
  let inbox={id:'1',title:'Watering reminder',body:'One plant needs watering.',link:'/myplants',createdAt:'2026-12-20T10:00:00Z',readAt:null}
  const updates=[]
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname==='localhost'&&url.pathname.startsWith('/api/')){
      const method=route.request().method()
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS'}
      if(method==='OPTIONS')return route.fulfill({status:204,headers})
      let data=[]
      if(url.pathname.endsWith('/notifications/preferences')){
        if(method==='PUT'){const body=route.request().postDataJSON();updates.push(body);preferences={...preferences,...body}}
        data=preferences
      }
      if(url.pathname.endsWith('/notifications/verify/request')){
        expect(route.request().postDataJSON()).toEqual({phone:'9876543210'})
        data={queued:true}
      }
      if(url.pathname.endsWith('/notifications/verify/confirm')){
        expect(route.request().postDataJSON()).toEqual({code:'123456'})
        preferences={...preferences,verified:true}
        data={...preferences,requiresLogin:false}
      }
      if(url.pathname.endsWith('/notifications/unread'))data={unread:inbox.readAt?0:1}
      if(url.pathname.endsWith('/notifications/1/read')){inbox={...inbox,readAt:new Date().toISOString()};data={read:true}}
      if(url.pathname.endsWith('/notifications'))data={notifications:[inbox],next:null,unread:inbox.readAt?0:1}
      return route.fulfill({json:{success:true,data},headers})
    }
    return url.hostname==='127.0.0.1'?route.continue():route.abort()
  })
  await page.goto('/settings')
  await page.getByRole('button',{name:'Send verification code'}).click()
  await page.getByLabel('Verification code').fill('123456')
  await page.getByRole('button',{name:'Verify mobile'}).click()
  await expect(page.getByText('Mobile number verified',{exact:true}).first()).toBeVisible()
  await page.getByRole('switch',{name:'Watering reminders'}).click()
  await expect.poll(()=>updates.length).toBe(1)
  await expect(page.getByRole('switch',{name:'Watering reminders'})).toBeChecked()
  await page.reload()
  await expect(page.getByRole('switch',{name:'Watering reminders'})).toBeChecked()
  await page.getByRole('link',{name:'View notifications'}).click()
  await expect(page.getByText('One plant needs watering.')).toBeVisible()
  await page.getByRole('button',{name:'Mark as read',exact:true}).click()
  await expect(page.getByRole('button',{name:'Mark as read',exact:true})).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Mark all as read'})).toBeDisabled()
})
