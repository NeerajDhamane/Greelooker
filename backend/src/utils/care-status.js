const ACTION_LABELS={
  watered:'Water',fertilised:'Fertilise',misted:'Mist',rotated:'Rotate',repotted:'Repot',
}
function computeCareStatus(dueDate,action='watered',now=Date.now()) {
  const label=ACTION_LABELS[action]||'Care'
  if(!dueDate)return {state:'unscheduled',daysOverdue:null,healthScore:null,careText:'Schedule not set'}
  const difference=now-new Date(dueDate).getTime()
  if(difference<0) {
    const days=Math.ceil(-difference/86400000)
    return {state:'upcoming',daysOverdue:null,healthScore:95,careText:label+' in '+days+'d'}
  }
  const daysOverdue=Math.floor(difference/86400000)
  return {
    state:daysOverdue===0?'due':'overdue',daysOverdue,
    healthScore:daysOverdue===0?80:Math.max(30,80-daysOverdue*10),
    careText:daysOverdue===0?label+' due today':label+' overdue '+daysOverdue+'d',
  }
}
module.exports={computeCareStatus,ACTION_LABELS}
