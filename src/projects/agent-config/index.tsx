import { CodeBlock } from '../template/code-block'
import { Section } from '../template/project-frame'

export default function AgentConfig() {
  return (
    <>
      <Section title="The problem">
        <p>
          I use more than one AI coding agent (Claude Code and Codex). Each
          reads its own instructions file and its own skills folder, so
          anything I teach one, the other doesn't know, and the copies drift.
        </p>
      </Section>

      <Section title="One source, linked everywhere">
        <p>
          Instructions and skills live once, in my home repo. A bootstrap step
          symlinks them into each agent's config folder, so an edit reaches
          every agent immediately.
        </p>
        <CodeBlock
          label="layout"
          code={`
agents/
  AGENTS.md              -> ~/.claude/CLAUDE.md, ~/.codex/AGENTS.md
  skills/
    <name>/SKILL.md      -> ~/.claude/skills/<name>, ~/.agents/skills/<name>
`}
        />
        <CodeBlock
          label="bootstrap.sh"
          code={`
step_agents() {
  link "$REPO/agents/AGENTS.md" "$HOME/.claude/CLAUDE.md"
  link "$REPO/agents/AGENTS.md" "$HOME/.codex/AGENTS.md"
  for skill in "$REPO"/agents/skills/*/; do
    name="$(basename "$skill")"
    link "\${skill%/}" "$HOME/.claude/skills/$name"
    link "\${skill%/}" "$HOME/.agents/skills/$name"
  done
}
`}
        />
        <p>
          Skills use only the portable <code>SKILL.md</code> fields (
          <code>name</code>, <code>description</code>) so every agent can read
          them.
        </p>
      </Section>

      <Section title="Same trick inside each repo">
        <p>
          Every project gets an <code>AGENTS.md</code> as the real file, and a{' '}
          <code>CLAUDE.md</code> that only imports it:
        </p>
        <CodeBlock label="CLAUDE.md" code={`@AGENTS.md`} />
      </Section>

      <Section title="Machines I don't bootstrap">
        <p>
          For a laptop I can't fully set up (a work machine, say), the same{' '}
          <code>agents/</code> folder doubles as a plugin, listed in a
          marketplace manifest at the repo root. Both agents can install the
          skills from it with no symlinks. Use one or the other on a machine,
          not both, or every skill loads twice.
        </p>
      </Section>
    </>
  )
}
