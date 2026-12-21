// Keep sign-in PRF material separate from the vault shortcut in device.ts.
export function supportsPasskeys(){
 return typeof window!=='undefined'&&window.isSecureContext&&window.top===window&&
  (location.protocol==='https:'||location.hostname==='localhost')&&
  typeof PublicKeyCredential!=='undefined'&&!!navigator.credentials&&
  typeof PublicKeyCredential.parseCreationOptionsFromJSON==='function'&&
  typeof PublicKeyCredential.parseRequestOptionsFromJSON==='function'&&
  typeof PublicKeyCredential.prototype.toJSON==='function'
}
export function passkeyError(error:unknown){
 if(error instanceof DOMException&&error.name==='AbortError')return 'Passkey request cancelled. You can try again.'
 if(error instanceof DOMException)return 'Passkey cancelled or unavailable. Retry with a compatible passkey, or use your password.'
 return error instanceof Error?error.message:'Passkey unavailable. Use your password.'
}

export async function useCredential(options:{request:PublicKeyCredentialRequestOptionsJSON,creation?:PublicKeyCredentialCreationOptionsJSON},email:string,signal:AbortSignal){
 signal.throwIfAborted()
 if(!supportsPasskeys())throw Error('Use a current browser on localhost or HTTPS.')
 const request=PublicKeyCredential.parseRequestOptionsFromJSON(options.request)
 let registration
 if(options.creation){
  const publicKey=PublicKeyCredential.parseCreationOptionsFromJSON(options.creation)
  publicKey.extensions={prf:{}}
  const key=await navigator.credentials.create({publicKey,signal}) as PublicKeyCredential|null
  if(!key)throw Error('No passkey was created.')
  registration=key.toJSON()
  request.allowCredentials=[{type:'public-key',id:key.rawId}]
 }
 const context=new TextEncoder().encode(JSON.stringify(['artha-login-v1',location.origin,email.trim().toLowerCase()]))
 request.extensions={prf:{eval:{first:context}}}
 const key=await navigator.credentials.get({publicKey:request,signal}) as PublicKeyCredential|null
 const first=key?.getClientExtensionResults().prf?.results?.first
 if(!key||!first)throw Error('This passkey needs PRF support. Use your account password or try a different authenticator.')
 const bytes=first instanceof ArrayBuffer?new Uint8Array(first):new Uint8Array(first.buffer,first.byteOffset,first.byteLength)
 try{
  if(bytes.byteLength!==32)throw Error('Invalid passkey response. Use your account password.')
  const derived=await crypto.subtle.digest('SHA-256',bytes as Uint8Array<ArrayBuffer>)
  const unlock=btoa(String.fromCharCode(...new Uint8Array(derived)))
  new Uint8Array(derived).fill(0)
  // Do not forward client extension results. These can include raw PRF bytes.
  const assertion={...key.toJSON(),clientExtensionResults:{}}
  return {registration:registration&&{...registration,clientExtensionResults:{}},assertion,unlock}
 }finally{bytes.fill(0)}
}
