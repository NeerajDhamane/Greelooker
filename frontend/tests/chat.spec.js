import { test, expect } from '@playwright/test'

const user = { id: 42, name: 'Test gardener', token: 'test-token' }

async function setup(page, signedIn = true) {
  if (signedIn) await page.addInitScript(value => {
    if (!localStorage.getItem('gl_user')) localStorage.setItem('gl_user', JSON.stringify(value))
  }, user)
  const requests = []
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.hostname === 'localhost' && url.pathname.startsWith('/api/')) {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      const body = route.request().postDataJSON()
      requests.push({ path: url.pathname, body })
      let data = []
      if (url.pathname.endsWith('/chat')) {
        data = body.message === 'Delhi'
          ? { reply: 'Your matches', flowState: null, recommendations: [{ id: 7, name: 'Snake Plant', score: 98 }] }
          : { reply: `Reply to ${body.message}`, flowState: null }
      }
      return route.fulfill({ json: { success: true, data }, headers })
    }
    if (url.hostname === '127.0.0.1') return route.continue()
    return route.abort()
  })
  return requests
}

test('chat persists across navigation and refresh and shares the full page', async ({ page }) => {
  // This scenario performs three full page loads plus navigation; allow for slow CI/dev-server startup.
  test.setTimeout(60000)
  await setup(page)
  await page.goto('/accessories')
  const trigger = page.getByRole('button', { name: 'Open plant assistant' })
  await trigger.click()
  await expect(page.getByRole('dialog', { name: 'Plant Assistant' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Chat message' }).fill('hello')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText('Reply to hello')).toBeVisible()
  await page.locator('a[href="/"]').first().click()
  await expect(page.getByText('Reply to hello')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Open plant assistant' })).toBeFocused()
  await page.reload()
  await page.getByRole('button', { name: 'Open plant assistant' }).click()
  await expect(page.getByText('Reply to hello')).toBeVisible()
  await page.goto('/chatbot')
  await expect(page.getByText('Reply to hello')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open plant assistant' })).toHaveCount(0)
})

test('recommendations can be added to My Plants with a room', async ({ page }) => {
  const requests = await setup(page)
  await page.goto('/chatbot')
  await page.getByRole('textbox', { name: 'Chat message' }).fill('Delhi')
  await page.getByRole('button', { name: 'Send message' }).click()
  await page.getByLabel('Room for Snake Plant').selectOption('Bedroom')
  await page.getByRole('button', { name: 'Add to My Plants' }).click()
  await expect(page.getByRole('button', { name: 'Added', exact: true })).toBeDisabled()
  expect(requests.find(request => request.path.endsWith('/plants/user-plants'))?.body).toEqual({ plant_id: 7, room: 'Bedroom', acquisition_key: expect.any(String) })
  await page.reload()
  await expect(page.getByRole('button', { name: 'Added', exact: true })).toBeDisabled()
})

test('guests see login prompt and auth pages hide the widget', async ({ page }) => {
  await setup(page, false)
  await page.goto('/accessories')
  await page.getByRole('button', { name: 'Open plant assistant' }).click()
  await expect(page.getByText('Log in to chat about your plants.')).toBeVisible()
  await page.getByRole('dialog').getByRole('link', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('button', { name: 'Open plant assistant' })).toHaveCount(0)
})
