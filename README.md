# visor-site

The site at visor.macedonga.com: Visor's page, the developers' page, the VDK docs and the protocol reference. It is
the only home of those docs.

| Folder | What it holds |
|---|---|
| `src/content/docs` | The VDK docs, one Markdown page each. The `visor` command in visor-kit bundles them. |
| `src/content/protocol` | The protocol pages, in the wiki's style: `Page-Name.md`, links as `[Page-Name](Page-Name)`, groups in `_Sidebar.md`. |
| `src/pages` | The pages: Visor (`index.astro`), its install links for iPhone (`iphone.astro`), Visor for a computer (`desktop.astro`), developers, and the two books. |
| `public/shots` | Renders from `visor fake`'s Display simulator, `desktop-*.webp` from Visor on a computer with its fake phone, `phone-*.webp`, the phone app's screens from the app repo's `docs/screenshots`, and `pair.webp`, the pair cut from one of them. |

    npm ci
    npm run dev        # http://localhost:4321, also on the network
    npm run build      # the site and its search index in dist/

A push to main deploys it (`.github/workflows/deploy.yml`).
