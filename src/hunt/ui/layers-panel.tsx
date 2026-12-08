import { store, useHunt } from '../data/store'
import { BASEMAPS, Overlay, OVERLAYS, SLOPE_LEGEND } from '../map/layers'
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
            const on = !!settings.overlays[o.id]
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
                  label={o.label}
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
                    {LAND_LEGEND.map((l) => (
                      <span key={l.label}>
                        <i style={{ background: l.color }} />
                        {l.label}
                      </span>
                    ))}
                  </div>
                )}
                {on && <p className="hCredit">Source: {o.attribution}</p>}
              </div>
            )
          })}
        </div>
      ))}

      <p className="hCredit">
        Boundaries are for planning only. Hunt units are as published in the
        Oregon Big Game Hunting Regulations; always check current ODFW
        regulations, closures and landowner permission.
      </p>
    </Sheet>
  )
}
