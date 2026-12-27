import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Check only public outputs. Never print matching values in build logs.
const privateMaterial = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk_live_|rk_live_|sk-proj-)[a-zA-Z0-9_-]{20,}|(?:postgres(?:ql)?|mongodb(?:\+srv)?):\/\/[^/\s:]+:[^/\s@]+@/i

export function checkAsset(name, text) {
  if (privateMaterial.test(text)) throw new Error('Possible private credential in public file ' + name)
}

export function checkBuild(dir) {
  for (const item of readdirSync(dir, {withFileTypes: true})) {
    const path = join(dir, item.name)
    if (item.isDirectory()) checkBuild(path)
    else if (item.isFile() && /\.(?:m?js|css|json|map|html|svg|txt)$/i.test(path)) {
      checkAsset(path, readFileSync(path, 'utf8'))
    }
  }
}
