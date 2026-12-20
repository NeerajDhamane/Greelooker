import {useEffect,useState} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {ShieldCheck} from 'lucide-react'
import api from '../api/client'
import {BRAND_NAME} from '../config/brand'
import UserBadge from './UserBadge'
import {useAuth} from '../features/auth/useAuth'
import NavigationMenu from './NavigationMenu'
import {ACCOUNT_LINKS} from './navigation-links'
import './navigation.css'

export default function Sidebar(){
  const {pathname}=useLocation()
  const {user}=useAuth()
  const userId=user?.id
  const [unread,setUnread]=useState(0)
  useEffect(()=>{
    if(userId==null)return
    let active=true
    const refresh=()=>api.get('/notifications/unread').then(response=>{if(active)setUnread(Number(response.data.data?.unread)||0)}).catch(()=>{})
    void refresh()
    const timer=setInterval(refresh,60_000)
    window.addEventListener('gl-notifications-read',refresh)
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('gl-notifications-read',refresh)}
  },[userId])
  const items=user?.role==='admin'?[...ACCOUNT_LINKS,{name:'Admin dashboard',path:'/admin',icon:ShieldCheck}]:ACCOUNT_LINKS
  const link=(item,mobile=false)=>{
    const Icon=item.icon,active=pathname===item.path
    return <Link className={mobile?'gl-bottom-link':'gl-sidebar-link'} key={item.path} to={item.path} aria-current={active?'page':undefined}>
      <span className="gl-nav-icon"><Icon size={mobile?22:18}/>{item.path==='/notifications'&&unread>0&&<span className="gl-nav-count" aria-label={unread+' unread notifications'}>{unread>99?'99+':unread}</span>}</span>
      <span>{mobile&&item.path==='/notifications'?'Alerts':item.name}</span>
    </Link>
  }
  return <>
    <aside className="gl-sidebar">
      <Link to="/" className="gl-sidebar-brand">{BRAND_NAME}</Link>
      <nav aria-label="Account navigation">{items.map(item=>link(item))}</nav>
      <div className="gl-sidebar-user"><UserBadge withLogout/></div>
    </aside>
    <nav className="gl-bottom-nav" aria-label="Mobile navigation">
      {items.filter(item=>['/dashboard','/myplants','/recommend','/notifications'].includes(item.path)).map(item=>link(item,true))}
      <NavigationMenu label="More" className="gl-bottom-menu"/>
    </nav>
  </>
}
