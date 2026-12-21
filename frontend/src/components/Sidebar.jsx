import { useEffect, useState } from 'react'
import api from '../api/client'
import { Link, useLocation } from 'react-router-dom'
import { BRAND_NAME } from '../config/brand'
import UserBadge from './UserBadge'
import NavigationMenu from './NavigationMenu'
import { useAuth } from '../features/auth/useAuth'

const NAV_ITEMS = [
  { icon:'🏠', label:'Dashboard',   path:'/dashboard'   },
  { icon:'🌿', label:'My Plants',   path:'/myplants'    },
  { icon:'✨', label:'Recommend',   path:'/recommend'   },
  { icon:'💐', label:'Gifting',     path:'/gifting'     },
  { icon:'🏢', label:'Commercials', path:'/commercials' },
  { icon:'🛍️', label:'Accessories', path:'/accessories' },
  { icon:'📦', label:'My Orders', path:'/orders' },
  { icon:'💬', label:'Plant Chat',  path:'/chatbot'     },
  { icon:'🔔', label:'Notifications', path:'/notifications' },
  { icon:'⚙️', label:'Settings',    path:'/settings'    },
]

const Sidebar = () => {
  const location = useLocation()
  const {user}=useAuth()
  const [unread,setUnread]=useState(0)
  const userId=user?.id
  useEffect(()=>{
    if(userId==null)return
    let active=true
    const refresh=()=>api.get('/notifications/unread').then(response=>{
      if(active)setUnread(Number(response.data.data?.unread)||0)
    }).catch(()=>{})
    void refresh()
    const timer=setInterval(refresh,60_000)
    window.addEventListener('gl-notifications-read',refresh)
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('gl-notifications-read',refresh)}
  },[userId])
  const items = user?.role==='admin' ? [...NAV_ITEMS,{icon:'🛠️',label:'Admin dashboard',path:'/admin'}] : NAV_ITEMS

  return (
    <>
      {/* ── DESKTOP SIDEBAR ── */}
      <div className="hidden md:flex flex-col"
        style={{
          width:'240px', flexShrink:0,
          background:'var(--surface)',
          borderRight:'1.5px solid var(--border)',
          padding:'28px 16px',
          gap:'4px',
          height:'100dvh', overflowY:'auto',
        }}>

        <Link to="/" style={{
          fontFamily:"'Playfair Display', serif",
          fontSize:'20px', fontWeight:'700',
          color:'var(--text-hero)', textDecoration:'none',
          paddingBottom:'20px', paddingLeft:'12px',
          marginBottom:'8px',
          borderBottom:'1.5px solid var(--border)',
          display:'block',
        }}>
          {BRAND_NAME}
        </Link>

        {items.map(item => (
          <Link key={item.label} to={item.path}
            style={{
              display:'flex', alignItems:'center', gap:'12px',
              padding:'8px 12px', borderRadius:'12px',
              textDecoration:'none', fontSize:'14px',
              background: location.pathname === item.path ? 'var(--pill)'   : 'transparent',
              color:      location.pathname === item.path ? 'var(--accent)' : 'var(--text-muted)',
              fontWeight: location.pathname === item.path ? '600'           : '500',
              transition: 'all 0.15s ease',
            }}>
            {item.icon} {item.label}{item.path==='/notifications'&&unread>0&&<span aria-label={unread+' unread notifications'} style={{marginLeft:'auto',fontSize:11,color:'var(--accent)'}}>{unread>99?'99+':unread}</span>}
          </Link>
        ))}

        <div style={{
          marginTop:'auto', paddingTop:'16px',
          borderTop:'1.5px solid var(--border)',
          paddingLeft:'12px',
        }}>
          <UserBadge withLogout />
        </div>
      </div>

      {/* ── MOBILE BOTTOM NAV ── */}
      <div className="flex md:hidden fixed bottom-0 left-0 right-0 z-50"
        style={{
          background:'var(--surface)',
          borderTop:'1.5px solid var(--border)',
          padding:'8px 0',
          boxShadow:'0 -4px 16px rgba(26,46,26,0.08)',
        }}>
        {NAV_ITEMS.filter(item=>['/dashboard','/myplants','/recommend','/notifications'].includes(item.path)).map(item => (
          <Link key={item.label} to={item.path}
            style={{
              flex:1,
              display:'flex', flexDirection:'column',
              alignItems:'center', gap:'3px',
              textDecoration:'none',
              padding:'4px 0',
              color: location.pathname === item.path ? 'var(--accent)' : 'var(--text-muted)',
            }}>
            <span style={{ fontSize:'20px' }}>{item.icon}</span>
            <span style={{ fontSize:'9px', fontWeight: location.pathname === item.path ? '700' : '500' }}>
              {item.label}{item.path==='/notifications'&&unread>0?' ('+(unread>99?'99+':unread)+')':''}
            </span>
          </Link>
        ))}
        <NavigationMenu label="More" className="gl-bottom-menu"/>
      </div>
    </>
  )
}

export default Sidebar