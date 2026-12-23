// Writes every before and after pair into PR 6's description as images, between
// <!-- ui-screenshots:start --> and <!-- ui-screenshots:end -->. Runs in GitHub
// Actions with GITHUB_TOKEN, the same way the ui-screenshots check does it.
import { readFileSync } from 'node:fs'

const repo = process.env.GITHUB_REPOSITORY
const token = process.env.GH_TOKEN
const PR = 6
const DIR = 'docs/design/audits/screenshots/2026-12-22'
const gh = async (method, path, body) => {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${await res.text()}`)
  return res.json()
}

const pull = await gh('GET', `/repos/${repo}/pulls/${PR}`)
const sha = pull.head.sha
const pairs = JSON.parse(readFileSync(new URL('./pairs.json', import.meta.url), 'utf8'))
const url = f => `https://github.com/${repo}/blob/${sha}/${DIR}/${f}?raw=true`
const img = (f, alt) => `<a href="${url(f)}"><img src="${url(f)}" width="420" alt="${alt}"></a>`

const files = new Set((await gh('GET', `/repos/${repo}/contents/${DIR}?ref=${sha}`)).map(x => x.name))
const lines = ['<!-- ui-screenshots:start -->', `Every pair below is shown from commit ${sha.slice(0, 7)}. Click an image to open it full size.`, '']
for (const [label, name, kind] of pairs) {
  const sides = kind === 'new' ? ['after'] : ['before', 'after']
  for (const side of sides) if (!files.has(`${name}-${side}.png`)) throw new Error(`missing ${name}-${side}.png`)
  if (kind === 'new') lines.push(`### ${label}`, '', '| After |', '|---|', `| ${img(`${name}-after.png`, `${name} after`)} |`, '')
  else lines.push(`### ${label}`, '', '| Before | After |', '|---|---|', `| ${img(`${name}-before.png`, `${name} before`)} | ${img(`${name}-after.png`, `${name} after`)} |`, '')
}
lines.push('<!-- ui-screenshots:end -->')
const section = lines.join('\n')

const re = /<!-- ui-screenshots:start -->[\s\S]*?<!-- ui-screenshots:end -->/
if (!re.test(pull.body)) throw new Error('PR body has no ui-screenshots markers')
await gh('PATCH', `/repos/${repo}/pulls/${PR}`, { body: pull.body.replace(re, section) })
console.log(`PR ${PR}: ${pairs.length} pairs written inline from ${sha.slice(0, 7)}`)
