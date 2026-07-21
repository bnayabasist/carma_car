import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../auth.jsx'

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await register(email, password, fullName)
      navigate('/')
    } catch (err) {
      setError(err.message)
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
          <h2>הצטרפו לאלפי קונים ומוכרים חכמים</h2>
          <ul className="features">
            <li>
              <span className="material-symbols-outlined">check_circle</span>
              העלו דוחות והרוויחו מכל מכירה
            </li>
            <li>
              <span className="material-symbols-outlined">check_circle</span>
              גישה מידית לדוחות בדיקה
            </li>
            <li>
              <span className="material-symbols-outlined">check_circle</span>
              הרשמה חינם ללא התחייבות
            </li>
          </ul>
        </div>
        <div style={{ textAlign: 'center', marginTop: 'auto', paddingTop: 32 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 120, opacity: 0.15 }}>person_add</span>
        </div>
      </div>

      {/* Register Form */}
      <div className="auth-form-side">
        <div className="auth-form-card fade-in">
          <h1>הרשמה</h1>
          <p className="subtitle">צרו חשבון חדש כדי להתחיל</p>
          <form onSubmit={handleSubmit}>
            <label>
              שם מלא
              <div className="input-icon-wrap">
                <span className="material-symbols-outlined">person</span>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="ישראל ישראלי"
                  required
                  minLength={2}
                />
              </div>
            </label>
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
              סיסמה (8 תווים לפחות)
              <div className="input-icon-wrap">
                <span className="material-symbols-outlined">lock</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  required
                  minLength={8}
                />
              </div>
            </label>
            {error && <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>}
            <button type="submit" disabled={loading} style={{ marginTop: 8 }}>
              {loading ? 'נרשם…' : 'הרשם'}
            </button>
          </form>
          <p className="bottom-link">כבר רשום? <Link to="/login">התחברות</Link></p>
        </div>
      </div>
    </div>
  )
}
