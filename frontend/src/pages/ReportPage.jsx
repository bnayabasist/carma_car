import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase, callFn } from '../lib/supabase'
import { useAuth } from '../auth.jsx'
import RepairBadge from '../components/RepairBadge.jsx'

export default function ReportPage() {
  const { id } = useParams()
  const { user, refreshUser } = useAuth()
  const navigate = useNavigate()
  const [report, setReport]   = useState(null)
  const [locked, setLocked]   = useState(false)
  const [lockedMeta, setLockedMeta] = useState(null)
  const [error, setError]     = useState('')
  const [msg, setMsg]         = useState('')
  const [busy, setBusy]       = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const data = await callFn(`get-report?id=${id}`, { method: 'GET' })
      if (data.locked) {
        setLocked(true)
        setLockedMeta(data)
        setReport(null)
      } else {
        setLocked(false)
        setReport(data)
      }
    } catch (err) {
      setError(err.status === 404 ? 'הדוח לא נמצא.' : err.message)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  async function handlePurchase() {
    setError('')
    setMsg('')
    setBusy(true)
    try {
      await callFn('purchase-report', { body: { report_id: parseInt(id) } })
      setMsg('הרכישה בוצעה בהצלחה!')
      await load()
      await refreshUser()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm('למחוק את הדוח? הוא יוסר מהשוק (מחיקה רכה).')) return
    setError('')
    try {
      await supabase.from('inspection_reports').update({ status: 'disabled' }).eq('id', id)
      navigate('/my-reports')
    } catch (err) {
      setError(err.message)
    }
  }

  if (locked) {
    return (
      <div>
        <h1>דוח בדיקה #{id}</h1>
        <div className="locked-card">
          <p className="lock-icon">🔒</p>
          <p>הדוח המלא נעול. רכשו כדי לצפות בכל ממצאי הבדיקה.</p>
          {lockedMeta?.score != null && (
            <p>ציון המלצה: <strong>{Number(lockedMeta.score).toFixed(0)}%</strong></p>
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

  const visibleRepairs = (report.repairs ?? []).filter((p) => p.status !== 'rejected')
  const canManage = user && (user.id === report.uploader_id || user.role === 'admin')

  return (
    <div>
      <h1>דוח בדיקה #{report.id}</h1>
      {canManage && (
        <div className="repair-actions" style={{ marginBottom: 16 }}>
          <Link to={`/reports/${report.id}/edit`} className="btn-sm">ערוך</Link>
          <button type="button" className="btn-link" onClick={handleDelete}>מחק</button>
        </div>
      )}
      {msg && <p className="success">{msg}</p>}
      <div className="report-detail">
        <div className="detail-grid">
          <div><span className="label">תאריך בדיקה</span><span>{report.inspection_date}</span></div>
          <div><span className="label">ציון המלצה</span><span>{report.score != null ? `${Number(report.score).toFixed(0)}%` : '—'}</span></div>
          <div><span className="label">מחיר</span><span>₪{Number(report.current_price).toFixed(2)}</span></div>
          <div><span className="label">סטטוס</span><span>{report.status}</span></div>
          <div>
            <span className="label">מצב תיקון</span>
            <span>
              {report.repair_status && report.repair_status !== 'clean'
                ? <RepairBadge status={report.repair_status} />
                : '—'}
            </span>
          </div>
        </div>
        <h3>ממצאים</h3>
        <pre className="findings">{report.findings}</pre>
        {report.pdf_url && (
          <a className="pdf-btn" href={report.pdf_url} target="_blank" rel="noreferrer">
            צפה בקובץ ה-PDF
          </a>
        )}
        {visibleRepairs.length > 0 && (
          <div className="repairs-section">
            <h3>הוכחות תיקון</h3>
            <ul className="repair-list">
              {visibleRepairs.map((p) => (
                <li key={p.id}>
                  <RepairBadge status={p.status === 'approved' ? 'verified' : 'pending'} />
                  {p.description && <span className="muted">{p.description}</span>}
                  {p.proof_url && (
                    <a className="btn-sm" href={p.proof_url} target="_blank" rel="noreferrer">
                      צפה בקובץ
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
