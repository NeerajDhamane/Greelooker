import { Check } from 'lucide-react'

const AccessoriesFilterCheckbox = ({ label, count, filterKey, value, filters, setFilters, mobile = false }) => {
  const checked = filters[filterKey]?.includes(value) || false
  return (
    <label style={{ display:'flex', alignItems:'center', gap: mobile ? '12px' : '10px', padding: mobile ? '8px 0' : '5px 0', cursor:'pointer' }}>
      <div style={{ width: mobile ? '20px' : '16px', height: mobile ? '20px' : '16px', borderRadius: mobile ? '14px' : '3px', border:`2px solid ${checked ? 'var(--accent)' : 'var(--border)'}`, background: checked ? 'var(--accent)' : 'var(--surface)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, ...(!mobile && { transition:'all 0.15s' }) }}>
        {checked && <Check size={mobile ? 13 : 11} color='#fff' strokeWidth={3} />}
      </div>
      <input type="checkbox" checked={checked} style={{ display:'none' }}
        onChange={e => setFilters(prev => {
          const current = prev[filterKey] || []
          return { ...prev, [filterKey]: e.target.checked ? [...current, value] : current.filter(v => v !== value) }
        })} />
      <span style={mobile ? { fontSize:'14px', color:'var(--text-body)' } : { fontSize:'13px', color:'#444', flex:1 }}>{label}</span>
      {!mobile && count && <span style={{ fontSize:'11px', color:'var(--text-muted)' }}>{count}</span>}
    </label>
  )
}

export default AccessoriesFilterCheckbox
