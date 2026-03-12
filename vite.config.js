import { useState, useEffect } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useNotifications } from '../hooks/useNotifications'
import { supabase, STORAGE_BUCKETS, uploadFile, getPublicUrl } from '../supabaseClient'
import { compressImage, validateFileSize, generateUniqueFileName } from '../utils/fileCompression'
import {
  LogOut, Bell, Plus, Users, BookOpen, FileText, Image as ImageIcon,
  Upload, X, Loader, Copy, CheckCircle, MessageSquare
} from 'lucide-react'

export default function TeacherDashboard() {
  const { signOut, profile } = useAuth()
  const { unreadCount } = useNotifications(profile?.id)
  const [students, setStudents] = useState([])
  const [exercises, setExercises] = useState([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [codeCopied, setCodeCopied] = useState(false)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      // Récupérer les élèves liés
      const { data: studentsData, error: studentsError } = await supabase
        .from('profiles')
        .select('*')
        .eq('linked_teacher_id', profile.id)
        .eq('is_validated', true)
        .order('full_name')

      if (studentsError) throw studentsError

      // Récupérer les exercices
      const { data: exercisesData, error: exercisesError } = await supabase
        .from('exercises')
        .select(`
          *,
          exercise_assignments (
            id,
            student_id,
            status,
            student:profiles (full_name)
          )
        `)
        .eq('teacher_id', profile.id)
        .order('created_at', { ascending: false })

      if (exercisesError) throw exercisesError

      setStudents(studentsData || [])
      setExercises(exercisesData || [])
    } catch (error) {
      console.error('Erreur lors du chargement des données:', error)
    } finally {
      setLoading(false)
    }
  }

  const copyTeacherCode = () => {
    navigator.clipboard.writeText(profile.teacher_code)
    setCodeCopied(true)
    setTimeout(() => setCodeCopied(false), 2000)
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
              <h1 className="text-2xl font-bold text-gray-900">Espace Professeur</h1>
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
        {/* Code Professeur */}
        <div className="card mb-8 bg-gradient-to-r from-primary-50 to-primary-100 border border-primary-200">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="font-semibold text-gray-900 mb-1">Votre code professeur</h3>
              <p className="text-sm text-gray-600 mb-2">
                Partagez ce code avec vos élèves pour qu'ils puissent s'inscrire
              </p>
              <div className="inline-flex items-center gap-2 bg-white px-4 py-2 rounded-lg border-2 border-primary-300">
                <span className="text-2xl font-bold font-mono text-primary-600">
                  {profile.teacher_code}
                </span>
              </div>
            </div>
            <button
              onClick={copyTeacherCode}
              className="btn-primary flex items-center gap-2"
            >
              {codeCopied ? (
                <>
                  <CheckCircle className="w-4 h-4" />
                  Copié !
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  Copier
                </>
              )}
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Élèves</p>
                <p className="text-3xl font-bold text-primary-600">{students.length}</p>
              </div>
              <Users className="w-12 h-12 text-primary-200" />
            </div>
          </div>
          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Exercices</p>
                <p className="text-3xl font-bold text-blue-600">{exercises.length}</p>
              </div>
              <BookOpen className="w-12 h-12 text-blue-200" />
            </div>
          </div>
          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">En attente</p>
                <p className="text-3xl font-bold text-orange-600">
                  {exercises.reduce((acc, ex) => 
                    acc + (ex.exercise_assignments?.filter(a => a.status === 'submitted').length || 0), 0
                  )}
                </p>
              </div>
              <MessageSquare className="w-12 h-12 text-orange-200" />
            </div>
          </div>
        </div>

        {/* Liste des élèves */}
        <div className="mb-8">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Mes élèves</h2>
          {students.length === 0 ? (
            <div className="card text-center py-8 text-gray-500">
              Aucun élève inscrit avec votre code
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {students.map((student) => (
                <div key={student.id} className="card hover:shadow-lg transition-shadow">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center">
                      <span className="text-primary-600 font-bold text-lg">
                        {student.full_name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-gray-900 truncate">
                        {student.full_name}
                      </h3>
                      <p className="text-sm text-gray-600 truncate">{student.email}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Exercices */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">Exercices créés</h2>
            <button
              onClick={() => setShowCreateModal(true)}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="w-5 h-5" />
              Créer un exercice
            </button>
          </div>

          {exercises.length === 0 ? (
            <div className="card text-center py-12">
              <BookOpen className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 mb-4">Aucun exercice créé</p>
              <button
                onClick={() => setShowCreateModal(true)}
                className="btn-primary inline-flex items-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Créer mon premier exercice
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {exercises.map((exercise) => (
                <ExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  students={students}
                  onUpdate={fetchData}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Modal de création d'exercice */}
      {showCreateModal && (
        <CreateExerciseModal
          students={students}
          teacherId={profile.id}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false)
            fetchData()
          }}
        />
      )}
    </div>
  )
}

// Composant carte d'exercice
function ExerciseCard({ exercise, students, onUpdate }) {
  const [showAssignModal, setShowAssignModal] = useState(false)

  const assignedCount = exercise.exercise_assignments?.length || 0
  const submittedCount = exercise.exercise_assignments?.filter(a => a.status === 'submitted').length || 0

  return (
    <div className="card">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex-1">
          <h3 className="font-semibold text-gray-900 text-lg mb-2">{exercise.title}</h3>
          <p className="text-gray-600 text-sm mb-3">{exercise.description}</p>
          
          {exercise.attachment_url && (
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
              {exercise.attachment_type === 'pdf' ? (
                <FileText className="w-4 h-4" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
              <span>Pièce jointe: {exercise.attachment_type?.toUpperCase()}</span>
            </div>
          )}

          <div className="flex items-center gap-4 text-sm">
            <span className="text-gray-600">
              Assigné à {assignedCount} élève{assignedCount !== 1 ? 's' : ''}
            </span>
            {submittedCount > 0 && (
              <span className="text-orange-600 font-medium">
                {submittedCount} à corriger
              </span>
            )}
          </div>
        </div>

        <button
          onClick={() => setShowAssignModal(true)}
          className="btn-primary text-sm"
        >
          Assigner
        </button>
      </div>

      {exercise.exercise_assignments?.length > 0 && (
        <div className="border-t pt-3">
          <p className="text-xs text-gray-500 mb-2">Assigné à:</p>
          <div className="flex flex-wrap gap-2">
            {exercise.exercise_assignments.map((assignment) => (
              <span
                key={assignment.id}
                className={`text-xs px-2 py-1 rounded-full ${
                  assignment.status === 'submitted'
                    ? 'bg-orange-100 text-orange-800'
                    : assignment.status === 'corrected'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-gray-100 text-gray-800'
                }`}
              >
                {assignment.student?.full_name}
              </span>
            ))}
          </div>
        </div>
      )}

      {showAssignModal && (
        <AssignExerciseModal
          exercise={exercise}
          students={students}
          onClose={() => setShowAssignModal(false)}
          onSuccess={() => {
            setShowAssignModal(false)
            onUpdate()
          }}
        />
      )}
    </div>
  )
}

// Modal de création d'exercice (simplifié - voir fichier complet dans la suite)
function CreateExerciseModal({ students, teacherId, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    selectedStudents: []
  })
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)

    try {
      let attachmentUrl = null
      let attachmentType = null

      // Upload du fichier si présent
      if (file) {
        if (file.type.startsWith('image/')) {
          const compressed = await compressImage(file)
          const fileName = generateUniqueFileName(file.name)
          await uploadFile(STORAGE_BUCKETS.EXERCISES, fileName, compressed)
          attachmentUrl = getPublicUrl(STORAGE_BUCKETS.EXERCISES, fileName)
          attachmentType = 'image'
        } else {
          const fileName = generateUniqueFileName(file.name)
          await uploadFile(STORAGE_BUCKETS.EXERCISES, fileName, file)
          attachmentUrl = getPublicUrl(STORAGE_BUCKETS.EXERCISES, fileName)
          attachmentType = 'pdf'
        }
      }

      // Créer l'exercice
      const { data: exercise, error: exerciseError } = await supabase
        .from('exercises')
        .insert([{
          teacher_id: teacherId,
          title: formData.title,
          description: formData.description,
          attachment_url: attachmentUrl,
          attachment_type: attachmentType
        }])
        .select()
        .single()

      if (exerciseError) throw exerciseError

      // Assigner aux élèves sélectionnés
      if (formData.selectedStudents.length > 0) {
        const assignments = formData.selectedStudents.map(studentId => ({
          exercise_id: exercise.id,
          student_id: studentId
        }))

        const { error: assignError } = await supabase
          .from('exercise_assignments')
          .insert(assignments)

        if (assignError) throw assignError
      }

      onSuccess()
    } catch (error) {
      console.error('Erreur lors de la création:', error)
      alert('Erreur lors de la création de l\'exercice')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-gray-900">Créer un exercice</h2>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
              <X className="w-6 h-6" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Titre de l'exercice *
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="input-field"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description / Consigne *
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="input-field min-h-[120px]"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Pièce jointe (PDF ou Image)
              </label>
              <input
                type="file"
                accept="application/pdf,image/*"
                onChange={(e) => setFile(e.target.files[0])}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Assigner aux élèves
              </label>
              <div className="space-y-2 max-h-48 overflow-y-auto border rounded-lg p-3">
                {students.map((student) => (
                  <label key={student.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.selectedStudents.includes(student.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setFormData({
                            ...formData,
                            selectedStudents: [...formData.selectedStudents, student.id]
                          })
                        } else {
                          setFormData({
                            ...formData,
                            selectedStudents: formData.selectedStudents.filter(id => id !== student.id)
                          })
                        }
                      }}
                      className="rounded"
                    />
                    <span className="text-sm">{student.full_name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <button type="button" onClick={onClose} className="btn-secondary flex-1">
                Annuler
              </button>
              <button type="submit" disabled={loading} className="btn-primary flex-1">
                {loading ? 'Création...' : 'Créer l\'exercice'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

// Modal d'assignation simplifiée
function AssignExerciseModal({ exercise, students, onClose, onSuccess }) {
  const [selectedStudents, setSelectedStudents] = useState([])
  const [loading, setLoading] = useState(false)

  const assignedIds = exercise.exercise_assignments?.map(a => a.student_id) || []
  const availableStudents = students.filter(s => !assignedIds.includes(s.id))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)

    try {
      const assignments = selectedStudents.map(studentId => ({
        exercise_id: exercise.id,
        student_id: studentId
      }))

      const { error } = await supabase
        .from('exercise_assignments')
        .insert(assignments)

      if (error) throw error

      onSuccess()
    } catch (error) {
      console.error('Erreur lors de l\'assignation:', error)
      alert('Erreur lors de l\'assignation')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-bold">Assigner l'exercice</h3>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="space-y-2 max-h-64 overflow-y-auto mb-4">
              {availableStudents.length === 0 ? (
                <p className="text-gray-500 text-sm">Tous les élèves ont déjà cet exercice</p>
              ) : (
                availableStudents.map((student) => (
                  <label key={student.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedStudents.includes(student.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedStudents([...selectedStudents, student.id])
                        } else {
                          setSelectedStudents(selectedStudents.filter(id => id !== student.id))
                        }
                      }}
                      className="rounded"
                    />
                    <span className="text-sm">{student.full_name}</span>
                  </label>
                ))
              )}
            </div>

            <div className="flex gap-3">
              <button type="button" onClick={onClose} className="btn-secondary flex-1">
                Annuler
              </button>
              <button
                type="submit"
                disabled={loading || selectedStudents.length === 0}
                className="btn-primary flex-1"
              >
                {loading ? 'Assignation...' : 'Assigner'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
