import { test, expect } from '@playwright/test'
import { shopCatalog } from './fixtures/shop-catalog'

// Use the seeded server catalog as a deterministic API fixture.
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', async route => {
    const url=new URL(route.request().url())
    if(url.hostname==='localhost'&&url.pathname.startsWith('/api/orders/products/')){
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,OPTIONS'}
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers})
      return route.fulfill({json:{success:true,data:shopCatalog(url.pathname.split('/').at(-1))},headers})
    }
    return route.request().url().startsWith(baseURL)?route.continue():route.abort()
  })
})

const shops = [
  { route: '/accessories', total: 14, noun: 'products', section: 'Category', option: 'Plants', filtered: 3, price: 'Price', min: 'Min', max: 'Max' },
  { route: '/gifting', total: 14, noun: 'gifts', section: 'Occasion', option: '🎂 Birthday', filtered: 8, price: 'Budget', min: '₹ Min', max: '₹ Max' },
]

const sectionButton = (page, name) => page.getByRole('button', { name: new RegExp(`^${name} [−+]$`) })
const count = (page, noun, amount) => page.getByText(new RegExp(`^(Showing )?${amount} ${noun}$`))
const filterLabel = (page, label) => page.locator('label').filter({ has: page.getByText(label, { exact: true }) })

for (const shop of shops) {
  test(`${shop.route} toggles filters, preserves expansion and clears selection`, async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto(shop.route)
    await expect(count(page, shop.noun, shop.total)).toBeVisible()
    if (mobile) await page.getByRole('button', { name: /FILTER/ }).click()

    const label = filterLabel(page, shop.option)
    await label.click()
    await expect(sectionButton(page, shop.section)).toContainText('−')
    if (shop.filtered) await expect(count(page, shop.noun, shop.filtered)).toBeVisible()
    else await expect(count(page, shop.noun, shop.total)).toHaveCount(0)

    if (shop.route === '/accessories') await expect(label.locator('input')).toBeChecked()
    else await expect(label.locator('svg')).toBeVisible()
    await label.click()
    await expect(count(page, shop.noun, shop.total)).toBeVisible()

    // Collapsing/opening is still controlled by the current sidebar/sheet.
    await sectionButton(page, shop.section).click()
    await expect(label).toBeHidden()
    await sectionButton(page, shop.section).click()
    await label.click()
    await page.getByRole('button', { name: mobile ? 'Clear All' : 'CLEAR ALL', exact: true }).click()
    await expect(count(page, shop.noun, shop.total)).toBeVisible()
    await expect(sectionButton(page, shop.section)).toContainText('−')
    if (shop.route === '/accessories') await expect(label.locator('input')).not.toBeChecked()
    else await expect(label.locator('svg')).toHaveCount(0)

    if (mobile) {
      await label.click()
      await page.getByRole('button', { name: 'Apply Filters', exact: true }).click()
      await expect(sectionButton(page, shop.section)).toHaveCount(0)
      await page.getByRole('button', { name: /FILTER/ }).click()
      if (shop.route === '/accessories') await expect(filterLabel(page, shop.option).locator('input')).toBeChecked()
      else await expect(filterLabel(page, shop.option).locator('svg')).toBeVisible()
    }
  })

  test(`${shop.route} keeps price inputs mounted and focused while typing`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile', 'Current mobile UI uses price presets, not text inputs')
    await page.goto(shop.route)
    if (shop.route === '/accessories') await sectionButton(page, shop.price).click()
    const min = page.getByPlaceholder(shop.min, { exact: true })
    const max = page.getByPlaceholder(shop.max, { exact: true })
    const originalMin = await min.elementHandle()
    await min.click()
    for (const digit of '300') {
      await page.keyboard.type(digit)
      await expect(min).toBeFocused()
      expect(await originalMin.evaluate((element) => element.isConnected)).toBe(true)
    }
    await expect(min).toHaveValue('300')
    const originalMax = await max.elementHandle()
    await max.click()
    for (const digit of '600') {
      await page.keyboard.type(digit)
      await expect(max).toBeFocused()
      expect(await originalMax.evaluate((element) => element.isConnected)).toBe(true)
    }
    await expect(max).toHaveValue('600')
    await expect(min).toHaveValue('300')
    await expect(count(page, shop.noun, shop.total)).toHaveCount(0)
    await page.getByRole('button', { name: 'CLEAR ALL', exact: true }).click()
    await expect(min).toHaveValue('')
    await expect(max).toHaveValue('')
    await expect(count(page, shop.noun, shop.total)).toBeVisible()
  })

  test(`${shop.route} price presets and sorting retain their existing controls`, async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto(shop.route)
    if (mobile) await page.getByRole('button', { name: /FILTER/ }).click()
    if (mobile || shop.route === '/accessories') await sectionButton(page, mobile && shop.route === '/accessories' ? 'Price Range' : shop.price).click()
    await page.getByRole('button', { name: '₹300–599', exact: true }).click()
    await expect(count(page, shop.noun, shop.total)).toHaveCount(0)
    if (mobile) {
      await page.getByRole('button', { name: 'Apply Filters', exact: true }).click()
      await page.getByRole('button', { name: /SORT/ }).click()
      await page.getByRole('button', { name: 'Price: Low to High', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Price: Low to High', exact: true })).toHaveCount(0)
      await page.getByRole('button', { name: /SORT/ }).click()
      await expect(page.getByRole('button', { name: 'Price: Low to High', exact: true }).locator('svg')).toBeVisible()
    } else {
      await page.getByRole('combobox').selectOption('price_asc')
      await expect(page.getByRole('combobox')).toHaveValue('price_asc')
    }
  })
}
