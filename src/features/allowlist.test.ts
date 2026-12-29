/**
 * @jest-environment node
 */
import { createHash, webcrypto } from 'crypto'

// Browsers have crypto.subtle; this test runner's environment doesn't
Object.defineProperty(globalThis, 'crypto', { value: webcrypto })

const hash = (email: string) =>
  createHash('sha256')
    .update('lg-personal-site:' + email.trim().toLowerCase())
    .digest('hex')

function load(owner: string, hunt: string) {
  process.env.REACT_APP_OWNER_HASH = owner
  process.env.REACT_APP_HUNT_HASHES = hunt
  let mod: typeof import('./allowlist') | undefined
  jest.isolateModules(() => {
    mod = require('./allowlist')
  })
  return mod!
}

test('matches the hash script, ignoring case and spaces', async () => {
  const { emailHash } = load('', '')
  expect(await emailHash('  Owner@Example.com ')).toBe(
    hash('owner@example.com')
  )
})

test('site pages let in only the owner', async () => {
  const { isAllowed } = load(hash('owner@example.com'), '')
  expect(await isAllowed('owner@example.com', 'site')).toBe(true)
  expect(await isAllowed('friend@example.com', 'site')).toBe(false)
})

test('site pages let in nobody when the owner hash is missing', async () => {
  const { isAllowed } = load('', '')
  expect(await isAllowed('owner@example.com', 'site')).toBe(false)
})

test('hunt with no list lets in anyone Google lets in', async () => {
  const { isAllowed } = load(hash('owner@example.com'), '')
  expect(await isAllowed('friend@example.com', 'hunt')).toBe(true)
})

test('hunt with a list lets in the owner and listed people only', async () => {
  const { isAllowed } = load(
    hash('owner@example.com'),
    `${hash('friend@example.com')}, ${hash('other@example.com')}`
  )
  expect(await isAllowed('owner@example.com', 'hunt')).toBe(true)
  expect(await isAllowed('Friend@example.com', 'hunt')).toBe(true)
  expect(await isAllowed('stranger@example.com', 'hunt')).toBe(false)
})
