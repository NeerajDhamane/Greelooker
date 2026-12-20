import { Routes, Route } from 'react-router-dom'
import Home        from '../features/home/pages/Home'
import Login       from '../features/auth/pages/Login'
import Register    from '../features/auth/pages/Register'
import ForgotPassword from '../features/auth/pages/ForgotPassword'
import ResetPassword  from '../features/auth/pages/ResetPassword'
import Recommend   from '../features/recommendations/pages/Recommend'
import Dashboard   from '../features/care/pages/Dashboard'
import Commercials from '../features/commercial/pages/Commercials'
import Gifting     from '../features/shop/pages/Gifting'
import Accessories from '../features/shop/pages/Accessories'
import Settings    from '../features/account/pages/Settings'
import Chatbot     from '../features/chat/pages/Chatbot'
import MyPlants    from '../features/care/pages/MyPlants'
import NotFound    from './NotFound'
import Navbar      from '../components/Navbar'
import PrivateRoute from '../features/auth/components/PrivateRoute'
import { AppProviders } from './AppProviders'

const App = () => {
  return (
    <AppProviders>
        <Navbar />
        <Routes>

          {/* ── Public ── */}
          <Route path="/"            element={<Home />} />
          <Route path="/login"       element={<Login />} />
          <Route path="/register"    element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password"  element={<ResetPassword />} />
          <Route path="/commercials" element={<Commercials />} />
          <Route path="/gifting"     element={<Gifting />} />
          <Route path="/accessories" element={<Accessories />} />

          {/* ── Protected ── */}
          <Route path="/dashboard" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
          <Route path="/recommend" element={<PrivateRoute><Recommend /></PrivateRoute>} />
          <Route path="/myplants"  element={<PrivateRoute><MyPlants  /></PrivateRoute>} />
          <Route path="/settings"  element={<PrivateRoute><Settings  /></PrivateRoute>} />
          <Route path="/chatbot"   element={<PrivateRoute><Chatbot   /></PrivateRoute>} />

          {/* ── 404 ── */}
          <Route path="*" element={<NotFound />} />

        </Routes>
    </AppProviders>
  )
}

export default App
