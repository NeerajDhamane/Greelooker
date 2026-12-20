import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../../../api/client'

export default function WishlistPanel() {
  const [plants, setPlants] = useState([])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const response = await api.get('/plants/wishlist')
        if (active) { setPlants(response.data.data || []); setFailed(false) }
      } catch { if (active) setFailed(true) }
    }
    void load()
    window.addEventListener('gl-wishlist-updated', load)
    return () => { active = false; window.removeEventListener('gl-wishlist-updated', load) }
  }, [])
  const remove = async id => {
    try {
      await api.delete('/plants/wishlist/'+id)
      setPlants(previous => previous.filter(plant => plant.id !== id))
    } catch { toast.error('Could not remove plant from wishlist') }
  }
  if (failed) return <p role="alert">Wishlist could not be loaded.</p>
  if (!plants.length) return null
  return <section aria-label="Plant wishlist" style={{padding:16,border:'1px solid var(--border)',borderRadius:16,background:'var(--surface)'}}>
    <h2>Plant wishlist</h2>
    {plants.map(plant => <div key={plant.id} style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:12,padding:8}}>
      <span>{plant.name} <i>{plant.scientificName}</i></span>
      {plant.purchaseAvailable && <Link to={'/accessories?plant='+plant.id}>Buy plant</Link>}
      <button onClick={() => remove(plant.id)} aria-label={'Remove '+plant.name+' from wishlist'}>Remove</button>
    </div>)}
  </section>
}
