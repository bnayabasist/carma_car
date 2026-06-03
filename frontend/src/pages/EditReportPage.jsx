import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'

export default function EditReportPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    api
      .getReport(id)
      .then((r) =>
        setForm({
          findings: r.findings,
          base_price: String(r.base_price),
          inspection_date: r.inspection_date,
        }),
      )
      .catch((e) =>
        setError(
          e.status === 403
            ? 'אין לך הרשאה לערוך דוח זה.'
            : e.status === 404
              ? 'הדוח לא נמצא.'
              : e.message,
        ),
      )
  }, [id])

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.updateReport(id, {
        findings: form.findings,
        base_price: form.base_price,
        inspection_date: form.inspection_date,
      })
      navigate(`/reports/${id}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (error && !form) return <p className="error">{error}</p>
  if (!form) return <p className="muted">טוען…</p>

  return (
    <div className="form-page wide">
      <h1>עריכת דוח #{id}</h1>
      <p className="muted">הציון מחושב מחדש אוטומטית מהממצאים המעודכנים.</p>
      <form onSubmit={handleSubmit}>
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
          />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="repair-actions">
          <button type="submit" disabled={loading}>
            {loading ? 'שומר…' : 'שמור שינויים'}
          </button>
          <button type="button" className="btn-link" onClick={() => navigate(`/reports/${id}`)}>
            ביטול
          </button>
        </div>
      </form>
    </div>
  )
}
