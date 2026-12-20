import {useEffect,useRef} from 'react'
import api from '../../../api/client'
import toast from 'react-hot-toast'

let loading
function loadGoogle(){
  if(window.google?.accounts?.id)return Promise.resolve(window.google.accounts.id)
  if(!loading)loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://accounts.google.com/gsi/client'
    script.async=true
    const timeout=setTimeout(()=>failed(),10000)
    function failed(){
      clearTimeout(timeout)
      script.remove()
      loading=null
      reject(Error('Google sign-in unavailable'))
    }
    script.onload=()=>{
      clearTimeout(timeout)
      if(window.google?.accounts?.id)resolve(window.google.accounts.id)
      else failed()
    }
    script.onerror=failed
    document.head.appendChild(script)
  })
  return loading
}

export default function GoogleSignInButton({onAuth}){
  const buttonRef=useRef(null)
  const callbackRef=useRef(onAuth)
  const clientId=import.meta.env.VITE_GOOGLE_CLIENT_ID
  useEffect(()=>{callbackRef.current=onAuth},[onAuth])
  useEffect(()=>{
    if(!clientId||clientId.startsWith('your_'))return
    let active=true
    loadGoogle().then(identity=>{
      if(!active||!buttonRef.current)return
      identity.initialize({client_id:clientId,callback:async response=>{
        if(!active)return
        try{
          const {data}=await api.post('/auth/google',{credential:response.credential})
          if(active)callbackRef.current(data.data)
        }catch(error){if(active)toast.error(error.response?.data?.message||'Google sign-in failed. Please try again.')}
      }})
      identity.renderButton(buttonRef.current,{type:'standard',theme:'outline',size:'large',shape:'pill',text:'continue_with',width:Math.min(360,buttonRef.current.clientWidth)})
    }).catch(()=>{if(active)toast.error('Google sign-in is currently unavailable. You can use your phone number.')})
    return ()=>{active=false}
  },[clientId])
  return clientId&&!clientId.startsWith('your_')?<div ref={buttonRef} style={{display:'flex',justifyContent:'center',width:'100%'}}/>:null
}
