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

  if (loading) return <p className="muted">טוען…</p>

  return (
    <div>
      <h1>הרכישות שלי</h1>
      {error && <p className="error">{error}</p>}
      {purchases.length === 0 ? (
        <p className="muted">עדיין לא רכשת דוחות.</p>
      ) : (
        <table className="report-table">
          <thead>
            <tr><th>מס' דוח</th><th>סכום ששולם</th><th>תאריך רכישה</th><th></th></tr>
          </thead>
          <tbody>
            {purchases.map((p) => (
              <tr key={p.id}>
                <td>#{p.report_id}</td>
                <td>₪{Number(p.amount_paid).toFixed(2)}</td>
                <td>{new Date(p.purchased_at).toLocaleDateString('he-IL')}</td>
                <td><Link to={`/reports/${p.report_id}`} className="btn-sm">צפה</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
