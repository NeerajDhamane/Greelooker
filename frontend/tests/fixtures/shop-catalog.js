import { readFileSync } from 'node:fs'

const catalog=JSON.parse(readFileSync(new URL('../../../backend/db/shop-catalog.json',import.meta.url),'utf8'))
export function shopCatalog(source) {
  return catalog.filter(product=>product.source===source).map(product=>({
    ...product.details,id:product.id,name:product.name,price:product.priceMinor/100,
    originalPrice:product.originalPriceMinor===null?null:product.originalPriceMinor/100,
    availability:'instock',
  }))
}
