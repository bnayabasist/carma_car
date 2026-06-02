import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .purchaseHistory()
      .then(setPurchases)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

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
            <tr>
              <th>מס' דוח</th>
              <th>סכום ששולם</th>
              <th>תאריך רכישה</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {purchases.map((p) => (
              <tr key={p.id}>
                <td>#{p.report_id}</td>
                <td>₪{Number(p.amount_paid).toFixed(2)}</td>
                <td>{new Date(p.purchased_at).toLocaleDateString('he-IL')}</td>
                <td>
                  <Link to={`/reports/${p.report_id}`} className="btn-sm">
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
