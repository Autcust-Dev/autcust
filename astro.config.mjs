// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
  site: 'https://autcust.com',
  output: 'server',
  adapter: cloudflare({
    imageService: 'passthrough'
  }),
  build: {
    // Put the CSS straight into each page instead of a separate file the browser must fetch
    // before it can show anything (removes a render-blocking request).
    inlineStylesheets: 'always'
  }
});
