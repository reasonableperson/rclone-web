import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { getTestEnv, loginUrl, rcloneRC } from './helpers'

const remotes = Array.from(
    { length: 24 },
    (_, i) => `mobile-test-${process.pid}-${String(i).padStart(2, '0')}`
)
let root: string

test.beforeAll(async () => {
    root = mkdtempSync(path.join(tmpdir(), 'rclone-explorer-mobile-'))
    for (let i = 0; i < 24; i++) {
        writeFileSync(path.join(root, `recording-${String(i).padStart(2, '0')}.mp4`), '')
    }
    for (const name of remotes) {
        await rcloneRC('/config/create', { name, type: 'alias', parameters: { remote: root } })
    }
})

test.afterAll(async () => {
    for (const name of remotes) {
        await rcloneRC('/config/delete', { name })
    }
    if (root) rmSync(root, { recursive: true, force: true })
})

for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
]) {
    test(`Explorer locations and filenames are usable at ${viewport.width}×${viewport.height}`, async ({
        page,
    }) => {
        await page.setViewportSize(viewport)
        await page.goto(loginUrl())
        await page.waitForURL(getTestEnv().appUrl + '/')
        await page.getByRole('link', { name: 'Explorer', exact: true }).click()

        const locations = page.getByRole('navigation', { name: 'Choose a disk or remote' })
        const lastRemote = locations.getByRole('link', { name: remotes[23], exact: true })
        await expect(lastRemote).toBeAttached()
        await expect(
            locations.getByRole('link', { name: remotes[0], exact: true })
        ).toBeInViewport()
        await expect(lastRemote).not.toBeInViewport()
        await locations.hover({ position: { x: 40, y: 90 } })
        await page.mouse.wheel(0, 2000)
        await expect(lastRemote).toBeInViewport()
        await lastRemote.click()

        await expect(locations).toBeHidden()
        const search = page.getByRole('textbox', { name: 'Search files and folders' })
        const firstFile = page.getByRole('cell', { name: 'recording-00.mp4', exact: true })
        const lastFile = page.getByRole('cell', { name: 'recording-23.mp4', exact: true })
        await expect(firstFile).toBeInViewport()
        expect((await firstFile.boundingBox())?.width).toBeGreaterThan(100)
        await expect(page.getByRole('columnheader', { name: 'Modified' })).toBeHidden()

        await search.fill('recording-00')
        await expect(page.getByRole('row')).toHaveCount(2)
        await search.clear()
        await expect(lastFile).toBeAttached()
        await firstFile.hover()
        await page.mouse.wheel(0, 2400)
        await expect(lastFile).toBeInViewport()
        await expect(search).not.toBeInViewport()

        const picker = page.getByRole('button', { name: 'Choose a disk or remote' })
        await expect(picker).toBeInViewport()
        await picker.click()
        await expect(locations).toBeVisible()
        await expect(search).toBeHidden()
        await picker.click()
        await expect(lastFile).toBeInViewport()
    })
}
