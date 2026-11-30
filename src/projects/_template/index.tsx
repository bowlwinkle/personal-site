// Starter for a new hosted project. Copy this folder to src/projects/<slug>/
// and register it in src/projects/private/registry.ts (new projects start
// private). The `host-project` skill in the bowlwinkle marketplace does this.
//
// The frame around this component (back link, title, description, tags, and
// the "On this page" outline) comes from the registry entry and
// template/project-frame.tsx, so this file is only the content.
//
// - Wrap content in <Section title="..."> to add it to the outline.
// - Anything goes inside a Section: text, components, canvas, iframes, ...
// - Styles: add a ./styles.scss next to this file and import it here. Root
//   your selectors at a class on your own wrapper so they stay in this project.
// - Import heavy libraries here, not in shared code, so they stay in this
//   project's chunk.
//
// Private data: once deployed, the code in this folder is a static file
// that anyone can download if they find it, even for a private project. The
// sign-in only stops it loading for other visitors. Keep anything secret out
// of the code: store it in your Google account (a Drive file, a Sheet, Tasks)
// and fetch it at runtime with your sign-in token, the way the dashboard
// does (`authState.token` from useGoogleAuth in
// src/features/google_auth_context.tsx). Google then decides who can read
// it, so only you can. The sign-in currently grants Tasks and Calendar only;
// Drive or Sheets need a scope added to REQUESTED_SCOPES in
// src/features/google_workspace_sync.ts and to the OAuth consent screen.

import { Section } from '../template/project-frame'

export default function Project() {
  return (
    <>
      <Section title="What it is">
        <p>Describe the project in a sentence or two.</p>
      </Section>

      <Section title="Try it">
        <p>The interactive part goes here.</p>
      </Section>

      <Section title="How it works">
        <p>Notes, code, links, whatever is useful.</p>
      </Section>
    </>
  )
}
