import { useState, useEffect, useCallback } from 'react'

import { CartContext } from './cart-context'
import { cartLineKey } from './cart-lines'

// One shared cart used by both the Accessories and Gifting pages, backed
// by localStorage so it survives navigation (including the redirect to
// /login when a guest tries to check out — Bug: cart was previously local
// component state and vanished on any route change).
//
// Accessories and Gifting each have their own independent product-id
// numbering, so cart entries are keyed by (source + id) together, not id
// alone — otherwise "Accessories product #1" and "Gifting product #1"
// would collide and overwrite each other in a shared cart.
export const CartProvider = ({ children }) => {
  const [cart, setCart] = useState(() => {
    try {
      const saved=JSON.parse(localStorage.getItem('gl_cart') || '[]')
      return Array.isArray(saved)?saved.filter(item=>item && ['accessories','gifting'].includes(item.source) && Number.isInteger(item.id) && Number.isInteger(item.qty) && item.qty>0):[]
    } catch {
      return []
    }
  })

  useEffect(() => {
    localStorage.setItem('gl_cart', JSON.stringify(cart))
  }, [cart])

  const addToCart = (product, source) => {
    setCart((prev) => {
      const line={...product,source,personalMessage:product.personalMessage?.trim()||''}
      const existing = prev.find(i=>cartLineKey(i)===cartLineKey(line))
      if (existing) {
        return prev.map((i) =>
          cartLineKey(i) === cartLineKey(line) ? { ...i, ...line, qty: Math.min(99,i.qty + 1) } : i
        )
      }
      return [...prev, { ...line, qty: 1 }]
    })
  }

  const removeFromCart = (id, source, personalMessage='') =>
    setCart(prev=>prev.filter(item=>cartLineKey(item)!==cartLineKey({id,source,personalMessage})))

  const changeQty = (id, source, delta, personalMessage='') =>
    setCart(prev=>prev.map(item=>cartLineKey(item)===cartLineKey({id,source,personalMessage})
      ?{...item,qty:Math.min(99,item.qty+delta)}:item).filter(item=>item.qty>0))

  const changeMessage = (item, message) => setCart(prev=>{
    const target={...item,personalMessage:message.trim()}
    const rest=prev.filter(line=>cartLineKey(line)!==cartLineKey(item))
    const existing=rest.find(line=>cartLineKey(line)===cartLineKey(target))
    if(existing)return rest.map(line=>line===existing?{...line,qty:line.qty+item.qty}:line)
    return [...rest,target]
  })

  const removePurchased = useCallback(items=>setCart(prev=>prev.map(line=>{
    const bought=items.filter(item=>cartLineKey(item)===cartLineKey(line)).reduce((sum,item)=>sum+item.qty,0)
    return {...line,qty:line.qty-bought}
  }).filter(line=>line.qty>0)),[])

  const clearCart = () => setCart([])

  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0)

  return (
    <CartContext.Provider value={{ cart, addToCart, removeFromCart, changeQty, changeMessage, removePurchased, clearCart, cartCount }}>
      {children}
    </CartContext.Provider>
  )
}
