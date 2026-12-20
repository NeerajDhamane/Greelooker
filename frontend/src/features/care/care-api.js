import {useEffect,useState} from 'react'
import api from '../../api/client'

export const CARE_ACTIONS=[
  {value:'watered',label:'Water',done:'Watered'},
  {value:'fertilised',label:'Fertilise',done:'Fertilised'},
  {value:'misted',label:'Mist',done:'Misted'},
  {value:'rotated',label:'Rotate',done:'Rotated'},
  {value:'repotted',label:'Repot',done:'Repotted'},
]
export const ROOMS=['Bedroom','Living Room','Balcony','Office','Kitchen','Bathroom','Garden']
export const actionLabel=(action,past=false)=>CARE_ACTIONS.find(item=>item.value===action)?.[past?'done':'label']||action
export const plantName=plant=>plant.nickname||plant.name
export const errorMessage=error=>error.response?.data?.message||'Something went wrong. Please try again.'
export const isDuplicate=error=>error.response?.status===409&&error.response?.data?.errors?.some(item=>item.code==='duplicate_plant')
export const collectionChanged=()=>window.dispatchEvent(new Event('gl-collection-updated'))
export const dateLabel=value=>value?new Date(value).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'—'
export const timeLabel=value=>value?new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}):'—'
export function localDateTime(value=new Date()){
  const date=new Date(value)
  const local=new Date(date.getTime()-date.getTimezoneOffset()*60_000)
  return local.toISOString().slice(0,16)
}
export function useCareResource(path){
  const [result,setResult]=useState({path,data:null,error:null,loading:true})
  useEffect(()=>{
    let active=true,request=0
    const load=async()=>{
      const current=++request
      try{
        const response=await api.get(path)
        if(active&&current===request)setResult({path,data:response.data.data,error:null,loading:false})
      }catch(error){
        if(active&&current===request)setResult(previous=>({path,data:previous.path===path?previous.data:null,error:errorMessage(error),loading:false}))
      }
    }
    void load()
    window.addEventListener('gl-collection-updated',load)
    return ()=>{active=false;window.removeEventListener('gl-collection-updated',load)}
  },[path])
  return result.path===path?result:{data:null,error:null,loading:true}
}
export async function addCollectionPlant(payload,{confirmDuplicate=false}={}){
  try{return await api.post('/plants/user-plants',payload)}
  catch(error){
    if(!isDuplicate(error)||!confirmDuplicate)throw error
    return api.post('/plants/user-plants',{...payload,allow_duplicate:true})
  }
}
