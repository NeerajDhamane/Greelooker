import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../useAuth'

const PrivateRoute = ({ children }) => {
  const { user } = useAuth()
  const location=useLocation()

  if (!user) return <Navigate to="/login" replace state={location.pathname==='/checkout'?{returnTo:'/checkout'}:undefined} />

  return children
}

export default PrivateRoute