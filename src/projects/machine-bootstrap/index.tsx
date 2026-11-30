import { CodeBlock } from '../template/code-block'
import { Section } from '../template/project-frame'

export default function MachineBootstrap() {
  return (
    <>
      <Section title="The idea">
        <p>
          I keep one "home" repo that sets up any new machine (macOS, Ubuntu,
          or Ubuntu on WSL) with a single command: packages, shell, Node,
          dotfiles, SSH key, git identity, and every repo I work in.
        </p>
        <CodeBlock
          label="shell"
          code={`
git clone <home-repo> ~/git/home
~/git/home/setup/bootstrap.sh
`}
        />
      </Section>

      <Section title="Steps you can re-run">
        <p>
          The script is a list of small <code>step_*</code> functions. Each one
          checks before it changes anything, so running it twice is harmless.
          With no arguments it runs them all; with names it runs only those.
        </p>
        <CodeBlock
          label="bootstrap.sh (shape)"
          code={`
#!/usr/bin/env bash
set -euo pipefail

ALL_STEPS=(packages zsh node dotfiles git ssh repos shell)

step_node()     { have nvm || install_nvm; nvm install --lts; }
step_dotfiles() { for f in .zshrc .vimrc; do link "$REPO/rc/$f" "$HOME/$f"; done; }
# ...one function per step

main() {
  local steps=("$@")
  [[ \${#steps[@]} -gt 0 ]] || steps=("\${ALL_STEPS[@]}")
  for s in "\${steps[@]}"; do
    declare -F "step_$s" >/dev/null || { echo "Unknown step: $s" >&2; exit 1; }
  done
  for s in "\${steps[@]}"; do "step_$s"; done
}
main "$@"
`}
        />
        <CodeBlock
          label="shell"
          code={`
setup/bootstrap.sh dotfiles git   # just these two
`}
        />
        <p>
          Validating every step name before running any means a typo fails
          fast instead of halfway through.
        </p>
      </Section>

      <Section title="Link, don't copy">
        <p>
          Dotfiles are symlinked into <code>$HOME</code>, so editing them in
          the repo takes effect immediately and every change is versioned. A
          real file already in the way is moved to <code>.bak</code>, never
          overwritten.
        </p>
        <CodeBlock
          label="bootstrap.sh"
          code={`
link() {
  local src="$1" dest="$2"
  [[ -L $dest && "$(readlink "$dest")" == "$src" ]] && return
  [[ -e $dest || -L $dest ]] && mv "$dest" "$dest.bak"
  mkdir -p "$(dirname "$dest")"
  ln -s "$src" "$dest"
}
`}
        />
      </Section>

      <Section title="Small touches that pay off">
        <ul>
          <li>
            <strong>Detect the OS once</strong> (<code>uname</code>, plus{' '}
            <code>/proc/version</code> for WSL) and branch inside steps, so one
            script covers every machine.
          </li>
          <li>
            <strong>A repo list</strong>: a plain text file of repos that a{' '}
            <code>repos</code> step clones if they're missing.
          </li>
          <li>
            <strong>Per-machine settings</strong> in a git-ignored{' '}
            <code>local.env</code>, with a committed{' '}
            <code>local.env.example</code>.
          </li>
          <li>
            <strong>On WSL</strong>, keep repos you work in a lot inside the
            Linux filesystem; tools are much slower on the Windows drive.
          </li>
        </ul>
      </Section>
    </>
  )
}
