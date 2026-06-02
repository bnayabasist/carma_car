import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth.jsx'

export default function ReportPage() {
  const { id } = useParams()
  const { refreshUser } = useAuth()
  const [report, setReport] = useState(null)
  const [locked, setLocked] = useState(false)
  const [score, setScore] = useState(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const data = await api.getReport(id)
      setReport(data)
      setLocked(false)
    } catch (err) {
      if (err.status === 403) {
        setLocked(true)
        setReport(null)
        try {
          const s = await api.getScore(id)
          setScore(s.score)
        } catch {
          /* score optional */
        }
      } else {
        setError(err.status === 404 ? 'הדוח לא נמצא.' : err.message)
      }
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function handlePurchase() {
    setError('')
    setMsg('')
    setBusy(true)
    try {
      await api.purchase(id)
      setMsg('הרכישה בוצעה בהצלחה!')
      await load()
      await refreshUser()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (locked) {
    return (
      <div>
        <h1>דוח בדיקה #{id}</h1>
        <div className="locked-card">
          <p className="lock-icon">🔒</p>
          <p>הדוח המלא נעול. רכשו כדי לצפות בכל ממצאי הבדיקה.</p>
          {score != null && (
            <p>
              ציון המלצה: <strong>{Number(score).toFixed(0)}%</strong>
            </p>
          )}
          <button onClick={handlePurchase} disabled={busy}>
            {busy ? 'מעבד…' : 'רכוש דוח'}
          </button>
          {msg && <p className="success">{msg}</p>}
          {error && <p className="error">{error}</p>}
        </div>
      </div>
    )
  }

  if (error) return <p className="error">{error}</p>
  if (!report) return <p className="muted">טוען…</p>

  return (
    <div>
      <h1>דוח בדיקה #{report.id}</h1>
      {msg && <p className="success">{msg}</p>}
      <div className="report-detail">
        <div className="detail-grid">
          <div>
            <span className="label">תאריך בדיקה</span>
            <span>{report.inspection_date}</span>
          </div>
          <div>
            <span className="label">ציון המלצה</span>
            <span>{report.score != null ? `${Number(report.score).toFixed(0)}%` : '—'}</span>
          </div>
          <div>
            <span className="label">מחיר</span>
            <span>₪{Number(report.current_price).toFixed(2)}</span>
          </div>
          <div>
            <span className="label">סטטוס</span>
            <span>{report.status}</span>
          </div>
        </div>
        <h3>ממצאים</h3>
        <pre className="findings">{report.findings}</pre>
      </div>
    </div>
  )
}
