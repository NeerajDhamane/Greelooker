import {useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {Plus,Search,Sprout} from 'lucide-react'
import Sidebar from '../../../components/Sidebar'
import WishlistPanel from '../components/WishlistPanel'
import PhotoIdentifier from '../components/PhotoIdentifier'
import PlantCard from '../components/PlantCard'
import PlantAddForm from '../components/PlantAddForm'
import PlantEditor from '../components/PlantEditor'
import CareLogForm from '../components/CareLogForm'
import CareDialog from '../components/CareDialog'
import CareHistory from '../components/CareHistory'
import {collectionChanged,plantName,useCareResource} from '../care-api'
import '../care.css'

export default function MyPlants(){
  const resource=useCareResource('/plants/user-plants/me')
  const [activeRoom,setActiveRoom]=useState('All rooms')
  const [search,setSearch]=useState('')
  const [dialog,setDialog]=useState(null)
  const [historyPlant,setHistoryPlant]=useState('')
  const historyRef=useRef(null)
  const discoveryRef=useRef(null)
  const plants=Array.isArray(resource.data)?resource.data:[]
  const rooms=['All rooms',...new Set(plants.map(plant=>plant.room).filter(Boolean))]
  const effectiveRoom=rooms.includes(activeRoom)?activeRoom:'All rooms'
  const filtered=plants.filter(plant=>(effectiveRoom==='All rooms'||plant.room===effectiveRoom)&&[plant.name,plant.nickname,plant.scientificName,plant.room].some(value=>value?.toLowerCase().includes(search.toLowerCase())))
  const due=plants.filter(plant=>plant.survival!=='died'&&plant.schedules?.some(item=>['due','overdue'].includes(item.state))).length
  const lost=plants.filter(plant=>plant.survival==='died').length
  const showHistory=plant=>{setHistoryPlant(String(plant.id));historyRef.current?.scrollIntoView({block:'start',behavior:'auto'})}
  const close=()=>setDialog(null)
  return <div className="care-shell">
    <Sidebar/>
    <main className="care-main">
      <header className="care-page-heading"><div><h1>My Plants</h1><p>{plants.length} plants across {rooms.length-1} rooms</p></div>
        <div className="care-actions"><button type="button" className="care-button secondary" onClick={()=>discoveryRef.current?.scrollIntoView({block:'start'})}>Identify plant</button><button type="button" className="care-button primary" onClick={()=>setDialog({type:'add'})}><Plus size={18}/> Add plant</button></div></header>
      <div className="care-metrics care-original-metrics">
        <div><span>✅</span><strong>{plants.length-due-lost}</strong><span>No care due</span></div>
        <div><span>⚠️</span><strong>{due}</strong><span>Needs care</span></div>
        <div><span>❌</span><strong>{lost}</strong><span>Plant died</span></div>
      </div>
      <div className="care-toolbar">
        <label className="care-search"><Search size={18}/><input aria-label="Search your plants" placeholder="Search your plants…" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <label>Room<select value={effectiveRoom} onChange={e=>setActiveRoom(e.target.value)}>{rooms.map(room=><option key={room}>{room}</option>)}</select></label>
      </div>
      {resource.loading&&<p role="status">Loading your collection…</p>}
      {resource.error&&<p role="alert" className="care-error">{resource.error} <button type="button" className="care-button secondary" onClick={collectionChanged}>Retry</button></p>}
      {!resource.loading&&!resource.error&&!plants.length&&<section className="care-empty care-panel"><Sprout size={38}/><h2>No plants yet</h2><p>Add a plant you own, identify it from a photo, or find recommendations for your space.</p><div className="care-actions"><Link className="care-button secondary" to="/recommend">Find plants</Link></div></section>}
      {plants.length>0&&!filtered.length&&<p className="care-empty">No plants match your search.</p>}
      <div className="care-grid">{filtered.map(plant=><PlantCard key={plant.id} plant={plant} onEdit={value=>setDialog({type:'edit',plant:value})} onLog={value=>setDialog({type:'log',plant:value})} onHistory={showHistory}/>)}</div>
      <div ref={historyRef}><CareHistory key={historyPlant} plants={plants} selected={plants.some(plant=>String(plant.id)===historyPlant)?historyPlant:''} onSelect={setHistoryPlant}/></div>
      <div className="care-discovery" ref={discoveryRef}><PhotoIdentifier onSelect={plant=>setDialog({type:'add',plant:{id:plant.plantId,name:plant.name,scientificName:plant.scientificName}})}/><WishlistPanel/></div>
      {dialog?.type==='add'&&<CareDialog title="Add a plant" onClose={close}><PlantAddForm initialPlant={dialog.plant} onSaved={close}/></CareDialog>}
      {dialog?.type==='edit'&&<CareDialog title={'Edit '+plantName(dialog.plant)} onClose={close}><PlantEditor plant={dialog.plant} onSaved={close}/></CareDialog>}
      {dialog?.type==='log'&&<CareDialog title={'Log care — '+plantName(dialog.plant)} onClose={close}><CareLogForm plant={dialog.plant} onSaved={close}/></CareDialog>}
    </main>
  </div>
}
