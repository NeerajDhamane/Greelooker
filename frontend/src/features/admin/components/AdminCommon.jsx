export function ResourceState({resource}) {
  if(resource.loading)return <p role="status" className="admin-notice">Loading…</p>
  if(resource.error)return <div role="alert" className="admin-notice admin-error">{resource.error} <button type="button" onClick={resource.reload}>Retry</button></div>
  return null
}

export function Pagination({next,cursors,setCursors}) {
  return <div className="admin-pagination">
    <button type="button" disabled={cursors.length===0} onClick={()=>setCursors(previous=>previous.slice(0,-1))}>Previous</button>
    <span>Page {cursors.length+1}</span>
    <button type="button" disabled={!next} onClick={()=>setCursors(previous=>[...previous,next])}>Next</button>
  </div>
}
