import { test, expect } from '@playwright/test'

test('saving growing conditions prefills the recommendation quiz', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('gl_user', JSON.stringify({id:42,name:'Gardener',token:'mock'})))
  let profile = {}
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.hostname === 'localhost' && url.pathname.startsWith('/api/')) {
      const headers = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'*', 'access-control-allow-methods':'GET, PUT, OPTIONS' }
      if (route.request().method() === 'OPTIONS') return route.fulfill({status:204,headers})
      if (url.pathname.endsWith('/growing-conditions')) {
        if (route.request().method() === 'PUT') profile = route.request().postDataJSON()
        return route.fulfill({json:{success:true,data:profile},headers})
      }
      return route.fulfill({json:{success:true,data:[]},headers})
    }
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort()
  })
  await page.goto('/settings')
  await page.getByRole('combobox', {name:'City',exact:true}).selectOption('pune')
  await page.getByRole('combobox', {name:'Room',exact:true}).selectOption('bedroom')
  await page.getByRole('spinbutton', {name:'Floor (0 = ground)'}).fill('32')
  await page.getByRole('button',{name:'Save growing conditions'}).click()
  await expect(page.getByText('Growing conditions saved')).toBeVisible()
  await page.goto('/recommend')
  await expect(page.getByRole('button',{name:'Bedroom',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(page.getByRole('button',{name:'🏔️ Pune',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(page.getByRole('combobox').first()).toHaveValue('32 floor')
})
