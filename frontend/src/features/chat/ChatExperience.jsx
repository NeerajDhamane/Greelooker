import { useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { ChatProvider } from './ChatProvider'
import FloatingChat from './components/FloatingChat'

export const ChatExperience = ({ children }) => {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const hidden = ['/admin', '/chatbot', '/login', '/register', '/forgot-password', '/reset-password'].includes(pathname)
  return (
    <ChatProvider key={user?.id ?? 'guest'} userId={user?.id}>
      {children}
      {!hidden && <FloatingChat signedIn={Boolean(user)} />}
    </ChatProvider>
  )
}
