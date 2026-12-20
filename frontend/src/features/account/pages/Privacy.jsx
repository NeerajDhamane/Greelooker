import {Link} from 'react-router-dom'


const contact=import.meta.env.VITE_PRIVACY_CONTACT

export default function Privacy(){
  return <main style={{maxWidth:780,margin:'40px auto',padding:'0 24px 72px',display:'grid',gap:20,lineHeight:1.65}}>
    <h1>Privacy and data use</h1>
    <section>
      <h2>Your account and plant care</h2>
      <p>We use your account details to sign you in and manage your profile. Your growing conditions, collection, plant notes and care logs provide recommendations and reminders. Passwords are stored as protected hashes.</p>
    </section>
    <section>
      <h2>Orders and notifications</h2>
      <p>We use your shipping information, contact details and order history to process purchases, deliver orders and provide updates. Razorpay handles payment entry and processing, and MSG91 delivers enabled SMS notifications. Google handles Google sign-in when you choose it.</p>
    </section>
    <section>
      <h2>Local AI and optional learning</h2>
      <p>Our recommendation and identification systems run on GreeLooker infrastructure. Uploaded plant photos are processed in memory for identification. We do not persist the uploaded image or send it to an external AI provider.</p>
      <p>If you enable optional learning in Settings, your new recommendation responses, rating signals, linked collection additions and survival check-ins can personalize recommendations and enter future local training datasets. Training examples use pseudonymous identifiers. Turning learning off stops future use and excludes your examples from subsequent exports. Previously trained aggregate model weights are not automatically reversed.</p>
      <Link to="/settings">Manage AI learning and notification preferences</Link>
    </section>
    <section>
      <h2>Access and manage your information</h2>
      <p>Manage your account, preferences and plant records in Settings and My Plants. For requests about your personal information, correction, deletion or complaints, contact the GreeLooker privacy team.</p>
      {contact&&<a href={'mailto:'+contact}>{contact}</a>}
    </section>
    <Link to="/">Return to GreeLooker</Link>
  </main>
}
