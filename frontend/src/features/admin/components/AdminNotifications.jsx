import {useState} from 'react'
import {dateTime,statusLabel,useAdminResource} from '../admin-api'
import {ResourceState} from './AdminCommon'

export default function AdminNotifications() {
  const [status,setStatus]=useState('')
  const resource=useAdminResource('/admin/notifications'+(status?'?status='+status:''))
  return <section>
    <div className="admin-row admin-heading"><div><h2>Notification delivery</h2><p>Recent SMS jobs and provider delivery outcomes. Accepted jobs are awaiting delivery reports.</p></div><button onClick={resource.reload}>Refresh</button></div>
    <div className="admin-toolbar"><label>Delivery status<select value={status} onChange={e=>setStatus(e.target.value)}>
      <option value="">All statuses</option>{['queued','sending','accepted','delivered','failed','uncertain','cancelled'].map(value=><option key={value}>{value}</option>)}
    </select></label></div>
    <ResourceState resource={resource}/>
    {resource.data&&<>
      <div className="admin-metrics">{resource.data.counts.map(item=><div className="admin-metric" key={item.status}><span className="admin-status">{item.status}</span><strong>{item.count}</strong></div>)}</div>
      <div className="admin-table-wrap"><table><thead><tr><th>Notification</th><th>Status</th><th>Attempts</th><th>Provider reference</th><th>Last update</th><th>Delivery issue</th></tr></thead>
        <tbody>{resource.data.jobs.map(job=><tr key={job.id}><td className="admin-status">{statusLabel(job.kind)}<small>{job.provider}</small></td><td className="admin-status">{job.status}</td><td>{job.attempts}</td><td className="admin-break">{job.providerId||'—'}</td><td>{dateTime(job.updatedAt)}</td><td className="admin-break">{job.errorCode||'—'}</td></tr>)}</tbody></table>
        {!resource.data.jobs.length&&<p className="admin-notice">No notification deliveries found.</p>}</div>
    </>}
  </section>
}
