import {useState} from 'react'
import api from '../../../api/client'
import {dateTime,errorMessage,useAdminResource} from '../admin-api'
import {ResourceState,Pagination} from './AdminCommon'

export default function AdminEnquiries({onChange}) {
  const [kind,setKind]=useState('commercial')
  const [status,setStatus]=useState('')
  const [cursors,setCursors]=useState([])
  const [busy,setBusy]=useState(null)
  const [error,setError]=useState('')
  const query=new URLSearchParams()
  if(status)query.set('status',status)
  if(cursors.length)query.set('before',cursors.at(-1))
  const resource=useAdminResource('/admin/enquiries/'+kind+'?'+query)
  const update=async(lead,value)=>{
    setBusy(lead.id);setError('')
    try {
      await api.put('/admin/enquiries/'+kind+'/'+lead.id,{status:value,expectedStatus:lead.status})
      resource.reload();onChange()
    }catch(err){setError(errorMessage(err))}
    finally{setBusy(null)}
  }
  return <section>
    <div className="admin-row admin-heading"><div><h2>Enquiries</h2><p>Commercial and gifting customer leads.</p></div><button onClick={resource.reload}>Refresh</button></div>
    <div className="admin-toolbar"><label>Enquiry type<select value={kind} onChange={e=>{setKind(e.target.value);setCursors([])}}><option value="commercial">Commercial</option><option value="gifting">Gifting</option></select></label>
      <label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setCursors([])}}><option value="">All statuses</option>{['new','contacted','closed'].map(value=><option key={value}>{value}</option>)}</select></label></div>
    {error&&<p role="alert" className="admin-error">{error}</p>}
    <ResourceState resource={resource}/>
    {resource.data&&<><div className="admin-table-wrap"><table><thead><tr><th>Customer</th><th>Details</th><th>Message</th><th>Received</th><th>Status</th></tr></thead><tbody>
      {resource.data.leads.map(lead=><tr key={lead.id}><td><strong>{lead.contact_name||lead.customerName}</strong><small>{lead.phone||lead.customerPhone}</small></td>
        <td>{kind==='commercial'?<>{lead.business_name} · {lead.segment}<small>{lead.city} · {lead.space_size_sqft||'—'} sq ft</small></>:<>{lead.occasion}<small>{lead.budget}</small></>}</td>
        <td className="admin-break">{lead.message||'—'}</td><td>{dateTime(lead.created_at)}</td><td><select aria-label={'Status for enquiry '+lead.id} value={lead.status} disabled={busy!==null} onChange={e=>void update(lead,e.target.value)}>{['new','contacted','closed'].map(value=><option key={value}>{value}</option>)}</select></td></tr>)}
    </tbody></table>{!resource.data.leads.length&&<p className="admin-notice">No enquiries found.</p>}</div><Pagination next={resource.data.next} cursors={cursors} setCursors={setCursors}/></>}
  </section>
}
