import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase, callFn } from '../lib/supabase'

// Score computed client-side (same rules as the upload edge function)
const MAJOR_ISSUES = ['engine failure','transmission failure','brake failure','frame damage','flood damage','fire damage','airbag deployed','structural damage','major accident','total loss']
const MINOR_ISSUES = ['rust','corrosion','oil leak','coolant leak','crack','worn','damage','scratch','dent','misfire','vibration','noise','leak','broken','faulty','failed','warning light','check engine']

function calculateScore(findings) {
  const text = findings.toLowerCase()
  let score = 100
  for (const issue of MAJOR_ISSUES) if (text.includes(issue)) score -= 20
  for (const issue of MINOR_ISSUES) if (text.includes(issue)) score -= 7
  return Math.max(0, Math.min(100, score))
}

export default function EditReportPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [form, setForm]     = useState(null)
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    callFn(`get-report?id=${id}`, { method: 'GET' })
      .then((r) => {
        if (r.locked) { setError('אין לך הרשאה לערוך דוח זה.'); return }
        setForm({ findings: r.findings, base_price: String(r.base_price), inspection_date: r.inspection_date })
      })
      .catch((e) => setError(e.status === 404 ? 'הדוח לא נמצא.' : e.message))
  }, [id])

  function update(field, value) { setForm((f) => ({ ...f, [field]: value })) }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const score = calculateScore(form.findings)
      const { error: err } = await supabase
        .from('inspection_reports')
        .update({ findings: form.findings, base_price: parseFloat(form.base_price), inspection_date: form.inspection_date, score })
        .eq('id', id)
      if (err) throw err
      navigate(`/reports/${id}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (error && !form) return <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>
  if (!form) return <p className="muted" style={{ textAlign: 'center', padding: 48 }}><span className="material-symbols-outlined" style={{ fontSize: 32, display: 'block', marginBottom: 8 }}>progress_activity</span>טוען…</p>

  return (
    <div className="form-page wide fade-in">
      <h1>
        <span className="material-symbols-outlined" style={{ fontSize: 28, marginLeft: 8, verticalAlign: 'middle', color: 'var(--primary)' }}>edit_note</span>
        עריכת דוח #{id}
      </h1>
      <p className="muted" style={{ textAlign: 'center', marginBottom: 24 }}>הציון מחושב מחדש אוטומטית מהממצאים המעודכנים.</p>
      <form onSubmit={handleSubmit}>
        <div className="row">
          <label>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--primary)' }}>event</span>
              תאריך בדיקה
            </span>
            <input type="date" value={form.inspection_date} onChange={(e) => update('inspection_date', e.target.value)} required />
          </label>
          <label>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--primary)' }}>payments</span>
              מחיר בסיס (₪)
            </span>
            <input type="number" step="0.01" min="0.01" value={form.base_price} onChange={(e) => update('base_price', e.target.value)} required />
          </label>
        </div>
        <label>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--primary)' }}>fact_check</span>
            ממצאים
          </span>
          <textarea rows={8} value={form.findings} onChange={(e) => update('findings', e.target.value)} required minLength={10} />
        </label>
        {error && <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>}
        <div className="repair-actions" style={{ justifyContent: 'flex-start' }}>
          <button type="submit" disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>save</span>
            {loading ? 'שומר…' : 'שמור שינויים'}
          </button>
          <button type="button" className="btn-link" onClick={() => navigate(`/reports/${id}`)} style={{ padding: '12px 20px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16, marginLeft: 4 }}>undo</span>
            ביטול
          </button>
        </div>
      </form>
    </div>
  )
}
