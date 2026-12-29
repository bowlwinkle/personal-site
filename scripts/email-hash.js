#!/usr/bin/env node
// Prints the sign-in fingerprint for one or more emails, for the
// REACT_APP_OWNER_HASH / REACT_APP_HUNT_HASHES secrets. Runs locally; the
// email never leaves this machine. See src/features/allowlist.ts.
//
//   node scripts/email-hash.js you@example.com [friend@example.com ...]

const { createHash } = require('crypto')

const PREFIX = 'lg-personal-site:' // must match src/features/allowlist.ts
const emails = process.argv.slice(2)
if (!emails.length) {
  console.error('Usage: node scripts/email-hash.js <email> [<email> ...]')
  process.exit(2)
}
const hashes = emails.map((e) =>
  createHash('sha256')
    .update(PREFIX + e.trim().toLowerCase())
    .digest('hex')
)
hashes.forEach((h, i) => console.log(`${emails[i]}  ${h}`))
if (hashes.length > 1) console.log(`\nComma separated:\n${hashes.join(',')}`)
