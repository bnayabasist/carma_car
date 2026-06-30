import { useState } from 'react'
import { supabase, callFn, calculateDynamicPrice, computeRepairStatus } from '../lib/supabase'
import RepairBadge from '../components/RepairBadge.jsx'

export default function OwnerRepairPage() {
  const [plate, setPlate]           = useState('')
  const [vehicle, setVehicle]       = useState(null)
  const [reports, setReports]       = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [nationalId, setNationalId] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile]             = useState(null)
  const [error, setError]           = useState('')
  const [msg, setMsg]               = useState('')
  const [searching, setSearching]   = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSearch(e) {
    e.preventDefault()
    setError('')
    setMsg('')
    setVehicle(null)
    setReports([])
    setSelectedId(null)
    setSearching(true)
    try {
      const { data: v, error: vErr } = await supabase
        .from('vehicles')
        .select('id, license_plate, make, model, year')
        .eq('license_plate', plate.trim().toUpperCase())
        .single()

      if (vErr || !v) { setError('לא נמצא רכב עם מספר רישוי זה.'); return }

      const { data: raws } = await supabase
        .from('inspection_reports')
        .select('id, inspection_date, score, base_price, status, repair_proofs(status)')
        .eq('vehicle_id', v.id)
        .eq('status', 'active')

      const previews = (raws ?? []).map((r) => ({
        id: r.id,
        inspection_date: r.inspection_date,
        score: r.score,
        current_price: calculateDynamicPrice(r.base_price, r.inspection_date),
        repair_status: computeRepairStatus(r.repair_proofs, r.score),
      }))

      setVehicle(v)
      setReports(previews)
      if (previews.length === 0) setError('לא נמצאו דוחות פעילים לרכב זה.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSearching(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMsg('')
    if (!selectedId) { setError('בחרו את הדוח שאת תקלותיו תיקנתם.'); return }
    if (!file) { setError('צרפו קובץ PDF של הוכחת התיקון.'); return }
    if (file.type !== 'application/pdf') { setError('הקובץ חייב להיות מסוג PDF.'); return }

    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('report_id', selectedId)
      fd.append('license_plate', plate.trim())
      fd.append('national_id', nationalId.trim())
      if (description) fd.append('description', description)
      fd.append('file', file)

      await callFn('submit-repair', { formData: fd })
      setMsg('הוכחת התיקון נשלחה! הדוח יסומן "ממתין לאישור" עד שמנהל יאשר אותו.')
      setNationalId('')
      setDescription('')
      setFile(null)
      setSelectedId(null)

      // Refresh badges
      const { data: raws } = await supabase
        .from('inspection_reports')
        .select('id, inspection_date, score, base_price, status, repair_proofs(status)')
        .eq('vehicle_id', vehicle.id)
        .eq('status', 'active')

      setReports((raws ?? []).map((r) => ({
        id: r.id,
        inspection_date: r.inspection_date,
        score: r.score,
        current_price: calculateDynamicPrice(r.base_price, r.inspection_date),
        repair_status: computeRepairStatus(r.repair_proofs, r.score),
      })))
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="form-page wide">
      <h1>אזור בעלי רכב — הוכחת תיקון</h1>
      <p className="muted">חפשו את הרכב לפי מספר רישוי, בחרו את הדוח שאת תקלותיו תיקנתם, והעלו אסמכתא (PDF) יחד עם מספר ת.ז לאימות. ההגשה תיבדק ותאושר על ידי מנהל.</p>

      <form onSubmit={handleSearch} className="search-form">
        <input value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="מספר רישוי" required />
        <button type="submit" disabled={searching}>{searching ? 'מחפש…' : 'חפש דוחות'}</button>
      </form>

      {error && <p className="error">{error}</p>}
      {msg && <p className="success">{msg}</p>}

      {vehicle && reports.length > 0 && (
        <form onSubmit={handleSubmit}>
          <h2>{vehicle.make || 'רכב'} {vehicle.model || ''} · {vehicle.license_plate}</h2>
          <table className="report-table">
            <thead><tr><th></th><th>תאריך בדיקה</th><th>ציון</th><th>מצב תיקון</th></tr></thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td><input type="radio" name="report" checked={selectedId === r.id} onChange={() => setSelectedId(r.id)} style={{ width: 'auto' }} /></td>
                  <td>{r.inspection_date}</td>
                  <td>{r.score != null ? `${Number(r.score).toFixed(0)}%` : '—'}</td>
                  <td><RepairBadge status={r.repair_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <label>מספר ת.ז (לאימות זהות הבעלים)<input value={nationalId} onChange={(e) => setNationalId(e.target.value)} required minLength={5} maxLength={20} /></label>
          <label>קובץ הוכחת תיקון (PDF, עד 10MB)<input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files[0] || null)} required /></label>
          <label>תיאור התיקון (אופציונלי)<textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="מה תוקן ברכב?" /></label>
          <button type="submit" disabled={submitting}>{submitting ? 'שולח…' : 'שלח הוכחת תיקון'}</button>
        </form>
      )}
    </div>
  )
}
