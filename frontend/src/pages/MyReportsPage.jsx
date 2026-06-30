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
                <td>₪{Number(r.current_price).toFixed(2)}</td>
                <td>{STATUS_LABELS[r.status] || r.status}</td>
                <td>
                  <div className="repair-actions">
                    <Link to={`/reports/${r.id}`} className="btn-sm">צפה</Link>
                    <Link to={`/reports/${r.id}/edit`} className="btn-sm">ערוך</Link>
                    {r.status !== 'disabled' && (
                      <button type="button" className="btn-link" onClick={() => handleDelete(r.id)}>מחק</button>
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
