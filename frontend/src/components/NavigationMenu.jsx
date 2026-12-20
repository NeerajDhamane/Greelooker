import {useEffect,useRef,useState} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {Menu,X,LogOut,Home,ShieldCheck,User,UserPlus} from 'lucide-react'
import {useAuth} from '../features/auth/useAuth'
import './navigation.css'

import {ACCOUNT_LINKS} from './navigation-links'
const ADMIN_LINK={name:'Admin dashboard',path:'/admin',icon:ShieldCheck}
const HOME_LINK={name:'Home',path:'/',icon:Home}
const GUEST_LINKS=[HOME_LINK,...ACCOUNT_LINKS.filter(item=>['/recommend','/accessories','/gifting','/commercials'].includes(item.path)),{name:'Log in',path:'/login',icon:User},{name:'Get started',path:'/register',icon:UserPlus}]

function MenuDialog({user,onClose,logout}){
  const ref=useRef(null)
  const location=useLocation()
  useEffect(()=>{
    const dialog=ref.current
    const previous=document.activeElement
    dialog.showModal()
    return ()=>{if(dialog.open)dialog.close();if(previous?.isConnected)previous.focus()}
  },[])
  const links=user?[HOME_LINK,...ACCOUNT_LINKS,...(user.role==='admin'?[ADMIN_LINK]:[])]:GUEST_LINKS
  return <dialog ref={ref} aria-label="Navigation menu" className="gl-navigation-dialog" onCancel={event=>{event.preventDefault();onClose()}} onClick={event=>{if(event.target===ref.current)onClose()}}>
    <div className="gl-navigation-inner">
      <header><strong>Navigation</strong><button type="button" aria-label="Close navigation" onClick={onClose}><X size={22}/></button></header>
      <nav aria-label="All pages">{links.map(item=>{const Icon=item.icon;return <Link key={item.path} to={item.path} aria-current={location.pathname===item.path?'page':undefined} onClick={onClose}><Icon size={18}/>{item.name}</Link>})}</nav>
      {user&&<button className="gl-navigation-logout" type="button" onClick={()=>{logout();onClose()}}><LogOut size={18}/> Log out</button>}
    </div>
  </dialog>
}
export default function NavigationMenu({label='Menu',className=''}) {
  const {user,logout}=useAuth()
  const [open,setOpen]=useState(false)
  return <>
    <button type="button" className={'gl-navigation-trigger '+className} aria-label={label==='More'?'More navigation':'Open navigation'} aria-expanded={open} onClick={()=>setOpen(true)}><Menu size={21}/><span>{label}</span></button>
    {open&&<MenuDialog user={user} logout={logout} onClose={()=>setOpen(false)}/>}
  </>
}
