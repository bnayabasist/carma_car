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
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (file && file.type !== 'application/pdf') {
      setError('הקובץ חייב להיות מסוג PDF.')
      return
    }

    setLoading(true)
    try {
      const fd = new FormData()
      fd.append('license_plate', form.license_plate.trim())
      fd.append('inspection_date', form.inspection_date)
      fd.append('findings', form.findings)
      fd.append('base_price', form.base_price)
      // Only send optional fields when filled, so the backend gets null (not "").
      if (form.make) fd.append('make', form.make)
      if (form.model) fd.append('model', form.model)
      if (form.year) fd.append('year', form.year)
      if (file) fd.append('file', file)

      const report = await api.uploadReport(fd)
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
        <label>
          קובץ PDF של הדוח (אופציונלי, עד 10MB)
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setFile(e.target.files[0] || null)}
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
