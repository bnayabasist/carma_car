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
      <div className="fade-in">
        <h1>
          <span className="material-symbols-outlined" style={{ fontSize: 28, marginLeft: 8, verticalAlign: 'middle', color: 'var(--primary)' }}>description</span>
          דוח בדיקה #{id}
        </h1>
        <div className="locked-card">
          <span className="material-symbols-outlined" style={{ fontSize: 56, color: 'var(--secondary)', display: 'block', marginBottom: 16 }}>lock</span>
          <p style={{ fontSize: 16 }}>הדוח המלא נעול. רכשו כדי לצפות בכל ממצאי הבדיקה.</p>
          {lockedMeta?.score != null && (
            <p>ציון המלצה: <strong style={{ color: 'var(--primary)', fontSize: 18 }}>{Number(lockedMeta.score).toFixed(0)}%</strong></p>
          )}
          <div className="price">₪{lockedMeta?.current_price != null ? Number(lockedMeta.current_price).toFixed(2) : '—'}</div>
          <button onClick={handlePurchase} disabled={busy} style={{ width: '100%', padding: '14px 28px', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>shopping_cart</span>
            {busy ? 'מעבד…' : 'רכוש דוח מלא'}
          </button>
          {msg && <p className="success" style={{ marginTop: 16 }}><span className="material-symbols-outlined" style={{ fontSize: 18 }}>check_circle</span>{msg}</p>}
          {error && <p className="error" style={{ marginTop: 16 }}><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>}
        </div>
      </div>
    )
  }

  if (error) return <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>
  if (!report) return <p className="muted" style={{ textAlign: 'center', padding: 48 }}><span className="material-symbols-outlined" style={{ fontSize: 32, display: 'block', marginBottom: 8, animation: 'spin 1s linear infinite' }}>progress_activity</span>טוען…</p>

  const visibleRepairs = (report.repairs ?? []).filter((p) => p.status !== 'rejected')
  const canManage = user && (user.id === report.uploader_id || user.role === 'admin')

  return (
    <div className="fade-in">
      <h1>
        <span className="material-symbols-outlined" style={{ fontSize: 28, marginLeft: 8, verticalAlign: 'middle', color: 'var(--primary)' }}>description</span>
        דוח בדיקה #{report.id}
      </h1>
      {canManage && (
        <div className="repair-actions" style={{ marginBottom: 20 }}>
          <Link to={`/reports/${report.id}/edit`} className="btn-sm">
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
            ערוך
          </Link>
          <button type="button" className="btn-link" onClick={handleDelete}>
            <span className="material-symbols-outlined" style={{ fontSize: 16, marginLeft: 4 }}>delete</span>
            מחק
          </button>
        </div>
      )}
      {msg && <p className="success"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>check_circle</span>{msg}</p>}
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
            <span style={{ color: 'var(--secondary-dark)', fontWeight: 700 }}>₪{Number(report.current_price).toFixed(2)}</span>
          </div>
          <div>
            <span className="label">סטטוס</span>
            <span>
              <StatusBadge status={report.status} />
            </span>
          </div>
          <div>
            <span className="label">מצב תיקון</span>
            <span>
              {report.repair_status && report.repair_status !== 'clean'
                ? <RepairBadge status={report.repair_status} />
                : '—'}
            </span>
          </div>
        </div>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 20, color: 'var(--primary)' }}>fact_check</span>
          ממצאים
        </h3>
        <pre className="findings">{report.findings}</pre>
        {report.pdf_url && (
          <a className="pdf-btn" href={report.pdf_url} target="_blank" rel="noreferrer">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>picture_as_pdf</span>
            צפה בקובץ ה-PDF
          </a>
        )}
        {visibleRepairs.length > 0 && (
          <div className="repairs-section">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 20, color: 'var(--primary)' }}>build</span>
              הוכחות תיקון
            </h3>
            <ul className="repair-list">
              {visibleRepairs.map((p) => (
                <li key={p.id}>
                  <RepairBadge status={p.status === 'approved' ? 'verified' : 'pending'} />
                  {p.description && <span className="muted">{p.description}</span>}
                  {p.proof_url && (
                    <a className="btn-sm" href={p.proof_url} target="_blank" rel="noreferrer">
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>open_in_new</span>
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

function StatusBadge({ status }) {
  const map = {
    active: { label: 'פעיל', cls: 'active' },
    disabled: { label: 'מושבת', cls: 'disabled' },
    pending: { label: 'ממתין', cls: 'pending' },
  }
  const info = map[status] || { label: status, cls: '' }
  return <span className={`status-badge ${info.cls}`}>{info.label}</span>
}
