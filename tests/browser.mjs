import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, devices } from 'playwright-core'

const browser = await chromium.launch({channel: 'chrome'})
try {
  for (const [name, options] of [
    ['desktop', { viewport: {width: 1440, height: 900} }],
    ['mobile', devices['iPhone 13']],
    ['narrow', { viewport: {width: 320, height: 740}, isMobile: true, hasTouch: true }],
  ]) {
    const page = await browser.newPage({ ...options, acceptDownloads: true })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await page.locator('.cover-portrait img').evaluate(img => img.decode())
    assert.equal(await page.title(), 'The Wedding of Groom Name & Bride Name')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true, name + ' should not overflow horizontally')
    assert.equal(await page.locator('.formal-names').getByText('Bride Name', { exact: true }).count(), 1)
    assert.equal(await page.locator('.site-nav').isVisible(), name === 'desktop')
    if (name !== 'desktop') {
      await page.getByRole('button', { name: 'Open navigation' }).click()
      await page.getByRole('navigation').getByRole('link', { name: 'Wedding Details' }).click()
      assert.equal(await page.locator('.site-nav').isVisible(), false)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    }
    await page.screenshot({ path: '.qa/' + name + '-cover.png', animations: 'disabled' })
    await page.locator('#invitation').scrollIntoViewIfNeeded()
    await page.locator('#invitation').screenshot({ path: '.qa/' + name + '-formal.png', animations: 'disabled' })
    if (name === 'narrow') {
      const fullNamesFit = await page.locator('.formal-names').evaluate((formal) => {
        const names = ['Sanjula Niwantha', 'Poorni Nethmika Athapaththu']
        const elements = [...formal.querySelectorAll('.script')]
        return elements.every((element, index) => {
          const previous = element.textContent
          element.textContent = names[index]
          const range = document.createRange()
          range.selectNodeContents(element)
          const text = range.getBoundingClientRect()
          const card = formal.closest('.invitation-card').getBoundingClientRect()
          const fits = text.left >= card.left && text.right <= card.right
          element.textContent = previous
          return fits
        })
      })
      assert.equal(fullNamesFit, true, 'Full names should fit inside the formal card at 320px')
    }
    await page.getByRole('button', { name: 'Tap to Open Invitation' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0)
    assert.equal(await dialog.locator('video').evaluate(video => video.muted), true)
    await dialog.getByRole('button', { name: 'Unmute intro audio' }).click()
    assert.equal(await dialog.locator('video').evaluate(video => video.muted), false)
    await dialog.getByRole('button', { name: 'Mute intro audio' }).click()
    await dialog.getByRole('button', { name: 'Replay cinematic sequence' }).click()
    await dialog.getByRole('button', { name: 'Skip Intro' }).click()
    await dialog.waitFor({ state: 'hidden' })
    await page.waitForFunction(() => document.activeElement?.tagName === 'H2')
    assert.match(await page.getByRole('link', { name: 'Get Directions' }).getAttribute('href'), /Saminro%20Grand%20Palace%2C%20Makola/)
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Add to Calendar' }).click()])
    const ics = await readFile(await download.path(), 'utf8')
    assert.match(ics, /DTSTART:20270218T044200Z\r\n/)
    assert.match(ics, /SUMMARY:The Wedding of Groom Name & Bride Name\r\n/)
    assert.doesNotMatch(ics, /DTEND/)
    assert.equal(await page.getByRole('button', { name: 'Submit RSVP' }).isDisabled(), true)
    await page.getByRole('radio', { name: 'Joyfully Accept' }).check()
    assert.equal(await page.getByLabel('Number of attending guests').isVisible(), true)
    await page.getByRole('radio', { name: 'Regretfully Decline' }).check()
    assert.equal(await page.getByLabel('Number of attending guests').count(), 0)
    assert.deepEqual(errors, [])
    await page.close()
    console.log(name + ' passed')
  }
  const page = await browser.newPage({ reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles' })
  await page.clock.setFixedTime(new Date('2027-02-01T18:30:00.000Z'))
  await page.goto('http://localhost:5173/')
  assert.equal(await page.getByRole('heading', { name: 'RSVPs are now closed' }).isVisible(), true)
  await page.getByRole('button', { name: 'Tap to Open Invitation' }).click()
  assert.equal(await page.locator('video').count(), 0)
  await page.getByRole('button', { name: 'Next Scene' }).click()
  assert.match(await page.getByRole('dialog').locator('.cinema-media img').getAttribute('src'), /petals/)
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.clock.setFixedTime(new Date('2027-02-18T04:42:00.000Z'))
  await page.reload()
  assert.equal(await page.getByText('The celebration has begun').isVisible(), true)
  console.log('reduced motion and time zones passed')
  await page.close()

  const cinema = await browser.newPage()
  await cinema.goto('http://localhost:5173/')
  await cinema.getByRole('button', { name: 'Tap to Open Invitation' }).click()
  for (const clip of ['palace.mp4', 'petals.mp4']) {
    await cinema.waitForFunction((name) => {
      const video = document.querySelector('video')
      return video?.currentSrc.endsWith(name) && Number.isFinite(video.duration) && video.currentTime > 0
    }, clip)
    await cinema.locator('video').evaluate(video => { video.currentTime = video.duration - 0.15 })
  }
  await cinema.getByRole('dialog').waitFor({ state: 'hidden' })
  await cinema.getByRole('button', { name: 'Replay Invitation' }).click()
  await cinema.getByRole('dialog').waitFor()
  await cinema.getByRole('button', { name: 'Skip Intro' }).click()
  await cinema.close()
  console.log('both scenes advance and closing replay works')
} finally {
  await browser.close()
}

