import { useState, useEffect } from 'react'
import NavigationMenu from '../../../components/NavigationMenu'
import { Link } from 'react-router-dom'
import CareDialog from '../../care/components/CareDialog'
import '../../care/care.css'
import api from '../../../api/client'
import toast from 'react-hot-toast'

const segments = {
  'Cafes & Restaurants': {
    headline: 'Turn your café into a living, breathing space',
    sub: 'Consider greenery that complements your seating, lighting and café layout.',
    img: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=800&q=80',
    features: ['Curated plant selection for your café aesthetic','Monthly maintenance visits','Seasonal plant rotation','Pest & disease management','Dedicated plant care expert'],
  },
  'Offices & Coworking': {
    headline: 'Boost focus and wellbeing in your workspace',
    sub: 'Explore indoor plant designs suited to desks, meeting rooms and shared spaces.',
    img: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=800&q=80',
    features: ['Desk plants for every team member','Air purifying plants for meeting rooms','Reception & lobby installations','Biweekly watering & maintenance','Slack/WhatsApp care reminders'],
  },
  'Hotels & Resorts': {
    headline: 'Craft unforgettable first impressions with greenery',
    sub: 'Plan greenery around the lighting, foot traffic and upkeep needs of your hospitality space.',
    img: 'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=800&q=80',
    features: ['Lobby & atrium statement plants','Suite & room plant packages','Restaurant & bar green walls','Pool & spa tropical arrangements','Full-time on-site plant manager (premium)'],
  },
}

const plans = [
  { name:'Starter',    price:'Quote', period:'based on scope',  desc:'Perfect for small cafés, boutiques or startups just getting started with greening.',                         features:['Up to 10 plants','Monthly maintenance visit','Basic plant selection','Email support','Replacement options by quote'],                                                           cta:'Get Started',  highlight:false },
  { name:'Growth',     price:'Quote', period:'based on scope',  desc:'For growing businesses exploring larger installations.',                        features:['Up to 30 plants','Biweekly maintenance','Custom design consultation','Priority WhatsApp support','Seasonal rotation','Pest & disease cover'],                        cta:'Request quote', highlight:true  },
  { name:'Enterprise', price:'Custom', period:'pricing', desc:'For large offices, hotel chains and commercial properties with custom requirements.',                           features:['Custom plant quantities','Weekly maintenance','Dedicated plant manager','Support options by quote','Green wall installations','Staff plant care training'],                            cta:'Talk to Us',   highlight:false },
]

