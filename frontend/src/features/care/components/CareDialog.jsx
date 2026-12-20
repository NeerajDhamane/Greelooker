import {useEffect,useRef} from 'react'
import {X} from 'lucide-react'

export default function CareDialog({title,children,onClose}){
  const ref=useRef(null)
  useEffect(()=>{
    const dialog=ref.current
    const previous=document.activeElement
    dialog.showModal()
    return ()=>{
      if(dialog.open)dialog.close()
      if(previous?.isConnected)previous.focus()
    }
  },[])
  return <dialog className="care-dialog" ref={ref} aria-label={title} onCancel={event=>{event.preventDefault();onClose()}} onClick={event=>{if(event.target===ref.current)onClose()}}>
    <div className="care-dialog-inner">
      <header className="care-dialog-header"><h2>{title}</h2><button type="button" className="care-icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></header>
      {children}
    </div>
  </dialog>
}
