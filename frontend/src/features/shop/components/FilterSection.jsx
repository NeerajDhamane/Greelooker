// Keep component identity stable when a parent updates filters. Expansion state
// remains in the sidebar/sheet, preserving its existing open/close lifecycle.
const FilterSection = ({ id, label, children, open, onToggle, mobile = false }) => (
  <div style={{ borderBottom:'1.5px solid var(--border)' }}>
    <button onClick={() => onToggle(id)} style={{ width:'100%', display:'flex', justifyContent:'space-between', alignItems:'center', background:'none', border:'none', cursor:'pointer', padding:'14px 0', fontFamily:"'DM Sans',sans-serif" }}>
      <span style={mobile
        ? { fontSize:'14px', fontWeight:'700', color:'var(--text-hero)' }
        : { fontSize:'13px', fontWeight:'700', color:'var(--text-hero)', textTransform:'uppercase', letterSpacing:'0.04em' }}>
        {label}
      </span>
      <span style={mobile
        ? { fontSize:'16px', color:'var(--text-muted)' }
        : { fontSize:'16px', color:'var(--text-muted)', lineHeight:1 }}>
        {open[id] ? '−' : '+'}
      </span>
    </button>
    {open[id] && <div style={{ paddingBottom: mobile ? '16px' : '12px' }}>{children}</div>}
  </div>
)

export default FilterSection
