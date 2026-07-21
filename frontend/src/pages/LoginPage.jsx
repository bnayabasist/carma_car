import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../auth.jsx'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      navigate('/')
    } catch (err) {
      setError('אימייל או סיסמה שגויים.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-layout">
      {/* Brand Panel */}
      <div className="auth-brand">
        <div>
          <div className="brand-title">CarMa</div>
          <h2>שוק דוחות בדיקת רכב מהימן</h2>
          <ul className="features">
            <li>
              <span className="material-symbols-outlined">check_circle</span>
              גישה לאלפי דוחות בדיקה
            </li>
            <li>
              <span className="material-symbols-outlined">check_circle</span>
              בודקים מוסמכים בלבד
            </li>
            <li>
              <span className="material-symbols-outlined">check_circle</span>
              תשלום מאובטח
            </li>
          </ul>
        </div>
        <div style={{ textAlign: 'center', marginTop: 'auto', paddingTop: 32 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 120, opacity: 0.15 }}>directions_car</span>
        </div>
      </div>

      {/* Login Form */}
      <div className="auth-form-side">
        <div className="auth-form-card fade-in">
          <div className="brand-title" style={{ display: 'none', fontFamily: "'Plus Jakarta Sans'", fontSize: 32, fontWeight: 900, color: 'var(--primary)', textAlign: 'center', marginBottom: 24 }}>CarMa</div>
          <h1>ברוכים השבים</h1>
          <p className="subtitle">התחברו לחשבון שלכם כדי לגשת לדוחות</p>
          <form onSubmit={handleSubmit}>
            <label>
              כתובת אימייל
              <div className="input-icon-wrap">
                <span className="material-symbols-outlined">mail</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  dir="ltr"
                  required
                />
              </div>
            </label>
            <label>
              סיסמה
              <div className="input-icon-wrap">
                <span className="material-symbols-outlined">lock</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  required
                />
              </div>
            </label>
            {error && <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>}
            <button type="submit" disabled={loading} style={{ marginTop: 8 }}>
              {loading ? 'מתחבר…' : 'התחברות'}
            </button>
          </form>
          <p className="bottom-link">אין לך חשבון? <Link to="/register">הרשמה</Link></p>
        </div>
      </div>
    </div>
  )
}
