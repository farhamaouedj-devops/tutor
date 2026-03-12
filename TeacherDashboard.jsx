import { useState, useEffect } from 'react'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../supabaseClient'
import { LogOut, Users, CheckCircle, XCircle, Loader, Shield } from 'lucide-react'

export default function AdminDashboard() {
  const { signOut, profile } = useAuth()
  const [pendingUsers, setPendingUsers] = useState([])
  const [validatedUsers, setValidatedUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(null)

  useEffect(() => {
    fetchUsers()
  }, [])

  const fetchUsers = async () => {
    try {
      // Utilisateurs en attente
      const { data: pending, error: pendingError } = await supabase
        .from('profiles')
        .select('*')
        .eq('is_validated', false)
        .order('created_at', { ascending: false })

      if (pendingError) throw pendingError

      // Utilisateurs validés
      const { data: validated, error: validatedError } = await supabase
        .from('profiles')
        .select('*')
        .eq('is_validated', true)
        .order('created_at', { ascending: false })

      if (validatedError) throw validatedError

      setPendingUsers(pending || [])
      setValidatedUsers(validated || [])
    } catch (error) {
      console.error('Erreur lors du chargement des utilisateurs:', error)
    } finally {
      setLoading(false)
    }
  }

  const validateUser = async (userId) => {
    setActionLoading(userId)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_validated: true })
        .eq('id', userId)

      if (error) throw error

      await fetchUsers()
    } catch (error) {
      console.error('Erreur lors de la validation:', error)
      alert('Erreur lors de la validation du compte')
    } finally {
      setActionLoading(null)
    }
  }

  const rejectUser = async (userId) => {
    if (!confirm('Êtes-vous sûr de vouloir refuser ce compte ?')) return

    setActionLoading(userId)
    try {
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', userId)

      if (error) throw error

      await fetchUsers()
    } catch (error) {
      console.error('Erreur lors du rejet:', error)
      alert('Erreur lors du rejet du compte')
    } finally {
      setActionLoading(null)
    }
  }

  const getRoleBadge = (role) => {
    const styles = {
      admin: 'bg-purple-100 text-purple-800',
      teacher: 'bg-blue-100 text-blue-800',
      student: 'bg-green-100 text-green-800'
    }
    const labels = {
      admin: 'Admin',
      teacher: 'Professeur',
      student: 'Élève'
    }
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[role]}`}>
        {labels[role]}
      </span>
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader className="w-12 h-12 animate-spin text-primary-600" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Shield className="w-8 h-8 text-purple-600" />
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Administration</h1>
                <p className="text-sm text-gray-600">{profile?.full_name}</p>
              </div>
            </div>
            <button onClick={signOut} className="btn-secondary flex items-center gap-2">
              <LogOut className="w-4 h-4" />
              Déconnexion
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">En attente</p>
                <p className="text-3xl font-bold text-orange-600">{pendingUsers.length}</p>
              </div>
              <Users className="w-12 h-12 text-orange-200" />
            </div>
          </div>
          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Validés</p>
                <p className="text-3xl font-bold text-green-600">{validatedUsers.length}</p>
              </div>
              <CheckCircle className="w-12 h-12 text-green-200" />
            </div>
          </div>
          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total</p>
                <p className="text-3xl font-bold text-primary-600">
                  {pendingUsers.length + validatedUsers.length}
                </p>
              </div>
              <Users className="w-12 h-12 text-primary-200" />
            </div>
          </div>
        </div>

        {/* Comptes en attente */}
        <div className="mb-8">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            Comptes en attente de validation
          </h2>
          {pendingUsers.length === 0 ? (
            <div className="card text-center py-8 text-gray-500">
              Aucun compte en attente
            </div>
          ) : (
            <div className="space-y-4">
              {pendingUsers.map((user) => (
                <div key={user.id} className="card">
                  <div className="flex items-center justify-between flex-wrap gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="font-semibold text-gray-900 truncate">
                          {user.full_name}
                        </h3>
                        {getRoleBadge(user.role)}
                      </div>
                      <p className="text-sm text-gray-600 truncate">{user.email}</p>
                      {user.teacher_code && (
                        <p className="text-xs text-gray-500 mt-1">
                          Code prof: <span className="font-mono font-semibold">{user.teacher_code}</span>
                        </p>
                      )}
                      <p className="text-xs text-gray-400 mt-1">
                        Inscrit le: {new Date(user.created_at).toLocaleDateString('fr-FR')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => validateUser(user.id)}
                        disabled={actionLoading === user.id}
                        className="btn-primary flex items-center gap-2 text-sm"
                      >
                        {actionLoading === user.id ? (
                          <Loader className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle className="w-4 h-4" />
                        )}
                        Valider
                      </button>
                      <button
                        onClick={() => rejectUser(user.id)}
                        disabled={actionLoading === user.id}
                        className="btn-danger flex items-center gap-2 text-sm"
                      >
                        <XCircle className="w-4 h-4" />
                        Refuser
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Comptes validés */}
        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-4">Comptes validés</h2>
          {validatedUsers.length === 0 ? (
            <div className="card text-center py-8 text-gray-500">
              Aucun compte validé
            </div>
          ) : (
            <div className="space-y-4">
              {validatedUsers.map((user) => (
                <div key={user.id} className="card">
                  <div className="flex items-center justify-between flex-wrap gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="font-semibold text-gray-900 truncate">
                          {user.full_name}
                        </h3>
                        {getRoleBadge(user.role)}
                      </div>
                      <p className="text-sm text-gray-600 truncate">{user.email}</p>
                      {user.teacher_code && (
                        <p className="text-xs text-gray-500 mt-1">
                          Code prof: <span className="font-mono font-semibold">{user.teacher_code}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
