import { overlayOn, store, useHunt } from '../data/store'
import {
  BASEMAPS,
  LAND_COLORS,
  Overlay,
  OVERLAYS,
  PUBLIC_LAND_CREDIT,
  SLOPE_LEGEND,
} from '../map/layers'
import { STATES } from '../states'
import { Sheet, Toggle } from './bits'

const GROUPS: Overlay['group'][] = ['Land', 'Hunting', 'Access', 'Terrain']

// The standard US land-status colors BLM's map uses (approximate; tap the map
// for the exact agency)
const LAND_LEGEND = [
  { label: 'BLM', color: '#fee6a2' },
  { label: 'Forest Service', color: '#ccebc5' },
  { label: 'State', color: '#b3e3ee' },
  { label: 'Fish & Wildlife', color: '#7fcca7' },
  { label: 'Park Service', color: '#cab8d6' },
  { label: 'Tribal (BIA)', color: '#fdb46c' },
  { label: 'Defense', color: '#fbb4c9' },
]

export function LayersPanel({ onClose }: { onClose: () => void }) {
  const settings = useHunt((s) => s.settings)

  const setOverlay = (id: string, on: boolean) =>
    store.updateSettings({ overlays: { ...settings.overlays, [id]: on } })
  const setOpacity = (id: string, v: number) =>
    store.updateSettings({
      overlayOpacity: { ...settings.overlayOpacity, [id]: v },
    })

  return (
    <Sheet title="Map layers" onClose={onClose}>
      <h3 className="hH3">Map style</h3>
      <div className="hSegmented" role="radiogroup" aria-label="Map style">
        {(
          [
            ['modern', 'Modern', 'Contours, soft shading, refined lines'],
            ['classic', 'Classic', 'Agency colors and labels as published'],
          ] as const
        ).map(([id, label, hint]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={settings.mapStyle === id}
            className={settings.mapStyle === id ? 'on' : ''}
            onClick={() => store.updateSettings({ mapStyle: id })}
          >
            <strong>{label}</strong>
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <Toggle
        checked={settings.matchDevice}
        onChange={(v) => store.updateSettings({ matchDevice: v })}
        label="Dark map when my device is in dark mode"
      />

      <h3 className="hH3">Basemap</h3>
      <div className="hBasemaps">
        {BASEMAPS.map((b) => (
          <button
            key={b.id}
            type="button"
            className={`hBasemap${settings.basemap === b.id ? ' on' : ''}`}
            onClick={() => store.updateSettings({ basemap: b.id })}
          >
            <span className="hBasemapThumb" style={{ background: b.thumb }} />
            <span>{b.label}</span>
          </button>
        ))}
      </div>

      <Toggle
        checked={settings.terrain3d}
        onChange={(v) => store.updateSettings({ terrain3d: v })}
        label="3D terrain (tilt with two fingers)"
      />

      {GROUPS.map((group) => (
        <div key={group} className="hLayerGroup">
          <h3 className="hH3">{group}</h3>
          {OVERLAYS.filter((o) => o.group === group).map((o) => {
            const on = overlayOn(settings, o.id)
            const opacity =
              settings.overlayOpacity[o.id] ??
              (o.kind === 'hillshade'
                ? 0.5
                : (o.opacity ?? (o.kind === 'geojson' ? 0.5 : 0.8)))
            return (
              <div key={o.id} className={`hLayer${on ? ' on' : ''}`}>
                <Toggle
                  checked={on}
                  onChange={(v) => setOverlay(o.id, v)}
                  label={
                    o.state ? (
                      <>
                        {o.label} <span className="hStateTag">{o.state}</span>
                      </>
                    ) : (
                      o.label
                    )
                  }
                />
                <p className="hMuted">{o.description}</p>
                {on && (
                  <label className="hSlider">
                    <span>
                      {o.kind === 'hillshade' ? 'Strength' : 'Opacity'}
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={opacity}
                      onChange={(e) => setOpacity(o.id, Number(e.target.value))}
                    />
                  </label>
                )}
                {on && o.id === 'slope' && (
                  <div className="hLegend">
                    {SLOPE_LEGEND.map((l) => (
                      <span key={l.label}>
                        <i style={{ background: l.color }} />
                        {l.label}
                      </span>
                    ))}
                  </div>
                )}
                {on && o.id === 'ownership' && (
                  <div
                    className="hLegend"
                    title="Approximate colors: tap the map for the exact agency"
                  >
                    {(settings.mapStyle === 'modern'
                      ? LAND_COLORS.map((c) => ({
                          label: c.label,
                          color: c.light,
                          outlined: true,
                        }))
                      : LAND_LEGEND.map((l) => ({ ...l, outlined: false }))
                    ).map((l) => (
                      <span key={l.label}>
                        <i
                          style={
                            l.outlined
                              ? {
                                  background: `${l.color}33`,
                                  boxShadow: `inset 0 0 0 2px ${l.color}`,
                                }
                              : { background: l.color }
                          }
                        />
                        {l.label}
                      </span>
                    ))}
                  </div>
                )}
                {on && (
                  <p className="hCredit">
                    Source:{' '}
                    {o.id === 'ownership' && settings.mapStyle === 'modern'
                      ? `${PUBLIC_LAND_CREDIT}. Other states: BLM tiles in the Classic style.`
                      : o.attribution}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      ))}

      <p className="hCredit">
        Boundaries are for planning only. Hunt units are as published by each
        state ({STATES.map((st) => st.regs).join('; ')}). Always check current
        regulations, closures and landowner permission.
      </p>
    </Sheet>
  )
}
