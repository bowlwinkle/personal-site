/* eslint-env node */
// Copies prebuilt browser files for the hunting map into public/vendor/ so
// they load directly instead of through webpack. Runs before `yarn start` and
// `yarn build` (see package.json). The output folder is git-ignored; it's
// rebuilt from node_modules every time.
//   - maplibre-gl: too big for CRA's dev compile, and it finds its worker via
//     import.meta.url, which webpack rewrites.
//   - maplibre-contour: its package.json "exports" lists "default" first,
//     which webpack 5 refuses to resolve.
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const packages = [
  {
    name: 'maplibre-gl',
    files: ['maplibre-gl.mjs', 'maplibre-gl-worker.mjs', 'maplibre-gl.css'],
  },
  { name: 'maplibre-contour', files: ['index.mjs'] },
]

let count = 0
for (const { name, files } of packages) {
  const from = path.join(root, 'node_modules', name, 'dist')
  const to = path.join(root, 'public', 'vendor', name)
  fs.mkdirSync(to, { recursive: true })
  for (const file of files) {
    const src = path.join(from, file)
    if (!fs.existsSync(src)) {
      console.error(`copy-maplibre: missing ${src}. Run yarn install.`)
      process.exit(1)
    }
    fs.copyFileSync(src, path.join(to, file))
    count++
  }
}
console.log(`copy-maplibre: copied ${count} files to public/vendor`)
