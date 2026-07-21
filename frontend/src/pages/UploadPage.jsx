import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { callFn } from '../lib/supabase'

const EMPTY = { license_plate: '', make: '', model: '', year: '', inspection_date: '', base_price: '', findings: '' }

export default function UploadPage() {
  const navigate = useNavigate()
  const [form, setForm]     = useState(EMPTY)
  const [file, setFile]     = useState(null)
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)

  function update(field, value) { setForm((f) => ({ ...f, [field]: value })) }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (file && file.type !== 'application/pdf') { setError('הקובץ חייב להיות מסוג PDF.'); return }

    setLoading(true)
    try {
      const fd = new FormData()
      fd.append('license_plate', form.license_plate.trim())
      fd.append('inspection_date', form.inspection_date)
      fd.append('findings', form.findings)
      fd.append('base_price', form.base_price)
      if (form.make)  fd.append('make', form.make)
      if (form.model) fd.append('model', form.model)
      if (form.year)  fd.append('year', form.year)
      if (file)       fd.append('file', file)

      const report = await callFn('upload-report', { formData: fd })
      navigate(`/reports/${report.id}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="form-page wide fade-in">
      <h1>
        <span className="material-symbols-outlined" style={{ fontSize: 28, marginLeft: 8, verticalAlign: 'middle', color: 'var(--primary)' }}>upload_file</span>
        העלאת דוח בדיקה
      </h1>
      <p className="muted" style={{ textAlign: 'center', marginBottom: 24 }}>מלאו את פרטי הבדיקה. ציון ההמלצה מחושב אוטומטית מתוך הממצאים.</p>
      <form onSubmit={handleSubmit}>
        <label>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--primary)' }}>pin</span>
            מספר רישוי
          </span>
          <input value={form.license_plate} onChange={(e) => update('license_plate', e.target.value)} required />
        </label>
        <div className="row">
          <label>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--primary)' }}>factory</span>
              יצרן
            </span>
            <input value={form.make} onChange={(e) => update('make', e.target.value)} />
          </label>
          <label>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--primary)' }}>directions_car</span>
              דגם
            </span>
            <input value={form.model} onChange={(e) => update('model', e.target.value)} />
          </label>
          <label>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--primary)' }}>calendar_month</span>
              שנה
            </span>
            <input type="number" value={form.year} onChange={(e) => update('year', e.target.value)} />
          </label>
        </div>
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
          <textarea rows={8} value={form.findings} onChange={(e) => update('findings', e.target.value)} required minLength={10} placeholder="פרטו את ממצאי הבדיקה. ציון ההמלצה מחושב אוטומטית מתוך הטקסט." />
        </label>
        <label>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--primary)' }}>picture_as_pdf</span>
            קובץ PDF של הדוח (אופציונלי, עד 10MB)
          </span>
          <input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
        </label>
        {error && <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>}
        <button type="submit" disabled={loading} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>cloud_upload</span>
          {loading ? 'מעלה…' : 'העלה דוח'}
        </button>
      </form>
    </div>
  )
}
