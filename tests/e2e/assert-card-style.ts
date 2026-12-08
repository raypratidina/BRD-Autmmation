import { expect, type Page } from "@playwright/test";

export async function expectFlatCards(page: Page, minimum = 1) {
  const surfaces = await page
    .locator(".kin-card:visible, .kin-phone-frame:visible")
    .evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element);
        return {
          element:
            element.tagName + ": " + element.textContent?.trim().slice(0, 60),
          widths: [
            style.borderTopWidth,
            style.borderRightWidth,
            style.borderBottomWidth,
            style.borderLeftWidth,
          ],
          colors: [
            style.borderTopColor,
            style.borderRightColor,
            style.borderBottomColor,
            style.borderLeftColor,
          ],
          styles: [
            style.borderTopStyle,
            style.borderRightStyle,
            style.borderBottomStyle,
            style.borderLeftStyle,
          ],
          shadow: style.boxShadow,
          radius: style.borderRadius,
          phone: element.classList.contains("kin-phone-frame"),
        };
      }),
    );
  expect(surfaces.length).toBeGreaterThanOrEqual(minimum);
  expect(
    surfaces.filter(
      (surface) =>
        surface.widths.some((value) => value !== "1px") ||
        surface.colors.some((value) => value !== "rgb(196, 196, 196)") ||
        surface.styles.some((value) => value !== "solid") ||
        surface.shadow !== "none" ||
        surface.radius !== (surface.phone ? "32px" : "12px"),
    ),
  ).toEqual([]);
}
