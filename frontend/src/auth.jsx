import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser]     = useState(null)
  const [loading, setLoading] = useState(true)

  // Enrich the raw Supabase auth user with the profile row (role, credit_balance, full_name)
  async function loadProfile(authUser) {
    if (!authUser) { setUser(null); return }
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, role, credit_balance')
      .eq('id', authUser.id)
      .single()
    setUser({ id: authUser.id, email: authUser.email, ...(profile ?? {}) })
  }

  useEffect(() => {
    // Restore session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      loadProfile(session?.user ?? null).finally(() => setLoading(false))
    })

    // Keep in sync with Supabase auth state changes (login / logout / token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      loadProfile(session?.user ?? null)
    })

    return () => subscription.unsubscribe()
  }, [])

  async function login(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      const msg = error.message || 'אימייל או סיסמה שגויים'
      const e = new Error(msg)
      e.status = 401
      throw e
    }
    await loadProfile(data.user)
    return user
  }

  async function register(email, password, full_name) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name } },
    })
    if (error) throw new Error(error.message || 'שגיאה בהרשמה')
    // If email confirmation is required, session is null
    if (!data.session) {
      throw new Error('נשלח אליך מייל אישור — אשר את הכתובת ואז התחבר.')
    }
    if (data.user) await loadProfile(data.user)
  }

  async function logout() {
    await supabase.auth.signOut()
    setUser(null)
  }

  async function refreshUser() {
    const { data: { user: authUser } } = await supabase.auth.getUser()
    await loadProfile(authUser)
  }

  return (
    <AuthContext.Provider value={{ user, login, register, logout, refreshUser, loading }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
