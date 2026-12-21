import FilterSection from '../components/FilterSection'
import AccessoriesFilterCheckbox from '../components/AccessoriesFilterCheckbox'
import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api from '../../../api/client'
import toast from 'react-hot-toast'
import { useAuth } from '../../auth/useAuth'
import { useCart } from '../useCart'
import PlantPurchaseAction from '../components/PlantPurchaseAction'
import CartDrawer from '../components/CartDrawer'
import { useShopCatalog } from '../useShopCatalog'
import ProductCard from '../components/ProductCard'
import { Search, User, ShoppingCart, Check } from 'lucide-react'

// ── SHOP NAV ──────────────────────────────────────────────────────────────────
const ShopNav = ({ cartCount, onCartOpen, isMobile, search, onSearch }) => {
  const { user } = useAuth()
  const [openMenu, setOpenMenu]   = useState(null)

  const menus = {
    'Plants':               ['Indoor Plants','Air Purifying Plants','Aromatic Plants','Low Maintenance','Flowering Plants','Hanging Plants','Aquatic Plants','Lucky Plants','Rare & Exotic'],
    'Seeds':                ['Vegetable Seeds','Flower Seeds','Herb Seeds','Microgreen Seeds','Fruit Seeds'],
    'Sustainable':          ['Eco Pots','Biodegradable Bags','Organic Fertilisers'],
    'Gardening Kits':       null,
    'Gardening Essentials': null,
    'Accessories':          null,
    'Bulbs':                null,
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
                onMouseEnter={() => menus[name] && setOpenMenu(name)}
                onMouseLeave={() => setOpenMenu(null)}>
                <button style={{ display:'flex', alignItems:'center', gap:'3px', padding:'8px 14px', border:'none', background:'transparent', color: openMenu===name ? 'var(--accent)' : 'var(--text-body)', fontWeight: openMenu===name ? '700' : '500', fontSize:'13px', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", whiteSpace:'nowrap', borderBottom: openMenu===name ? '2px solid var(--accent)' : '2px solid transparent', transition:'all 0.15s' }}>
                  {name}{menus[name] && <span style={{ fontSize:'8px' }}>▾</span>}
                </button>
                {openMenu===name && menus[name] && (
                  <div style={{ position:'absolute', top:'100%', left:0, background:'var(--surface)', border:'1.5px solid var(--border)', borderRadius:'8px', padding:'8px 0', minWidth:'220px', zIndex:999, boxShadow:'0 8px 24px rgba(0,0,0,0.12)' }}>
                    {menus[name].map(item => (
                      <div key={item} style={{ padding:'9px 20px', fontSize:'13px', color:'#444', cursor:'pointer', transition:'background 0.15s' }}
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
            <input type="text" value={search} onChange={event=>onSearch(event.target.value)} placeholder="Search plants, pots..."
              style={{ width:'100%', padding:'8px 12px 8px 30px', borderRadius:'20px', border:'1.5px solid var(--border)', background:'var(--pill)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", color:'var(--text-body)', outline:'none', boxSizing:'border-box' }} />
          </div>
        )}

        <div style={{ display:'flex', alignItems:'center', gap: isMobile ? '8px' : '12px', flexShrink:0 }}>
          {/* Desktop search */}
          {!isMobile && (
            <div style={{ position:'relative' }}>
              <span style={{ position:'absolute', left:'12px', top:'50%', transform:'translateY(-50%)', color:'var(--text-muted)', display:'flex' }}><Search size={14} /></span>
              <input type="text" value={search} onChange={event=>onSearch(event.target.value)} placeholder="Search plants, pots, tools..."
                style={{ padding:'9px 16px 9px 34px', borderRadius:'14px', border:'1.5px solid var(--border)', background:'var(--bg)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", color:'var(--text-body)', outline:'none', width:'220px', transition:'border 0.2s' }}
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
            <ShoppingCart size={20} />
            {!isMobile && <span style={{ fontSize:'10px', fontWeight:'600' }}>Cart</span>}
            {cartCount > 0 && <span style={{ position:'absolute', top:'0', right:'2px', background:'var(--accent)', color:'#fff', fontSize:'9px', fontWeight:'700', padding:'1px 5px', borderRadius:'50px', minWidth:'16px', textAlign:'center' }}>{cartCount}</span>}
          </button>
        </div>
      </div>

      {/* Mobile category chips — horizontal scroll */}
      {isMobile && (
        <div style={{ display:'flex', gap:'8px', padding:'8px 16px', overflowX:'auto', borderTop:'1px solid #f0f0f0' }}
          // hide scrollbar
          className="hide-scrollbar">
          <style>{`.hide-scrollbar::-webkit-scrollbar{display:none}`}</style>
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

// ── FILTER SIDEBAR (Desktop) ──────────────────────────────────────────────────
const FilterSidebar = ({ filters, setFilters, products }) => {
  const countBy = (key,value) => products.filter(product => Array.isArray(product[key]) ? product[key].includes(value) : product[key]===value).length
  const [open, setOpen] = useState({ category:true, price:false, availability:false, season:false, growth:false, light:false })
  const toggle = (key) => setOpen(p => ({ ...p, [key]: !p[key] }))
  const hasFilters = Object.values(filters).some(v => Array.isArray(v) ? v.length > 0 : !!v)

  return (
    <div style={{ width:'240px', flexShrink:0, padding:'20px 24px', borderRight:'1.5px solid var(--border)', background:'var(--surface)', overflowY:'auto' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'16px' }}>
        <span style={{ fontSize:'15px', fontWeight:'700', color:'var(--text-hero)' }}>FILTERS</span>
        {hasFilters && <button onClick={() => setFilters({})} style={{ fontSize:'12px', fontWeight:'600', color:'var(--accent)', background:'none', border:'none', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", padding:0, textDecoration:'underline' }}>CLEAR ALL</button>}
      </div>
      <FilterSection open={open} onToggle={toggle} id="category" label="Category">
        {[['Plants','Plants'],['Pots & Planters','Pots & Planters'],['Soil & Fertilisers','Soil & Fertilisers'],['Tools','Tools'],['Watering Cans & Misters','Watering Cans & Misters']].map(([label,value]) => (
          <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} key={value} label={label} count={countBy('category', value)} filterKey="category" value={value} />
        ))}
      </FilterSection>
      <FilterSection open={open} onToggle={toggle} id="price" label="Price">
        <div style={{ display:'flex', gap:'8px', marginBottom:'10px' }}>
          <input type="number" placeholder="Min" value={filters.priceMin||''} onChange={e => setFilters(p => ({...p, priceMin:e.target.value}))}
            style={{ width:'80px', padding:'8px 10px', border:'1.5px solid var(--border)', borderRadius:'14px', fontSize:'12px', fontFamily:"'DM Sans',sans-serif", outline:'none' }} />
          <span style={{ color:'var(--text-muted)', alignSelf:'center' }}>to</span>
          <input type="number" placeholder="Max" value={filters.priceMax||''} onChange={e => setFilters(p => ({...p, priceMax:e.target.value}))}
            style={{ width:'80px', padding:'8px 10px', border:'1.5px solid var(--border)', borderRadius:'14px', fontSize:'12px', fontFamily:"'DM Sans',sans-serif", outline:'none' }} />
        </div>
        <div style={{ display:'flex', flexWrap:'wrap', gap:'6px' }}>
          {[['Under ₹299',0,299],['₹300–599',300,599],['₹600+',600,99999]].map(([label,min,max]) => (
            <button key={label} onClick={() => setFilters(p => ({...p, priceMin:min, priceMax:max}))}
              style={{ padding:'5px 12px', borderRadius:'50px', border:`1px solid ${filters.priceMin===min?'var(--accent)':'var(--border)'}`, background: filters.priceMin===min ? 'var(--pill)' : 'var(--surface)', color: filters.priceMin===min ? 'var(--accent)' : 'var(--text-muted)', fontSize:'11px', fontWeight:'600', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
              {label}
            </button>
          ))}
        </div>
      </FilterSection>
      <FilterSection open={open} onToggle={toggle} id="availability" label="Availability">
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="In Stock" count={countBy('availability','instock')} filterKey="availability" value="instock" />
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Out of Stock" count={countBy('availability','outofstock')} filterKey="availability" value="outofstock" />
      </FilterSection>
      <FilterSection open={open} onToggle={toggle} id="light" label="Light Requirement">
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Low Light" count={countBy('light','low')} filterKey="light" value="low" />
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Medium Indirect" count={countBy('light','medium')} filterKey="light" value="medium" />
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Bright Indirect" count={countBy('light','bright')} filterKey="light" value="bright" />
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Direct Sunlight" count={countBy('light','direct')} filterKey="light" value="direct" />
      </FilterSection>
      <FilterSection open={open} onToggle={toggle} id="season" label="Growing Season">
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="All Seasons" count={countBy('season','all')} filterKey="season" value="all" />
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Monsoon" count={countBy('season','monsoon')} filterKey="season" value="monsoon" />
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Spring" count={countBy('season','spring')} filterKey="season" value="spring" />
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Summer" count={countBy('season','summer')} filterKey="season" value="summer" />
      </FilterSection>
      <FilterSection open={open} onToggle={toggle} id="growth" label="Growth Pattern">
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Trailing / Vining" count={countBy('growth','trailing')} filterKey="growth" value="trailing" />
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Upright" count={countBy('growth','upright')} filterKey="growth" value="upright" />
        <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} label="Bushy / Spreading" count={countBy('growth','bushy')} filterKey="growth" value="bushy" />
      </FilterSection>
    </div>
  )
}

// ── MOBILE FILTER BOTTOM SHEET ────────────────────────────────────────────────
const MobileFilterSheet = ({ filters, setFilters, onClose, mode }) => {
  const [open, setOpen] = useState({ category:true, price:false, availability:false, light:false })
  const toggle = (key) => setOpen(p => ({ ...p, [key]: !p[key] }))
  const hasFilters = Object.values(filters).some(v => Array.isArray(v) ? v.length > 0 : !!v)

  return (
    <>
      {/* Backdrop */}
      <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:200 }} />

      {/* Bottom sheet */}
      <div style={{ position:'fixed', bottom:0, left:0, right:0, background:'var(--surface)', borderRadius:'20px 20px 0 0', zIndex:201, maxHeight:'85vh', display:'flex', flexDirection:'column', boxShadow:'0 -4px 24px rgba(0,0,0,0.15)', animation:'slideUp 0.3s ease' }}>
        <style>{`@keyframes slideUp { from { transform: translateY(100%) } to { transform: translateY(0) } }`}</style>

        {/* Handle */}
        <div style={{ display:'flex', justifyContent:'center', padding:'12px 0 0' }}>
          <div style={{ width:'40px', height:'4px', borderRadius:'50px', background:'var(--border)' }} />
        </div>

        {/* Header */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'16px 20px', borderBottom:'1.5px solid var(--border)' }}>
          <span style={{ fontSize:'16px', fontWeight:'700', color:'var(--text-hero)' }}>
            {mode === 'sort' ? 'Sort By' : 'Filters'}
          </span>
          <div style={{ display:'flex', gap:'12px', alignItems:'center' }}>
            {hasFilters && mode === 'filter' && (
              <button onClick={() => setFilters({})} style={{ fontSize:'13px', fontWeight:'600', color:'var(--accent)', background:'none', border:'none', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>Clear All</button>
            )}
            <button onClick={onClose} style={{ background:'none', border:'none', fontSize:'20px', cursor:'pointer', color:'var(--text-muted)', lineHeight:1 }}>×</button>
          </div>
        </div>

        {/* Content */}
        <div style={{ flex:1, overflowY:'auto', padding:'0 20px' }}>
          {mode === 'sort' ? (
            <div style={{ padding:'8px 0' }}>
              {[['featured','Recommended'],['price_asc','Price: Low to High'],['price_desc','Price: High to Low']].map(([val, label]) => (
                <button key={val} onClick={() => { setFilters(p => ({...p, sortBy:val})); onClose() }}
                  style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', padding:'16px 0', background:'none', border:'none', borderBottom:'1px solid var(--border)', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", fontSize:'15px', color: filters.sortBy===val ? 'var(--accent)' : 'var(--text-body)', fontWeight: filters.sortBy===val ? '700' : '400' }}>
                  {label}
                  {filters.sortBy===val && <Check size={16} color='var(--accent)' strokeWidth={3} />}
                </button>
              ))}
            </div>
          ) : (
            <>
              <FilterSection open={open} onToggle={toggle} mobile id="category" label="Category">
                {['Plants','Pots & Planters','Soil & Fertilisers','Tools','Watering Cans & Misters'].map(v => (
                  <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile key={v} label={v} filterKey="category" value={v} />
                ))}
              </FilterSection>
              <FilterSection open={open} onToggle={toggle} mobile id="price" label="Price Range">
                <div style={{ display:'flex', flexWrap:'wrap', gap:'8px', padding:'4px 0' }}>
                  {[['Under ₹299',0,299],['₹300–599',300,599],['₹600+',600,99999]].map(([label,min,max]) => (
                    <button key={label} onClick={() => setFilters(p => ({...p, priceMin:min, priceMax:max}))}
                      style={{ padding:'8px 16px', borderRadius:'50px', border:`1.5px solid ${filters.priceMin===min?'var(--accent)':'var(--border)'}`, background: filters.priceMin===min ? 'rgba(58,125,68,0.06)' : 'var(--surface)', color: filters.priceMin===min ? 'var(--accent)' : 'var(--text-muted)', fontSize:'13px', fontWeight:'600', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
                      {label}
                    </button>
                  ))}
                </div>
              </FilterSection>
              <FilterSection open={open} onToggle={toggle} mobile id="availability" label="Availability">
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="In Stock" filterKey="availability" value="instock" />
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Out of Stock" filterKey="availability" value="outofstock" />
              </FilterSection>
              <FilterSection open={open} onToggle={toggle} mobile id="light" label="Light Requirement">
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Low Light" filterKey="light" value="low" />
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Medium Indirect" filterKey="light" value="medium" />
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Bright Indirect" filterKey="light" value="bright" />
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Direct Sunlight" filterKey="light" value="direct" />
              </FilterSection>
              <FilterSection open={open} onToggle={toggle} mobile id="season" label="Growing Season">
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="All Seasons" filterKey="season" value="all" />
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Monsoon" filterKey="season" value="monsoon" />
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Spring" filterKey="season" value="spring" />
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Summer" filterKey="season" value="summer" />
              </FilterSection>
              <FilterSection open={open} onToggle={toggle} mobile id="growth" label="Growth Pattern">
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Trailing / Vining" filterKey="growth" value="trailing" />
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Upright" filterKey="growth" value="upright" />
                <AccessoriesFilterCheckbox filters={filters} setFilters={setFilters} mobile label="Bushy / Spreading" filterKey="growth" value="bushy" />
              </FilterSection>
            </>
          )}
        </div>

        {/* Apply button */}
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

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────
const Accessories = () => {
  const { cart, addToCart: addToCartShared, removeFromCart, changeQty } = useCart()
  const {products,loading,error:catalogError}=useShopCatalog("accessories")
  const [params] = useSearchParams()
  const linkedPlant = params.get("plant")
  const [lookup, setLookup] = useState(null)
  useEffect(() => {
    if (linkedPlant === null) return
    let cancelled = false
    api.get("/plants/"+encodeURIComponent(linkedPlant)+"/shop").then(response => {
      if (!cancelled) setLookup({ key:linkedPlant, plant:response.data.data })
    }).catch(() => { if (!cancelled) setLookup({ key:linkedPlant, error:true }) })
    return () => { cancelled = true }
  }, [linkedPlant])
  const [search,setSearch]=useState('')
  const [cartOpen, setCartOpen]     = useState(false)
  const [filters, setFilters]       = useState({})
  const [sortBy, setSortBy]         = useState('featured')
  const [viewMode, setViewMode]     = useState('grid')
  const [sheetMode, setSheetMode]   = useState(null) // 'filter' | 'sort' | null
  const [isMobile, setIsMobile]     = useState(window.innerWidth <= 768)

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const addToCart = (product) => {
    if(product.availability!=='instock')return
    addToCartShared(product, 'accessories')
    toast.success(`${product.name} added to cart! 🌿`)
  }

  let filtered = products.filter(p => {
    if(search.trim()&&![p.name,p.category,p.description].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())))return false
    const matchCategory     = !filters.category?.length     || filters.category.includes(p.category)
    const matchPriceMin     = !filters.priceMin              || p.price >= Number(filters.priceMin)
    const matchPriceMax     = !filters.priceMax              || p.price <= Number(filters.priceMax)
    const matchAvailability = !filters.availability?.length  || filters.availability.includes(p.availability)
    const matchLight        = !filters.light?.length         || (p.light && filters.light.includes(p.light))
    const matchSeason       = !filters.season?.length        || (p.season && filters.season.some(s => p.season.includes(s)))
    const matchGrowth       = !filters.growth?.length        || (p.growth && filters.growth.includes(p.growth))
    return matchCategory && matchPriceMin && matchPriceMax && matchAvailability && matchLight && matchSeason && matchGrowth
  })

  const activeSortBy = filters.sortBy || sortBy
  if (activeSortBy === 'price_asc')  filtered = [...filtered].sort((a,b) => a.price - b.price)
  if (activeSortBy === 'price_desc') filtered = [...filtered].sort((a,b) => b.price - a.price)

  const cartCount = cart.reduce((sum,i) => sum+i.qty, 0)
  const hasFilters = filters.category?.length || filters.priceMin || filters.availability?.length || filters.light?.length || filters.season?.length || filters.growth?.length

  if (linkedPlant !== null) {
    const current = lookup?.key === linkedPlant ? lookup : null
    const plant = current?.plant
    const product = plant?.purchaseAvailable && products.find(item => item.id === plant.productId && item.category === 'Plants' && item.availability === 'instock')
    return <div style={{minHeight:'100vh',background:'var(--bg)'}}>
      <ShopNav cartCount={cartCount} onCartOpen={() => setCartOpen(true)} isMobile={isMobile} search={search} onSearch={setSearch} />
      <main style={{padding:24,maxWidth:560,margin:'auto'}}>
        <Link to="/accessories">Browse all products</Link>
        <h1>{plant?.name || 'Find plant in shop'}</h1>
        {(!current || loading) && <p role="status">Finding plant…</p>}
        {catalogError && <p role="alert">{catalogError}</p>}
        {current?.error && <p role="alert">Plant could not be found. Please try again.</p>}
        {product && <><ProductCard product={product} onAddToCart={addToCart} isMobile={isMobile} view="grid" /></>}
        {plant && !product && !loading && !catalogError && <><p>This plant is currently unavailable in the shop.</p><PlantPurchaseAction plant={{id:plant.plantId,purchaseAvailable:false}} /></>}
      </main>
      {cartOpen && <CartDrawer cart={cart} onClose={() => setCartOpen(false)} onRemove={removeFromCart} onChangeQty={changeQty} isMobile={isMobile} />}
    </div>
  }

  return (
    <div style={{ minHeight:'100vh', background:'var(--bg)', display:'flex', flexDirection:'column' }}>
      <ShopNav cartCount={cartCount} onCartOpen={() => setCartOpen(true)} isMobile={isMobile} search={search} onSearch={setSearch} />

      {loading && <p role="status" style={{padding:12}}>Loading shop catalog…</p>}
      {catalogError && <p role="alert" style={{padding:12}}>{catalogError}</p>}
      {/* Breadcrumb — desktop only */}
      {!isMobile && (
        <div style={{ background:'var(--surface)', borderBottom:'1.5px solid var(--border)', padding:'10px 32px' }}>
          <div style={{ maxWidth:'1440px', margin:'0 auto', fontSize:'12px', color:'var(--text-muted)', display:'flex', gap:'6px', alignItems:'center' }}>
            <Link to="/" style={{ color:'var(--text-muted)', textDecoration:'none' }}>Home</Link>
            <span>›</span>
            <span style={{ color:'var(--text-hero)', fontWeight:'600' }}>Shop</span>
          </div>
        </div>
      )}

      <div style={{ display:'flex', flex:1, maxWidth:'1440px', margin:'0 auto', width:'100%' }}>

        {/* Desktop filter sidebar */}
        {!isMobile && <FilterSidebar filters={filters} setFilters={setFilters} products={products} />}

        <div style={{ flex:1, padding: isMobile ? '12px 12px 80px' : '20px 24px' }}>

          {/* Desktop toolbar */}
          {!isMobile && (
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'16px', background:'var(--surface)', padding:'12px 16px', borderRadius:'14px', border:'1.5px solid var(--border)' }}>
              <div style={{ display:'flex', alignItems:'center', gap:'16px' }}>
                <span style={{ fontSize:'13px', color:'var(--text-muted)' }}>Showing <strong style={{ color:'var(--text-hero)' }}>{filtered.length}</strong> products</span>
                {(filters.category||[]).map((v,i) => (
                  <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:'4px', padding:'4px 10px', background:'#fff3f0', borderRadius:'50px', border:'1px solid #ffd5cc', fontSize:'12px', color:'var(--accent)', fontWeight:'600' }}>
                    {v}
                    <button onClick={() => setFilters(p => ({...p, category:(p.category||[]).filter(c=>c!==v)}))} style={{ background:'none', border:'none', cursor:'pointer', fontSize:'14px', color:'var(--accent)', lineHeight:1, padding:0 }}>×</button>
                  </span>
                ))}
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:'16px' }}>
                <div style={{ display:'flex', alignItems:'center', gap:'8px' }}>
                  <span style={{ fontSize:'13px', color:'var(--text-muted)' }}>Sort by:</span>
                  <select value={sortBy} onChange={e => setSortBy(e.target.value)}
                    style={{ padding:'6px 12px', border:'1.5px solid var(--border)', borderRadius:'14px', background:'var(--surface)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", color:'var(--text-body)', outline:'none', cursor:'pointer' }}>
                    <option value="featured">Recommended</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                  </select>
                </div>
                <div style={{ display:'flex', gap:'4px' }}>
                  {['grid','list'].map(mode => (
                    <button key={mode} onClick={() => setViewMode(mode)}
                      style={{ padding:'6px 10px', border:`1px solid ${viewMode===mode?'var(--accent)':'var(--border)'}`, borderRadius:'14px', background: viewMode===mode ? 'var(--accent)' : 'var(--surface)', color: viewMode===mode ? '#fff' : 'var(--text-muted)', cursor:'pointer', fontSize:'14px' }}>
                      {mode === 'grid' ? '⊞' : '☰'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Mobile count bar */}
          {isMobile && (
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'12px' }}>
              <span style={{ fontSize:'13px', color:'var(--text-muted)' }}><strong style={{ color:'var(--text-hero)' }}>{filtered.length}</strong> products</span>
              {hasFilters && (
                <button onClick={() => setFilters({})} style={{ fontSize:'12px', color:'var(--accent)', background:'none', border:'none', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", fontWeight:'600' }}>
                  Clear filters ×
                </button>
              )}
            </div>
          )}

          {/* Product grid */}
          {filtered.length === 0 ? (
            <div style={{ textAlign:'center', padding:'60px 24px', background:'var(--surface)', borderRadius:'14px' }}>
              <div style={{ fontSize:'48px', marginBottom:'16px' }}>🌿</div>
              <p style={{ fontSize:'16px', fontWeight:'600', color:'var(--text-body)' }}>No products found</p>
              <p style={{ fontSize:'13px', color:'var(--text-muted)', marginTop:'4px' }}>Try clearing some filters</p>
              <button onClick={() => setFilters({})} style={{ marginTop:'16px', padding:'10px 24px', background:'var(--accent)', color:'#fff', border:'none', borderRadius:'14px', fontSize:'13px', fontWeight:'700', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
                Clear All Filters
              </button>
            </div>
          ) : (
            <div style={{ display:'grid', gridTemplateColumns: isMobile ? 'repeat(2,1fr)' : (viewMode==='grid' ? 'repeat(4,1fr)' : '1fr'), gap: isMobile ? '10px' : '16px' }}>
              {filtered.map(product => (
                <ProductCard key={product.id} product={product} onAddToCart={addToCart} isMobile={isMobile} view={isMobile ? 'grid' : viewMode} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile bottom bar — FILTER + SORT */}
      {isMobile && (
        <div style={{ position:'fixed', bottom:0, left:0, right:0, background:'var(--surface)', borderTop:'1.5px solid var(--border)', display:'flex', zIndex:50, boxShadow:'0 -2px 12px rgba(0,0,0,0.08)' }}>
          <button onClick={() => setSheetMode('filter')}
            style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:'8px', padding:'14px', background:'none', border:'none', borderRight:'1px solid var(--border)', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", fontSize:'14px', fontWeight:'600', color: hasFilters ? 'var(--accent)' : 'var(--text-body)' }}>
            <span>⚙️</span>
            FILTER {hasFilters ? `(${(filters.category?.length||0) + (filters.priceMin?1:0) + (filters.availability?.length||0) + (filters.light?.length||0) + (filters.season?.length||0) + (filters.growth?.length||0)})` : ''}
          </button>
          <button onClick={() => setSheetMode('sort')}
            style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:'8px', padding:'14px', background:'none', border:'none', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", fontSize:'14px', fontWeight:'600', color: filters.sortBy && filters.sortBy !== 'featured' ? 'var(--accent)' : 'var(--text-body)' }}>
            <span>↕️</span>
            SORT
          </button>
        </div>
      )}

      {/* Mobile bottom sheet */}
      {sheetMode && (
        <MobileFilterSheet
          filters={filters}
          setFilters={setFilters}
          onClose={() => setSheetMode(null)}
          mode={sheetMode}
        />
      )}

      {/* Cart drawer */}
      {cartOpen && <CartDrawer cart={cart} onClose={() => setCartOpen(false)} onRemove={removeFromCart} onChangeQty={changeQty} isMobile={isMobile} />}
    </div>
  )
}

export default Accessories