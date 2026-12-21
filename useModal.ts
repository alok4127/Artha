import {useLayoutEffect,useRef} from 'react'

// Close while still mounted so the browser can return focus to the opener.
export function useModal(){
 const ref=useRef<HTMLDialogElement>(null)
 useLayoutEffect(()=>{
  const dialog=ref.current!
  dialog.showModal()
  return ()=>dialog.close()
 },[])
 return ref
}
