import FilterSection from '../components/FilterSection'
import GiftFilterCheckbox from '../components/GiftFilterCheckbox'
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useCart } from '../useCart'
import CartDrawer from '../components/CartDrawer'
import ProductCard from '../components/ProductCard'
import ShopHeader from '../components/ShopHeader'
import { useShopCatalog } from '../useShopCatalog'
import { Search, Gift, Check,Truck,Leaf } from 'lucide-react'

// ── NAV ───────────────────────────────────────────────────────────────────────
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

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────
const Gifting = () => {
  const { cart, addToCart: addToCartShared, removeFromCart, changeQty } = useCart()
  const {products,loading,error:catalogError}=useShopCatalog("gifting")
  const [search,setSearch]=useState('')
  const [cartOpen, setCartOpen]   = useState(false)
  const [filters, setFilters]     = useState({})
  const [sortBy, setSortBy]       = useState('featured')
  const [sheetMode, setSheetMode] = useState(null)
  const [isMobile, setIsMobile]   = useState(window.innerWidth < 768)

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const addToCart = (product) => {
    if(product.availability!=='instock')return
    addToCartShared(product, 'gifting')
    toast.success(`${product.name} added to gift cart! 🎁`)
  }

  let filtered = products.filter(p => {
    const matchSearch=[p.name,p.description,p.category].some(value=>value?.toLowerCase().includes(search.toLowerCase()))
    const matchOccasion  = !filters.occasion?.length  || filters.occasion.some(o => p.occasions.includes(o))
    const matchRecipient = !filters.recipient?.length || filters.recipient.includes(p.recipient)
    const matchPriceMin  = !filters.priceMin || p.price >= Number(filters.priceMin)
    const matchPriceMax  = !filters.priceMax || p.price <= Number(filters.priceMax)
    return matchSearch && matchOccasion && matchRecipient && matchPriceMin && matchPriceMax
  })

  const activeSortBy = filters.sortBy || sortBy
  if (activeSortBy==='price_asc')  filtered = [...filtered].sort((a,b) => a.price - b.price)
  if (activeSortBy==='price_desc') filtered = [...filtered].sort((a,b) => b.price - a.price)

  const cartCount = cart.reduce((sum,i) => sum+i.qty, 0)
  const hasFilters = filters.occasion?.length || filters.recipient?.length || filters.priceMin

  return (
    <div style={{ minHeight:'100vh', background:'var(--bg)', display:'flex', flexDirection:'column' }}>
      <ShopHeader source="gifting" cartCount={cartCount} search={search} onSearch={setSearch} onCartOpen={()=>setCartOpen(true)}/>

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
          <p style={{ fontSize:'11px', color:'rgba(255,255,255,0.5)', marginTop:'2px' }}>Plant gifts for special occasions</p>
        </div>
        <div style={{ display:'flex', gap:'10px', flexShrink:0 }}>
          {[[Leaf,'Plants'],[Gift,'Wrap'],[Truck,'Delivery']].map((item) => {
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
          <p style={{ fontSize:'13px', color:'rgba(255,255,255,0.55)', marginTop:'6px' }}>Explore plant gifts, arrangements and personalised gift messages.</p>
        </div>
        <div style={{ display:'flex', gap:'16px' }}>
          {[[Leaf,'Plant gifts'],[Gift,'Gift wrap'],[Truck,'PIN code delivery']].map((item) => {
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
                <ProductCard key={product.id} product={product} onAddToCart={addToCart} source="gifting" />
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