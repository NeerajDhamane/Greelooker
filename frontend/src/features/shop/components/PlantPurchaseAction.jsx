import { useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../../../api/client'

export default function PlantPurchaseAction({ plant, onNavigate }) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const save = async () => {
    setSaving(true)
    try {
      await api.put('/plants/wishlist/'+plant.id)
      setSaved(true)
      window.dispatchEvent(new Event('gl-wishlist-updated'))
      toast.success('Plant saved to your wishlist')
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not save plant. Please try again.')
    } finally { setSaving(false) }
  }
  const style = {padding:'8px 12px',borderRadius:20,border:'1px solid var(--border)',background:'var(--surface)',color:'var(--accent)',fontWeight:600}
  if (plant.purchaseAvailable) return <Link style={style} to={'/accessories?plant='+plant.id} onClick={onNavigate}>Buy plant</Link>
  return <button style={style} type="button" onClick={save} disabled={saving || saved}>{saved ? 'Saved to wishlist' : saving ? 'Saving…' : 'Add to wishlist'}</button>
}
