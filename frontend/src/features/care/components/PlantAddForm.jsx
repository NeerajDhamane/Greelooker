import {useEffect,useRef,useState} from 'react'
import {Search,Check,Sprout} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../../api/client'
import {addCollectionPlant,collectionChanged,errorMessage,isDuplicate,ROOMS} from '../care-api'

export default function PlantAddForm({initialPlant,onSaved}){
  const [query,setQuery]=useState('')
  const [results,setResults]=useState([])
  const [selected,setSelected]=useState(initialPlant||null)
  const [room,setRoom]=useState('Living Room')
  const [nickname,setNickname]=useState('')
  const [notes,setNotes]=useState('')
  const [loading,setLoading]=useState(false)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const [duplicate,setDuplicate]=useState(false)
  const requestKey=useRef(crypto.randomUUID())
  useEffect(()=>{
    if(selected)return
    let active=true
    const timer=setTimeout(async()=>{
      setLoading(true)
      try{
        const response=await api.get('/plants/catalog/search',{params:{q:query.trim()}})
        if(active){setResults(response.data.data);setError('')}
      }catch(error){if(active)setError(errorMessage(error))}
      finally{if(active)setLoading(false)}
    },200)
    return ()=>{active=false;clearTimeout(timer)}
  },[query,selected])
  const add=async event=>{
    event.preventDefault()
    if(!selected)return
    setSaving(true);setError('')
    try{
      await addCollectionPlant({plant_id:selected.id,room,nickname,notes,acquisition_key:requestKey.current},{confirmDuplicate:duplicate})
      collectionChanged()
      toast.success((nickname.trim()||selected.name)+' added to My Plants')
      onSaved()
    }catch(error){
      if(isDuplicate(error))setDuplicate(true)
      else setError(errorMessage(error))
    }finally{setSaving(false)}
  }
  const changed=()=>{setDuplicate(false)}
  return <form onSubmit={add} className="care-form">
    {selected?<div className="care-selected"><Sprout size={23}/><div><strong>{selected.name}</strong><small>{selected.scientificName}</small></div><button type="button" className="care-button secondary" onClick={()=>{setSelected(null);changed()}}>Change</button></div>:<>
      <label>Search plant catalog<div className="care-search"><Search size={18}/><input aria-label="Search plant catalog" placeholder="Plant name or scientific name" value={query} onChange={event=>setQuery(event.target.value)} maxLength={100}/></div></label>
      {loading&&<p role="status">Searching…</p>}
      <div className="care-search-results">
        {results.map(plant=><button type="button" key={plant.id} onClick={()=>{setSelected(plant);changed()}} className="care-catalog-choice">
          <div><strong>{plant.name}</strong><small>{plant.scientificName}</small></div><Check size={17}/>
        </button>)}
        {!loading&&!results.length&&<p className="care-muted">Search by common or scientific name.</p>}
      </div>
    </>}
    <label>Nickname (optional)<input value={nickname} maxLength={100} onChange={e=>{setNickname(e.target.value);changed()}} placeholder="e.g. Window Monstera"/></label>
    <label>Room or location<input required maxLength={100} list="care-add-rooms" value={room} onChange={e=>{setRoom(e.target.value);changed()}}/></label>
    <datalist id="care-add-rooms">{ROOMS.map(value=><option key={value}>{value}</option>)}</datalist>
    <label>Plant notes (optional)<textarea value={notes} maxLength={1000} rows={2} onChange={e=>setNotes(e.target.value)} placeholder="Pot size, placement or anything to remember"/></label>
    {duplicate&&<p role="alert" className="care-warning">A similar plant is already in this room. Confirm below to keep another individual plant with its own history.</p>}
    {error&&<p role="alert" className="care-error">{error}</p>}
    <button type="submit" className="care-button primary" disabled={saving||!selected}>{saving?'Adding…':duplicate?'Add another plant':'Add to My Plants'}</button>
  </form>
}
