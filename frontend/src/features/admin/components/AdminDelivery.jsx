import {useState} from 'react'
import api from '../../../api/client'
import {errorMessage,rupees,useAdminResource} from '../admin-api'
import {ResourceState,Pagination} from './AdminCommon'

function RateEditor({rate,onSaved,onClose}) {
  const [pincode,setPincode]=useState(rate?.pincode||'')
  const [price,setPrice]=useState(rate?String(rate.priceMinor/100):'')
  const [active,setActive]=useState(rate?.active??true)
  const [error,setError]=useState('')
  const [saving,setSaving]=useState(false)
  const save=async event=>{
    event.preventDefault()
    setSaving(true);setError('')
    try {
      await api.put('/admin/delivery/'+pincode,{priceMinor:Math.round(Number(price)*100),active,version:rate?.version??null})
      onSaved()
    }catch(err){setError(errorMessage(err))}
    finally{setSaving(false)}
  }
  return <form className="admin-panel admin-edit" aria-label="Delivery rate editor" onSubmit={save}>
    <div className="admin-row"><h2>{rate?'Edit delivery rate':'Add delivery rate'}</h2><button type="button" onClick={onClose}>Close</button></div>
    <div className="admin-form-grid">
      <label>PIN code<input required readOnly={Boolean(rate)} inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} value={pincode} onChange={e=>setPincode(e.target.value)}/></label>
      <label>Delivery charge (INR)<input required type="number" min="0" max="1000000" step=".01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
      <label className="admin-check"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/> Delivery enabled</label>
    </div>
    {error&&<p role="alert" className="admin-error">{error}</p>}
    <button type="submit" className="admin-primary" disabled={saving}>{saving?'Saving…':'Save rate'}</button>
  </form>
}
export default function AdminDelivery({onChange}) {
  const [search,setSearch]=useState('')
  const [cursors,setCursors]=useState([])
  const [editing,setEditing]=useState(undefined)
  const resource=useAdminResource('/admin/delivery?search='+encodeURIComponent(search)+'&after='+(cursors.at(-1)||''))
  return <section>
    <div className="admin-row admin-heading"><div><h2>Delivery rates</h2><p>Serviceable Indian PIN codes and actual shipping charges.</p></div><button className="admin-primary" onClick={()=>setEditing(null)}>Add PIN code</button></div>
    <div className="admin-toolbar"><label>Search PIN codes<input inputMode="numeric" maxLength={6} value={search} onChange={e=>{setSearch(e.target.value.replace(/\D/g,''));setCursors([])}}/></label><button onClick={resource.reload}>Refresh</button></div>
    {editing!==undefined&&<RateEditor key={editing?.pincode||'new'} rate={editing} onClose={()=>setEditing(undefined)} onSaved={()=>{setEditing(undefined);resource.reload();onChange()}}/>}
    <ResourceState resource={resource}/>
    {resource.data&&<><div className="admin-table-wrap"><table><thead><tr><th>PIN code</th><th>Delivery charge</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>{resource.data.rates.map(rate=><tr key={rate.pincode}><td>{rate.pincode}</td><td>{rupees(rate.priceMinor)}</td>
        <td>{rate.active?'Enabled':'Disabled'}</td><td><button onClick={()=>setEditing(rate)} aria-label={'Edit PIN '+rate.pincode}>Edit</button></td></tr>)}</tbody></table>
      {!resource.data.rates.length&&<p className="admin-notice">No delivery rates found.</p>}</div>
      <Pagination next={resource.data.next} cursors={cursors} setCursors={setCursors}/></>}
  </section>
}
