import {useEffect,useState} from 'react'
import {Link,useNavigate} from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../../api/client'
import {useAuth} from '../auth/useAuth'

const inputStyle={padding:10,border:'1px solid var(--border)',borderRadius:10,background:'var(--surface)',color:'var(--text-body)',minWidth:0}
const buttonStyle={padding:'10px 14px',borderRadius:10,border:0,background:'var(--accent)',color:'white',fontWeight:600}
const options=[
  ['waterReminder','Watering reminders','Daily reminders when plants are due for watering.'],
  ['careReminder','Other care reminders','In-app reminders for optional fertilising, misting, rotating and repotting schedules.'],
  ['weeklyReport','Weekly plant report','Sunday summary of your collection and due watering tasks.'],
  ['orderUpdates','SMS order updates','Order confirmations, shipping, delivery and processed refunds.'],
]

export default function NotificationPreferences(){
  const {updateUser,logout}=useAuth()
  const navigate=useNavigate()
  const [preferences,setPreferences]=useState(null)
  const [phone,setPhone]=useState('')
  const [code,setCode]=useState('')
  const [challenge,setChallenge]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    let active=true
    api.get('/notifications/preferences').then(response=>{
      if(active){setPreferences(response.data.data);setPhone(response.data.data.phone?.slice(2)||'')}
    }).catch(()=>{if(active)setError('Notification preferences could not be loaded.')})
    return ()=>{active=false}
  },[])
  const update=async(key,value)=>{
    setBusy(true);setError('')
    const data={waterReminder:Boolean(preferences.waterReminder),weeklyReport:Boolean(preferences.weeklyReport),careReminder:Boolean(preferences.careReminder),orderUpdates:Boolean(preferences.orderUpdates),[key]:value}
    try{const response=await api.put('/notifications/preferences',data);setPreferences(response.data.data)}
    catch(err){setError(err.response?.data?.message||'Could not save preferences')}
    finally{setBusy(false)}
  }
  const request=async event=>{
    event.preventDefault();setBusy(true);setError('')
    try {
      const response=await api.post('/notifications/verify/request',{phone})
      if(response.data.data.verified){toast.success('Your phone is already verified.');setChallenge(false)}
      else {setChallenge(true);setCode('');toast.success('Verification code queued for delivery')}
    }catch(err){setError(err.response?.data?.message||'Verification could not be started')}
    finally{setBusy(false)}
  }
  const confirm=async event=>{
    event.preventDefault();setBusy(true);setError('')
    try{
      const response=await api.post('/notifications/verify/confirm',{code})
      const result=response.data.data
      if(result.requiresLogin){logout();toast.success('Mobile verified. Sign in with the updated number.');navigate('/login',{replace:true});return}
      setPreferences(result);setPhone(result.phone?.slice(2)||'');setChallenge(false)
      updateUser({phone:result.phone?.slice(2)||null})
      toast.success('Mobile number verified')
    }catch(err){setError(err.response?.data?.message||'Verification failed')}
    finally{setBusy(false)}
  }
  return <section aria-label="Notification preferences" style={{display:'grid',gap:16}}>
    <Link to="/notifications">View notifications</Link>
    {!preferences&&!error&&<p role="status">Loading preferences…</p>}
    {preferences&&<>
      <p style={{fontSize:13,color:'var(--text-muted)'}}>In-app notifications are available here. SMS requires a verified mobile number and configured delivery.</p>
      <strong>{preferences.verified?'Mobile number verified':'Verify your mobile number for SMS'}</strong>
      {!preferences.deliveryEnabled&&<p role="status">SMS delivery is currently unavailable. In-app reminders can still be enabled.</p>}
      {preferences.deliveryEnabled&&<>
        <form onSubmit={request} style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'end'}}>
          <label style={{display:'grid',gap:4,fontSize:13}}>Mobile number (+91)
            <input aria-label="Notification mobile number" value={phone} onChange={e=>{setPhone(e.target.value);setChallenge(false)}} inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} required disabled={busy} style={inputStyle}/>
          </label>
          <button type="submit" disabled={busy} style={buttonStyle}>{preferences.verified&&phone===preferences.phone?.slice(2)?'Verified':'Send verification code'}</button>
        </form>
        {challenge&&<form onSubmit={confirm} style={{display:'flex',gap:8,alignItems:'end',flexWrap:'wrap'}}>
          <label style={{display:'grid',gap:4,fontSize:13}}>Verification code
            <input value={code} onChange={e=>setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required disabled={busy} style={inputStyle}/>
          </label>
          <button type="submit" disabled={busy} style={buttonStyle}>Verify mobile</button>
        </form>}
      </>}
      {options.map(([key,label,description])=><label key={key} style={{display:'flex',gap:12,justifyContent:'space-between',alignItems:'center',borderTop:'1px solid var(--border)',paddingTop:14}}>
        <span><strong style={{fontSize:14}}>{label}</strong><small style={{display:'block',color:'var(--text-muted)'}}>{description}</small></span>
        <input type="checkbox" role="switch" aria-label={label} checked={Boolean(preferences[key])} disabled={busy} onChange={e=>void update(key,e.target.checked)} style={{width:20,height:20,accentColor:'var(--accent)'}}/>
      </label>)}
    </>}
    {error&&<p role="alert" style={{color:'#b91c1c'}}>{error}</p>}
  </section>
}
