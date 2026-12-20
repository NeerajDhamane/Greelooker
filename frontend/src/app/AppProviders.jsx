import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '../features/auth/AuthProvider'
import { CartProvider } from '../features/shop/CartProvider'
import { ChatExperience } from '../features/chat/ChatExperience'

export const AppProviders = ({ children }) => (
  <BrowserRouter>
    <AuthProvider>
      <CartProvider><ChatExperience>{children}</ChatExperience></CartProvider>
    </AuthProvider>
  </BrowserRouter>
)
