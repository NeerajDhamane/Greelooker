import {Link} from 'react-router-dom'
import {Sprout,Camera,Droplets,ChevronRight,Package,Gift,Building2,MapPin} from 'lucide-react'
import toast from 'react-hot-toast'
import {BRAND_NAME} from '../../../config/brand'
import {useCart} from '../../shop/useCart'
import {useShopCatalog} from '../../shop/useShopCatalog'
import ProductCard from '../../shop/components/ProductCard'
import heroImage from '../../../assets/plants/air-purifying-optimized.webp'
import giftImage from '../../../assets/plants/gifting.avif'
import commercialImage from '../../../assets/commercials/cafecomm-optimized.webp'
import './home.css'

const steps=[
  {icon:MapPin,title:'Describe your space',description:'Share your light, location, room and available space.'},
  {icon:Sprout,title:'Find plant matches',description:'Explore locally ranked recommendations from a sourced plant catalog.'},
  {icon:Droplets,title:'Build your care routine',description:'Add plants you own, configure reminders and record care as you go.'},
]
const links=[['Find plants','/recommend'],['My Plants','/myplants'],['Plant assistant','/chatbot'],['Shop','/accessories'],['Gifting','/gifting'],['Commercials','/commercials'],['My Orders','/orders'],['Settings','/settings'],['Privacy','/privacy']]
const questions=[
  ['How are plants recommended?','Your answers about light, room, floor, city and space inform a locally hosted recommendation model. Confirm the conditions and care requirements before choosing a plant.'],
  ['Can I identify a plant from a photo?','Yes. Upload a clear photo of a plant in the assistant or My Plants. The current local model supports eight species and can return an uncertain result.'],
  ['Can I order plants anywhere in India?','Checkout confirms current stock and delivery availability for your PIN code before payment.'],
  ['What can I track in My Plants?','Keep individual plant nicknames, rooms, notes, watering schedules and optional fertilising, misting, rotating and repotting routines.'],
]
export default function Home(){
  const {products,loading,error}=useShopCatalog('accessories')
  const {addToCart}=useCart()
  const featured=products.slice(0,4)
  const add=product=>{addToCart(product,'accessories');toast.success(product.name+' added to cart!')}
  return <main className="home-shell">
    <section className="home-hero">
      <div className="home-hero-content">
        <p className="home-kicker"><Sprout size={19}/> Plant care made personal</p>
        <h1>Grow something<br/><em>beautiful.</em></h1>
        <p>Find plants for your space, identify supported species and keep a care routine for every plant you grow.</p>
        <div className="home-actions"><Link to="/recommend" className="home-primary">Find my plants <ChevronRight size={19}/></Link><Link to="/myplants" className="home-secondary">My Plants</Link></div>
        <div className="home-facts"><span><Sprout size={18}/> 1,000 sourced plant records</span><span><Camera size={18}/> Local photo identification</span><span><Droplets size={18}/> Five care actions</span></div>
      </div>
      <div className="home-hero-image"><img src={heroImage} alt="A collection of leafy plants for indoor spaces" fetchPriority="high"/><div className="home-image-caption"><span>Find the right plant for your room</span><Link to="/recommend">Try the quiz <ChevronRight size={15}/></Link></div></div>
    </section>
    <section className="home-section">
      <div className="home-section-heading"><div><h2>From discovery to everyday care</h2><p>One place to manage your growing collection.</p></div></div>
      <div className="home-steps">{steps.map(step=>{const Icon=step.icon;return <article key={step.title}><Icon size={27}/><h3>{step.title}</h3><p>{step.description}</p></article>})}</div>
    </section>
    <section className="home-section home-shop">
      <div className="home-section-heading"><div><h2>Featured products</h2><p>Current prices and availability from the shop.</p></div><Link to="/accessories" className="home-secondary">View shop <ChevronRight size={17}/></Link></div>
      {loading&&<p role="status">Loading shop catalog…</p>}
      {error&&<p role="alert">{error}</p>}
      <div className="home-product-grid">{featured.map(product=><ProductCard key={product.id} product={product} onAddToCart={add}/>)}</div>
      {!loading&&!error&&!featured.length&&<p>Browse the shop for available products.</p>}
    </section>
    <section className="home-section home-explore">
      <article><img src={giftImage} alt="A plant gift arrangement" loading="lazy"/><div><Gift size={24}/><h2>Gifts that grow</h2><p>Explore plant gifts, hampers and personalised options for special occasions.</p><Link to="/gifting" className="home-secondary">Explore gifting <ChevronRight size={17}/></Link></div></article>
      <article><img src={commercialImage} alt="Greenery in a café setting" loading="lazy"/><div><Building2 size={24}/><h2>Greener workspaces</h2><p>Request a plant installation or care quote for an office, café or hospitality space.</p><Link to="/commercials" className="home-secondary">Commercial enquiries <ChevronRight size={17}/></Link></div></article>
    </section>
    <section className="home-section home-faq">
      <div><h2>Frequently asked questions</h2><p>Learn what {BRAND_NAME} can help you do today.</p></div>
      <div>{questions.map(([question,answer])=><details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    </section>
    <footer className="home-footer"><div><Sprout size={26}/><strong>{BRAND_NAME}</strong><p>Plant recommendations, collection management and care.</p></div><nav aria-label="Footer navigation">{links.map(([label,path])=><Link key={path} to={path}>{label}</Link>)}</nav><div className="home-footer-note"><Package size={18}/> Delivery available for configured Indian PIN codes.</div></footer>
  </main>
}
