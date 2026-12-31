/** Same text as the title in index.html; the build stops when they differ. */
export const HOME_TITLE = "Sonetopia: private audio library with synced lyrics"

/** What search engines and link previews show for the about page (see `aboutPageHtml` in vite.config.ts). */
export const ABOUT_PAGE = {
  // with the slash: the page is a folder on the server, which sends /about here
  path: "/about/",
  title: "About Sonetopia: a quiet home for the audio you own",
  description:
    "Sonetopia is a quiet home for the audio you already own. Add once, then listen from any browser, with playlists, synced lyrics and a library only you can see.",
}
