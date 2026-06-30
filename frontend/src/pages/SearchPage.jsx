import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, calculateDynamicPrice, computeRepairStatus } from '../lib/supabase'
import { useAuth } from '../auth.jsx'
import RepairBadge from '../components/RepairBadge.jsx'

export default function SearchPage() {
  const { user } = useAuth()
  const [plate, setPlate]   = useState('')
  const [result, setResult] = useState(null)
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSearch(e) {
    e.preventDefault()
    setError('')
    setResult(null)
    setLoading(true)
    try {
      const { data: vehicle, error: vErr } = await supabase
        .from('vehicles')
        .select('id, license_plate, make, model, year')
        .eq('license_plate', plate.trim().toUpperCase())
        .single()

      if (vErr || !vehicle) {
        setError('לא נמצא רכב עם מספר רישוי זה.')
        return
      }

      const { data: reports } = await supabase
        .from('inspection_reports')
        .select('id, inspection_date, score, base_price, status, repair_proofs(status)')
        .eq('vehicle_id', vehicle.id)
        .eq('status', 'active')

      const previews = (reports ?? []).map((r) => ({
        id: r.id,
        inspection_date: r.inspection_date,
        score: r.score,
        current_price: calculateDynamicPrice(r.base_price, r.inspection_date),
        repair_status: computeRepairStatus(r.repair_proofs, r.score),
      }))

      setResult({ vehicle, reports: previews })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <div className="hero">
        <h1>שוק דוחות בדיקת רכב</h1>
        <p className="muted">חפשו לפי מספר רישוי וצפו בדוחות בדיקה זמינים, מחירים וציוני המלצה.</p>
      </div>

      <form onSubmit={handleSearch} className="search-form">
        <input
          value={plate}
          onChange={(e) => setPlate(e.target.value)}
          placeholder="מספר רישוי (לדוגמה: 12345678)"
          required
        />
        <button type="submit" disabled={loading}>{loading ? 'מחפש…' : 'חפש'}</button>
      </form>

      {error && <p className="error">{error}</p>}

      {result && (
        <div className="results">
          <div className="vehicle-card">
            <h2>
              {result.vehicle.make || 'רכב'} {result.vehicle.model || ''}{' '}
              {result.vehicle.year ? `(${result.vehicle.year})` : ''}
            </h2>
            <p className="muted">מספר רישוי: {result.vehicle.license_plate}</p>
          </div>

          {result.reports.length === 0 ? (
            <p className="muted">אין דוחות פעילים לרכב זה.</p>
          ) : (
            <table className="report-table">
              <thead>
                <tr>
                  <th>תאריך בדיקה</th>
                  <th>ציון המלצה</th>
                  <th>מצב תיקון</th>
                  <th>מחיר נוכחי</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {result.reports.map((r) => (
                  <tr key={r.id}>
                    <td>{r.inspection_date}</td>
                    <td>{r.score != null ? <ScoreBadge score={Number(r.score)} /> : '—'}</td>
                    <td><RepairBadge status={r.repair_status} /></td>
                    <td>₪{Number(r.current_price).toFixed(2)}</td>
                    <td>
                      {user ? (
                        <Link to={`/reports/${r.id}`} className="btn-sm">צפה / רכוש</Link>
                      ) : (
                        <Link to="/login" className="btn-sm">התחבר לרכישה</Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}

function ScoreBadge({ score }) {
  const cls = score >= 80 ? 'good' : score >= 50 ? 'mid' : 'bad'
  return <span className={`score-badge ${cls}`}>{score.toFixed(0)}%</span>
}
