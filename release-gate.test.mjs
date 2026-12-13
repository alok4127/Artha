import test from 'node:test'
import assert from 'node:assert/strict'
import {lockIssues} from './release-gate.mjs'
test('Release dependency preflight rejects missing, stale and nonregistry lock entries',()=>{
 const manifest={dependencies:{test:'1.0.0'}}
 const integrity='sha512-'+Buffer.alloc(64,1).toString('base64')
 const lock={lockfileVersion:3,packages:{'':{dependencies:{test:'1.0.0'}},'node_modules/test':{resolved:'https://registry.npmjs.org/test/-/test-1.0.0.tgz',integrity}}}
 assert.deepEqual(lockIssues(manifest,lock),[])
 assert.ok(lockIssues(manifest,null).length)
 assert.ok(lockIssues({dependencies:{test:'2.0.0'}},lock).length)
 const broken=structuredClone(lock);delete broken.packages['node_modules/test'].integrity
 assert.ok(lockIssues(manifest,broken).length)
 broken.packages['node_modules/test'].integrity=integrity
 broken.packages['node_modules/test'].resolved='file:../../unknown'
 assert.ok(lockIssues(manifest,broken).length)
})
