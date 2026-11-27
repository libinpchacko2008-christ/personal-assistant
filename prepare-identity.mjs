import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

const identityModule = import.meta.resolve('@netlify/identity')
const clientModule = import.meta.resolve('gotrue-js', identityModule)
const identitySource = await readFile(new URL(identityModule), 'utf8')
const browserSource = identitySource.replace(/from (["'])gotrue-js\1/, 'from "./gotrue.js"')
if (browserSource === identitySource) throw new Error('The Identity browser import has changed.')

const vendor = new URL('../public/vendor/', import.meta.url)
await mkdir(vendor, { recursive: true })
await Promise.all([
  writeFile(new URL('identity.js', vendor), browserSource),
  copyFile(new URL(clientModule), new URL('gotrue.js', vendor)),
])
