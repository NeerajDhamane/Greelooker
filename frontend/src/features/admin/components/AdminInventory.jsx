import {useState} from 'react'
import api from '../../../api/client'
import {errorMessage,rupees,useAdminResource} from '../admin-api'
import {ResourceState} from './AdminCommon'

function ProductEditor({product,onSaved,onClose}) {
  const [stock,setStock]=useState(String(product.stockOnHand))
  const [price,setPrice]=useState(String(product.priceMinor/100))
  const [active,setActive]=useState(product.active)
  const [reason,setReason]=useState('')
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const save=async event=>{
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.put('/admin/inventory/'+product.source+'/'+product.id,{
        stockOnHand:Number(stock),priceMinor:Math.round(Number(price)*100),active,version:product.version,reason,
      })
      onSaved()
    }catch(err){setError(errorMessage(err))}
    finally{setSaving(false)}
  }
  return <form className="admin-panel admin-edit" onSubmit={save} aria-label={'Edit '+product.name}>
    <div className="admin-row"><div><h2>{product.name}</h2><p>{product.source} · SKU {product.id}</p></div><button type="button" onClick={onClose}>Close</button></div>
    <div className="admin-form-grid">
      <label>On-hand quantity<input required type="number" min={product.stockReserved} max={1000000} step="1" value={stock} onChange={e=>setStock(e.target.value)}/></label>
      <label>Sale price (INR)<input required type="number" min="1" max="1000000" step=".01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
      <label>Stock reserved<input readOnly value={product.stockReserved}/></label>
      <label className="admin-check"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/> Listed in shop</label>
    </div>
    <label>Adjustment reason<textarea required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Warehouse count, supplier change…"/></label>
    {error&&<p role="alert" className="admin-error">{error}</p>}
    <button className="admin-primary" disabled={saving} type="submit">{saving?'Saving…':'Save product'}</button>
  </form>
}

export default function AdminInventory({onChange}) {
  const resource=useAdminResource('/admin/inventory')
  const [search,setSearch]=useState('')
  const [source,setSource]=useState('')
  const [editing,setEditing]=useState(null)
  const products=(resource.data||[]).filter(product=>(!source||source===product.source)&&
    (product.name.toLowerCase().includes(search.toLowerCase())||String(product.id)===search))
  return <section>
    <div className="admin-row admin-heading"><div><h2>Inventory</h2><p>Physical stock, reservations and server-owned prices.</p></div><button onClick={resource.reload}>Refresh</button></div>
    <div className="admin-toolbar"><label>Search products<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Product name or SKU"/></label>
      <label>Catalog<select value={source} onChange={e=>setSource(e.target.value)}><option value="">All products</option><option value="accessories">Accessories</option><option value="gifting">Gifting</option></select></label></div>
    {editing&&<ProductEditor key={editing.source+editing.id} product={editing} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);resource.reload();onChange()}}/>}
    <ResourceState resource={resource}/>
    {resource.data&&<div className="admin-table-wrap"><table><thead><tr><th>Product</th><th>Price</th><th>On hand</th><th>Reserved</th><th>Available</th><th>Listing</th><th>Action</th></tr></thead>
      <tbody>{products.map(product=><tr key={product.source+':'+product.id}>
        <td><strong>{product.name}</strong><small>{product.source} · {product.id}</small></td><td>{rupees(product.priceMinor)}</td>
        <td>{product.stockOnHand}</td><td>{product.stockReserved}</td><td><span className={product.stockOnHand===product.stockReserved?'admin-warning':''}>{product.stockOnHand-product.stockReserved}</span></td>
        <td>{product.active?'Active':'Hidden'}</td><td><button onClick={()=>setEditing(product)} aria-label={'Edit '+product.name}>Edit</button></td>
      </tr>)}</tbody></table>{!products.length&&<p className="admin-notice">No matching products.</p>}</div>}
  </section>
}
