import { X } from 'lucide-react'
import { ReactNode } from 'react'
import { compassName } from '../geo/measure'

// Small shared pieces of the hunting map UI. Plain HTML + hunt.scss; no
// Semantic UI.

export function Sheet({
  title,
  subtitle,
  onClose,
  actions,
  children,
  wide,
}: {
  title: ReactNode
  subtitle?: ReactNode
  onClose: () => void
  actions?: ReactNode
  children: ReactNode
  wide?: boolean
}) {
  return (
    <section
      className={`hSheet${wide ? ' wide' : ''}`}
      aria-label={typeof title === 'string' ? title : undefined}
    >
      <header className="hSheetHead">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="hSub">{subtitle}</p>}
        </div>
        <button
          type="button"
          className="hIconBtn"
          onClick={onClose}
          aria-label="Close"
        >
          <X size={20} />
        </button>
      </header>
      <div className="hSheetBody">{children}</div>
      {actions && <footer className="hSheetActions">{actions}</footer>}
    </section>
  )
}

/** An arrow pointing the way the wind is blowing (downwind), labelled with where it comes from. */
export function WindArrow({
  from,
  size = 22,
}: {
  from: number
  size?: number
}) {
  return (
    <span
      className="windArrow"
      title={`Wind from ${compassName(from)} (${Math.round(from)}°)`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{ transform: `rotate(${from + 180}deg)` }}
        aria-hidden
      >
        <path
          d="M12 2 L18 14 L13 12 L13 22 L11 22 L11 12 L6 14 Z"
          fill="currentColor"
        />
      </svg>
    </span>
  )
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="hStat">
      <span className="hStatValue">{value}</span>
      <span className="hStatLabel">{label}</span>
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
}) {
  return (
    <label className="hToggle">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="hToggleTrack" aria-hidden />
      <span className="hToggleLabel">{label}</span>
    </label>
  )
}

export function Credit({ children }: { children: ReactNode }) {
  return <p className="hCredit">{children}</p>
}
