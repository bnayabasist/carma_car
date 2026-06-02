import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'

const EMPTY = {
  license_plate: '',
  make: '',
  model: '',
  year: '',
  inspection_date: '',
  base_price: '',
  findings: '',
}

export default function UploadPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const payload = {
        license_plate: form.license_plate.trim(),
        inspection_date: form.inspection_date,
        findings: form.findings,
        base_price: parseFloat(form.base_price),
        make: form.make || null,
        model: form.model || null,
        year: form.year ? parseInt(form.year, 10) : null,
      }
      const report = await api.uploadReport(payload)
      navigate(`/reports/${report.id}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="form-page wide">
      <h1>העלאת דוח בדיקה</h1>
      <form onSubmit={handleSubmit}>
        <label>
          מספר רישוי
          <input value={form.license_plate} onChange={(e) => update('license_plate', e.target.value)} required />
        </label>
        <div className="row">
          <label>
            יצרן
            <input value={form.make} onChange={(e) => update('make', e.target.value)} />
          </label>
          <label>
            דגם
            <input value={form.model} onChange={(e) => update('model', e.target.value)} />
          </label>
          <label>
            שנה
            <input type="number" value={form.year} onChange={(e) => update('year', e.target.value)} />
          </label>
        </div>
        <div className="row">
          <label>
            תאריך בדיקה
            <input
              type="date"
              value={form.inspection_date}
              onChange={(e) => update('inspection_date', e.target.value)}
              required
            />
          </label>
          <label>
            מחיר בסיס (₪)
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={form.base_price}
              onChange={(e) => update('base_price', e.target.value)}
              required
            />
          </label>
        </div>
        <label>
          ממצאים
          <textarea
            rows={8}
            value={form.findings}
            onChange={(e) => update('findings', e.target.value)}
            required
            minLength={10}
            placeholder="פרטו את ממצאי הבדיקה. ציון ההמלצה מחושב אוטומטית מתוך הטקסט."
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={loading}>
          {loading ? 'מעלה…' : 'העלה דוח'}
        </button>
      </form>
    </div>
  )
}
