import {Link} from 'react-router-dom'
import {Search,ShoppingCart,User} from 'lucide-react'
import {useAuth} from '../../auth/useAuth'
import NavigationMenu from '../../../components/NavigationMenu'
import {BRAND_NAME} from '../../../config/brand'
import '../../../components/navigation.css'

export default function ShopHeader({source,cartCount,onCartOpen,search,onSearch}){
  const {user}=useAuth()
  return <header className="gl-shop-header">
    <div className="gl-shop-top">
      <Link className="gl-brand" to="/">{BRAND_NAME}</Link>
      <nav className="gl-shop-links" aria-label="Shop navigation">
        <Link aria-current={source==='accessories'?'page':undefined} to="/accessories">Plants & accessories</Link>
        <Link aria-current={source==='gifting'?'page':undefined} to="/gifting">Gifting</Link>
        <Link to="/commercials">Commercials</Link>
      </nav>
      <div className="gl-shop-actions">
        <Link className="gl-shop-profile" to={user?'/settings':'/login'} aria-label={user?'Open settings':'Log in'}><User size={20}/></Link>
        <button type="button" className="gl-shop-cart" aria-label="Open shopping cart" onClick={onCartOpen}><ShoppingCart size={22}/>{cartCount>0&&<span>{cartCount}</span>}</button>
        <NavigationMenu/>
      </div>
      {onSearch&&<label className="gl-shop-search"><Search size={18}/><input aria-label={source==='gifting'?'Search gifts':'Search shop'} value={search} onChange={event=>onSearch(event.target.value)} placeholder={source==='gifting'?'Search gifts…':'Search plants and products…'}/></label>}
    </div>
  </header>
}
