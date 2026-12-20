import { useEffect, useRef, useState } from 'react'
import api from '../../../api/client'
import { identifyPlant, PHOTO_TYPES } from '../photo-api'

export default function PhotoIdentifier({onSelect}) {
  const [result,setResult]=useState(null)
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(false)
  const [species,setSpecies]=useState([])
  const input=useRef(null)
  useEffect(()=>{
    let active=true
    api.get('/plants/identify/info').then(({data})=>{if(active&&Array.isArray(data.data?.species))setSpecies(data.data.species)}).catch(()=>{})
    return ()=>{active=false}
  },[])
  const submit=async event=>{
    const file=event.target.files?.[0]
    if(!file) return
    setLoading(true);setError('');setResult(null)
    try { setResult(await identifyPlant(file)) }
    catch(err) { setError(err.response?.data?.message||err.message||'Could not identify photo.') }
    finally {setLoading(false);if(input.current)input.current.value=''}
  }
  return <section style={{padding:16,background:'var(--surface)',border:'1px solid var(--border)',borderRadius:16,display:'grid',gap:8}}>
    <h2 style={{margin:0,fontSize:18,color:'var(--text-hero)'}}>Identify a plant</h2>
    <p style={{fontSize:13,margin:0,color:'var(--text-muted)'}}>Take a clear photo of one plant's leaves. Only supported species can be identified. Photos are processed locally and are not saved.</p>
    {species.length>0&&<details style={{fontSize:12,color:'var(--text-muted)'}}><summary>Supported species ({species.length})</summary><ul>{species.map(name=><li key={name}>{name}</li>)}</ul></details>}
    <input ref={input} type="file" aria-label="Plant photo" accept={PHOTO_TYPES.join(',')} disabled={loading} onChange={submit} />
    {loading&&<p role="status">Identifying your plant…</p>}
    {error&&<p role="alert" style={{color:'#b91c1c',fontSize:13}}>{error}</p>}
    {result?.status==='unknown'&&<p role="status">Not sure which plant this is. Try a clearer leaf photo or a supported species.</p>}
    {result?.status==='identified'&&<div role="status" style={{display:'grid',gap:6}}>
      <strong>Possible matches</strong>
      {result.predictions.map(p=><div key={p.scientificName} style={{fontSize:14}}>{p.name} <em>({p.scientificName})</em> — {Math.round(p.confidence*100)}% model confidence{p.plantId===null?' · Outside the current species catalog':''}{onSelect&&p.plantId&&<button type="button" className="care-button secondary" onClick={()=>onSelect(p)}>Add this plant</button>}</div>)}
      <small>Photo identification is an estimate. Confirm the species before acting on care advice.</small>
    </div>}
  </section>
}
