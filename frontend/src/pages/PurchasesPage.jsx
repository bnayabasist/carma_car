import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth.jsx'

export default function PurchasesPage() {
  const { user } = useAuth()
  const [purchases, setPurchases] = useState([])
  const [error, setError]         = useState('')
  const [loading, setLoading]     = useState(true)

  useEffect(() => {
    supabase
      .from('purchases')
      .select('id, report_id, amount_paid, purchased_at')
      .eq('buyer_id', user.id)
      .order('purchased_at', { ascending: false })
      .then(({ data, error: err }) => {
        if (err) setError(err.message)
        else setPurchases(data ?? [])
      })
      .finally(() => setLoading(false))
  }, [user?.id])

  if (loading) return <p className="muted" style={{ textAlign: 'center', padding: 48 }}><span className="material-symbols-outlined" style={{ fontSize: 32, display: 'block', marginBottom: 8 }}>progress_activity</span>טוען…</p>

  return (
    <div className="fade-in">
      <h1>
        <span className="material-symbols-outlined" style={{ fontSize: 28, marginLeft: 8, verticalAlign: 'middle', color: 'var(--primary)' }}>receipt_long</span>
        הרכישות שלי
      </h1>
      <p className="muted" style={{ marginBottom: 24 }}>היסטוריית הדוחות שרכשתם.</p>
      {error && <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>}
      {purchases.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 48, background: 'var(--white)', borderRadius: 'var(--radius-xl)', border: '1px solid var(--neutral-200)' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--neutral-300)', display: 'block', marginBottom: 12 }}>shopping_bag</span>
          <p className="muted">עדיין לא רכשת דוחות.</p>
        </div>
      ) : (
        <table className="report-table">
          <thead>
            <tr><th>מס' דוח</th><th>סכום ששולם</th><th>תאריך רכישה</th><th></th></tr>
          </thead>
          <tbody>
            {purchases.map((p) => (
              <tr key={p.id}>
                <td style={{ fontWeight: 600 }}>#{p.report_id}</td>
                <td style={{ fontWeight: 700, color: 'var(--secondary-dark)' }}>₪{Number(p.amount_paid).toFixed(2)}</td>
                <td>{new Date(p.purchased_at).toLocaleDateString('he-IL')}</td>
                <td>
                  <Link to={`/reports/${p.report_id}`} className="btn-sm">
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>visibility</span>
                    צפה
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
