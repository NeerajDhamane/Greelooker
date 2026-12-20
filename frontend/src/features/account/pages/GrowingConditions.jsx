import { useEffect, useState } from 'react'
import api from '../../../api/client'
import toast from 'react-hot-toast'

const fields = {
  city: ['mumbai','delhi','bangalore','chennai','kolkata','pune','other'],
  room: ['bedroom','living_room','balcony','office','kitchen','bathroom'],
  sun: ['low','medium','bright','direct'],
  size: ['small','medium','large'],
  area: ['window','corner','centre','balcony_edge','desk','bathroom_shelf'],
}
const label = value => value.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase())

export default function GrowingConditions() {
  const [profile, setProfile] = useState({})
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    let active = true
    api.get('/users/growing-conditions').then(({ data }) => {
      if (active) { setProfile(data.data); setReady(true) }
    }).catch(() => { if (active) toast.error('Could not load growing conditions') })
    return () => { active = false }
  }, [])
  const update = (field, value) => setProfile(previous => ({ ...previous, [field]: value }))
  const save = async event => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload = Object.fromEntries(Object.entries(profile).filter(([,value]) => value !== ''))
      if (payload.floor !== undefined) payload.floor = Number(payload.floor)
      const { data } = await api.put('/users/growing-conditions', payload)
      setProfile(data.data)
      toast.success('Growing conditions saved')
    } catch { toast.error('Could not save growing conditions') }
    finally { setSaving(false) }
  }
  return <form onSubmit={save} style={{ display:'grid', gap:12 }}>
    {Object.entries(fields).map(([field, options]) => <label key={field} style={{ display:'grid', gap:4 }}>
      {label(field)}
      <select value={profile[field] ?? ''} onChange={event => update(field, event.target.value)} disabled={!ready || saving}>
        <option value="">Choose later</option>
        {options.map(option => <option key={option} value={option}>{label(option)}</option>)}
      </select>
    </label>)}
    <label style={{ display:'grid', gap:4 }}>Floor (0 = ground)<input type="number" min="0" max="100" step="1" value={profile.floor ?? ''} onChange={event => update('floor', event.target.value)} disabled={!ready || saving} /></label>
    <button type="submit" disabled={!ready || saving}>{saving ? 'Saving…' : 'Save growing conditions'}</button>
  </form>
}
