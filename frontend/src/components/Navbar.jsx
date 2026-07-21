import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  return (
    <nav className="navbar">
      <Link to="/" className="brand">Car<span>Ma</span></Link>
      <div className="nav-links">
        <Link to="/">חיפוש</Link>
        {user && <Link to="/upload">העלאת דוח</Link>}
        {user && <Link to="/my-reports">הדוחות שלי</Link>}
        {user && <Link to="/owner">אזור בעלי רכב</Link>}
        {user && <Link to="/purchases">הרכישות שלי</Link>}
        {user?.role === 'admin' && <Link to="/admin">ניהול</Link>}
        {user ? (
          <>
            <span className="balance">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>account_balance_wallet</span>
              ₪{Number(user.credit_balance ?? 0).toFixed(2)}
            </span>
            <span className="user-name">{user.full_name}</span>
            <button onClick={handleLogout} className="btn-link">התנתק</button>
          </>
        ) : (
          <>
            <Link to="/login">התחברות</Link>
            <Link to="/register" className="btn-accent">הרשמה</Link>
          </>
        )}
      </div>
    </nav>
  )
}
