import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import tailwindcss from "@tailwindcss/vite"
import { fileURLToPath, URL } from "node:url"
import type { Plugin } from "vite"
import { ABOUT_PAGE, HOME_TITLE } from "./src/lib/page-meta.ts"

const SITE_URL = "https://sonetopia.luckyabdillah.com"

/**
 * Writes about/index.html: index.html with the about page's own title, description and address.
 * Without it /about would name the home page as its canonical URL, which a script must not correct.
 */
function aboutPageHtml(): Plugin {
  return {
    name: "about-page-html",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const index = bundle["index.html"]
      if (index?.type !== "asset") this.error("index.html is not in the build")
      let html = String(index.source)
      if (!html.includes(`<title>${HOME_TITLE}</title>`)) {
        this.error("The title in index.html differs from HOME_TITLE in src/lib/page-meta.ts")
      }

      const url = SITE_URL + ABOUT_PAGE.path
      const values = {
        "<title>": ABOUT_PAGE.title,
        '<meta name="description" content="': ABOUT_PAGE.description,
        '<link rel="canonical" href="': url,
        '<meta property="og:title" content="': ABOUT_PAGE.title,
        '<meta property="og:description" content="': ABOUT_PAGE.description,
        '<meta property="og:url" content="': url,
      }
      for (const [before, value] of Object.entries(values)) {
        const [head, rest] = html.split(before)
        if (rest === undefined) this.error(`index.html no longer has ${before}`)
        html = head + before + value + rest.slice(rest.search(/["<]/))
      }
      this.emitFile({ type: "asset", fileName: "about/index.html", source: html })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), aboutPageHtml()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    // a fake browser takes far longer to set up than most tests to run, so only components get one;
    // a `.test.ts` that needs it says so with `// @vitest-environment jsdom` on its first line
    projects: [
      {
        extends: true,
        test: { name: "logic", environment: "node", include: ["src/**/*.test.ts"] },
      },
      {
        extends: true,
        test: { name: "components", environment: "jsdom", include: ["src/**/*.test.tsx"] },
      },
    ],
  },
  server: {
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
  },
})
