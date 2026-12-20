import {useState} from 'react'
import {Link} from 'react-router-dom'
import {Package, ShoppingCart, MapPin, MessageSquare, Bell, ShieldCheck} from 'lucide-react'
import {useAdminResource} from './admin-api'
import {ResourceState} from './components/AdminCommon'
import AdminInventory from './components/AdminInventory'
import AdminOrders from './components/AdminOrders'
import AdminDelivery from './components/AdminDelivery'
import AdminEnquiries from './components/AdminEnquiries'
import AdminNotifications from './components/AdminNotifications'
import './admin.css'

const tabs=[
  ['inventory','Inventory',Package,AdminInventory],
  ['orders','Orders',ShoppingCart,AdminOrders],
  ['delivery','Delivery rates',MapPin,AdminDelivery],
  ['enquiries','Enquiries',MessageSquare,AdminEnquiries],
  ['notifications','Notifications',Bell,AdminNotifications],
]
const metrics=[['outOfStock','Out of stock'],['awaitingShipment','Awaiting shipment'],['serviceablePins','Serviceable PINs'],['paymentAttention','Payment attention'],['newEnquiries','New enquiries'],['notificationAttention','Delivery attention']]

export default function AdminDashboard() {
  const summary=useAdminResource('/admin/summary')
  const [tab,setTab]=useState('inventory')
  const Current=tabs.find(item=>item[0]===tab)[3]
  return <main className="admin-shell">
    <header className="admin-top"><div className="admin-brand"><ShieldCheck size={26}/><div><strong>GreeLooker</strong><small>Operations</small></div></div><Link to="/dashboard">Customer dashboard</Link></header>
    <div className="admin-content">
      <div className="admin-title"><h1>Admin dashboard</h1><p>Manage stock, delivery, customer orders and enquiries.</p></div>
      {summary.status===403?<div className="admin-panel" role="alert">Administrator access is required.</div>:<>
        <ResourceState resource={summary}/>
        {summary.data&&<>
          <div className="admin-metrics">{metrics.map(([key,label])=><div key={key} className="admin-metric"><span>{label}</span><strong>{summary.data[key]}</strong></div>)}</div>
          <nav className="admin-tabs" aria-label="Admin sections">
            {tabs.map(item=>{const [key,label,Icon]=item;return <button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)}><Icon size={18}/>{label}</button>})}
          </nav>
          <Current onChange={summary.reload}/>
        </>}
      </>}
    </div>
  </main>
}
