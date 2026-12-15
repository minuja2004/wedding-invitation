import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, devices } from 'playwright-core'

const wedding = JSON.parse(await readFile(new URL('../shared/wedding.json', import.meta.url), 'utf8'))
const groomShort = wedding.groomShortName || wedding.groomName
const brideShort = wedding.brideShortName || wedding.brideName
const expectedTitle = `The Wedding of ${groomShort} & ${brideShort}`

async function completeIntro(page) {
  const stage = page.locator('.intro-stage')
  await stage.waitFor({ state: 'visible' })
  // Main invitation must remain hidden before petals.mp4 finishes
  assert.equal(await page.locator('.invitation-site').evaluate(el => getComputedStyle(el).visibility), 'hidden')
  await page.waitForFunction(() => {
    const palace = document.querySelector('.intro-video-palace')
    return palace && palace.tagName === 'VIDEO' && /palace(-mobile)?\.mp4$/.test(palace.currentSrc) && getComputedStyle(palace).objectFit === 'cover'
  })
  const openButton = page.getByRole('button', { name: 'Open Invitation' })
  await openButton.waitFor({ state: 'visible' })
  await openButton.click()

  // palace.mp4 pauses and petals.mp4 starts playing while single background audio stays active at 40%
  await page.waitForFunction(() => {
    const palace = document.querySelector('.intro-video-palace')
    const petals = document.querySelector('.intro-video-petals')
    const audios = document.querySelectorAll('audio')
    const audio = audios[0]
    return (
      palace?.paused === true &&
      /petals(-mobile)?\.mp4$/.test(petals?.currentSrc || '') &&
      Number.isFinite(petals.duration) &&
      petals.currentTime > 0 &&
      audios.length === 1 &&
      Math.abs(audio.volume - 0.4) < 0.001 &&
      audio.loop === true &&
      audio.paused === false
    )
  })
  const timeBeforeReveal = await page.locator('audio').evaluate((el) => el.currentTime)

  // Advance near the natural end of petals.mp4 so the ended event triggers cleanly
  await page.locator('.intro-video-petals').evaluate(video => {
    video.currentTime = Math.max(0, video.duration - 0.15)
  })

  await stage.waitFor({ state: 'detached', timeout: 8000 })
  assert.equal(await page.locator('.invitation-site').evaluate(el => getComputedStyle(el).visibility), 'visible')
  const audioAfterReveal = await page.locator('audio').evaluate((el) => ({
    count: document.querySelectorAll('audio').length,
    paused: el.paused,
    muted: el.muted,
    volume: el.volume,
    currentTime: el.currentTime,
  }))
  assert.equal(audioAfterReveal.count, 1)
  assert.equal(audioAfterReveal.paused, false)
  assert.equal(audioAfterReveal.muted, false)
  assert.equal(audioAfterReveal.volume, 0.4)
  assert.equal(audioAfterReveal.currentTime >= timeBeforeReveal, true)

  // Floating mute / unmute button controls the single audio instance without resetting playback
  const muteBtn = page.getByRole('button', { name: 'Mute music' })
  await muteBtn.waitFor({ state: 'visible' })
  await muteBtn.click()
  const mutedState = await page.locator('audio').evaluate((el) => ({
    muted: el.muted,
    currentTime: el.currentTime,
  }))
  assert.equal(mutedState.muted, true)
  assert.equal(mutedState.currentTime >= audioAfterReveal.currentTime, true)

  const unmuteBtn = page.getByRole('button', { name: 'Unmute music' })
  await unmuteBtn.waitFor({ state: 'visible' })
  await unmuteBtn.click()
  const unmutedState = await page.locator('audio').evaluate((el) => ({
    count: document.querySelectorAll('audio').length,
    muted: el.muted,
    paused: el.paused,
    volume: el.volume,
    currentTime: el.currentTime,
  }))
  assert.equal(unmutedState.count, 1)
  assert.equal(unmutedState.muted, false)
  assert.equal(unmutedState.paused, false)
  assert.equal(unmutedState.volume, 0.4)
  assert.equal(unmutedState.currentTime >= mutedState.currentTime, true)
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const [name, options] of [
    ['desktop', { viewport: { width: 1440, height: 900 } }],
    ['mobile', devices['iPhone 13']],
    ['narrow', { viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true }],
  ]) {
    const page = await browser.newPage({ ...options, acceptDownloads: true })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.title(), expectedTitle)
    await page.waitForFunction(() => {
      const layer = document.querySelector('.intro-cta-layer.is-visible')
      return layer && Number(getComputedStyle(layer).opacity) >= 0.99
    })
    await page.screenshot({ path: '.qa/' + name + '-intro.png' })

    await completeIntro(page)

    await page.locator('.cover-portrait img').evaluate(img => img.decode())
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true, name + ' should not overflow horizontally')
    assert.equal(await page.locator('.formal-names').getByText(wedding.brideName, { exact: true }).count(), 1)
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
    assert.match(await page.getByRole('link', { name: 'Get Directions' }).getAttribute('href'), /Saminro%20Grand%20Palace%2C%20Makola/)
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Add to Calendar' }).click()])
    const ics = await readFile(await download.path(), 'utf8')
    assert.match(ics, /DTSTART:20270218T044200Z\r\n/)
    assert.match(ics, new RegExp(`SUMMARY:${expectedTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\r\\n`))
    assert.doesNotMatch(ics, /DTEND/)
    const submitButton = page.getByRole('button', { name: 'Submit RSVP' })
    await submitButton.waitFor({ state: 'visible' })
    assert.equal(await submitButton.isDisabled(), false)
    assert.equal(await page.getByText('Demo mode. RSVP submissions are disabled.').count(), 0)
    const guestSelect = page.getByLabel('How many people will be attending?')
    assert.deepEqual(
      await guestSelect.locator('option').evaluateAll((opts) => opts.map((o) => o.value).filter(Boolean)),
      ['1', '2', '3', '4', '5', '6'],
    )
    assert.deepEqual(
      await guestSelect.locator('option').evaluateAll((opts) => opts.filter((o) => o.value).map((o) => o.textContent?.trim())),
      ['1 Person', '2 People', '3 People', '4 People', '5 People', '6 People'],
    )
    assert.equal(await page.getByLabel('Guest 1 Name').count(), 0)

    // Submitting with missing required fields shows validation messages
    await submitButton.click()
    await page.getByText('Please select how many people will be attending (1 to 6).').waitFor({ state: 'visible' })
    await page.getByText('Please select whether you will be attending the Poruwa Ceremony.').waitFor({ state: 'visible' })

    await guestSelect.selectOption('6')
    for (const i of [1, 2, 3, 4, 5, 6]) {
      await page.getByLabel(`Guest ${i} Name`).waitFor({ state: 'visible' })
    }
    await page.getByLabel('Guest 1 Name').fill('Amaya Perera')
    await page.getByLabel('Guest 2 Name').fill('Kasun Silva')
    await page.getByLabel('Guest 3 Name').fill('Nimali Fernando')
    await page.getByLabel('Guest 4 Name').fill('Ruwan Jayawardena')
    await page.getByLabel('Guest 5 Name').fill('Dilshan Perera')
    await page.getByLabel('Guest 6 Name').fill('Kavindi Silva')

    // Decreasing guest count hides extra inputs and clears their values
    await guestSelect.selectOption('2')
    for (const i of [3, 4, 5, 6]) {
      await page.getByLabel(`Guest ${i} Name`).waitFor({ state: 'detached' })
      assert.equal(await page.getByLabel(`Guest ${i} Name`).count(), 0)
    }
    assert.equal(await page.getByLabel('Guest 1 Name').inputValue(), 'Amaya Perera')
    assert.equal(await page.getByLabel('Guest 2 Name').inputValue(), 'Kasun Silva')

    await guestSelect.selectOption('6')
    for (const i of [3, 4, 5, 6]) {
      assert.equal(await page.getByLabel(`Guest ${i} Name`).inputValue(), '')
    }

    await guestSelect.selectOption('2')
    const poruwaYes = page.getByLabel('Yes, I will attend.')
    const poruwaNo = page.getByLabel('No, I will not attend.')
    await poruwaYes.check({ force: true })
    assert.equal(await poruwaYes.isChecked(), true)
    assert.equal(await poruwaNo.isChecked(), false)
    const messageBox = page.getByLabel(/A Message for the Couple/)
    assert.equal(await messageBox.getAttribute('placeholder'), 'Write your wishes for the happy couple...')
    await page.locator('#venue').scrollIntoViewIfNeeded()
    await page.locator('#venue img').evaluate(img => img.decode())
    await page.locator('#venue').screenshot({ path: '.qa/' + name + '-venue.png', animations: 'disabled' })
    await page.locator('#rsvp').scrollIntoViewIfNeeded()
    await page.locator('#rsvp').screenshot({ path: '.qa/' + name + '-rsvp.png', animations: 'disabled' })

    // Verify WhatsApp submission URL format (with empty message -> "No message provided.")
    const capturedWhatsAppUrls = []
    await page.route('https://wa.me/**', async (route) => {
      capturedWhatsAppUrls.push(route.request().url())
      await route.fulfill({ status: 204 })
    })
    await submitButton.click()
    await page.waitForTimeout(150)
    assert.equal(capturedWhatsAppUrls.length, 1)
    assert.match(capturedWhatsAppUrls[0], /^https:\/\/wa\.me\/393888538930\?text=/)
    const decodedEmpty = decodeURIComponent(capturedWhatsAppUrls[0].split('?text=')[1] || '')
    assert.equal(
      decodedEmpty,
      [
        '*NEW WEDDING RSVP* 💍',
        '',
        '*Number of Guests:* 2',
        '',
        '*Guest Names:*',
        '1. Amaya Perera',
        '2. Kasun Silva',
        '',
        '*Poruwa Ceremony Attendance:* Yes, I will attend',
        '',
        '*A Message for the Couple:*',
        'No message provided.',
      ].join('\n'),
    )

    // Verify 6 guests + "No, I will not attend." + custom message
    await guestSelect.selectOption('6')
    await page.getByLabel('Guest 3 Name').fill('Nimali Fernando')
    await page.getByLabel('Guest 4 Name').fill('Ruwan Jayawardena')
    await page.getByLabel('Guest 5 Name').fill('Dilshan Perera')
    await page.getByLabel('Guest 6 Name').fill('Kavindi Silva')
    await poruwaNo.check({ force: true })
    assert.equal(await poruwaNo.isChecked(), true)
    assert.equal(await poruwaYes.isChecked(), false)
    await messageBox.fill('Wishing you both a lifetime of happiness!')
    await submitButton.click()
    await page.waitForTimeout(150)
    assert.equal(capturedWhatsAppUrls.length, 2)
    const decodedSix = decodeURIComponent(capturedWhatsAppUrls[1].split('?text=')[1] || '')
    assert.equal(
      decodedSix,
      [
        '*NEW WEDDING RSVP* 💍',
        '',
        '*Number of Guests:* 6',
        '',
        '*Guest Names:*',
        '1. Amaya Perera',
        '2. Kasun Silva',
        '3. Nimali Fernando',
        '4. Ruwan Jayawardena',
        '5. Dilshan Perera',
        '6. Kavindi Silva',
        '',
        '*Poruwa Ceremony Attendance:* No, I will not attend',
        '',
        '*A Message for the Couple:*',
        'Wishing you both a lifetime of happiness!',
      ].join('\n'),
    )
    assert.deepEqual(errors, [])
    await page.close()
    console.log(name + ' passed')
  }

  // Test Replay Invitation flow
  const replay = await browser.newPage(devices['iPhone 13'])
  await replay.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
  await completeIntro(replay)
  await replay.getByRole('button', { name: 'Replay Invitation' }).click()
  await completeIntro(replay)
  await replay.close()
  console.log('replay invitation flow passed')
} finally {
  await browser.close()
}
