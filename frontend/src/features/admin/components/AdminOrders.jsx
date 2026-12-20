import {useState} from 'react'
import api from '../../../api/client'
import {dateTime,errorMessage,rupees,statusLabel,useAdminResource} from '../admin-api'
import {ResourceState,Pagination} from './AdminCommon'

const statuses=['pending_payment','paid','shipped','delivered','cancelled','expired','refund_pending','refunded','payment_review','legacy_unverified']
function OrderDetail({id,onClose,onChange}) {
  const resource=useAdminResource('/admin/orders/'+id)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const order=resource.data
  const act=async(operation,status)=>{
    setBusy(true);setError('')
    try{
      if(operation==='status')await api.put('/admin/orders/'+id+'/status',{status})
      else await api.post('/admin/orders/'+id+'/'+operation)
      resource.reload();onChange()
    }catch(err){setError(errorMessage(err))}
    finally{setBusy(false)}
  }
  return <div className="admin-panel admin-edit">
    <div className="admin-row"><h2>Order #{id}</h2><button onClick={onClose}>Close</button></div>
    <ResourceState resource={resource}/>
    {order&&<>
      <div className="admin-form-grid">
        <div><strong>Status</strong><p className="admin-status">{statusLabel(order.status)}</p></div>
        <div><strong>Payment environment</strong><p>{order.paymentMode||'Historical'}</p></div>
        <div><strong>Order total</strong><p>{rupees(order.totalMinor??Math.round(Number(order.historicalTotal)*100))}</p></div>
        <div><strong>Payment reference</strong><p className="admin-break">{order.gatewayPaymentId||'—'}</p></div>
      </div>
      <h3>Delivery address</h3>
      {order.address?<p>{order.address.name} · {order.address.phone}<br/>{order.address.line1} {order.address.line2}<br/>{order.address.city}, {order.address.state} {order.address.pincode}</p>:<p>Address unavailable</p>}
      <h3>Order items</h3>
      {order.items.map((line,index)=><div className="admin-line" key={index}><strong>{line.name} × {line.qty}</strong><span>{line.lineTotalMinor!=null?rupees(line.lineTotalMinor):''}</span>{line.personalMessage&&<small>Gift message — {line.personalMessage}</small>}</div>)}
      <div className="admin-actions">
        {order.paymentMode==='live'&&order.status==='paid'&&<button className="admin-primary" disabled={busy||resource.loading} onClick={()=>void act('status','shipped')}>Mark shipped</button>}
        {order.paymentMode==='live'&&order.status==='shipped'&&<button className="admin-primary" disabled={busy||resource.loading} onClick={()=>void act('status','delivered')}>Mark delivered</button>}
        {['pending_payment','expired','cancelled','refund_pending','payment_review'].includes(order.status)&&<button disabled={busy||resource.loading} onClick={()=>void act('reconcile')}>Reconcile payment</button>}
        {order.status==='payment_review'&&<button disabled={busy||resource.loading} onClick={()=>void act('resolve-review')}>Resolve confirmed refund</button>}
      </div>
      {error&&<p role="alert" className="admin-error">{error}</p>}
    </>}
  </div>
}
export default function AdminOrders({onChange}) {
  const [status,setStatus]=useState('')
  const [cursors,setCursors]=useState([])
  const [selected,setSelected]=useState(null)
  const query=new URLSearchParams()
  if(status)query.set('status',status)
  if(cursors.length)query.set('before',cursors.at(-1))
  const resource=useAdminResource('/admin/orders?'+query)
  return <section>
    <div className="admin-row admin-heading"><div><h2>Orders</h2><p>Verified payment and fulfilment history.</p></div><button onClick={resource.reload}>Refresh</button></div>
    <div className="admin-toolbar"><label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setCursors([])}}><option value="">All statuses</option>{statuses.map(value=><option key={value} value={value}>{statusLabel(value)}</option>)}</select></label></div>
    {selected&&<OrderDetail key={selected} id={selected} onClose={()=>setSelected(null)} onChange={()=>{resource.reload();onChange()}}/>}
    <ResourceState resource={resource}/>
    {resource.data&&<><div className="admin-table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Created</th><th>Action</th></tr></thead><tbody>
      {resource.data.orders.map(order=><tr key={order.id}><td>#{order.id}<small>{order.paymentMode||'Historical'}</small></td><td>{order.customerName}</td><td>{rupees(order.totalMinor)}</td><td className="admin-status">{statusLabel(order.status)}</td><td>{dateTime(order.createdAt)}</td><td><button onClick={()=>setSelected(order.id)} aria-label={'View order '+order.id}>View</button></td></tr>)}
    </tbody></table>{!resource.data.orders.length&&<p className="admin-notice">No orders found.</p>}</div><Pagination next={resource.data.next} cursors={cursors} setCursors={setCursors}/></>}
  </section>
}
