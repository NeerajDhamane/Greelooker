import { Check } from 'lucide-react'

const GiftFilterCheckbox = ({ label, filterKey, value, filters, setFilters, mobile = false }) => {
  const checked = filters[filterKey]?.includes(value) || false
  return (
    <label style={{ display:'flex', alignItems:'center', gap: mobile ? '12px' : '10px', padding: mobile ? '8px 0' : '5px 0', cursor:'pointer' }}
      onClick={() => setFilters(prev => {
        const current = prev[filterKey] || []
        return { ...prev, [filterKey]: checked ? current.filter(v => v!==value) : [...current, value] }
      })}>
      <div style={{ width: mobile ? '20px' : '16px', height: mobile ? '20px' : '16px', borderRadius: mobile ? '14px' : '3px', border:`2px solid ${checked?'var(--accent)':'var(--border)'}`, background: checked?'var(--accent)':'var(--surface)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, ...(!mobile && { transition:'all 0.15s' }) }}>
        {checked && <Check size={mobile ? 13 : 11} color='#fff' strokeWidth={3} />}
      </div>
      <span style={{ fontSize: mobile ? '14px' : '13px', color: mobile ? 'var(--text-body)' : '#444' }}>{label}</span>
    </label>
  )
}

export default GiftFilterCheckbox
