import FilterSection from '../components/FilterSection'
import GiftFilterCheckbox from '../components/GiftFilterCheckbox'
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../../auth/useAuth'
import { useCart } from '../useCart'
import CartDrawer from '../components/CartDrawer'
import { useShopCatalog } from '../useShopCatalog'
import { Search, User, Gift, Heart, Check, Truck, Leaf } from 'lucide-react'

// ── NAV ───────────────────────────────────────────────────────────────────────
const GiftNav = ({ cartCount, onCartOpen, isMobile, search, onSearch }) => {
  const { user } = useAuth()
  const [openMenu, setOpenMenu] = useState(null)

  const menus = {
    'Plant Gifts':  ['Indoor Plants as Gifts','Succulents & Cacti','Air Purifying Plants','Flowering Plants','Lucky Plants','Rare & Exotic Plants'],
    'Arrangements': ['Fresh Bouquets','Dried Flower Bouquets','Mixed Arrangements','Seasonal Specials'],
    'Hampers':      ['Plant Starter Hamper','Self Care Green Hamper','Office Desk Kit','Family Green Box'],
    'Eco Gifts':    ['Seed Kits','Plantable Stationery','Mud & Clay Products','Eco Bottles & Jars','Bamboo Products'],
    'Personalised': ['Name Engraved Pots','Hand Painted Pots','Custom Message Pots','Build Your Own Hamper'],
  }

  return (
    <div style={{ background:'var(--surface)', borderBottom:'1.5px solid var(--border)', position:'sticky', top:0, zIndex:100, boxShadow:'0 2px 8px rgba(0,0,0,0.06)' }}>
      <div style={{ display:'flex', alignItems:'center', gap:'12px', padding: isMobile ? '0 16px' : '0 32px', height:'56px', maxWidth:'1440px', margin:'0 auto' }}>

        <Link to="/" style={{ textDecoration:'none', flexShrink:0 }}>
          <span style={{ fontFamily:"'Playfair Display',serif", fontSize: isMobile ? '18px' : '20px', fontWeight:'700', color:'var(--text-hero)' }}>
            Gree<span style={{ color:'var(--accent)' }}>Looker</span>
          </span>
        </Link>

        {/* Desktop nav */}
        {!isMobile && (
          <div style={{ display:'flex', alignItems:'center', flex:1, justifyContent:'center' }}>
            {Object.keys(menus).map(name => (
              <div key={name} style={{ position:'relative' }}
                onMouseEnter={() => setOpenMenu(name)}
                onMouseLeave={() => setOpenMenu(null)}>
                <button style={{ display:'flex', alignItems:'center', gap:'3px', padding:'8px 14px', border:'none', background:'transparent', color: openMenu===name ? 'var(--accent)' : '#333', fontWeight: openMenu===name ? '700' : '500', fontSize:'13px', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", whiteSpace:'nowrap', borderBottom: openMenu===name ? '2px solid var(--accent)' : '2px solid transparent', transition:'all 0.15s' }}>
                  {name} <span style={{ fontSize:'8px' }}>▾</span>
                </button>
                {openMenu===name && (
                  <div style={{ position:'absolute', top:'100%', left:0, background:'var(--surface)', border:'1.5px solid var(--border)', borderRadius:'8px', padding:'8px 0', minWidth:'220px', zIndex:999, boxShadow:'0 8px 24px rgba(0,0,0,0.12)' }}>
                    {menus[name].map(item => (
                      <div key={item} style={{ padding:'9px 20px', fontSize:'13px', color:'#444', cursor:'pointer' }}
                        onMouseEnter={e => { e.currentTarget.style.background='var(--pill)'; e.currentTarget.style.color='var(--accent)' }}
                        onMouseLeave={e => { e.currentTarget.style.background='transparent'; e.currentTarget.style.color='#444' }}>
                        {item}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Mobile search */}
        {isMobile && (
          <div style={{ flex:1, position:'relative' }}>
            <span style={{ position:'absolute', left:'10px', top:'50%', transform:'translateY(-50%)', color:'var(--text-muted)', display:'flex' }}><Search size={14} /></span>
            <input type="text" value={search} onChange={event=>onSearch(event.target.value)} placeholder="Search gifts..."
              style={{ width:'100%', padding:'8px 12px 8px 30px', borderRadius:'20px', border:'1.5px solid var(--border)', background:'var(--pill)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", outline:'none', boxSizing:'border-box' }} />
          </div>
        )}

        <div style={{ display:'flex', alignItems:'center', gap: isMobile ? '8px' : '12px', flexShrink:0 }}>
          {!isMobile && (
            <div style={{ position:'relative' }}>
              <span style={{ position:'absolute', left:'12px', top:'50%', transform:'translateY(-50%)', color:'var(--text-muted)', display:'flex' }}><Search size={14} /></span>
              <input type="text" value={search} onChange={event=>onSearch(event.target.value)} placeholder="Search gifts..."
                style={{ padding:'9px 16px 9px 34px', borderRadius:'14px', border:'1.5px solid var(--border)', background:'var(--bg)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", outline:'none', width:'200px' }}
                onFocus={e => e.target.style.borderColor='var(--accent)'}
                onBlur={e => e.target.style.borderColor='var(--border)'} />
            </div>
          )}
          {!isMobile && (
            <Link to={user ? '/settings' : '/login'} style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:'2px', textDecoration:'none', padding:'4px 10px', color:'var(--text-body)' }}>
              <User size={18} />
              <span style={{ fontSize:'10px', fontWeight:'600' }}>{user ? 'Profile' : 'Log in'}</span>
            </Link>
          )}
          <button aria-label="Open shopping cart" onClick={onCartOpen} style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:'2px', background:'none', border:'none', cursor:'pointer', padding:'4px 8px', color:'var(--text-body)', position:'relative' }}>
            <Gift size={20} />
            {!isMobile && <span style={{ fontSize:'10px', fontWeight:'600' }}>Cart</span>}
            {cartCount > 0 && <span style={{ position:'absolute', top:'0', right:'2px', background:'var(--accent)', color:'#fff', fontSize:'9px', fontWeight:'700', padding:'1px 5px', borderRadius:'50px', minWidth:'16px', textAlign:'center' }}>{cartCount}</span>}
          </button>
        </div>
      </div>

      {/* Mobile category chips */}
      {isMobile && (
        <div style={{ display:'flex', gap:'8px', padding:'8px 16px', overflowX:'auto' }}>
          <style>{`.hide-sb::-webkit-scrollbar{display:none}`}</style>
          {Object.keys(menus).map(name => (
            <button key={name} style={{ flexShrink:0, padding:'6px 14px', borderRadius:'20px', border:'1.5px solid var(--border)', background:'var(--surface)', fontSize:'12px', fontWeight:'500', color:'var(--text-body)', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", whiteSpace:'nowrap' }}>
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── DESKTOP FILTER SIDEBAR ────────────────────────────────────────────────────
const GiftFilterSidebar = ({ filters, setFilters }) => {
  const [open, setOpen] = useState({ occasion:true, budget:true, recipient:true })
  const toggle = (key) => setOpen(p => ({ ...p, [key]: !p[key] }))
  const hasFilters = Object.values(filters).some(v => Array.isArray(v) ? v.length > 0 : !!v)

  return (
    <div style={{ width:'240px', flexShrink:0, padding:'20px 24px', borderRight:'1.5px solid var(--border)', background:'var(--surface)', overflowY:'auto' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'16px' }}>
        <span style={{ fontSize:'15px', fontWeight:'700', color:'var(--text-hero)' }}>FILTERS</span>
        {hasFilters && <button onClick={() => setFilters({})} style={{ fontSize:'12px', fontWeight:'600', color:'var(--accent)', background:'none', border:'none', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", padding:0, textDecoration:'underline' }}>CLEAR ALL</button>}
      </div>
      <FilterSection open={open} onToggle={toggle} id="occasion" label="Occasion">
        {[['🎂 Birthday','Birthday'],['💍 Anniversary','Anniversary'],['🏠 Housewarming','Housewarming'],['💼 Corporate','Corporate'],['🎓 Graduation','Graduation'],['💝 Just Because','Just Because']].map(([label,value]) => (
          <GiftFilterCheckbox filters={filters} setFilters={setFilters} key={value} label={label} filterKey="occasion" value={value} />
        ))}
      </FilterSection>
      <FilterSection open={open} onToggle={toggle} id="budget" label="Budget">
        <div style={{ display:'flex', gap:'8px', marginBottom:'10px' }}>
          <input type="number" placeholder="₹ Min" value={filters.priceMin||''} onChange={e => setFilters(p => ({...p, priceMin:e.target.value}))}
            style={{ width:'80px', padding:'8px 10px', border:'1.5px solid var(--border)', borderRadius:'14px', fontSize:'12px', fontFamily:"'DM Sans',sans-serif", outline:'none' }} />
          <span style={{ color:'var(--text-muted)', alignSelf:'center' }}>to</span>
          <input type="number" placeholder="₹ Max" value={filters.priceMax||''} onChange={e => setFilters(p => ({...p, priceMax:e.target.value}))}
            style={{ width:'80px', padding:'8px 10px', border:'1.5px solid var(--border)', borderRadius:'14px', fontSize:'12px', fontFamily:"'DM Sans',sans-serif", outline:'none' }} />
        </div>
        <div style={{ display:'flex', flexWrap:'wrap', gap:'6px' }}>
          {[['Under ₹299',0,299],['₹300–599',300,599],['₹600–999',600,999],['₹1000+',1000,99999]].map(([label,min,max]) => (
            <button key={label} onClick={() => setFilters(p => ({...p, priceMin:min, priceMax:max}))}
              style={{ padding:'5px 10px', borderRadius:'50px', border:`1px solid ${filters.priceMin===min?'var(--accent)':'var(--border)'}`, background: filters.priceMin===min?'var(--pill)':'var(--surface)', color: filters.priceMin===min?'var(--accent)':'var(--text-muted)', fontSize:'11px', fontWeight:'600', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
              {label}
            </button>
          ))}
        </div>
      </FilterSection>
      <FilterSection open={open} onToggle={toggle} id="recipient" label="For Whom">
        {[['👩 For Her','For Her'],['👨 For Him','For Him'],['🏠 For Home','For Home'],['💼 For Office','For Office'],['👨‍👩‍👧 For Family','For Family']].map(([label,value]) => (
          <GiftFilterCheckbox filters={filters} setFilters={setFilters} key={value} label={label} filterKey="recipient" value={value} />
        ))}
      </FilterSection>
    </div>
  )
}

// ── MOBILE FILTER BOTTOM SHEET ────────────────────────────────────────────────
const MobileGiftFilterSheet = ({ filters, setFilters, onClose, mode }) => {
  const [open, setOpen] = useState({ occasion:true, budget:false, recipient:false })
  const toggle = (key) => setOpen(p => ({ ...p, [key]: !p[key] }))

  return (
    <>
      <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:200 }} />
      <div style={{ position:'fixed', bottom:0, left:0, right:0, background:'var(--surface)', borderRadius:'20px 20px 0 0', zIndex:201, maxHeight:'85vh', display:'flex', flexDirection:'column', boxShadow:'0 -4px 24px rgba(0,0,0,0.15)', animation:'slideUp 0.3s ease' }}>
        <style>{`@keyframes slideUp { from { transform: translateY(100%) } to { transform: translateY(0) } }`}</style>

        <div style={{ display:'flex', justifyContent:'center', padding:'12px 0 0' }}>
          <div style={{ width:'40px', height:'4px', borderRadius:'50px', background:'var(--border)' }} />
        </div>

        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'16px 20px', borderBottom:'1.5px solid var(--border)' }}>
          <span style={{ fontSize:'16px', fontWeight:'700', color:'var(--text-hero)' }}>{mode === 'sort' ? 'Sort By' : 'Filters'}</span>
          <div style={{ display:'flex', gap:'12px', alignItems:'center' }}>
            {mode === 'filter' && (
              <button onClick={() => setFilters({})} style={{ fontSize:'13px', fontWeight:'600', color:'var(--accent)', background:'none', border:'none', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>Clear All</button>
            )}
            <button onClick={onClose} style={{ background:'none', border:'none', fontSize:'20px', cursor:'pointer', color:'var(--text-muted)', lineHeight:1 }}>×</button>
          </div>
        </div>

        <div style={{ flex:1, overflowY:'auto', padding:'0 20px' }}>
          {mode === 'sort' ? (
            <div style={{ padding:'8px 0' }}>
              {[['featured','Recommended'],['price_asc','Price: Low to High'],['price_desc','Price: High to Low']].map(([val, label]) => (
                <button key={val} onClick={() => { setFilters(p => ({...p, sortBy:val})); onClose() }}
                  style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', padding:'16px 0', background:'none', border:'none', borderBottom:'1px solid #f8f8f8', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", fontSize:'15px', color: filters.sortBy===val ? 'var(--accent)' : '#333', fontWeight: filters.sortBy===val ? '700' : '400' }}>
                  {label}
                  {filters.sortBy===val && <Check size={16} color='var(--accent)' strokeWidth={3} />}
                </button>
              ))}
            </div>
          ) : (
            <>
              <FilterSection open={open} onToggle={toggle} mobile id="occasion" label="Occasion">
                {[['🎂 Birthday','Birthday'],['💍 Anniversary','Anniversary'],['🏠 Housewarming','Housewarming'],['💼 Corporate','Corporate'],['🎓 Graduation','Graduation'],['💝 Just Because','Just Because']].map(([label,value]) => (
                  <GiftFilterCheckbox filters={filters} setFilters={setFilters} mobile key={value} label={label} filterKey="occasion" value={value} />
                ))}
              </FilterSection>
              <FilterSection open={open} onToggle={toggle} mobile id="budget" label="Budget">
                <div style={{ display:'flex', flexWrap:'wrap', gap:'8px', padding:'4px 0' }}>
                  {[['Under ₹299',0,299],['₹300–599',300,599],['₹600–999',600,999],['₹1000+',1000,99999]].map(([label,min,max]) => (
                    <button key={label} onClick={() => setFilters(p => ({...p, priceMin:min, priceMax:max}))}
                      style={{ padding:'8px 16px', borderRadius:'50px', border:`1.5px solid ${filters.priceMin===min?'var(--accent)':'var(--border)'}`, background: filters.priceMin===min?'rgba(58,125,68,0.06)':'var(--surface)', color: filters.priceMin===min?'var(--accent)':'var(--text-muted)', fontSize:'13px', fontWeight:'600', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
                      {label}
                    </button>
                  ))}
                </div>
              </FilterSection>
              <FilterSection open={open} onToggle={toggle} mobile id="recipient" label="For Whom">
                {[['👩 For Her','For Her'],['👨 For Him','For Him'],['🏠 For Home','For Home'],['💼 For Office','For Office'],['👨‍👩‍👧 For Family','For Family']].map(([label,value]) => (
                  <GiftFilterCheckbox filters={filters} setFilters={setFilters} mobile key={value} label={label} filterKey="recipient" value={value} />
                ))}
              </FilterSection>
            </>
          )}
        </div>

        {mode === 'filter' && (
          <div style={{ padding:'16px 20px', borderTop:'1px solid #f0f0f0' }}>
            <button onClick={onClose} style={{ width:'100%', padding:'14px', borderRadius:'14px', border:'none', background:'var(--accent)', color:'#fff', fontSize:'15px', fontWeight:'700', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
              Apply Filters
            </button>
          </div>
        )}
      </div>
    </>
  )
}

// ── GIFT CARD ─────────────────────────────────────────────────────────────────
const GiftCardImproved = ({ product, onAddToCart, isMobile }) => {
  const [added, setAdded]     = useState(false)
  const [wishlist, setWishlist] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [showMsg, setShowMsg] = useState(false)
  const [message, setMessage] = useState('')

  const handleAdd = () => {
    if(product.availability!=='instock')return
    onAddToCart({ ...product, personalMessage: message })
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  const discount = product.originalPrice ? Math.round((1 - product.price/product.originalPrice)*100) : null

  return (
    <div style={{ background:'var(--surface)', borderRadius:'14px', overflow:'hidden', cursor:'pointer', position:'relative', border:'1.5px solid var(--border)', transition:'box-shadow 0.2s', boxShadow: hovered ? '0 4px 20px rgba(0,0,0,0.1)' : 'none' }}
      onMouseEnter={() => !isMobile && setHovered(true)}
      onMouseLeave={() => !isMobile && setHovered(false)}>

      <div style={{ position:'relative', paddingTop:'110%', background:'var(--pill)', overflow:'hidden' }}>
        <img src={product.img} alt={product.name}
          style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', transition:'transform 0.4s ease', transform: hovered ? 'scale(1.06)' : 'scale(1)' }}
          onError={e => e.target.style.display='none'} />

        <button onClick={e => { e.stopPropagation(); setWishlist(!wishlist) }}
          style={{ position:'absolute', top:'8px', right:'8px', background:'var(--surface)', border:'none', borderRadius:'50%', width:'32px', height:'32px', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', boxShadow:'0 2px 8px rgba(0,0,0,0.12)', zIndex:2, color: wishlist ? '#e11d48' : 'var(--text-muted)' }}>
          <Heart size={16} fill={wishlist ? 'currentColor' : 'none'} />
        </button>

        {product.badge && (
          <span style={{ position:'absolute', top:'8px', left:'8px', fontSize:'10px', fontWeight:'700', padding:'3px 8px', borderRadius:'50px', background: product.badge==='Bestseller'?'#ff6161':'var(--accent)', color:'#fff', letterSpacing:'0.04em', zIndex:2 }}>
            {product.badge.toUpperCase()}
          </span>
        )}

        {discount && (
          <span style={{ position:'absolute', bottom:'8px', left:'8px', fontSize:'11px', fontWeight:'700', padding:'3px 8px', borderRadius:'50px', background:'#14a800', color:'#fff', zIndex:2 }}>
            {discount}% OFF
          </span>
        )}

        {product.eco && (
          <span style={{ position:'absolute', bottom:'8px', right:'8px', display:'inline-flex', alignItems:'center', gap:'3px', fontSize:'10px', fontWeight:'700', padding:'3px 8px', borderRadius:'50px', background:'rgba(255,255,255,0.9)', color:'#14a800', zIndex:2 }}>
            <Leaf size={11} /> Eco
          </span>
        )}

        {/* Desktop hover bar */}
        {!isMobile && (
          <div style={{ position:'absolute', bottom:0, left:0, right:0, background:'var(--text-hero)', padding:'12px', display:'flex', alignItems:'center', justifyContent:'center', gap:'8px', transform: hovered?'translateY(0)':'translateY(100%)', transition:'transform 0.25s ease', zIndex:3 }}
            onClick={e => { e.stopPropagation(); handleAdd() }}>
            {added ? <Check size={16} color="#fff" /> : <Gift size={16} color="#fff" />}
            <span style={{ fontSize:'13px', fontWeight:'700', color:'#fff', letterSpacing:'0.05em' }}>{product.availability!=='instock'?'OUT OF STOCK':added?'ADDED!':'ADD TO GIFT CART'}</span>
          </div>
        )}
      </div>

      <div style={{ padding: isMobile ? '8px 10px 12px' : '12px 12px 14px' }}>
        <div style={{ fontSize:'10px', color:'var(--text-muted)', fontWeight:'600', textTransform:'uppercase', letterSpacing:'0.04em', marginBottom:'3px' }}>{product.category}</div>
        <div style={{ fontSize: isMobile ? '13px' : '14px', fontWeight:'600', color:'var(--text-hero)', lineHeight:'1.4', marginBottom:'4px' }}>{product.name}</div>

        {!isMobile && (
          <div style={{ fontSize:'12px', color:'var(--text-muted)', lineHeight:'1.5', marginBottom:'8px', display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{product.description}</div>
        )}

        {/* Occasion tags */}
        <div style={{ display:'flex', flexWrap:'wrap', gap:'4px', marginBottom:'6px' }}>
          {(product.occasions||[]).slice(0,isMobile?1:2).map(o => (
            <span key={o} style={{ fontSize:'10px', fontWeight:'600', padding:'2px 7px', borderRadius:'50px', background:'var(--pill)', color:'var(--accent)', border:'1px solid var(--border)' }}>{o}</span>
          ))}
          {!isMobile && (
            <span style={{ fontSize:'10px', fontWeight:'600', padding:'2px 7px', borderRadius:'50px', background:'var(--bg)', color:'var(--text-body)', border:'1px solid var(--border)' }}>{product.recipient}</span>
          )}
        </div>

        {/* Delivery */}
        <div style={{ marginBottom:'6px' }}>
          <span style={{ display:'inline-flex', alignItems:'center', gap:'4px', fontSize:'10px', fontWeight:'600', padding:'2px 8px', borderRadius:'50px', background:'var(--pill)',color:'var(--text-body)' }}>
            <Truck size={11} /> Delivery confirmed at checkout
          </span>
        </div>

        {/* Rating */}
        <div style={{ display:'flex', alignItems:'center', gap:'6px', marginBottom:'6px' }}>
          <div style={{ display:'inline-flex', alignItems:'center', gap:'3px', background:'var(--accent)', color:'#fff', fontSize:'10px', fontWeight:'700', padding:'2px 6px', borderRadius:'50px' }}>
            {product.availability==='instock'?'In stock':'Out of stock'}
          </div>
        </div>

        {/* Price + mobile add button */}
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'4px', marginBottom: isMobile ? '0' : '10px' }}>
          <div style={{ display:'flex', alignItems:'center', gap:'4px', flexWrap:'wrap' }}>
            <span style={{ fontSize: isMobile ? '14px' : '16px', fontWeight:'700', color:'var(--text-hero)' }}>₹{product.price}</span>
            {product.originalPrice && <span style={{ fontSize:'11px', color:'var(--text-muted)', textDecoration:'line-through' }}>₹{product.originalPrice}</span>}
          </div>
          {isMobile && (
            <button disabled={product.availability!=='instock'} onClick={e => { e.stopPropagation(); handleAdd() }}
              style={{ display:'flex', alignItems:'center', gap:'4px', padding:'7px 14px', borderRadius:'14px', border:`1px solid ${added?'var(--accent)':'var(--border)'}`, background: added?'var(--accent)':'var(--surface)', color: added?'#fff':'var(--text-body)', fontSize:'12px', fontWeight:'600', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", transition:'all 0.2s', flexShrink:0 }}>
              {added ? <Check size={13} /> : null} {product.availability!=='instock'?'Out of stock':added ? 'Added' : '+ Add'}
            </button>
          )}
        </div>

        {/* Personal message — desktop only */}
        {product.availability==='instock' && (
          <>
            <button aria-expanded={showMsg} onClick={e => { e.stopPropagation(); setShowMsg(!showMsg) }}
              style={{ fontSize:'12px', fontWeight:'600', color:'var(--accent)', background:'none', border:'1px solid var(--border)', borderRadius:'14px', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", padding:'6px 12px', width:'100%', marginBottom: showMsg?'8px':'0', display:'flex', alignItems:'center', justifyContent:'center', gap:'4px' }}>
              ✏️ {showMsg ? 'Hide message' : 'Add a personal message'}
            </button>
            {showMsg && (
              <textarea aria-label={'Gift message for '+product.name} placeholder="e.g. Happy Birthday Riya! 🌿" value={message} onChange={e => setMessage(e.target.value)} rows={2} maxLength={300}
                onClick={e => e.stopPropagation()}
                style={{ width:'100%', padding:'8px 12px', borderRadius:'14px', border:'1.5px solid var(--border)', fontSize:'12px', fontFamily:"'DM Sans',sans-serif", color:'var(--text-body)', outline:'none', resize:'none', boxSizing:'border-box' }} />
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────
const Gifting = () => {
  const { cart, addToCart: addToCartShared, removeFromCart, changeQty } = useCart()
  const {products,loading,error:catalogError}=useShopCatalog("gifting")
  const [search,setSearch]=useState('')
  const [cartOpen, setCartOpen]   = useState(false)
  const [filters, setFilters]     = useState({})
  const [sortBy, setSortBy]       = useState('featured')
  const [sheetMode, setSheetMode] = useState(null)
  const [isMobile, setIsMobile]   = useState(window.innerWidth <= 768)

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const addToCart = (product) => {
    if(product.availability!=='instock')return
    addToCartShared(product, 'gifting')
    toast.success(`${product.name} added to gift cart! 🎁`)
  }

  let filtered = products.filter(p => {
    if(search.trim()&&![p.name,p.category,p.description].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())))return false
    const matchOccasion  = !filters.occasion?.length  || filters.occasion.some(o => p.occasions?.includes(o))
    const matchRecipient = !filters.recipient?.length || filters.recipient.includes(p.recipient)
    const matchPriceMin  = !filters.priceMin || p.price >= Number(filters.priceMin)
    const matchPriceMax  = !filters.priceMax || p.price <= Number(filters.priceMax)
    return matchOccasion && matchRecipient && matchPriceMin && matchPriceMax
  })

  const activeSortBy = filters.sortBy || sortBy
  if (activeSortBy==='price_asc')  filtered = [...filtered].sort((a,b) => a.price - b.price)
  if (activeSortBy==='price_desc') filtered = [...filtered].sort((a,b) => b.price - a.price)

  const cartCount = cart.reduce((sum,i) => sum+i.qty, 0)
  const hasFilters = filters.occasion?.length || filters.recipient?.length || filters.priceMin

  return (
    <div style={{ minHeight:'100vh', background:'var(--bg)', display:'flex', flexDirection:'column' }}>
      <GiftNav cartCount={cartCount} onCartOpen={() => setCartOpen(true)} isMobile={isMobile} search={search} onSearch={setSearch} />

      {loading && <p role="status" style={{padding:12}}>Loading gift catalog…</p>}
      {catalogError && <p role="alert" style={{padding:12}}>{catalogError}</p>}
      {/* Breadcrumb — desktop only */}
      {!isMobile && (
        <div style={{ background:'var(--surface)', borderBottom:'1.5px solid var(--border)', padding:'10px 32px' }}>
          <div style={{ maxWidth:'1440px', margin:'0 auto', fontSize:'12px', color:'var(--text-muted)', display:'flex', gap:'6px', alignItems:'center' }}>
            <Link to="/" style={{ color:'var(--text-muted)', textDecoration:'none' }}>Home</Link>
            <span>›</span>
            <span style={{ color:'var(--text-hero)', fontWeight:'600' }}>Gifting</span>
          </div>
        </div>
      )}

      {/* Hero banner */}
      <div style={{ background:'linear-gradient(135deg, #1a2e1a 0%, #2d4a2d 100%)', padding: isMobile ? '12px 16px' : '28px 32px', position:'relative', overflow:'hidden' }}>
  <div style={{ maxWidth:'1440px', margin:'0 auto' }}>

    {/* Mobile — compact single row */}
    {isMobile ? (
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'12px' }}>
        <div style={{ flex:1 }}>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:'16px', fontWeight:'700', color:'#fff', margin:0, lineHeight:'1.3' }}>
            Gifts that keep <em style={{ fontStyle:'italic', color:'var(--soft-leaf)' }}>growing</em> 💐
          </h1>
          <p style={{ fontSize:'11px', color:'rgba(255,255,255,0.5)', marginTop:'2px' }}>Plantable seeds with every bouquet</p>
        </div>
        <div style={{ display:'flex', gap:'10px', flexShrink:0 }}>
          {[[Leaf,'Eco'],[Gift,'Wrap'],[Truck,'Delivery']].map((item) => {
            const IconComp = item[0]
            return (
            <div key={item[1]} style={{ textAlign:'center' }}>
              <div style={{ display:'flex', justifyContent:'center', color:'#fff' }}><IconComp size={16} /></div>
              <div style={{ fontSize:'9px', fontWeight:'600', color:'rgba(255,255,255,0.55)', whiteSpace:'nowrap' }}>{item[1]}</div>
            </div>
            )
          })}
        </div>
      </div>
    ) : (
      // Desktop — original
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'16px' }}>
        <div>
          <p style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.12em', textTransform:'uppercase', color:'var(--soft-leaf)', marginBottom:'6px' }}>💐 Green Gifting</p>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:'28px', fontWeight:'700', color:'#fff', margin:0, lineHeight:'1.2' }}>
            Gifts that keep <em style={{ fontStyle:'italic', color:'var(--soft-leaf)' }}>growing</em>
          </h1>
          <p style={{ fontSize:'13px', color:'rgba(255,255,255,0.55)', marginTop:'6px' }}>Every bouquet comes with plantable seeds. Zero waste, 100% love.</p>
        </div>
        <div style={{ display:'flex', gap:'16px' }}>
          {[[Leaf,'Eco Friendly'],[Gift,'Gift wrap'],[Truck,'PIN code delivery']].map((item) => {
            const IconComp = item[0]
            return (
            <div key={item[1]} style={{ textAlign:'center' }}>
              <div style={{ display:'flex', justifyContent:'center', color:'#fff', marginBottom:'4px' }}><IconComp size={22} /></div>
              <div style={{ fontSize:'10px', fontWeight:'600', color:'rgba(255,255,255,0.6)', whiteSpace:'nowrap' }}>{item[1]}</div>
            </div>
            )
          })}
        </div>
      </div>
    )}
  </div>
</div>

      <div style={{ display:'flex', flex:1, maxWidth:'1440px', margin:'0 auto', width:'100%' }}>

        {/* Desktop filter sidebar */}
        {!isMobile && <GiftFilterSidebar filters={filters} setFilters={setFilters} />}

        <div style={{ flex:1, padding: isMobile ? '12px 12px 80px' : '20px 24px' }}>

          {/* Desktop toolbar */}
          {!isMobile && (
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'16px', background:'var(--surface)', padding:'12px 16px', borderRadius:'14px', border:'1.5px solid var(--border)' }}>
              <div style={{ display:'flex', alignItems:'center', gap:'12px', flexWrap:'wrap' }}>
                <span style={{ fontSize:'13px', color:'var(--text-muted)' }}>Showing <strong style={{ color:'var(--text-hero)' }}>{filtered.length}</strong> gifts</span>
                {[
                  ...(filters.occasion||[]).map(v => ({ label:v, clear:() => setFilters(p => ({...p, occasion:(p.occasion||[]).filter(c=>c!==v)})) })),
                  ...(filters.recipient||[]).map(v => ({ label:v, clear:() => setFilters(p => ({...p, recipient:(p.recipient||[]).filter(c=>c!==v)})) })),
                  ...(filters.priceMin ? [{ label:`₹${filters.priceMin}–${filters.priceMax}`, clear:() => setFilters(p => ({...p, priceMin:undefined, priceMax:undefined})) }] : []),
                ].map((f,i) => (
                  <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:'4px', padding:'4px 10px', background:'var(--pill)', borderRadius:'50px', border:'1px solid var(--border)', fontSize:'12px', color:'var(--accent)', fontWeight:'600' }}>
                    {f.label}
                    <button onClick={f.clear} style={{ background:'none', border:'none', cursor:'pointer', fontSize:'14px', color:'var(--accent)', lineHeight:1, padding:0 }}>×</button>
                  </span>
                ))}
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:'8px' }}>
                <span style={{ fontSize:'13px', color:'var(--text-muted)' }}>Sort by:</span>
                <select value={sortBy} onChange={e => setSortBy(e.target.value)}
                  style={{ padding:'6px 12px', border:'1.5px solid var(--border)', borderRadius:'14px', background:'var(--surface)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", color:'var(--text-body)', outline:'none', cursor:'pointer' }}>
                  <option value="featured">Recommended</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>
            </div>
          )}

          {/* Mobile count bar */}
          {isMobile && (
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'12px' }}>
              <span style={{ fontSize:'13px', color:'var(--text-muted)' }}><strong style={{ color:'var(--text-hero)' }}>{filtered.length}</strong> gifts</span>
              {hasFilters && (
                <button onClick={() => setFilters({})} style={{ fontSize:'12px', color:'var(--accent)', background:'none', border:'none', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", fontWeight:'600' }}>
                  Clear filters ×
                </button>
              )}
            </div>
          )}

          {/* Products */}
          {filtered.length === 0 ? (
            <div style={{ textAlign:'center', padding:'60px 24px', background:'var(--surface)', borderRadius:'14px' }}>
              <div style={{ display:'flex', justifyContent:'center', color:'var(--border)', marginBottom:'16px' }}><Search size={48} strokeWidth={1.5} /></div>
              <p style={{ fontSize:'16px', fontWeight:'600', color:'var(--text-body)' }}>No gifts found</p>
              <p style={{ fontSize:'13px', color:'var(--text-muted)', marginTop:'4px' }}>Try adjusting your filters</p>
              <button onClick={() => setFilters({})} style={{ marginTop:'16px', padding:'10px 24px', background:'var(--accent)', color:'#fff', border:'none', borderRadius:'14px', fontSize:'13px', fontWeight:'700', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
                Clear All Filters
              </button>
            </div>
          ) : (
            <div style={{ display:'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : 'repeat(3,1fr)', gap: isMobile ? '10px' : '16px' }}>
              {filtered.map(product => (
                <GiftCardImproved key={product.id} product={product} onAddToCart={addToCart} isMobile={isMobile} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile bottom bar */}
      {isMobile && (
        <div style={{ position:'fixed', bottom:0, left:0, right:0, background:'var(--surface)', borderTop:'1.5px solid var(--border)', display:'flex', zIndex:50, boxShadow:'0 -2px 12px rgba(0,0,0,0.08)' }}>
          <button onClick={() => setSheetMode('filter')}
            style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:'8px', padding:'14px', background:'none', border:'none', borderRight:'1px solid #e0e0e0', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", fontSize:'14px', fontWeight:'600', color: hasFilters ? 'var(--accent)' : '#333' }}>
            <span>⚙️</span>
            FILTER {hasFilters ? `(${(filters.occasion?.length||0)+(filters.recipient?.length||0)+(filters.priceMin?1:0)})` : ''}
          </button>
          <button onClick={() => setSheetMode('sort')}
            style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:'8px', padding:'14px', background:'none', border:'none', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", fontSize:'14px', fontWeight:'600', color: filters.sortBy && filters.sortBy!=='featured' ? 'var(--accent)' : '#333' }}>
            <span>↕️</span>
            SORT
          </button>
        </div>
      )}

      {/* Mobile bottom sheet */}
      {sheetMode && (
        <MobileGiftFilterSheet filters={filters} setFilters={setFilters} onClose={() => setSheetMode(null)} mode={sheetMode} />
      )}

      {cartOpen && <CartDrawer cart={cart} onClose={() => setCartOpen(false)} onRemove={removeFromCart} onChangeQty={changeQty} isMobile={isMobile} />}
    </div>
  )
}

export default Gifting