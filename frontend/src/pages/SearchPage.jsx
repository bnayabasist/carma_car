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
    <div className="fade-in">
      <div className="hero">
        <h1>
          <span className="material-symbols-outlined" style={{ fontSize: 40, color: 'var(--primary)', verticalAlign: 'middle', marginLeft: 8 }}>directions_car</span>
          הדוח שישנה את העסקה שלך
        </h1>
        <p className="muted">גלו את ההיסטוריה האמיתית של הרכב לפני הרכישה. דוחות בדיקה מקצועיים ממכונאים מוסמכים.</p>
      </div>

      <form onSubmit={handleSearch} className="search-form">
        <input
          value={plate}
          onChange={(e) => setPlate(e.target.value)}
          placeholder="הכנסו מספר רישוי (לדוגמה: 12345678)"
          required
        />
        <button type="submit" disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>search</span>
          {loading ? 'מחפש…' : 'חפש דוח'}
        </button>
      </form>

      {/* Trust Indicators */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 32, marginBottom: 40, flexWrap: 'wrap' }}>
        <TrustItem icon="verified" text="12,000+ דוחות" />
        <TrustItem icon="engineering" text="בודקים מוסמכים" />
        <TrustItem icon="shield" text="מאובטח 100%" />
      </div>

      {error && <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>}

      {result && (
        <div className="results fade-in">
          <div className="vehicle-card">
            <h2>
              <span className="material-symbols-outlined" style={{ fontSize: 24, color: 'var(--primary)', marginLeft: 8, verticalAlign: 'middle' }}>directions_car</span>
              {result.vehicle.make || 'רכב'} {result.vehicle.model || ''}{' '}
              {result.vehicle.year ? `(${result.vehicle.year})` : ''}
            </h2>
            <p className="muted">מספר רישוי: <strong style={{ color: 'var(--neutral-800)' }}>{result.vehicle.license_plate}</strong></p>
          </div>

          {result.reports.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 32 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 40, display: 'block', marginBottom: 8, color: 'var(--neutral-300)' }}>inbox</span>
              אין דוחות פעילים לרכב זה.
            </p>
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
                    <td style={{ fontWeight: 700, color: 'var(--secondary-dark)' }}>₪{Number(r.current_price).toFixed(2)}</td>
                    <td>
                      {user ? (
                        <Link to={`/reports/${r.id}`} className="btn-sm">
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>visibility</span>
                          צפה / רכוש
                        </Link>
                      ) : (
                        <Link to="/login" className="btn-sm">
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>login</span>
                          התחבר לרכישה
                        </Link>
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
  return (
    <span className={`score-badge ${cls}`}>
      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>speed</span>
      {score.toFixed(0)}%
    </span>
  )
}

function TrustItem({ icon, text }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--neutral-500)', fontSize: 14, fontWeight: 500 }}>
      <span className="material-symbols-outlined" style={{ color: 'var(--secondary)', fontSize: 20, fontVariationSettings: "'FILL' 1" }}>{icon}</span>
      ✓ {text}
    </div>
  )
}
