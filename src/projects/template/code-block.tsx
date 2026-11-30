import { useState } from 'react'
import { Icon } from 'semantic-ui-react'

/** A copyable code block for project pages. */
export function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const text = code.replace(/^\n/, '').replace(/\s+$/, '')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard can be blocked; the text is still selectable
    }
  }

  return (
    <figure className="codeBlock">
      <figcaption>
        <span>{label}</span>
        <button type="button" onClick={copy} aria-label="Copy code">
          <Icon name={copied ? 'check' : 'copy outline'} />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </figcaption>
      <pre>
        <code>{text}</code>
      </pre>
    </figure>
  )
}
