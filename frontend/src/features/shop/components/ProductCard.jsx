import {useState} from 'react'
import {ShoppingCart,Check,Sprout} from 'lucide-react'
import './product-card.css'

export default function ProductCard({product,onAddToCart,view='grid',source='accessories'}){
  const [added,setAdded]=useState(false)
  const [message,setMessage]=useState('')
  const [showMessage,setShowMessage]=useState(false)
  const [imageFailed,setImageFailed]=useState(false)
  const available=product.availability==='instock'
  const add=()=>{
    if(!available)return
    onAddToCart(source==='gifting'?{...product,personalMessage:message}:product)
    setAdded(true)
    window.setTimeout(()=>setAdded(false),1500)
  }
  return <article className={'gl-product-card '+(view==='list'?'gl-product-list':'')}>
    <div className="gl-product-image">{product.img&&!imageFailed?<img src={product.img} alt={product.name} loading="lazy" onError={()=>setImageFailed(true)}/>:<Sprout size={44}/>}</div>
    <div className="gl-product-body">
      <small>{product.category}</small><h3>{product.name}</h3>
      <p className="gl-product-description">{product.description}</p>
      {source==='gifting'&&product.occasions?.length>0&&<div className="gl-product-tags">{product.occasions.slice(0,2).map(value=><span key={value}>{value}</span>)}</div>}
      <div className="gl-product-pricing"><strong>₹{product.price}</strong><span className={available?'gl-product-available':'gl-product-unavailable'}>{available?'In stock':'Out of stock'}</span></div>
      {source==='gifting'&&available&&<>
        <button className="gl-product-message" onClick={()=>setShowMessage(value=>!value)} type="button" aria-expanded={showMessage}>{showMessage?'Hide gift message':'Add a gift message'}</button>
        {showMessage&&<textarea aria-label={'Gift message for '+product.name} maxLength={300} rows={2} value={message} onChange={event=>setMessage(event.target.value)}/>}
      </>}
      <button type="button" aria-label={available?'Add to cart':'Out of stock'} disabled={!available} onClick={add} className="gl-product-add">
        {added?<Check size={17}/>:<ShoppingCart size={17}/>} {available?(added?'Added':'Add to cart'):'Unavailable'}
      </button>
    </div>
  </article>
}
