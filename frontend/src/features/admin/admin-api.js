import {useEffect,useState} from 'react'
import api from '../../api/client'

export const errorMessage=error=>error.response?.data?.message||'Request failed. Please try again.'
export function useAdminResource(path) {
  const [revision,setRevision]=useState(0)
  const [result,setResult]=useState(null)
  const key=path+'|'+revision
  useEffect(()=>{
    let active=true
    api.get(path).then(response=>{
      if(active)setResult({key,path,data:response.data.data})
    }).catch(error=>{
      if(active)setResult({key,path,error:errorMessage(error),status:error.response?.status})
    })
    return ()=>{active=false}
  },[path,key])
  const current=result?.key===key?result:null
  return {...(current||(result?.path===path?result:null)),loading:!current,reload:()=>setRevision(previous=>previous+1)}
}
export const rupees=minor=>minor==null?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(minor/100)
export const dateTime=value=>value?new Date(value).toLocaleString('en-IN'):'—'
export const statusLabel=status=>status?.replaceAll('_',' ')||'—'
