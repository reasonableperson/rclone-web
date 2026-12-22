import { expect, test } from '@playwright/test'
import { loginUrl } from './helpers'

for (const width of [320, 390]) {
    test(`all navigation links are reachable at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 })
        await page.goto(loginUrl())

        const nav = page.getByRole('navigation')
        const serves = nav.getByRole('link', { name: 'Serves', exact: true })
        await expect(serves).toBeAttached()

        const initial = await nav.evaluate((element) => ({
            overflow: getComputedStyle(element).overflowX,
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
        }))
        expect(initial.overflow).toBe('auto')
        expect(initial.scrollWidth).toBeGreaterThan(initial.clientWidth)

        const amount = await serves.evaluate((link) =>
            Math.ceil(
                link.getBoundingClientRect().right -
                    (link.parentElement?.getBoundingClientRect().right ?? 0)
            )
        )
        expect(amount).toBeGreaterThan(0)
        await nav.hover()
        await page.mouse.wheel(amount + 8, 0)
        await expect.poll(() => nav.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
        await expect(serves).toBeInViewport({ ratio: 0.98 })
        await serves.click()
        await expect(page).toHaveURL(/\/serves$/)

        for (const path of ['/settings', '/transfers', '/mounts', '/remotes', '/local', '/']) {
            const link = nav.locator(`a[href="${path}"]`)
            await link.scrollIntoViewIfNeeded()
            await expect(link).toBeInViewport({ ratio: 0.98 })
            await link.click()
            await expect.poll(() => new URL(page.url()).pathname).toBe(path)
        }
    })
}
