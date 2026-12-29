import { expect, test } from '@playwright/test'

const ARTIFACT_DIR =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/82258d61-17e3-42dc-8f59-4e485416b92b'

test.describe('SHADOW IQ End-to-End Verification', () => {
  test('empty start, validation rejection, exam persistence across reload, demo isolation & offline reload', async ({
    page,
    context,
  }, testInfo) => {
    const consoleErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', (err) => consoleErrors.push(err.message))

    await page.goto('/')
    await expect(page.getByText(/No Examination Data Recorded/i)).toBeVisible()

    // Screenshot empty state
    if (testInfo.project.name === 'mobile-android') {
      await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_mobile_empty.png`, fullPage: false })
    }

    // Check zero horizontal overflow at current viewport
    const checkOverflow = async (label: string) => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      )
      expect(overflow, `Horizontal overflow detected at ${label}`).toBe(false)
    }
    await checkOverflow(testInfo.project.name)

    // Extra 360px narrow Android check on mobile project
    if (testInfo.project.name === 'mobile-android') {
      await page.setViewportSize({ width: 360, height: 800 })
      await page.waitForTimeout(150)
      await checkOverflow('360x800 Android narrow')
      await page.setViewportSize({ width: 390, height: 844 })
    }

    // 1. Go to Exams and test negative marking math + invalid rejection
    await page.getByRole('button', { name: /Record First Exam/i }).click()
    await page.getByRole('button', { name: /Add Examination/i }).click()
    await page.getByLabel(/Examination Name/i).fill('Police Bharti Test 50Q')
    await page.getByLabel(/Total Questions/i).fill('50')
    await page.getByLabel(/Negative marking/i).check()
    await page.getByLabel(/Negative Penalty/i).fill('0.25')
    await page.getByLabel(/Time Used/i).fill('40')

    // Invalid entry: 49 + 1 + 1 = 51 !== 50
    await page.getByLabel(/^Correct/i).fill('49')
    await page.getByLabel(/^Incorrect/i).fill('1')
    await page.getByLabel(/^Unattempted/i).fill('1')
    await page.getByRole('button', { name: /Save Examination/i }).click()
    await expect(page.getByText(/Question count mismatch/i).first()).toBeVisible()

    // Valid Test 3: 40C, 8W, 2S, +1, -0.25 => Net 38/50 (76.0% score, 83.3% accuracy)
    await page.getByLabel(/^Correct/i).fill('40')
    await page.getByLabel(/^Incorrect/i).fill('8')
    await page.getByLabel(/^Unattempted/i).fill('2')
    await page.getByRole('button', { name: /Save Examination/i }).click()
    await expect(page.getByRole('heading', { name: 'Police Bharti Test 50Q' })).toBeVisible()
    await expect(page.getByText('38 / 50')).toBeVisible()
    await expect(page.getByText('76.0% score')).toBeVisible()
    await expect(page.getByText('83.3%')).toBeVisible()

    // Reload browser and confirm IndexedDB persistence
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Command Center' })).toBeVisible()
    await expect(page.getByText('83.3%').first()).toBeVisible()
    await expect(page.getByText('76.0%').first()).toBeVisible()

    // 2. Load isolated DEMO workspace & verify visual dashboards across routes
    await page.getByRole('button', { name: /Switch examination profile/i }).click()
    await page.getByRole('button', { name: /Manage Profiles & Subjects/i }).click()
    await page.getByRole('button', { name: /Create Demo Profile/i }).click()
    await expect(page.getByText(/DEMO Environment:/i)).toBeVisible()

    // Navigate back to Command Center with demo data
    if (testInfo.project.name === 'mobile-android') {
      await page.getByRole('button', { name: 'Command', exact: true }).click()
    } else {
      await page.getByRole('button', { name: 'Command Center' }).click()
    }
    await expect(page.getByText('Score vs Accuracy Trajectory')).toBeVisible()
    await page.waitForTimeout(350)
    await checkOverflow(`${testInfo.project.name} command demo`)
    await page.screenshot({
      path: `${ARTIFACT_DIR}/e2e_${testInfo.project.name}_command.png`,
      fullPage: false,
    })

    // Statistical Lab
    await page.getByRole('button', { name: testInfo.project.name === 'mobile-android' ? 'Lab' : 'Statistical Lab', exact: true }).click()
    await expect(page.getByText('Performance Trend & 3-Exam Rolling Average')).toBeVisible()
    await page.waitForTimeout(300)
    await checkOverflow(`${testInfo.project.name} lab`)
    if (testInfo.project.name === 'desktop') {
      await page.screenshot({
        path: `${ARTIFACT_DIR}/e2e_desktop_lab.png`,
        fullPage: false,
      })
    }

    // Forecast & Coach check via More drawer on mobile or sidebar on desktop
    if (testInfo.project.name === 'mobile-android') {
      await page.getByRole('button', { name: /Open more modules/i }).click()
      await page.getByRole('button', { name: 'Progress Forecast' }).click()
    } else {
      await page.getByRole('button', { name: 'Progress Forecast' }).click()
    }
    await expect(page.getByText('ESTIMATE ONLY', { exact: true })).toBeVisible()
    await checkOverflow(`${testInfo.project.name} forecast`)

    if (testInfo.project.name === 'mobile-android') {
      await page.getByRole('button', { name: /Open more modules/i }).click()
      await page.getByRole('button', { name: 'AI Coach' }).click()
    } else {
      await page.getByRole('button', { name: 'AI Coach' }).click()
    }
    await expect(page.getByRole('button', { name: /Offline Engine/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Online AI API/i })).toBeVisible()
    await page.getByRole('button', { name: 'Which subject should I prioritize?' }).click()
    await expect(page.getByText(/Grounded Evidence|Limited Sample/i)).toBeVisible()

    // Verify API Key Setup panel opens cleanly on Online switch
    await page.getByRole('button', { name: /Online AI API/i }).click()
    await expect(page.getByRole('textbox', { name: /API Key/i })).toBeVisible()
    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_desktop_coach_online.png`, fullPage: false })
    }
    await page.getByRole('button', { name: /Offline Engine/i }).click()

    // Verify Modal centers in viewport even on tall scrolled demo ExamsView
    if (testInfo.project.name === 'mobile-android') {
      await page.getByRole('button', { name: 'Exams', exact: true }).click()
    } else {
      await page.getByRole('button', { name: 'Examination Engine' }).click()
    }
    await page.evaluate(() => window.scrollTo(0, 600))
    await page.getByRole('button', { name: /Add Examination/i }).click()
    const modalBox = await page.getByRole('dialog', { name: /Record New Examination/i }).locator('> div').boundingBox()
    expect(modalBox, 'Modal bounding box missing').not.toBeNull()
    expect(modalBox!.y, `Modal opened offscreen (y=${modalBox!.y})`).toBeLessThan(120)
    await page.getByRole('button', { name: /Close dialog/i }).click()

    // Verify DEMO banner Exit button actually exits Demo Mode back to real profile
    await page.getByRole('button', { name: 'Exit', exact: true }).click()
    await expect(page.getByText(/DEMO Environment:/i)).toBeHidden()

    // Test Light Theme toggle visually on desktop
    if (testInfo.project.name === 'desktop') {
      await page.getByRole('button', { name: /Switch to light theme/i }).click()
      await page.waitForTimeout(200)
      await page.getByRole('button', { name: 'Command Center' }).click()
      await page.waitForTimeout(250)
      await page.screenshot({
        path: `${ARTIFACT_DIR}/e2e_desktop_light.png`,
        fullPage: false,
      })
      await page.getByRole('button', { name: /Switch to dark theme/i }).click()
    }

    // 3. Test Offline reload via Service Worker
    await page.waitForTimeout(800)
    await context.setOffline(true)
    await page.reload()
    await expect(page.locator('header').getByText('Offline', { exact: true })).toBeVisible()
    await context.setOffline(false)

    // Filter benign SW/font network offline notices
    const realErrors = consoleErrors.filter(
      (e) =>
        !e.includes('fonts.googleapis') &&
        !e.includes('fonts.gstatic') &&
        !e.includes('Failed to load resource') &&
        !e.includes('ERR_INTERNET_DISCONNECTED'),
    )
    expect(realErrors, `Unexpected console errors: ${realErrors.join('; ')}`).toHaveLength(0)
  })
})
