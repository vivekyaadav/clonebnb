// Renders every *.mmd here to .png (2x) and .svg with Mermaid 12.4.1.
// Run from docs/diagrams/ in the Playwright image (needs network for the Mermaid CDN):
//   docker run --rm -v "$PWD":/d -w /d mcr.microsoft.com/playwright:v1.66.0 node render.mjs
// (with the playwright npm package available to node).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1200 }, deviceScaleFactor: 2 });
for (const file of readdirSync(".").filter((f) => f.endsWith(".mmd"))) {
  const name = file.replace(/\.mmd$/, "");
  const source = readFileSync(file, "utf8");
  // Render in the page and get the SVG back directly (no globals, no timing races).
  const svg = await page.evaluate(async ({ src, id }) => {
    const { default: mermaid } = await import("https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs");
    mermaid.initialize({
      startOnLoad: false,
      theme: "base",
      flowchart: { curve: "basis", padding: 14, nodeSpacing: 40, rankSpacing: 55 },
      themeVariables: { fontFamily: "Inter, Helvetica, Arial, sans-serif", fontSize: "15px" },
    });
    return (await mermaid.render(id, src)).svg;
  }, { src: source, id: `d-${name}` });
  await page.setContent(`<body style="margin:0;background:#fff"><div id="out">${svg}</div></body>`);
  writeFileSync(`${name}.svg`, svg);
  await page.evaluate(() => {
    const s = document.querySelector("#out svg");
    s.setAttribute("width", Math.ceil(s.getBBox().width) + 40);
    s.setAttribute("style", "max-width:none;padding:20px");
  });
  await page.locator("#out svg").screenshot({ path: `${name}.png` });
  console.log(`wrote ${name}.png and ${name}.svg`);
}
await browser.close();
