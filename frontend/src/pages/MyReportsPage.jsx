import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import RepairBadge from '../components/RepairBadge.jsx'

const STATUS_LABELS = {
  active: 'פעיל',
  disabled: 'מושבת',
  pending: 'ממתין',
}

export default function MyReportsPage() {
  const [reports, setReports] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  function load() {
    setLoading(true)
    api
      .myReports()
      .then(setReports)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  async function handleDelete(id) {
    if (!window.confirm('למחוק את הדוח? הוא יוסר מהשוק (מחיקה רכה).')) return
    setError('')
    try {
      await api.deleteReport(id)
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  if (loading) return <p className="muted">טוען…</p>

  return (
    <div>
      <h1>הדוחות שלי</h1>
      <p className="muted">כל דוחות הבדיקה שהעלית, מהחדש לישן.</p>
      {error && <p className="error">{error}</p>}
      {reports.length === 0 ? (
        <p className="muted">עדיין לא העלית דוחות. <Link to="/upload">העלה דוח ראשון</Link>.</p>
      ) : (
        <table className="report-table">
          <thead>
            <tr>
              <th>רכב</th>
              <th>תאריך בדיקה</th>
              <th>ציון המלצה</th>
              <th>מצב תיקון</th>
              <th>מחיר נוכחי</th>
              <th>סטטוס</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r.id}>
                <td>
                  {r.license_plate}
                  {(r.make || r.model) && (
                    <span className="muted"> · {r.make || ''} {r.model || ''}</span>
                  )}
                </td>
                <td>{r.inspection_date}</td>
                <td>{r.score != null ? <ScoreBadge score={Number(r.score)} /> : '—'}</td>
                <td>
                  <RepairBadge status={r.repair_status} />
                </td>
                <td>₪{Number(r.current_price).toFixed(2)}</td>
                <td>{STATUS_LABELS[r.status] || r.status}</td>
                <td>
                  <div className="repair-actions">
                    <Link to={`/reports/${r.id}`} className="btn-sm">
                      צפה
                    </Link>
                    <Link to={`/reports/${r.id}/edit`} className="btn-sm">
                      ערוך
                    </Link>
                    {r.status !== 'disabled' && (
                      <button type="button" className="btn-link" onClick={() => handleDelete(r.id)}>
                        מחק
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function ScoreBadge({ score }) {
  const cls = score >= 80 ? 'good' : score >= 50 ? 'mid' : 'bad'
  return <span className={`score-badge ${cls}`}>{score.toFixed(0)}%</span>
}
