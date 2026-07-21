import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, calculateDynamicPrice, computeRepairStatus } from '../lib/supabase'
import { useAuth } from '../auth.jsx'
import RepairBadge from '../components/RepairBadge.jsx'

const STATUS_LABELS = { active: 'פעיל', disabled: 'מושבת', pending: 'ממתין' }

export default function MyReportsPage() {
  const { user } = useAuth()
  const [reports, setReports] = useState([])
  const [error, setError]     = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const { data, error: err } = await supabase
        .from('inspection_reports')
        .select('id, inspection_date, score, base_price, status, file_key, created_at, vehicles(license_plate, make, model, year), repair_proofs(status)')
        .eq('uploader_id', user.id)
        .order('created_at', { ascending: false })

      if (err) throw err
      setReports((data ?? []).map((r) => ({
        ...r,
        current_price: calculateDynamicPrice(r.base_price, r.inspection_date),
        repair_status: computeRepairStatus(r.repair_proofs, r.score),
        has_file: !!r.file_key,
        license_plate: r.vehicles?.license_plate,
        make: r.vehicles?.make,
        model: r.vehicles?.model,
        year: r.vehicles?.year,
      })))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [user?.id])

  async function handleDelete(id) {
    if (!window.confirm('למחוק את הדוח? הוא יוסר מהשוק (מחיקה רכה).')) return
    setError('')
    try {
      await supabase.from('inspection_reports').update({ status: 'disabled' }).eq('id', id)
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  if (loading) return <p className="muted" style={{ textAlign: 'center', padding: 48 }}><span className="material-symbols-outlined" style={{ fontSize: 32, display: 'block', marginBottom: 8 }}>progress_activity</span>טוען…</p>

  return (
    <div className="fade-in">
      <h1>
        <span className="material-symbols-outlined" style={{ fontSize: 28, marginLeft: 8, verticalAlign: 'middle', color: 'var(--primary)' }}>folder_open</span>
        הדוחות שלי
      </h1>
      <p className="muted" style={{ marginBottom: 24 }}>כל דוחות הבדיקה שהעלית, מהחדש לישן.</p>
      {error && <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>}
      {reports.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 48, background: 'var(--white)', borderRadius: 'var(--radius-xl)', border: '1px solid var(--neutral-200)' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--neutral-300)', display: 'block', marginBottom: 12 }}>inbox</span>
          <p className="muted">עדיין לא העלית דוחות. <Link to="/upload" style={{ fontWeight: 600 }}>העלה דוח ראשון</Link>.</p>
        </div>
      ) : (
        <table className="report-table">
          <thead>
            <tr><th>רכב</th><th>תאריך בדיקה</th><th>ציון המלצה</th><th>מצב תיקון</th><th>מחיר נוכחי</th><th>סטטוס</th><th></th></tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r.id}>
                <td>
                  {r.license_plate}
                  {(r.make || r.model) && <span className="muted"> · {r.make || ''} {r.model || ''}</span>}
                </td>
                <td>{r.inspection_date}</td>
                <td>{r.score != null ? <ScoreBadge score={Number(r.score)} /> : '—'}</td>
                <td><RepairBadge status={r.repair_status} /></td>
                <td style={{ fontWeight: 700, color: 'var(--secondary-dark)' }}>₪{Number(r.current_price).toFixed(2)}</td>
                <td><StatusBadge status={r.status} /></td>
                <td>
                  <div className="repair-actions">
                    <Link to={`/reports/${r.id}`} className="btn-sm">
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>visibility</span>
                      צפה
                    </Link>
                    <Link to={`/reports/${r.id}/edit`} className="btn-sm" style={{ background: 'var(--neutral-100)', color: 'var(--neutral-700)', boxShadow: 'none' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>edit</span>
                      ערוך
                    </Link>
                    {r.status !== 'disabled' && (
                      <button type="button" className="btn-link" onClick={() => handleDelete(r.id)} style={{ fontSize: 13 }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>delete</span>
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
  return (
    <span className={`score-badge ${cls}`}>
      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>speed</span>
      {score.toFixed(0)}%
    </span>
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
