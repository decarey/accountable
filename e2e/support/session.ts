import { expect, type Page } from '@playwright/test'
import { LOCAL_PASSWORD } from '../fixtures'

/** Signs in through the screen itself (AU2), for the specs that test it. */
export async function signInThroughTheScreen(page: Page, email: string, password = LOCAL_PASSWORD) {
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}
