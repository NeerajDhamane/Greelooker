import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../../api/client'
import {useAuth} from '../../auth/useAuth'
import {useCart} from '../useCart'
import {cartLineKey,money} from '../cart-lines'
import {completeCartOrder,openPayment} from '../payment'
import {commerceStyles as style} from '../commerce-styles'

const labels={
  legacy_unverified:'Historical order — payment unverified',pending_payment:'Awaiting payment',paid:'Paid',
  expired:'Reservation expired',cancelled:'Cancelled',refund_pending:'Refund pending',refunded:'Refunded',
  shipped:'Shipped',delivered:'Delivered',payment_review:'Payment under review',
}

export default function Orders() {
  const {user}=useAuth()
  const {removePurchased}=useCart()
  const [orders,setOrders]=useState([])
  const [next,setNext]=useState(null)
  const [busy,setBusy]=useState(null)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const load=useCallback(async(before=null)=>{
    try {
      const response=await api.get('/orders',{params:before?{before}:undefined})
      const result=response.data.data
      for(const order of result.orders)completeCartOrder(user.id,order,removePurchased)
      setOrders(previous=>before?[...previous,...result.orders]:result.orders)
      setNext(result.next)
      setError('')
    } catch(err){setError(err.response?.data?.message||'Could not load orders. Please try again.')}
    finally{setLoading(false)}
  },[user.id,removePurchased])
  useEffect(()=>{void load()},[load])

  const action=async(order,operation)=>{
    setBusy(order.id)
    setError('')
    try {
      const response=await api.post('/orders/'+order.id+'/'+operation)
      const updated=operation==='payment'?await openPayment(response.data.data):response.data.data
      completeCartOrder(user.id,updated,removePurchased)
      setOrders(previous=>previous.map(item=>item.id===updated.id?updated:item))
      window.dispatchEvent(new Event('gl-commerce-updated'))
    } catch(err){setError(err.response?.data?.message||err.message||'Order could not be updated. Please try again.')}
    finally{setBusy(null)}
  }
  return <main style={style.page}>
    <Link to="/accessories">Shop plants</Link> · <Link to="/checkout">Checkout</Link>
    <h1>My orders</h1>
    {loading&&<p role="status">Loading orders…</p>}
    {error&&<p role="alert">{error}</p>}
    <button type="button" onClick={()=>void load()} disabled={loading||busy!==null} style={{...style.button,marginBottom:16}}>Refresh orders</button>
    {!loading&&!orders.length&&!error&&<p>You have no orders yet.</p>}
    <div style={{display:'grid',gap:14}}>
      {orders.map(order=><article key={order.id} style={style.panel}>
        <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
          <strong>Order #{order.id}</strong><span>{labels[order.status]||order.status}</span>
        </div>
        <small>{new Date(order.createdAt).toLocaleString()}{order.paymentMode==='test'?' · Test payment':''}</small>
        {order.items.map((item,index)=><div key={order.status==='legacy_unverified'?index:cartLineKey(item)}>
          {item.name} × {item.qty}{item.lineTotalMinor!=null?' — '+money(item.lineTotalMinor):''}
          {item.personalMessage&&<p>Gift message — {item.personalMessage}</p>}
        </div>)}
        <strong>Total {money(order.totalMinor??Math.round(Number(order.legacyTotal)*100))}</strong>
        {order.address&&<div>Deliver to {order.address.name}, {order.address.line1}, {order.address.city}, {order.address.state} {order.address.pincode}</div>}
        {order.status==='pending_payment'&&<div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
          <button type="button" disabled={busy!==null} style={style.button} onClick={()=>void action(order,'payment')}>Complete payment</button>
          <button type="button" disabled={busy!==null} onClick={()=>void action(order,'cancel')}>Cancel pending order</button>
          <button type="button" disabled={busy!==null} onClick={()=>void action(order,'refresh')}>Check payment status</button>
        </div>}
        {['refund_pending','payment_review','expired','cancelled'].includes(order.status)&&<button type="button" disabled={busy!==null} onClick={()=>void action(order,'refresh')}>Check payment status</button>}
      </article>)}
    </div>
    {next&&<button type="button" disabled={busy!==null} onClick={()=>void load(next)}>Load older orders</button>}
  </main>
}
