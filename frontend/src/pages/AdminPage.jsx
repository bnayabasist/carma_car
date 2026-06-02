import { useEffect, useState } from 'react'
import { api } from '../api'

export default function AdminPage() {
  const [reports, setReports] = useState([])
  const [users, setUsers] = useState([])
  const [error, setError] = useState('')

  async function loadReports() {
    try {
      setReports(await api.adminReports())
    } catch (e) {
      setError(e.message)
    }
  }

  async function loadUsers() {
    try {
      setUsers(await api.adminUsers())
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    loadReports()
    loadUsers()
  }, [])

  async function changeStatus(id, status) {
    setError('')
    try {
      await api.adminUpdateReport(id, status)
      await loadReports()
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div>
      <h1>ניהול</h1>
      {error && <p className="error">{error}</p>}

      <h2>דוחות ({reports.length})</h2>
      <table className="report-table">
        <thead>
          <tr>
            <th>#</th>
            <th>רכב</th>
            <th>תאריך</th>
            <th>ציון</th>
            <th>סטטוס</th>
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.id}>
              <td>{r.id}</td>
              <td>{r.vehicle_id}</td>
              <td>{r.inspection_date}</td>
              <td>{r.score != null ? `${Number(r.score).toFixed(0)}%` : '—'}</td>
              <td>
                <select value={r.status} onChange={(e) => changeStatus(r.id, e.target.value)}>
                  <option value="active">active</option>
                  <option value="disabled">disabled</option>
                  <option value="pending">pending</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>משתמשים ({users.length})</h2>
      <table className="report-table">
        <thead>
          <tr>
            <th>#</th>
            <th>שם</th>
            <th>אימייל</th>
            <th>תפקיד</th>
            <th>יתרה</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.id}</td>
              <td>{u.full_name}</td>
              <td>{u.email}</td>
              <td>{u.role}</td>
              <td>₪{Number(u.credit_balance).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
