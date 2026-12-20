import {lazy,Suspense} from 'react'
import { Routes, Route } from 'react-router-dom'
import Home        from '../features/home/pages/Home'
const Login=lazy(()=>import('../features/auth/pages/Login'))
const Register=lazy(()=>import('../features/auth/pages/Register'))
const ForgotPassword=lazy(()=>import('../features/auth/pages/ForgotPassword'))
const ResetPassword=lazy(()=>import('../features/auth/pages/ResetPassword'))
const Recommend=lazy(()=>import('../features/recommendations/pages/Recommend'))
const Dashboard=lazy(()=>import('../features/care/pages/Dashboard'))
const Commercials=lazy(()=>import('../features/commercial/pages/Commercials'))
const Gifting=lazy(()=>import('../features/shop/pages/Gifting'))
const Accessories=lazy(()=>import('../features/shop/pages/Accessories'))
const Checkout=lazy(()=>import('../features/shop/pages/Checkout'))
const Orders=lazy(()=>import('../features/shop/pages/Orders'))
const AdminDashboard=lazy(()=>import('../features/admin/AdminDashboard'))
const Notifications=lazy(()=>import('../features/notifications/Notifications'))
const Settings=lazy(()=>import('../features/account/pages/Settings'))
const Privacy=lazy(()=>import('../features/account/pages/Privacy'))
const Chatbot=lazy(()=>import('../features/chat/pages/Chatbot'))
const MyPlants=lazy(()=>import('../features/care/pages/MyPlants'))
import NotFound    from './NotFound'
import Navbar      from '../components/Navbar'
import PrivateRoute from '../features/auth/components/PrivateRoute'
import { AppProviders } from './AppProviders'

const App = () => {
  return (
    <AppProviders>
        <Navbar />
        <Suspense fallback={<div role="status" style={{padding:40,textAlign:'center'}}>Loading page…</div>}>
        <Routes>

          {/* ── Public ── */}
          <Route path="/"            element={<Home />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/login"       element={<Login />} />
          <Route path="/register"    element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password"  element={<ResetPassword />} />
          <Route path="/commercials" element={<Commercials />} />
          <Route path="/gifting"     element={<Gifting />} />
          <Route path="/accessories" element={<Accessories />} />

          {/* ── Protected ── */}
          <Route path="/notifications" element={<PrivateRoute><Notifications /></PrivateRoute>} />
          <Route path="/admin" element={<PrivateRoute><AdminDashboard /></PrivateRoute>} />
          <Route path="/checkout" element={<PrivateRoute><Checkout /></PrivateRoute>} />
          <Route path="/orders" element={<PrivateRoute><Orders /></PrivateRoute>} />
          <Route path="/dashboard" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
          <Route path="/recommend" element={<PrivateRoute><Recommend /></PrivateRoute>} />
          <Route path="/myplants"  element={<PrivateRoute><MyPlants  /></PrivateRoute>} />
          <Route path="/settings"  element={<PrivateRoute><Settings  /></PrivateRoute>} />
          <Route path="/chatbot"   element={<PrivateRoute><Chatbot   /></PrivateRoute>} />

          {/* ── 404 ── */}
          <Route path="*" element={<NotFound />} />

        </Routes>
        </Suspense>
    </AppProviders>
  )
}

export default App
