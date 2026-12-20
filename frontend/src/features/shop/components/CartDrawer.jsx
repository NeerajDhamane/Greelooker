import { useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ShoppingCart, Trash2, X } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import { cartLineKey, money } from '../cart-lines'

export default function CartDrawer({cart,onClose,onRemove,onChangeQty,isMobile}) {
  const drawer=useRef(null)
  useEffect(()=>{
    const previous=document.activeElement
    drawer.current?.querySelector('button')?.focus()
    return ()=>{if(previous?.isConnected)previous.focus()}
  },[])
  useEffect(()=>{
    const handleKey=event=>{
      if(event.key==='Escape'){event.preventDefault();onClose()}
      if(event.key!=='Tab')return
      const focusable=[...drawer.current.querySelectorAll('button:not([disabled]),a[href]')]
      const first=focusable[0],last=focusable.at(-1)
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
    }
    window.addEventListener('keydown',handleKey)
    return ()=>window.removeEventListener('keydown',handleKey)
  },[onClose])
  const {user}=useAuth()
  const navigate=useNavigate()
  const total=cart.reduce((sum,item)=>sum+Math.round(item.price*100)*item.qty,0)
  const checkout=()=>{
    onClose()
    navigate(user?'/checkout':'/login',{state:{returnTo:'/checkout'}})
  }
  return <>
    <div onClick={onClose} style={{position:'fixed',inset:0,background:'rgba(0,0,0,.4)',zIndex:109}}/>
    <aside ref={drawer} role="dialog" aria-modal="true" aria-label="Shopping cart" style={{position:'fixed',top:0,right:0,height:'100dvh',width:isMobile?'100vw':400,background:'var(--surface)',zIndex:110,display:'flex',flexDirection:'column',boxShadow:'-4px 0 24px rgba(0,0,0,.15)'}}>
      <header style={{padding:20,borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <h2>Shopping cart</h2><button type="button" aria-label="Close cart" onClick={onClose}><X size={20}/></button>
      </header>
      <div style={{flex:1,overflow:'auto',padding:16}}>
        {!cart.length&&<div style={{textAlign:'center',padding:40}}><ShoppingCart size={40}/><p>Your cart is empty</p></div>}
        {cart.map(item=><div key={cartLineKey(item)} style={{display:'flex',gap:12,padding:'14px 0',borderBottom:'1px solid var(--border)'}}>
          <img src={item.img} alt="" style={{width:64,height:64,objectFit:'cover',borderRadius:8}}/>
          <div style={{flex:1,minWidth:0}}>
            <strong>{item.name}</strong><div>{money(Math.round(item.price*100))}</div>
            {item.personalMessage&&<p style={{fontSize:12,overflowWrap:'anywhere'}}>{item.personalMessage}</p>}
            <div style={{display:'flex',gap:10,alignItems:'center',marginTop:8}}>
              <button type="button" aria-label={'Decrease '+item.name} onClick={()=>onChangeQty(item.id,item.source,-1,item.personalMessage)}>−</button>
              <span>{item.qty}</span>
              <button type="button" aria-label={'Increase '+item.name} disabled={item.qty>=99} onClick={()=>onChangeQty(item.id,item.source,1,item.personalMessage)}>+</button>
              <button type="button" aria-label={'Remove '+item.name} onClick={()=>onRemove(item.id,item.source,item.personalMessage)}><Trash2 size={15}/></button>
            </div>
          </div>
        </div>)}
      </div>
      <footer style={{padding:20,borderTop:'1px solid var(--border)',display:'grid',gap:10}}>
        {cart.length>0&&<>
          <strong>Estimated subtotal {money(total)}</strong>
          <small>Current prices, availability and delivery charges are confirmed at checkout.</small>
          <button type="button" onClick={checkout} style={{padding:14,border:0,borderRadius:12,background:'var(--accent)',color:'white',fontWeight:700}}>Continue to checkout</button>
        </>}
        {user&&<Link to="/orders" onClick={onClose}>My orders</Link>}
      </footer>
    </aside>
  </>
}
