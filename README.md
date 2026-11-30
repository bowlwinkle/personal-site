# Personal Site

## Commands

```shell
yarn start
yarn style
yarn lint
yarn build
yarn analyze
yarn test
```

## Deployment

The site is hosted from Github. A small redirect script is in `index.html` to load index and forward the path and query parameters once the SPA is loaded.
Everything is deployed when merged to main and is deployed via `Github Actions`.

## Google Integration Setup

Setting up the Milestone Dashboard requires configuring a Google Cloud project, enabling the Google Tasks and Calendar APIs, and setting up OAuth credentials. Detailed step-by-step instructions can be found in the [Google Integration Setup Guide](docs/google_setup.md).


## Site modes

The public site has two modes, set in `src/features/site-mode.ts`:

- **Employed** (default): leads with where I work and the public projects.
- **Looking**: resume-forward, with experience, projects, skills, resume, and an "open to new roles" call to action.

Switch the deployed mode with `REACT_APP_SITE_MODE=looking` (or `employed`) in the build step of `.github/workflows/deploy.yml`. To preview a mode without redeploying, add `?mode=looking` or `?mode=employed` to any URL. It sticks for that browser tab; `?mode=reset` clears it.

Current job, title, and links live in `src/data/profile.ts`.

## Projects and /me

Hosted projects live in `src/projects/<slug>/`. Each one is a component that renders inside a shared frame (`src/projects/template/`): back link, title, description, tags, and an "On this page" outline built from its `<Section>`s. The content is free-form.

| | Listed in | Served at | Who sees it |
|---|---|---|---|
| Private | `src/projects/private/registry.ts` | `/me/<slug>` | Only you, after Google sign-in |
| Public | `src/projects/registry.ts` | `/projects/<slug>`, home, `/showcase` | Everyone |

New projects start private. To publish one, move its entry to the public registry.

`/me` is your page after Google sign-in: private projects, public projects, and a link to the dashboard.

What is and isn't protected:

- **Code is hidden, not protected.** Private projects are behind a dynamic `import()` in `src/pages/me/me.tsx`, so they're out of the main bundle and never load for other visitors. But on a static host their files still exist and can be fetched by anyone who finds the URL.
- **Data from Google is protected.** The dashboard fetches your Tasks and Calendar with your sign-in token, so anyone else who signs in only ever gets their own data. Private projects should do the same: keep anything secret in your Google account and fetch it at runtime, never in the code. Sign-in currently grants Tasks and Calendar; for Drive or Sheets, add a scope to `REQUESTED_SCOPES` in `src/features/google_workspace_sync.ts` and to the OAuth consent screen (see [docs/google_setup.md](docs/google_setup.md)).

To add a project, copy `src/projects/_template/` or use the `host-project` skill from the bowlwinkle marketplace.

## Future work

- **Move off Semantic UI.** Not urgent, but it fights the theming (its own `!important` rules, heavy global CSS) and adds a lot of bundle weight. New UI is written as plain HTML with the classes in `src/styles/site.scss` and the theme CSS variables from `src/utilities/theme-mixins.scss`, so there's less to migrate. Still on Semantic: the mobile sidebar, theme dropdown, `Container`, popups and icons, the Skills page, the 404 page, and the dashboard.
- **Avoid `!important`.** Fix the conflicting selector instead. The theme mixin wraps its catch-all rules in `:where()` so component styles can override them by load order.
