import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useNotifications } from '../hooks/useNotifications'
import { supabase } from '../supabaseClient'
import {
  LogOut, Bell, BookOpen, Clock, CheckCircle, AlertCircle,
  FileText, Image as ImageIcon, Loader
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { fr } from 'date-fns/locale'

export default function StudentDashboard() {
  const { signOut, profile } = useAuth()
  const { notifications, unreadCount } = useNotifications(profile?.id)
  const navigate = useNavigate()
  const [assignments, setAssignments] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all') // all, assigned, submitted, corrected

  useEffect(() => {
    fetchAssignments()

    // S'abonner aux mises à jour en temps réel
    const channel = supabase
      .channel('student-assignments')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'exercise_assignments',
          filter: `student_id=eq.${profile.id}`
        },
        () => {
          fetchAssignments()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [profile.id])

  const fetchAssignments = async () => {
    try {
      const { data, error } = await supabase
        .from('exercise_assignments')
        .select(`
          *,
          exercise:exercises (
            id,
            title,
            description,
            attachment_url,
            attachment_type,
            created_at
          ),
          student_responses (
            id,
            text_response,
            last_saved_at,
            submitted_at
          ),
          corrections (
            id,
            grade,
            comments,
            corrected_at
          )
        `)
        .eq('student_id', profile.id)
        .order('assigned_at', { ascending: false })

      if (error) throw error

      setAssignments(data || [])
    } catch (error) {
      console.error('Erreur lors du chargement des devoirs:', error)
    } finally {
      setLoading(false)
    }
  }

  const filteredAssignments = assignments.filter(assignment => {
    if (filter === 'all') return true
    if (filter === 'assigned') return assignment.status === 'assigned' || assignment.status === 'in_progress'
    if (filter === 'submitted') return assignment.status === 'submitted'
    if (filter === 'corrected') return assignment.status === 'corrected'
    return true
  })

  const getStatusBadge = (assignment) => {
    const { status } = assignment

    if (status === 'corrected') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-green-100 text-green-800 rounded-full">
          <CheckCircle className="w-3 h-3" />
          Corrigé
        </span>
      )
    }

    if (status === 'submitted') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
          <Clock className="w-3 h-3" />
          En attente de correction
        </span>
      )
    }

    if (status === 'in_progress') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-800 rounded-full">
          <AlertCircle className="w-3 h-3" />
          En cours
        </span>
      )
    }

    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-gray-100 text-gray-800 rounded-full">
        <BookOpen className="w-3 h-3" />
        Nouveau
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
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Mes devoirs</h1>
              <p className="text-sm text-gray-600">{profile?.full_name}</p>
            </div>
            <div className="flex items-center gap-3">
              <button className="relative p-2 text-gray-600 hover:bg-gray-100 rounded-lg">
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="badge absolute -top-1 -right-1">{unreadCount}</span>
                )}
              </button>
              <button onClick={signOut} className="btn-secondary flex items-center gap-2">
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Déconnexion</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="card text-center">
            <p className="text-sm text-gray-600 mb-1">Total</p>
            <p className="text-3xl font-bold text-primary-600">{assignments.length}</p>
          </div>
          <div className="card text-center">
            <p className="text-sm text-gray-600 mb-1">À faire</p>
            <p className="text-3xl font-bold text-orange-600">
              {assignments.filter(a => a.status === 'assigned' || a.status === 'in_progress').length}
            </p>
          </div>
          <div className="card text-center">
            <p className="text-sm text-gray-600 mb-1">En attente</p>
            <p className="text-3xl font-bold text-blue-600">
              {assignments.filter(a => a.status === 'submitted').length}
            </p>
          </div>
          <div className="card text-center">
            <p className="text-sm text-gray-600 mb-1">Corrigés</p>
            <p className="text-3xl font-bold text-green-600">
              {assignments.filter(a => a.status === 'corrected').length}
            </p>
          </div>
        </div>

        {/* Filtres */}
        <div className="flex gap-2 mb-6 overflow-x-auto">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap ${
              filter === 'all'
                ? 'bg-primary-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            Tous
          </button>
          <button
            onClick={() => setFilter('assigned')}
            className={`px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap ${
              filter === 'assigned'
                ? 'bg-primary-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            À faire
          </button>
          <button
            onClick={() => setFilter('submitted')}
            className={`px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap ${
              filter === 'submitted'
                ? 'bg-primary-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            En attente
          </button>
          <button
            onClick={() => setFilter('corrected')}
            className={`px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap ${
              filter === 'corrected'
                ? 'bg-primary-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            Corrigés
          </button>
        </div>

        {/* Liste des devoirs */}
        {filteredAssignments.length === 0 ? (
          <div className="card text-center py-12">
            <BookOpen className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">
              {filter === 'all'
                ? 'Aucun devoir pour le moment'
                : `Aucun devoir dans cette catégorie`}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredAssignments.map((assignment) => (
              <div
                key={assignment.id}
                className="card hover:shadow-lg transition-shadow cursor-pointer"
                onClick={() => navigate(`/exercise/${assignment.id}`)}
              >
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h3 className="font-semibold text-gray-900 text-lg">
                        {assignment.exercise?.title}
                      </h3>
                      {getStatusBadge(assignment)}
                    </div>
                    <p className="text-gray-600 text-sm line-clamp-2 mb-2">
                      {assignment.exercise?.description}
                    </p>

                    {assignment.exercise?.attachment_url && (
                      <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
                        {assignment.exercise.attachment_type === 'pdf' ? (
                          <FileText className="w-4 h-4" />
                        ) : (
                          <ImageIcon className="w-4 h-4" />
                        )}
                        <span>Pièce jointe disponible</span>
                      </div>
                    )}

                    <div className="flex items-center gap-4 text-xs text-gray-500">
                      <span>
                        Assigné {formatDistanceToNow(new Date(assignment.assigned_at), {
                          addSuffix: true,
                          locale: fr
                        })}
                      </span>
                      {assignment.student_responses?.[0]?.last_saved_at && (
                        <span>
                          Dernière sauvegarde {formatDistanceToNow(
                            new Date(assignment.student_responses[0].last_saved_at),
                            { addSuffix: true, locale: fr }
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  {assignment.corrections?.[0] && (
                    <div className="text-center">
                      <div className="text-2xl font-bold text-green-600">
                        {assignment.corrections[0].grade}
                      </div>
                      <div className="text-xs text-gray-500">/ 20</div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button className="btn-primary text-sm">
                    {assignment.status === 'corrected'
                      ? 'Voir la correction'
                      : assignment.status === 'submitted'
                      ? 'Voir ma réponse'
                      : 'Commencer'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
