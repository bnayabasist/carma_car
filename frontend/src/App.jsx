import { Routes, Route, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import { useAuth } from './auth.jsx'
import SearchPage from './pages/SearchPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import ReportPage from './pages/ReportPage.jsx'
import UploadPage from './pages/UploadPage.jsx'
import EditReportPage from './pages/EditReportPage.jsx'
import MyReportsPage from './pages/MyReportsPage.jsx'
import OwnerRepairPage from './pages/OwnerRepairPage.jsx'
import PurchasesPage from './pages/PurchasesPage.jsx'
import AdminPage from './pages/AdminPage.jsx'

function Protected({ children, admin = false }) {
  const { user, loading } = useAuth()
  if (loading) return <p className="muted">טוען…</p>
  if (!user) return <Navigate to="/login" replace />
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <>
      <Navbar />
      <main className="container">
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/reports/:id" element={<Protected><ReportPage /></Protected>} />
          <Route path="/reports/:id/edit" element={<Protected><EditReportPage /></Protected>} />
          <Route path="/upload" element={<Protected><UploadPage /></Protected>} />
          <Route path="/my-reports" element={<Protected><MyReportsPage /></Protected>} />
          <Route path="/owner" element={<Protected><OwnerRepairPage /></Protected>} />
          <Route path="/purchases" element={<Protected><PurchasesPage /></Protected>} />
          <Route path="/admin" element={<Protected admin><AdminPage /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  )
}
