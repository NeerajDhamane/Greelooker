import {Link,useLocation} from 'react-router-dom'
import {BRAND_NAME} from '../config/brand'
import {useAuth} from '../features/auth/useAuth'
import NavigationMenu from './NavigationMenu'
import './navigation.css'

const publicLinks=[['Home','/'],['Recommend','/recommend'],['Commercials','/commercials'],['Accessories','/accessories'],['Gifting','/gifting']]
const coveredPages=['/dashboard','/recommend','/myplants','/settings','/chatbot','/accessories','/gifting','/commercials','/admin']

export default function Navbar(){
  const {pathname}=useLocation()
  const {user}=useAuth()
  if(coveredPages.includes(pathname))return null
  if(pathname!=='/')return <header className="gl-inner-nav"><Link to="/" className="gl-brand">{BRAND_NAME}</Link><NavigationMenu/></header>
  return <header className="gl-public-nav">
    <Link to="/" className="gl-brand">{BRAND_NAME}</Link>
    <nav aria-label="Primary navigation" className="gl-public-links">
      {publicLinks.map(([label,path])=><Link key={path} to={path} aria-current={pathname===path?'page':undefined}>{label}</Link>)}
    </nav>
    <div className="gl-public-actions">
      {user?<Link className="gl-nav-primary" to="/dashboard">Dashboard</Link>:<><Link to="/login">Log in</Link><Link className="gl-nav-primary" to="/register">Get started</Link></>}
    </div>
    <NavigationMenu className="gl-public-menu"/>
  </header>
}
