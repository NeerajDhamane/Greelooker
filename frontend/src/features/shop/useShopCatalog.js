import { useEffect, useState } from 'react'
import api from '../../api/client'

export function useShopCatalog(source) {
  const [state,setState]=useState({products:[],loading:true,error:null})
  useEffect(()=>{
    let active=true
    let request=0
    const load=async()=>{
      const current=++request
      try {
        const response=await api.get('/orders/products/'+source)
        if(!Array.isArray(response.data.data))throw Error('Invalid catalog')
        if(active&&current===request)setState({products:response.data.data,loading:false,error:null})
      } catch {
        if(active&&current===request)setState({products:[],loading:false,error:'Shop catalog could not be loaded. Please try again.'})
      }
    }
    void load()
    window.addEventListener('focus',load)
    window.addEventListener('gl-commerce-updated',load)
    return ()=>{active=false;window.removeEventListener('focus',load);window.removeEventListener('gl-commerce-updated',load)}
  },[source])
  return state
}
