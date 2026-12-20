import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { useCart } from '../useCart'
import { cartLineKey, checkoutItems, money } from '../cart-lines'
import { completeCartOrder, openPayment, trackCartOrder } from '../payment'
import api from '../../../api/client'

import { commerceStyles } from '../commerce-styles'

const addressFields=[
  ['name','Recipient name','name',100,true],
  ['phone','Indian mobile number','tel',10,true],
  ['line1','Address line 1','address-line1',180,true],
  ['line2','Address line 2 (optional)','address-line2',180,false],
  ['city','City','address-level2',100,true],
  ['state','State / Union territory','address-level1',100,true],
  ['pincode','PIN code','postal-code',6,true],
]
const emptyAddress={name:'',phone:'',line1:'',line2:'',city:'',state:'',pincode:'',country:'IN'}

export default function Checkout() {
  const {user}=useAuth()
  const {cart,removePurchased,changeMessage}=useCart()
  const navigate=useNavigate()
  const [address,setAddress]=useState({...emptyAddress,name:user?.name||'',phone:/^[6-9]\d{9}$/.test(user?.phone||'')?user.phone:''})
  const [quote,setQuote]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const attempt=useRef(null)
  const items=checkoutItems(cart)
  const fingerprint=JSON.stringify({items,address})
  const currentQuote=quote?.fingerprint===fingerprint?quote.data:null

  const getQuote=async event=>{
    event.preventDefault()
    setBusy(true)
    setError('')
    setQuote(null)
    try {
      const response=await api.post('/orders/quote',{items,address})
      setQuote({fingerprint,data:response.data.data})
    } catch(err){setError(err.response?.data?.message||'Could not calculate your order. Please try again.')}
    finally{setBusy(false)}
  }

  const pay=async()=>{
    if(!currentQuote||busy)return
    setBusy(true)
    setError('')
    const identity=fingerprint+'|'+currentQuote.totalMinor
    if(attempt.current?.identity!==identity)attempt.current={identity,key:crypto.randomUUID()}
    try {
      const response=await api.post('/orders',{items,address,checkoutKey:attempt.current.key,expectedTotalMinor:currentQuote.totalMinor})
      const session=response.data.data
      trackCartOrder(user.id,session.order.id)
      const order=await openPayment(session)
      completeCartOrder(user.id,order,removePurchased)
      window.dispatchEvent(new Event('gl-commerce-updated'))
      navigate('/orders')
    } catch(err){
      setError(err.response?.data?.message||err.message||'Payment could not be verified. Check My Orders before trying again.')
    } finally{setBusy(false)}
  }
  const style=commerceStyles
  return <main style={style.page}>
    <Link to="/accessories">Continue shopping</Link> · <Link to="/orders">My orders</Link>
    <h1>Checkout</h1>
    {!cart.length?<p>Your cart is empty.</p>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,320px),1fr))',gap:20,alignItems:'start'}}>
      <form onSubmit={getQuote} style={style.panel}>
        <h2>Delivery address</h2>
        <p>Delivery is available for configured Indian PIN codes.</p>
        <fieldset disabled={busy} style={{border:0,padding:0,margin:0,display:'grid',gap:12,minWidth:0}}>
          {addressFields.map(([key,label,autoComplete,maxLength,required])=><label key={key} style={style.field}>
            {label}<input style={style.input} autoComplete={autoComplete} maxLength={maxLength} required={required}
              inputMode={key==='phone'||key==='pincode'?'numeric':undefined}
              pattern={key==='phone'?'[6-9][0-9]{9}':key==='pincode'?'[1-9][0-9]{5}':undefined}
              value={address[key]} onChange={event=>setAddress(previous=>({...previous,[key]:event.target.value}))}/>
          </label>)}
          <div>Country — India</div>
          <button style={style.button} type="submit">{busy?'Working…':'Calculate order total'}</button>
        </fieldset>
      </form>
      <section style={style.panel} aria-label="Order summary">
        <h2>Order summary</h2>
        {cart.map(item=><div key={cartLineKey(item)} style={{display:'grid',gap:6,borderBottom:'1px solid var(--border)',paddingBottom:10}}>
          <strong>{item.name} × {item.qty}</strong>
          {item.source==='gifting'&&<label style={style.field}>Gift message
            <textarea defaultValue={item.personalMessage||''} maxLength={300} disabled={busy} style={style.input}
              onBlur={event=>{if(event.target.value.trim()!==(item.personalMessage||''))changeMessage(item,event.target.value)}}/>
          </label>}
        </div>)}
        {currentQuote?<div style={{display:'grid',gap:8}}>
          {currentQuote.items.map(item=><div key={cartLineKey(item)}>{item.name} × {item.qty} — {money(item.lineTotalMinor)}</div>)}
          <div>Subtotal {money(currentQuote.subtotalMinor)}</div>
          <div>Delivery {money(currentQuote.shippingMinor)}</div>
          <strong>Total {money(currentQuote.totalMinor)}</strong>
          {currentQuote.paymentMode==='test'&&<p role="status">Razorpay test mode — no real payment will be taken.</p>}
          {currentQuote.paymentsAvailable===false&&<p role="status">Online payments are currently unavailable.</p>}
          <button type="button" disabled={busy||currentQuote.paymentsAvailable===false} onClick={pay} style={style.button}>Pay {money(currentQuote.totalMinor)}</button>
        </div>:<p>Calculate the order total to see current prices and delivery charges.</p>}
        {error&&<p role="alert" style={{color:'#b91c1c'}}>{error} <Link to="/orders">Check my orders</Link></p>}
      </section>
    </div>}
  </main>
}
