import test from 'node:test'
import assert from 'node:assert/strict'
import { checkAsset } from './public-assets.mjs'

test('reject private material without echoing the matched value', () => {
  for (const fake of ['sk_live_' + 'x'.repeat(24), '-----BEGIN ' + 'PRIVATE KEY-----', 'postgres://' + 'example:dummy@localhost']) {
    assert.throws(() => checkAsset('app.js', fake), {message: 'Possible private credential in public file app.js'})
  }
  assert.doesNotThrow(() => checkAsset('app.js', '<input name="api_key" value="">'))
})
