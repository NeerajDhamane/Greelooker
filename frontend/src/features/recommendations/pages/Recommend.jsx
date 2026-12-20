import { useState, useEffect } from 'react'
import Sidebar from '../../../components/Sidebar'
import api from '../../../api/client'
import {addCollectionPlant,isDuplicate} from '../../care/care-api'
import toast from 'react-hot-toast'
import PlantPurchaseAction from '../../shop/components/PlantPurchaseAction'
import RecommendationFeedback from '../components/RecommendationFeedback'

// ── Answer → API code mappings ──────────────────────────────────
// The UI keeps its friendly labels/emoji; these map the selected label
// to the normalized code the backend's rule-based scorer expects (see
// validators/recommendValidators.js on the backend).
const ROOM_CODES = { 'Bedroom':'bedroom', 'Living Room':'living_room', 'Balcony':'balcony', 'Office / Study':'office', 'Kitchen':'kitchen', 'Bathroom':'bathroom' }
const SUN_CODES  = { '🌑 Low — barely any light':'low', '🌤️ Medium — indirect light':'medium', '🌞 Bright — lots of indirect':'bright', '☀️ Direct — full sun most of day':'direct' }
const SIZE_CODES = { 'Small (under 100 sq ft)':'small', 'Medium (100–300 sq ft)':'medium', 'Large (300+ sq ft)':'large' }
const AREA_CODES = { '🪟 Near the window':'window', '🌿 Corner of the room':'corner', '⬛ Centre of the room':'centre', '🪴 Balcony edge / railing':'balcony_edge', '🖥️ On my desk':'desk', '🛁 Bathroom shelf':'bathroom_shelf' }
const CITY_CODES = { '🌊 Mumbai':'mumbai', '🌬️ Delhi':'delhi', '🌿 Bangalore':'bangalore', '🌶️ Chennai':'chennai', '🌧️ Kolkata':'kolkata', '🏔️ Pune':'pune', 'Other':'other' }

const floorToNumber = (floorLabel) => {
  if (!floorLabel) return 0
  if (floorLabel.toLowerCase().startsWith('ground')) return 0
  const match = floorLabel.match(/\d+/)
  return match ? parseInt(match[0], 10) : 0
}

const FLOORS = ['Ground floor','1st floor','2nd floor','3rd floor','4th floor','5th floor','6th floor','7th floor','8th floor','9th floor','10th floor','11th floor','12th floor','13th floor','14th floor','15th floor','16th floor','17th floor','18th floor','19th floor','20th floor','21st floor & above']

const Pills = ({ options, selected, onSelect, isMobile }) => (
  <div style={{ display:'flex', flexWrap:'wrap', gap:'8px' }}>
    {options.map(opt => (
      <button key={opt} aria-pressed={selected===opt} onClick={() => onSelect(opt)} style={{ padding: isMobile ? '9px 16px' : '12px 24px', borderRadius:'50px', fontSize: isMobile ? '13px' : '14px', fontFamily:"'DM Sans', sans-serif", fontWeight: selected===opt ? '600' : '500', border: selected===opt ? '1.5px solid var(--accent)' : '1.5px solid var(--border)', background: selected===opt ? 'var(--pill)' : '#fff', color: selected===opt ? 'var(--accent)' : 'var(--text-body)', cursor:'pointer', transition:'all 0.18s ease' }}>
        {opt}
      </button>
    ))}
  </div>
)

const Question = ({ label, sub, error, errorMsg, children }) => (
  <div style={{ display:'flex', flexDirection:'column', gap:'10px' }}>
    <div style={{ fontSize:'15px', fontWeight:'700', color: error ? '#dc2626' : 'var(--text-hero)' }}>
      {label} <span style={{ color:'#dc2626' }}>*</span>
    </div>
    {sub && <p style={{ fontSize:'12px', color:'var(--text-muted)', marginTop:'-4px' }}>{sub}</p>}
    {children}
    {error && <p style={{ fontSize:'12px', color:'#dc2626', fontWeight:'600' }}>⚠️ {errorMsg}</p>}
  </div>
)

