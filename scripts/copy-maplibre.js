/* eslint-env node */
// Copies MapLibre's prebuilt browser files into public/vendor/maplibre-gl/ so
// the hunting map can load them directly instead of through webpack. Runs
// before `yarn start` and `yarn build` (see package.json). The output folder
// is git-ignored; it's rebuilt from node_modules every time.
const fs = require('fs')
const path = require('path')

const from = path.join(__dirname, '..', 'node_modules', 'maplibre-gl', 'dist')
const to = path.join(__dirname, '..', 'public', 'vendor', 'maplibre-gl')
const files = ['maplibre-gl.mjs', 'maplibre-gl-worker.mjs', 'maplibre-gl.css']

fs.mkdirSync(to, { recursive: true })
for (const file of files) {
  const src = path.join(from, file)
  if (!fs.existsSync(src)) {
    console.error(`copy-maplibre: missing ${src}. Run yarn install.`)
    process.exit(1)
  }
  fs.copyFileSync(src, path.join(to, file))
}
console.log(`copy-maplibre: copied ${files.length} files to public/vendor/maplibre-gl`)
