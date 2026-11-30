import { CodeBlock } from '../template/code-block'
import { Section } from '../template/project-frame'

export default function GithubAccounts() {
  return (
    <>
      <Section title="The problem">
        <p>
          GitHub won't let two accounts share an SSH key, and git happily
          commits with whatever email is in your global config. With a work
          and a personal account on one laptop, you end up pushing with the
          wrong key or committing as the wrong person.
        </p>
        <p>
          The fix has three parts: a key per account, an SSH host alias per
          account, and a git identity chosen by folder.
        </p>
      </Section>

      <Section title="1. A key per account">
        <CodeBlock
          label="shell"
          code={`
ssh-keygen -t ed25519 -C "you@personal.example" -f ~/.ssh/github_personal
ssh-keygen -t ed25519 -C "you@work.example"     -f ~/.ssh/github_work
`}
        />
        <p>
          Add each <code>.pub</code> file to its account under{' '}
          <em>Settings → SSH and GPG keys</em>.
        </p>
      </Section>

      <Section title="2. A host alias per account">
        <p>
          In <code>~/.ssh/config</code>, give each account its own host name
          that points at github.com with its own key.{' '}
          <code>IdentityFile</code> is the <strong>private</strong> key (no{' '}
          <code>.pub</code>), and <code>IdentitiesOnly</code> stops SSH from
          trying every key it knows about.
        </p>
        <CodeBlock
          label="~/.ssh/config"
          code={`
Host github-personal
  HostName github.com
  User git
  IdentityFile ~/.ssh/github_personal
  IdentitiesOnly yes
  AddKeysToAgent yes

Host github-work
  HostName github.com
  User git
  IdentityFile ~/.ssh/github_work
  IdentitiesOnly yes
  AddKeysToAgent yes
`}
        />
        <p>
          On macOS, add <code>UseKeychain yes</code> to each block if your keys
          have a passphrase. Then clone with the alias in place of github.com:
        </p>
        <CodeBlock
          label="shell"
          code={`
git clone git@github-work:my-company/service.git
git clone git@github-personal:me/side-project.git

# Existing repo? Point it at the right alias:
git remote set-url origin git@github-work:my-company/service.git
`}
        />
      </Section>

      <Section title="3. The right name and email, by folder">
        <p>
          Keep work and personal repos in separate folders and let git pick the
          identity with <code>includeIf</code>. The email lives in the included
          file, not in the <code>includeIf</code> block.
        </p>
        <CodeBlock
          label="~/.gitconfig"
          code={`
[user]
  name = Your Name
  email = you@personal.example

[includeIf "gitdir:~/git/work/"]
  path = ~/git/work/.gitconfig
`}
        />
        <CodeBlock
          label="~/git/work/.gitconfig"
          code={`
[user]
  email = you@work.example
`}
        />
        <p>
          The trailing slash on <code>gitdir:~/git/work/</code> matters: it
          matches every repo underneath. Check with{' '}
          <code>git config user.email</code> inside a repo.
        </p>
      </Section>
    </>
  )
}