const Divider = () => <div style={{ height:'1px', background:'var(--border)' }} />

const inputBase = (err) => ({
  padding:'12px 16px', borderRadius:'14px',
  border: err ? '1.5px solid #dc2626' : '1.5px solid var(--border)',
  background:'#fff', color:'var(--text-hero)',
  fontSize:'14px', fontFamily:"'DM Sans', sans-serif",
  outline:'none',
})

const Recommend = () => {
  const [screen,          setScreen]          = useState('quiz')
  const [answers,         setAnswers]         = useState({ room:'', floor:'', sun:'', size:'', sqft:'', area:'', city:'' })
  const [photoUploaded,   setPhotoUploaded]   = useState(false)
  const [photoPreview,    setPhotoPreview]    = useState('')
  const [errors,          setErrors]          = useState({})
  const [activeFilter,    setActiveFilter]    = useState('all')
  const [openPlacements,  setOpenPlacements]  = useState({})
  const [addedPlants,     setAddedPlants]     = useState({})   // track which cards are added
  const [selectedRooms, setSelectedRooms] = useState({})
  const [addingPlant,     setAddingPlant]     = useState({})   // track loading per card
  const [isMobile,        setIsMobile]        = useState(window.innerWidth < 768)
  const [results,         setResults]         = useState([])   // real API results
  const [loadingResults,  setLoadingResults]  = useState(false)

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    let active = true
    api.get('/users/growing-conditions').then(({ data }) => {
      if (!active) return
      const profile = data.data
      const maps = { room: ROOM_CODES, sun: SUN_CODES, size: SIZE_CODES, area: AREA_CODES, city: CITY_CODES }
      setAnswers(previous => {
        const next = { ...previous }
        for (const [field, codes] of Object.entries(maps)) {
          if (!next[field]) next[field] = Object.keys(codes).find(label => codes[label] === profile[field]) || ''
        }
        if (!next.floor && Number.isInteger(profile.floor)) next.floor = FLOORS[profile.floor] || `${profile.floor} floor`
        return next
      })
    }).catch(() => {})
    return () => { active = false }
  }, [])

  const pick = (field, value) => {
    setAnswers(p => ({ ...p, [field]: value }))
    setErrors(p => ({ ...p, [field]: false }))
  }

  const handlePhoto = (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      setPhotoPreview(ev.target.result)
      setPhotoUploaded(true)
      setErrors(p => ({ ...p, photo: false }))
    }
    reader.readAsDataURL(file)
  }

  // ── Submit quiz → real rule-based scoring API ──────────────────
  // Room recommendations use the answers. Plant identification is available in My Plants.
  const submit = async () => {
    const e = {}
    if (!answers.room)  e.room  = true
    if (!answers.floor) e.floor = true
    if (!answers.sun)   e.sun   = true
    if (!answers.size)  e.size  = true
    if (!answers.sqft)  e.sqft  = true
    if (!answers.area)  e.area  = true
    if (!answers.city)  e.city  = true

    setErrors(e)
    if (Object.keys(e).length > 0) {
      setTimeout(() => document.querySelector('[data-err="true"]')?.scrollIntoView({ behavior:'smooth', block:'center' }), 50)
      return
    }

    setLoadingResults(true)
    try {
      const res = await api.post('/recommend', {
        room:  ROOM_CODES[answers.room],
        floor: floorToNumber(answers.floor),
        sun:   SUN_CODES[answers.sun],
        size:  SIZE_CODES[answers.size],
        area:  AREA_CODES[answers.area],
        city:  CITY_CODES[answers.city],
      })
      setAddedPlants({})
      setSelectedRooms({})
      setResults(res.data.data)
      setScreen('results')
      window.scrollTo(0, 0)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not get recommendations. Please try again.')
    } finally {
      setLoadingResults(false)
    }
  }

  // ── ADD TO DASHBOARD → real API call ────────────────────────
  const addToDashboard = async (plant) => {
    if (addedPlants[plant.id]) return  // already added

    setAddingPlant(p => ({ ...p, [plant.id]: true }))

    try {
      const payload={
        plant_id: plant.id,
        room: selectedRooms[plant.id] || answers.room || 'Living Room',
        recommendation_request_id: plant.recommendationRequestId,
        acquisition_key: plant.recommendationRequestId ? "quiz-"+plant.recommendationRequestId+"-"+plant.id : undefined,
      }
      try{await addCollectionPlant(payload)}catch(error){
        if(!isDuplicate(error))throw error
        if(!window.confirm("A similar plant is already in this room. Add another individual plant?"))return
        await addCollectionPlant({...payload,allow_duplicate:true})
      }
      setAddedPlants(p => ({ ...p, [plant.id]: true }))
      window.dispatchEvent(new Event("gl-collection-updated"))
      toast.success(`${plant.name} added to your dashboard! 🌿`)
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to add plant'
      toast.error(msg)
    } finally {
      setAddingPlant(p => ({ ...p, [plant.id]: false }))
    }
  }

  // Tags are composed from the real returned attributes instead of a
  // hardcoded per-plant tags array.
  const tagsFor = (p) => {
    const tags = []
    if (p.careLevel) tags.push(`${p.careLevel[0].toUpperCase()}${p.careLevel.slice(1)} care`)
    if (p.sizeCategory) tags.push(`${p.sizeCategory[0].toUpperCase()}${p.sizeCategory.slice(1)}`)
    if (p.airPurifying) tags.push('Air purifier')
    if (p.sunlight) tags.push(p.sunlight)
    return tags
  }

  const filtered = activeFilter === 'all'
    ? results
    : results.filter(p =>
        p.careLevel === activeFilter ||
        p.sizeCategory === activeFilter ||
        (activeFilter === 'air' && p.airPurifying)
      )

  const togglePlacement = (i) => setOpenPlacements(p => ({ ...p, [i]: !p[i] }))

  // ── QUIZ SCREEN ───────────────────────────────────────────────
  if (screen === 'quiz') return (
    <div style={{ display:'flex', height:'100vh', overflow:'hidden', background:'var(--bg)' }}>
      <Sidebar />
      <div style={{ flex:1, overflowY:'auto' }}>
        <div style={{ maxWidth:'860px', margin:'0 auto', padding: isMobile ? '24px 16px 100px' : '48px' }}>

          <p style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.14em', textTransform:'uppercase', color:'var(--accent)', marginBottom:'10px' }}>✨ Plant Recommendation</p>
          <h1 style={{ fontFamily:"'Playfair Display', serif", fontSize: isMobile ? '28px' : '42px', color:'var(--text-hero)', marginBottom:'8px' }}>Find your perfect plants</h1>
          <p style={{ fontSize: isMobile ? '13px' : '15px', color:'var(--text-muted)', lineHeight:'1.6', marginBottom:'32px' }}>All fields are required. We'll match you with plants that will actually thrive in your space.</p>

          <div style={{ display:'flex', flexDirection:'column', gap:'28px' }}>

            <div data-err={errors.room ? 'true' : undefined}>
              <Question label="🏠 What type of room is it?" error={errors.room} errorMsg="Please select a room type">
                <Pills isMobile={isMobile} options={['Bedroom','Living Room','Balcony','Office / Study','Kitchen','Bathroom']} selected={answers.room} onSelect={v => pick('room', v)} />
              </Question>
            </div>
            <Divider />

            <div data-err={errors.floor ? 'true' : undefined}>
              <Question label="🏢 Which floor are you on?" sub="Higher floors get more wind and direct sunlight — affects plant survival" error={errors.floor} errorMsg="Please select your floor">
                <select value={answers.floor} onChange={e => { setAnswers(p => ({...p, floor:e.target.value})); setErrors(p => ({...p, floor:false})) }}
                  style={{ ...inputBase(errors.floor), width: isMobile ? '100%' : '240px', cursor:'pointer' }}>
                  <option value="">Select floor...</option>
                  {(answers.floor && !FLOORS.includes(answers.floor) ? [...FLOORS, answers.floor] : FLOORS).map(f => <option key={f}>{f}</option>)}
                </select>
              </Question>
            </div>
            <Divider />

            <div data-err={errors.sun ? 'true' : undefined}>
              <Question label="☀️ How much sunlight does the space get?" error={errors.sun} errorMsg="Please select sunlight level">
                <Pills isMobile={isMobile} options={['🌑 Low — barely any light','🌤️ Medium — indirect light','🌞 Bright — lots of indirect','☀️ Direct — full sun most of day']} selected={answers.sun} onSelect={v => pick('sun', v)} />
              </Question>
            </div>
            <Divider />

            <div data-err={errors.size ? 'true' : undefined}>
              <Question label="📐 How big is the space?" error={errors.size} errorMsg="Please select space size">
                <Pills isMobile={isMobile} options={['Small (under 100 sq ft)','Medium (100–300 sq ft)','Large (300+ sq ft)']} selected={answers.size} onSelect={v => pick('size', v)} />
              </Question>
            </div>
            <Divider />

            <div data-err={errors.sqft ? 'true' : undefined}>
              <Question label="📏 Approximate sq ft of the room?" error={errors.sqft} errorMsg="Please enter the sq ft">
                <div style={{ display:'flex', gap:'10px', alignItems:'center' }}>
                  <input type="number" placeholder="e.g. 180" min="1" value={answers.sqft}
                    onChange={e => { setAnswers(p => ({...p, sqft:e.target.value})); setErrors(p => ({...p, sqft:false})) }}
                    style={{ ...inputBase(errors.sqft), width: isMobile ? '100%' : '160px' }} />
                  {!isMobile && <span style={{ fontSize:'13px', color:'var(--text-muted)' }}>sq ft</span>}
                </div>
              </Question>
            </div>
            <Divider />

            <div data-err={errors.area ? 'true' : undefined}>
              <Question label="📍 Where in the room do you want the plant?" error={errors.area} errorMsg="Please select placement">
                <Pills isMobile={isMobile} options={['🪟 Near the window','🌿 Corner of the room','⬛ Centre of the room','🪴 Balcony edge / railing','🖥️ On my desk','🛁 Bathroom shelf']} selected={answers.area} onSelect={v => pick('area', v)} />
              </Question>
            </div>
            <Divider />

            <div data-err={errors.city ? 'true' : undefined}>
              <Question label="🌆 Which city are you in?" sub="Climate affects which plants survive and thrive" error={errors.city} errorMsg="Please select your city">
                <Pills isMobile={isMobile} options={['🌊 Mumbai','🌬️ Delhi','🌿 Bangalore','🌶️ Chennai','🌧️ Kolkata','🏔️ Pune','Other']} selected={answers.city} onSelect={v => pick('city', v)} />
              </Question>
            </div>
            <Divider />

            <div data-err={errors.photo ? 'true' : undefined}>
              <Question label="📸 Share a photo of your space (optional)" sub="Preview only. To identify a plant, use the photo tool in My Plants." error={errors.photo} errorMsg="Please upload a photo of your space">
                <label style={{ display:'block', cursor:'pointer' }}>
                  <div style={{ border: errors.photo ? '2px dashed #dc2626' : photoUploaded ? '2px dashed var(--accent)' : '2px dashed var(--border)', borderRadius:'20px', padding:'28px', textAlign:'center', background: errors.photo ? '#fef2f2' : photoUploaded ? 'var(--pill)' : '#fff', transition:'all 0.2s' }}>
                    <input type="file" accept="image/*" onChange={handlePhoto} style={{ display:'none' }} />
                    {photoPreview ? (
                      <>
                        <img src={photoPreview} alt="preview" style={{ width:'100%', maxHeight:'200px', objectFit:'cover', borderRadius:'12px' }} />
                        <p style={{ fontSize:'12px', color:'var(--accent)', fontWeight:'600', marginTop:'10px' }}>✅ Photo uploaded — tap to change</p>
                      </>
                    ) : (
                      <>
                        <div style={{ fontSize:'28px', marginBottom:'8px' }}>📷</div>
                        <div style={{ fontSize:'14px', fontWeight:'600', color:'var(--text-body)', marginBottom:'4px' }}>Upload or take a photo</div>
                        <div style={{ fontSize:'12px', color:'var(--text-muted)' }}>Used to help you remember your space for now</div>
                      </>
                    )}
                  </div>
                </label>
              </Question>
            </div>

            <div style={{ height:'1.5px', background:'var(--border)' }} />

            <div style={{ display:'flex', alignItems:'center', justifyContent: isMobile ? 'center' : 'space-between', flexDirection: isMobile ? 'column' : 'row', gap:'16px' }}>
              {!isMobile && <p style={{ fontSize:'13px', color:'var(--text-muted)' }}>🌿 Matched using your actual answers</p>}
              <button onClick={submit} disabled={loadingResults} style={{ padding:'14px 36px', borderRadius:'50px', border:'none', background:'var(--text-hero)', color:'#fff', fontSize:'15px', fontWeight:'700', cursor:'pointer', fontFamily:"'DM Sans', sans-serif", width: isMobile ? '100%' : 'auto', opacity: loadingResults ? 0.7 : 1 }}>
                {loadingResults ? 'Matching...' : 'Find My Plants ✨'}
              </button>
              {isMobile && <p style={{ fontSize:'12px', color:'var(--text-muted)' }}>🌿 Matched using your actual answers</p>}
            </div>

          </div>
        </div>
      </div>
    </div>
  )

  // ── RESULTS SCREEN ────────────────────────────────────────────
  return (
    <div style={{ display:'flex', height:'100vh', overflow:'hidden', background:'var(--bg)' }}>
      <Sidebar />
      <div style={{ flex:1, overflowY:'auto' }}>
        <div style={{ maxWidth:'960px', margin:'0 auto', padding: isMobile ? '20px 16px 100px' : '48px' }}>

          <button onClick={() => { setScreen('quiz'); window.scrollTo(0,0) }}
            style={{ display:'flex', alignItems:'center', gap:'6px', fontSize:'13px', fontWeight:'600', color:'var(--text-muted)', background:'none', border:'none', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", marginBottom:'24px', padding:0 }}>
            ← Edit answers
          </button>

          <h2 style={{ fontFamily:"'Playfair Display', serif", fontSize: isMobile ? '22px' : '28px', color:'var(--text-hero)', marginBottom:'6px' }}>Your plant matches 🌿</h2>
          <p style={{ fontSize:'12px', color:'var(--text-muted)', marginBottom:'20px' }}>
            {answers.room} · {answers.floor} · {answers.city}
          </p>

          {/* Filter pills */}
          <div style={{ display:'flex', gap:'8px', flexWrap:'wrap', marginBottom:'20px' }}>
            {[['all','All'],['low','Low care'],['medium','Medium care'],['air','Air purifier'],['small','Small'],['large','Large']].map(([val, label]) => (
              <button key={val} onClick={() => setActiveFilter(val)} style={{ padding: isMobile ? '6px 14px' : '7px 16px', borderRadius:'50px', fontSize:'12px', fontWeight:'600', border: activeFilter===val ? '1.5px solid var(--accent)' : '1.5px solid var(--border)', background: activeFilter===val ? 'var(--pill)' : '#fff', color: activeFilter===val ? 'var(--accent)' : 'var(--text-muted)', cursor:'pointer', fontFamily:"'DM Sans',sans-serif", flexShrink:0 }}>
                {label}
              </button>
            ))}
          </div>

          {/* Plant grid */}
          <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3,1fr)', gap:'16px' }}>
            {filtered.map((p, i) => (
              <div key={p.id ?? i} style={{ background:'#fff', border:'1.5px solid var(--border)', borderRadius:'20px', overflow:'hidden', boxShadow:'0 2px 12px rgba(26,46,26,0.06)' }}>
                <img src={p.imageUrl} alt={p.name} style={{ width:'100%', height: isMobile ? '180px' : '160px', objectFit:'cover', display:'block' }} onError={e => e.target.style.display='none'} />
                <div style={{ padding:'16px', display:'flex', flexDirection:'column', gap:'10px' }}>

                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
                    <div>
                      <div style={{ fontSize:'15px', fontWeight:'700', color:'var(--text-hero)' }}>{p.name}</div>
                      <div style={{ fontSize:'11px', color:'var(--text-muted)', fontStyle:'italic' }}>{p.scientificName}</div>
                    </div>
                    <div style={{ fontSize:'11px', fontWeight:'700', padding:'3px 10px', borderRadius:'50px', flexShrink:0, background: p.matchScore >= 85 ? '#dcfce7' : '#fef3c7', color: p.matchScore >= 85 ? '#166534' : '#92400e' }}>
                      {p.matchScore}% match
                    </div>
                  </div>

                  <div style={{ display:'flex', gap:'6px', flexWrap:'wrap' }}>
                    {tagsFor(p).map(t => <span key={t} style={{ fontSize:'11px', padding:'3px 10px', borderRadius:'50px', background:'var(--pill)', color:'var(--text-muted)', border:'1px solid var(--border)' }}>{t}</span>)}
                  </div>

                  <div style={{ fontSize:'12px', color:'var(--text-body)', lineHeight:'1.6', padding:'10px 12px', borderRadius:'12px', background:'var(--pill)' }}>💡 {p.why}</div>

                  {p.sourceUrl && <a href={p.sourceUrl} target="_blank" rel="noreferrer">Plant data source · CC BY 4.0</a>}
                  <RecommendationFeedback key={`${p.recommendationRequestId}-${p.id}`} plant={p} />
                  <select aria-label={'Room for '+p.name} value={selectedRooms[p.id] || answers.room || 'Living Room'} onChange={event => setSelectedRooms(previous => ({...previous,[p.id]:event.target.value}))} disabled={addingPlant[p.id] || addedPlants[p.id]}>
                    {['Bedroom','Living Room','Balcony','Office / Study','Kitchen','Bathroom'].map(room => <option key={room}>{room}</option>)}
                  </select>
                  <div style={{ display:'flex', gap:'8px' }}>
                    {/* ── ADD TO DASHBOARD — real API ── */}
                    <button
                      onClick={() => addToDashboard(p)}
                      disabled={addingPlant[p.id] || addedPlants[p.id]}
                      style={{
                        flex:1, padding:'9px', borderRadius:'50px', fontSize:'12px', fontWeight:'600',
                        cursor: addedPlants[p.id] ? 'default' : 'pointer',
                        fontFamily:"'DM Sans',sans-serif",
                        background: addedPlants[p.id] ? 'var(--leaf)' : 'var(--text-hero)',
                        color:'#fff', border:'none',
                        opacity: addingPlant[p.id] ? 0.7 : 1,
                        transition:'background 0.3s',
                      }}>
                      {addingPlant[p.id] ? 'Adding...' : addedPlants[p.id] ? '✅ Added!' : 'I already have it'}
                    </button>
                    <PlantPurchaseAction plant={p} />
                  </div>

                  <button onClick={() => togglePlacement(i)} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'10px 12px', borderRadius:'12px', cursor:'pointer', background:'var(--pill)', border:'1.5px solid var(--border)', width:'100%', fontFamily:"'DM Sans',sans-serif", fontSize:'12px', fontWeight:'600', color:'var(--accent)' }}>
                    <span>📍 See placement guide</span>
                    <span style={{ transition:'transform 0.2s', display:'inline-block', transform: openPlacements[i]?'rotate(180deg)':'rotate(0deg)' }}>▼</span>
                  </button>

                  {openPlacements[i] && (
                    <div style={{ background:'var(--text-hero)', borderRadius:'16px', padding:'16px', display:'flex', flexDirection:'column', gap:'10px' }}>
                      <p style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.1em', textTransform:'uppercase', color:'var(--soft-leaf)', margin:0 }}>📍 Where to place in your space</p>
                      {(p.placementTips || []).map((s, j) => (
                        <div key={j} style={{ display:'flex', gap:'10px', alignItems:'flex-start' }}>
                          <span style={{ fontSize:'16px', flexShrink:0 }}>{s.icon}</span>
                          <span style={{ fontSize:'12px', color:'rgba(255,255,255,0.75)', lineHeight:'1.6' }}>{s.text}</span>
                        </div>
                      ))}
                    </div>
                  )}

                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default Recommend
