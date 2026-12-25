/**
 * Design-system rules applied to HTML stored in Firestore (home page, app pages, docs, policies)
 * when it is served. Doing it here means pages edited in the admin panel always follow the rules,
 * without anyone having to remember them.
 *
 *  - One hue: Apple-style cool greys are swapped for warm greys of the same lightness, tinted with
 *    the site's cream accent (#f4f0e6, hue ~43°), so every neutral shares one hue.
 *  - 60fps: `backdrop-filter` blurs are removed. Our pages sit on solid black, so the blur is
 *    invisible, but it forces the browser to repaint large areas on every scroll frame.
 *  - Full screens in svh: `vh` units become `svh`, so full-height layouts don't jump when a phone's
 *    address bar shows or hides.
 */

const WARM_GREYS: Record<string, string> = {
  '#f5f5f7': '#f7f7f5', '#f2f2f2': '#f4f3f0', '#e8e8ed': '#edece8', '#e5e5ea': '#ebe9e4',
  '#d2d2d7': '#d9d6d0', '#a1a1a6': '#ada79a', '#9a9aa3': '#a8a395', '#8f8f94': '#9c9687',
  '#86868b': '#948e7d', '#6e6e73': '#7c7565', '#555559': '#605b4e', '#3a3a3e': '#423f36',
  '#333336': '#3a372f', '#2c2c2e': '#322f28', '#222226': '#282620', '#222224': '#272420',
  '#1c1c1e': '#211f19', '#1a1a1c': '#1f1d17', '#111112': '#14130f', '#0d0d0f': '#100f0c',
};
const GREY_RE = new RegExp(Object.keys(WARM_GREYS).join('|'), 'gi');

/** The page's own <meta name="description"> from stored HTML, for search results and link previews. */
export function contentDescription(html: string | undefined | null): string | null {
  if (!html) return null;
  const m = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{20,})["']/i)
    ?? html.match(/<meta[^>]+content=["']([^"']{20,})["'][^>]+name=["']description["']/i);
  return m ? m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim().slice(0, 300) : null;
}

export function applyDesignSystem(html: string | undefined | null): string {
  if (!html) return '';
  return html
    .replace(GREY_RE, (m) => WARM_GREYS[m.toLowerCase()] ?? m)
    // Drop backdrop-filter declarations (both prefixed and standard).
    .replace(/(?:-webkit-)?backdrop-filter\s*:[^;"}]*;?/gi, '')
    // vh -> svh (leaves svh/dvh/lvh untouched).
    .replace(/(\d*\.?\d+)vh\b/g, '$1svh');
}