const QuoteModal = ({ onClose, isMobile }) => {
  const [form, setForm]           = useState({ name:'', business:'', segment:'', size:'', city:'', phone:'', message:'' })
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors]       = useState({})
  const set = (k, v) => { setForm(p => ({ ...p, [k]: v })); setErrors(p => ({ ...p, [k]: false })) }

  const submit = async () => {
    const e = {}
    if (!form.name)    e.name = true
    if (!form.phone)   e.phone = true
    if (!form.segment) e.segment = true
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    try {
      await api.post('/commercials/quote', {
        contactName:   form.name,
        businessName:  form.business || undefined,
        segment:       form.segment,
        spaceSizeSqft: form.size ? Number(form.size) : undefined,
        city:          form.city || undefined,
        phone:         form.phone,
        message:       form.message || undefined,
      })
      setSubmitted(true)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit your request. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <CareDialog title="Commercial enquiry" onClose={onClose}>
      <div>
        {submitted ? (
          <div style={{ textAlign:'center', padding:'24px 0' }}>
            <div style={{ fontSize:'48px', marginBottom:'16px' }}>🌿</div>
            <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize:'24px', color:'var(--text-hero)', marginBottom:'8px' }}>We'll be in touch!</h2>
            <p style={{ fontSize:'14px', color:'var(--text-muted)', lineHeight:'1.7', marginBottom:'28px' }}>Thanks {form.name}! Your enquiry has been recorded for review.</p>
            <button onClick={onClose} style={{ padding:'12px 32px', borderRadius:'50px', border:'none', background:'var(--text-hero)', color:'#fff', fontSize:'14px', fontWeight:'600', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>Close</button>
          </div>
        ) : (
          <>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'24px' }}>
              <div>
                <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize:'20px', color:'var(--text-hero)', marginBottom:'4px' }}>Get a free quote</h2>
                <p style={{ fontSize:'13px', color:'var(--text-muted)' }}>We'll design a custom green plan for your space</p>
              </div>
              <button aria-label="Close quote form" onClick={onClose} style={{ background:'var(--pill)', border:'1.5px solid var(--border)', borderRadius:'50%', width:'32px', height:'32px', cursor:'pointer', fontSize:'18px', color:'var(--text-muted)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>×</button>
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:'14px' }}>
              <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap:'12px' }}>
                <div>
                  <label style={{ fontSize:'12px', fontWeight:'600', color:'var(--text-muted)', display:'block', marginBottom:'6px' }}>Your Name *</label>
                  <input aria-label="Your name" value={form.name} onChange={e => set('name', e.target.value)} placeholder="Rahul Sharma"
                    style={{ width:'100%', padding:'10px 14px', borderRadius:'12px', border: errors.name ? '1.5px solid #dc2626' : '1.5px solid var(--border)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", outline:'none', boxSizing:'border-box' }} />
                </div>
                <div>
                  <label style={{ fontSize:'12px', fontWeight:'600', color:'var(--text-muted)', display:'block', marginBottom:'6px' }}>Business Name</label>
                  <input aria-label="Business name" value={form.business} onChange={e => set('business', e.target.value)} placeholder="The Green Café"
                    style={{ width:'100%', padding:'10px 14px', borderRadius:'12px', border:'1.5px solid var(--border)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", outline:'none', boxSizing:'border-box' }} />
                </div>
              </div>
              <div>
                <label style={{ fontSize:'12px', fontWeight:'600', color: errors.segment ? '#dc2626' : 'var(--text-muted)', display:'block', marginBottom:'6px' }}>Business Type *</label>
                <div style={{ display:'flex', flexWrap:'wrap', gap:'8px' }}>
                  {['Cafe & Restaurant','Office & Coworking','Hotel & Resort','Retail Store','Other'].map(s => (
                    <button key={s} aria-pressed={form.segment===s} onClick={() => set('segment', s)} style={{ padding:'7px 14px', borderRadius:'50px', border: form.segment===s ? '1.5px solid var(--accent)' : errors.segment ? '1.5px solid #dc2626' : '1.5px solid var(--border)', background: form.segment===s ? 'var(--pill)' : '#fff', color: form.segment===s ? 'var(--accent)' : 'var(--text-muted)', fontSize:'12px', fontWeight:'600', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap:'12px' }}>
                <div>
                  <label style={{ fontSize:'12px', fontWeight:'600', color:'var(--text-muted)', display:'block', marginBottom:'6px' }}>Space Size (sq ft)</label>
                  <input aria-label="Space size" value={form.size} onChange={e => set('size', e.target.value)} placeholder="e.g. 800" type="number"
                    style={{ width:'100%', padding:'10px 14px', borderRadius:'12px', border:'1.5px solid var(--border)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", outline:'none', boxSizing:'border-box' }} />
                </div>
                <div>
                  <label style={{ fontSize:'12px', fontWeight:'600', color:'var(--text-muted)', display:'block', marginBottom:'6px' }}>City</label>
                  <input aria-label="City" value={form.city} onChange={e => set('city', e.target.value)} placeholder="Mumbai"
                    style={{ width:'100%', padding:'10px 14px', borderRadius:'12px', border:'1.5px solid var(--border)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", outline:'none', boxSizing:'border-box' }} />
                </div>
              </div>
              <div>
                <label style={{ fontSize:'12px', fontWeight:'600', color: errors.phone ? '#dc2626' : 'var(--text-muted)', display:'block', marginBottom:'6px' }}>Phone Number *</label>
                <div style={{ display:'flex', gap:'8px', alignItems:'center' }}>
                  <span style={{ padding:'10px 14px', borderRadius:'12px', border:'1.5px solid var(--border)', fontSize:'13px', color:'var(--text-muted)', background:'var(--pill)', flexShrink:0 }}>🇮🇳 +91</span>
                  <input aria-label="Phone number" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="9876543210" type="tel" maxLength={10}
                    style={{ flex:1, padding:'10px 14px', borderRadius:'12px', border: errors.phone ? '1.5px solid #dc2626' : '1.5px solid var(--border)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", outline:'none' }} />
                </div>
              </div>
              <div>
                <label style={{ fontSize:'12px', fontWeight:'600', color:'var(--text-muted)', display:'block', marginBottom:'6px' }}>Tell us about your space</label>
                <textarea aria-label="Tell us about your space" value={form.message} onChange={e => set('message', e.target.value)} placeholder="Describe your space, style preferences..." rows={3}
                  style={{ width:'100%', padding:'10px 14px', borderRadius:'12px', border:'1.5px solid var(--border)', fontSize:'13px', fontFamily:"'DM Sans',sans-serif", outline:'none', resize:'none', boxSizing:'border-box' }} />
              </div>
              <button onClick={submit} disabled={submitting} style={{ width:'100%', padding:'14px', borderRadius:'50px', border:'none', background:'var(--text-hero)', color:'#fff', fontSize:'15px', fontWeight:'700', cursor: submitting ? 'default' : 'pointer', fontFamily:"'DM Sans',sans-serif", opacity: submitting ? 0.7 : 1 }}>
                {submitting ? 'Submitting...' : 'Request Free Quote →'}
              </button>
              <p style={{ fontSize:'11px', color:'var(--text-muted)', textAlign:'center' }}>🔒 Your contact details are used to respond to this enquiry.</p>
            </div>
          </>
        )}
      </div>
    </CareDialog>
  )
}

const Commercials = () => {
  const [quoteOpen, setQuoteOpen]         = useState(false)
  const [activeSegment, setActiveSegment] = useState('Cafes & Restaurants')
  const [activePlan, setActivePlan]       = useState('Growth')
  const [isMobile, setIsMobile]           = useState(window.innerWidth < 768)

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return (
    <div style={{ background:'var(--bg)', minHeight:'100vh' }}>

      {/* ── HERO ── */}
      <div style={{ background:'var(--text-hero)', minHeight:'100vh', display:'flex', flexDirection:'column', position:'relative', overflow:'hidden' }}>

        {/* Navbar */}
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding: isMobile ? '16px 20px' : '24px 60px', position:'relative', zIndex:10 }}>
          <span style={{ fontFamily:"'Playfair Display',serif", fontSize: isMobile ? '18px' : '22px', fontWeight:'700', color:'#fff' }}>
            Gree<span style={{ color:'var(--soft-leaf)' }}>Looker</span>
            {!isMobile && <span style={{ fontSize:'11px', fontWeight:'500', color:'rgba(255,255,255,0.4)', marginLeft:'12px', letterSpacing:'0.1em', textTransform:'uppercase' }}>for Business</span>}
          </span>
          <div style={{ display:'flex', gap:'8px', alignItems:'center' }}>
            <Link to="/" style={{ fontSize:'13px', fontWeight:'500', color:'rgba(255,255,255,0.6)', textDecoration:'none' }}>← Home</Link>
            <NavigationMenu/>
            <button onClick={() => setQuoteOpen(true)} style={{ padding: isMobile ? '8px 16px' : '10px 24px', borderRadius:'50px', border:'1.5px solid rgba(255,255,255,0.2)', background:'transparent', color:'#fff', fontSize:'13px', fontWeight:'600', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
              Get Quote
            </button>
          </div>
        </div>

        {/* Hero content */}
        <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', textAlign:'center', padding: isMobile ? '40px 20px 60px' : '60px 40px', position:'relative', zIndex:10 }}>
          <span style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.18em', textTransform:'uppercase', color:'var(--soft-leaf)', marginBottom:'20px', display:'block' }}>
            🌿 Commercial Green Spaces
          </span>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize: isMobile ? '36px' : '64px', fontWeight:'700', color:'#fff', lineHeight:'1.1', marginBottom:'20px', maxWidth:'780px' }}>
            Spaces that breathe.<br />
            <em style={{ color:'var(--soft-leaf)' }}>Businesses that grow.</em>
          </h1>
          <p style={{ fontSize: isMobile ? '14px' : '18px', color:'rgba(255,255,255,0.6)', lineHeight:'1.7', maxWidth:'560px', marginBottom:'36px' }}>
            We design, install and maintain living green spaces for cafés, offices and hotels across India.
          </p>
          <div style={{ display:'flex', gap:'12px', alignItems:'center', flexWrap:'wrap', justifyContent:'center' }}>
            <button onClick={() => setQuoteOpen(true)} style={{ padding: isMobile ? '13px 28px' : '16px 36px', borderRadius:'50px', border:'none', background:'var(--soft-leaf)', color:'var(--text-hero)', fontSize: isMobile ? '14px' : '16px', fontWeight:'700', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
              Get a Free Quote →
            </button>
            <a href="#how-it-works" style={{ padding: isMobile ? '13px 28px' : '16px 36px', borderRadius:'50px', border:'1.5px solid rgba(255,255,255,0.2)', color:'rgba(255,255,255,0.8)', fontSize: isMobile ? '13px' : '15px', fontWeight:'600', textDecoration:'none' }}>
              How It Works
            </a>
          </div>


        </div>

        {/* Decorative rings */}
        <div style={{ position:'absolute', top:'-100px', right:'-100px', width:'500px', height:'500px', borderRadius:'50%', border:'1px solid rgba(255,255,255,0.04)', pointerEvents:'none' }} />
        <div style={{ position:'absolute', top:'-60px', right:'-60px', width:'360px', height:'360px', borderRadius:'50%', border:'1px solid rgba(255,255,255,0.06)', pointerEvents:'none' }} />
        <div style={{ position:'absolute', bottom:'-80px', left:'-80px', width:'400px', height:'400px', borderRadius:'50%', border:'1px solid rgba(255,255,255,0.04)', pointerEvents:'none' }} />
      </div>

      {/* ── HOW IT WORKS ── */}
      <div id="how-it-works" style={{ padding: isMobile ? '48px 20px' : '80px 60px', background:'#fff' }}>
        <div style={{ textAlign:'center', marginBottom:'40px' }}>
          <p style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.14em', textTransform:'uppercase', color:'var(--accent)', marginBottom:'12px' }}>Simple Process</p>
          <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize: isMobile ? '26px' : '36px', color:'var(--text-hero)' }}>How it works</h2>
        </div>
        <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3,1fr)', gap:'20px', maxWidth:'900px', margin:'0 auto' }}>
          {[
            { step:'01', icon:'📋', title:'Tell us about your space', desc:'Fill out a quick form with your space size, type and style preferences. Takes 2 minutes.' },
            { step:'02', icon:'🌿', title:'We design your green plan', desc:'Our experts visit your space and create a custom plant layout tailored to your lighting and aesthetic.' },
            { step:'03', icon:'✅', title:'We install and maintain', desc:'We handle delivery, installation and ongoing care. Monthly visits, replacements included. Zero effort for you.' },
          ].map(s => (
            <div key={s.step} style={{ textAlign:'center', padding: isMobile ? '24px 20px' : '32px 24px', borderRadius:'24px', border:'1.5px solid var(--border)', background:'var(--surface)' }}>
              <div style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.12em', color:'var(--text-muted)', marginBottom:'12px' }}>{s.step}</div>
              <div style={{ fontSize:'32px', marginBottom:'12px' }}>{s.icon}</div>
              <h3 style={{ fontFamily:"'Playfair Display',serif", fontSize:'17px', color:'var(--text-hero)', marginBottom:'8px' }}>{s.title}</h3>
              <p style={{ fontSize:'13px', color:'var(--text-muted)', lineHeight:'1.7' }}>{s.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── SEGMENT SHOWCASE ── */}
      <div style={{ padding: isMobile ? '48px 20px' : '80px 60px', background:'var(--bg)' }}>
        <div style={{ textAlign:'center', marginBottom:'32px' }}>
          <p style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.14em', textTransform:'uppercase', color:'var(--accent)', marginBottom:'12px' }}>We serve</p>
          <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize: isMobile ? '24px' : '36px', color:'var(--text-hero)' }}>Built for every commercial space</h2>
        </div>

        {/* Segment tabs */}
        <div style={{ display:'flex', justifyContent:'center', gap:'8px', marginBottom:'36px', flexWrap:'wrap' }}>
          {Object.keys(segments).map(s => (
            <button key={s} aria-pressed={activeSegment===s} onClick={() => setActiveSegment(s)} style={{ padding: isMobile ? '8px 16px' : '10px 24px', borderRadius:'50px', border: activeSegment===s ? '1.5px solid var(--accent)' : '1.5px solid var(--border)', background: activeSegment===s ? 'var(--pill)' : '#fff', color: activeSegment===s ? 'var(--accent)' : 'var(--text-muted)', fontSize: isMobile ? '13px' : '14px', fontWeight: activeSegment===s ? '600' : '500', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
              {s}
            </button>
          ))}
        </div>

        {(() => {
          const seg = segments[activeSegment]
          return (
            <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '24px' : '48px', alignItems:'center', maxWidth:'1100px', margin:'0 auto' }}>
              <div>
                <img src={seg.img} alt={activeSegment} style={{ width:'100%', height: isMobile ? '220px' : '400px', objectFit:'cover', borderRadius:'20px', display:'block' }} onError={e => e.target.style.display='none'} />
              </div>
              <div>
                <h3 style={{ fontFamily:"'Playfair Display',serif", fontSize: isMobile ? '22px' : '28px', color:'var(--text-hero)', marginBottom:'12px', lineHeight:'1.3' }}>{seg.headline}</h3>
                <p style={{ fontSize:'14px', color:'var(--text-muted)', lineHeight:'1.8', marginBottom:'24px' }}>{seg.sub}</p>
                <div style={{ display:'flex', flexDirection:'column', gap:'8px', marginBottom:'28px' }}>
                  {seg.features.map(f => (
                    <div key={f} style={{ display:'flex', alignItems:'center', gap:'10px', fontSize:'13px', color:'var(--text-body)' }}>
                      <span style={{ color:'var(--accent)', fontWeight:'700', flexShrink:0 }}>✓</span>{f}
                    </div>
                  ))}
                </div>
                <button onClick={() => setQuoteOpen(true)} style={{ padding:'14px 32px', borderRadius:'50px', border:'none', background:'var(--text-hero)', color:'#fff', fontSize:'14px', fontWeight:'700', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", width: isMobile ? '100%' : 'auto' }}>
                  Get a Quote for {isMobile ? 'This' : activeSegment} →
                </button>
              </div>
            </div>
          )
        })()}
      </div>

      {/* ── PRICING ── */}
      <div style={{ padding: isMobile ? '48px 20px' : '80px 60px', background:'#fff' }}>
        <div style={{ textAlign:'center', marginBottom:'40px' }}>
          <p style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.14em', textTransform:'uppercase', color:'var(--accent)', marginBottom:'12px' }}>Service options</p>
          <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize: isMobile ? '24px' : '36px', color:'var(--text-hero)', marginBottom:'12px' }}>Explore commercial services</h2>
          <p style={{ fontSize:'14px', color:'var(--text-muted)' }}>Final scope, pricing and maintenance terms are agreed in your quote.</p>
        </div>
        <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3,1fr)', gap:'20px', maxWidth:'960px', margin:'0 auto' }}>
          {plans.map(plan => (
            <div key={plan.name} onClick={() => setActivePlan(plan.name)}
              style={{ padding: isMobile ? '24px 20px' : '32px 28px', borderRadius:'24px', border: plan.highlight ? '2px solid var(--accent)' : '1.5px solid var(--border)', background: plan.highlight ? 'var(--text-hero)' : '#fff', cursor:'pointer', position:'relative', transition:'transform 0.2s', transform: activePlan===plan.name ? 'translateY(-4px)' : 'none' }}>
              {plan.highlight && (
                <span style={{ position:'absolute', top:'-12px', left:'50%', transform:'translateX(-50%)', fontSize:'11px', fontWeight:'700', padding:'4px 16px', borderRadius:'50px', background:'var(--accent)', color:'#fff', whiteSpace:'nowrap' }}>Customisable</span>
              )}
              <div style={{ fontSize:'16px', fontWeight:'700', color: plan.highlight ? 'rgba(255,255,255,0.6)' : 'var(--text-muted)', marginBottom:'8px' }}>{plan.name}</div>
              <div style={{ display:'flex', alignItems:'baseline', gap:'4px', marginBottom:'12px' }}>
                <span style={{ fontFamily:"'Playfair Display',serif", fontSize:'32px', fontWeight:'700', color: plan.highlight ? '#fff' : 'var(--text-hero)' }}>{plan.price}</span>
                <span style={{ fontSize:'13px', color: plan.highlight ? 'rgba(255,255,255,0.5)' : 'var(--text-muted)' }}>{plan.period}</span>
              </div>
              <p style={{ fontSize:'12px', color: plan.highlight ? 'rgba(255,255,255,0.5)' : 'var(--text-muted)', lineHeight:'1.6', marginBottom:'20px' }}>{plan.desc}</p>
              <div style={{ display:'flex', flexDirection:'column', gap:'8px', marginBottom:'24px' }}>
                {plan.features.map(f => (
                  <div key={f} style={{ display:'flex', alignItems:'center', gap:'8px', fontSize:'13px', color: plan.highlight ? 'rgba(255,255,255,0.75)' : 'var(--text-body)' }}>
                    <span style={{ color: plan.highlight ? 'var(--soft-leaf)' : 'var(--accent)', fontWeight:'700', flexShrink:0 }}>✓</span>{f}
                  </div>
                ))}
              </div>
              <button onClick={() => setQuoteOpen(true)} style={{ width:'100%', padding:'12px', borderRadius:'50px', border: plan.highlight ? 'none' : '1.5px solid var(--border)', background: plan.highlight ? 'var(--soft-leaf)' : 'transparent', color: plan.highlight ? 'var(--text-hero)' : 'var(--text-body)', fontSize:'13px', fontWeight:'700', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
                {plan.cta} →
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* ── BOTTOM CTA ── */}
      <div style={{ padding: isMobile ? '48px 20px' : '80px 60px', background:'var(--text-hero)', textAlign:'center' }}>
        <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize: isMobile ? '28px' : '40px', color:'#fff', marginBottom:'16px' }}>Ready to go green?</h2>
        <p style={{ fontSize: isMobile ? '14px' : '16px', color:'rgba(255,255,255,0.55)', marginBottom:'32px', maxWidth:'480px', margin:'0 auto 32px' }}>
          Tell us about your business and request a tailored plant installation and care proposal.
        </p>
        <button onClick={() => setQuoteOpen(true)} style={{ padding: isMobile ? '13px 28px' : '16px 40px', borderRadius:'50px', border:'none', background:'var(--soft-leaf)', color:'var(--text-hero)', fontSize: isMobile ? '14px' : '16px', fontWeight:'700', cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
          Get Your Free Quote Today →
        </button>
      </div>

      {quoteOpen && <QuoteModal onClose={() => setQuoteOpen(false)} isMobile={isMobile} />}
    </div>
  )
}

export default Commercials