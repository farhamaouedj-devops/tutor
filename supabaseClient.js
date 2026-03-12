import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase, STORAGE_BUCKETS, uploadFile, getPublicUrl } from '../supabaseClient'
import { compressImage, compressAudio, validateFileSize, generateUniqueFileName } from '../utils/fileCompression'
import {
  ArrowLeft, FileText, Image as ImageIcon, Upload, Mic, Send,
  Save, Check, Loader, Camera, Play, Pause, X
} from 'lucide-react'

export default function ExerciseWorkspace() {
  const { assignmentId } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [assignment, setAssignment] = useState(null)
  const [response, setResponse] = useState(null)
  const [textResponse, setTextResponse] = useState('')
  const [saving, setSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [voiceMessages, setVoiceMessages] = useState([])
  const [isRecording, setIsRecording] = useState(false)
  const [loading, setLoading] = useState(true)

  // Refs pour l'audio
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])
  const autoSaveTimerRef = useRef(null)

  useEffect(() => {
    fetchData()

    // S'abonner aux messages vocaux en temps réel
    const channel = supabase
      .channel('voice-messages')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'voice_messages',
          filter: `assignment_id=eq.${assignmentId}`
        },
        (payload) => {
          setVoiceMessages(prev => [...prev, payload.new])
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current)
      }
    }
  }, [assignmentId])

  // Auto-save du texte
  useEffect(() => {
    if (textResponse !== '' && response) {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current)
      }

      autoSaveTimerRef.current = setTimeout(() => {
        saveResponse(false)
      }, 2000) // Sauvegarde après 2 secondes d'inactivité
    }

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current)
      }
    }
  }, [textResponse])

  const fetchData = async () => {
    try {
      // Récupérer l'assignation et l'exercice
      const { data: assignmentData, error: assignmentError } = await supabase
        .from('exercise_assignments')
        .select(`
          *,
          exercise:exercises (
            id,
            title,
            description,
            attachment_url,
            attachment_type
          ),
          student_responses (
            id,
            text_response,
            sketch_url,
            last_saved_at,
            submitted_at
          ),
          corrections (
            id,
            corrected_text,
            annotated_file_url,
            grade,
            comments,
            corrected_at
          )
        `)
        .eq('id', assignmentId)
        .single()

      if (assignmentError) throw assignmentError

      setAssignment(assignmentData)

      // Si une réponse existe déjà
      if (assignmentData.student_responses?.[0]) {
        const existingResponse = assignmentData.student_responses[0]
        setResponse(existingResponse)
        setTextResponse(existingResponse.text_response || '')
        setLastSaved(new Date(existingResponse.last_saved_at))
      } else {
        // Créer une nouvelle réponse
        const { data: newResponse, error: responseError } = await supabase
          .from('student_responses')
          .insert([{
            assignment_id: assignmentId,
            text_response: ''
          }])
          .select()
          .single()

        if (responseError) throw responseError

        setResponse(newResponse)
      }

      // Récupérer les messages vocaux
      const { data: voiceData, error: voiceError } = await supabase
        .from('voice_messages')
        .select('*')
        .eq('assignment_id', assignmentId)
        .order('created_at', { ascending: true })

      if (voiceError) throw voiceError

      setVoiceMessages(voiceData || [])
    } catch (error) {
      console.error('Erreur lors du chargement:', error)
      navigate('/dashboard')
    } finally {
      setLoading(false)
    }
  }

  const saveResponse = async (showNotification = true) => {
    if (!response) return

    setSaving(true)
    try {
      const { error } = await supabase
        .from('student_responses')
        .update({
          text_response: textResponse,
          last_saved_at: new Date().toISOString()
        })
        .eq('id', response.id)

      if (error) throw error

      // Mettre à jour le statut de l'assignation
      if (assignment.status === 'assigned') {
        await supabase
          .from('exercise_assignments')
          .update({ status: 'in_progress' })
          .eq('id', assignmentId)
      }

      setLastSaved(new Date())
      if (showNotification) {
        alert('Réponse sauvegardée !')
      }
    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error)
    } finally {
      setSaving(false)
    }
  }

  const handleImageUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    if (!validateFileSize(file, 5)) {
      alert('Le fichier est trop volumineux (max 5MB)')
      return
    }

    setUploadingImage(true)
    try {
      // Compresser l'image
      const compressed = await compressImage(file)
      const fileName = generateUniqueFileName(file.name)

      // Upload vers Supabase Storage
      await uploadFile(STORAGE_BUCKETS.RESPONSES, fileName, compressed)
      const imageUrl = getPublicUrl(STORAGE_BUCKETS.RESPONSES, fileName)

      // Mettre à jour la réponse
      const { error } = await supabase
        .from('student_responses')
        .update({ sketch_url: imageUrl })
        .eq('id', response.id)

      if (error) throw error

      setResponse({ ...response, sketch_url: imageUrl })
    } catch (error) {
      console.error('Erreur lors de l\'upload:', error)
      alert('Erreur lors de l\'upload de l\'image')
    } finally {
      setUploadingImage(false)
    }
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      })

      mediaRecorderRef.current = mediaRecorder
      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (e) => {
        audioChunksRef.current.push(e.data)
      }

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        await sendVoiceMessage(audioBlob)
        stream.getTracks().forEach(track => track.stop())
      }

      mediaRecorder.start()
      setIsRecording(true)
    } catch (error) {
      console.error('Erreur lors de l\'accès au micro:', error)
      alert('Impossible d\'accéder au microphone')
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  const sendVoiceMessage = async (audioBlob) => {
    try {
      // Compresser l'audio si nécessaire
      const compressed = await compressAudio(audioBlob)
      const fileName = `voice_${Date.now()}.webm`

      // Upload vers Supabase Storage
      await uploadFile(STORAGE_BUCKETS.AUDIO, fileName, compressed)
      const audioUrl = getPublicUrl(STORAGE_BUCKETS.AUDIO, fileName)

      // Créer le message vocal dans la BD
      const { error } = await supabase
        .from('voice_messages')
        .insert([{
          assignment_id: assignmentId,
          sender_id: profile.id,
          audio_url: audioUrl,
          duration_seconds: Math.floor(compressed.size / 16000) // Estimation
        }])

      if (error) throw error
    } catch (error) {
      console.error('Erreur lors de l\'envoi du message vocal:', error)
      alert('Erreur lors de l\'envoi du message vocal')
    }
  }

  const submitExercise = async () => {
    if (!textResponse.trim()) {
      alert('Veuillez écrire une réponse avant de soumettre')
      return
    }

    if (!confirm('Êtes-vous sûr de vouloir soumettre votre devoir ? Vous ne pourrez plus le modifier.')) {
      return
    }

    try {
      // Sauvegarder une dernière fois
      await saveResponse(false)

      // Marquer comme soumis
      const { error: responseError } = await supabase
        .from('student_responses')
        .update({ submitted_at: new Date().toISOString() })
        .eq('id', response.id)

      if (responseError) throw responseError

      const { error: assignmentError } = await supabase
        .from('exercise_assignments')
        .update({ status: 'submitted' })
        .eq('id', assignmentId)

      if (assignmentError) throw assignmentError

      alert('Devoir soumis avec succès !')
      navigate('/dashboard')
    } catch (error) {
      console.error('Erreur lors de la soumission:', error)
      alert('Erreur lors de la soumission')
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader className="w-12 h-12 animate-spin text-primary-600" />
      </div>
    )
  }

  const isSubmitted = assignment?.status === 'submitted' || assignment?.status === 'corrected'
  const correction = assignment?.corrections?.[0]

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigate('/dashboard')}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Retour</span>
            </button>

            <div className="flex items-center gap-3">
              {!isSubmitted && (
                <>
                  <div className="text-sm text-gray-600">
                    {saving ? (
                      <span className="flex items-center gap-2 saving-indicator">
                        <Loader className="w-4 h-4 animate-spin" />
                        Sauvegarde...
                      </span>
                    ) : lastSaved ? (
                      <span className="flex items-center gap-2 text-green-600">
                        <Check className="w-4 h-4" />
                        Sauvegardé
                      </span>
                    ) : null}
                  </div>

                  <button
                    onClick={() => saveResponse(true)}
                    className="btn-secondary flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    Sauvegarder
                  </button>

                  <button
                    onClick={submitExercise}
                    className="btn-primary flex items-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    Soumettre
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Colonne gauche: Énoncé */}
          <div className="space-y-6">
            <div className="card">
              <h1 className="text-2xl font-bold text-gray-900 mb-4">
                {assignment?.exercise?.title}
              </h1>
              <div className="prose prose-sm max-w-none">
                <p className="text-gray-700 whitespace-pre-wrap">
                  {assignment?.exercise?.description}
                </p>
              </div>

              {assignment?.exercise?.attachment_url && (
                <div className="mt-6">
                  <h3 className="text-sm font-medium text-gray-700 mb-3">Pièce jointe</h3>
                  {assignment.exercise.attachment_type === 'pdf' ? (
                    <a
                      href={assignment.exercise.attachment_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                      <FileText className="w-6 h-6 text-red-600" />
                      <span className="text-sm font-medium">Voir le PDF</span>
                    </a>
                  ) : (
                    <img
                      src={assignment.exercise.attachment_url}
                      alt="Pièce jointe"
                      className="w-full rounded-lg border"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Correction si disponible */}
            {correction && (
              <div className="card bg-green-50 border-2 border-green-200">
                <h3 className="text-lg font-bold text-green-900 mb-4 flex items-center gap-2">
                  <Check className="w-5 h-5" />
                  Correction
                </h3>

                <div className="mb-4">
                  <div className="text-center p-4 bg-white rounded-lg">
                    <div className="text-4xl font-bold text-green-600 mb-1">
                      {correction.grade}
                    </div>
                    <div className="text-sm text-gray-600">/ 20</div>
                  </div>
                </div>

                {correction.comments && (
                  <div className="mb-4">
                    <h4 className="text-sm font-medium text-gray-700 mb-2">Commentaires</h4>
                    <p className="text-sm text-gray-700 bg-white p-3 rounded-lg whitespace-pre-wrap">
                      {correction.comments}
                    </p>
                  </div>
                )}

                {correction.annotated_file_url && (
                  <a
                    href={correction.annotated_file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary w-full text-center"
                  >
                    Voir le document annoté
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Colonne droite: Réponse */}
          <div className="space-y-6">
            <div className="card">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Ma réponse</h2>

              {/* Zone de texte */}
              <div className="mb-4">
                <textarea
                  value={textResponse}
                  onChange={(e) => setTextResponse(e.target.value)}
                  disabled={isSubmitted}
                  className="input-field min-h-[300px] font-mono text-sm"
                  placeholder="Écrivez votre réponse ici..."
                />
              </div>

              {/* Upload de schéma */}
              {!isSubmitted && (
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Ajouter un schéma ou une photo
                  </label>
                  <div className="flex gap-2">
                    <label className="btn-secondary flex items-center gap-2 cursor-pointer flex-1">
                      <Camera className="w-4 h-4" />
                      <span>Prendre une photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleImageUpload}
                        className="hidden"
                        disabled={uploadingImage}
                      />
                    </label>
                    <label className="btn-secondary flex items-center gap-2 cursor-pointer flex-1">
                      <Upload className="w-4 h-4" />
                      <span>Importer</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                        disabled={uploadingImage}
                      />
                    </label>
                  </div>
                  {uploadingImage && (
                    <p className="text-sm text-gray-600 mt-2 flex items-center gap-2">
                      <Loader className="w-4 h-4 animate-spin" />
                      Upload en cours...
                    </p>
                  )}
                </div>
              )}

              {/* Affichage du schéma uploadé */}
              {response?.sketch_url && (
                <div className="mb-4">
                  <div className="relative">
                    <img
                      src={response.sketch_url}
                      alt="Mon schéma"
                      className="w-full rounded-lg border"
                    />
                    {!isSubmitted && (
                      <button
                        onClick={async () => {
                          const { error } = await supabase
                            .from('student_responses')
                            .update({ sketch_url: null })
                            .eq('id', response.id)
                          if (!error) {
                            setResponse({ ...response, sketch_url: null })
                          }
                        }}
                        className="absolute top-2 right-2 p-1 bg-red-600 text-white rounded-full hover:bg-red-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Messages vocaux */}
            <div className="card">
              <h3 className="text-lg font-bold text-gray-900 mb-4">Messages vocaux</h3>

              {!isSubmitted && (
                <div className="mb-4">
                  <button
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`btn-primary w-full flex items-center justify-center gap-2 ${
                      isRecording ? 'recording bg-red-600 hover:bg-red-700' : ''
                    }`}
                  >
                    <Mic className="w-5 h-5" />
                    {isRecording ? 'Arrêter l\'enregistrement' : 'Enregistrer un message vocal'}
                  </button>
                </div>
              )}

              {/* Liste des messages */}
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {voiceMessages.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">
                    Aucun message vocal
                  </p>
                ) : (
                  voiceMessages.map((message) => (
                    <VoiceMessage key={message.id} message={message} currentUserId={profile.id} />
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

// Composant pour afficher un message vocal
function VoiceMessage({ message, currentUserId }) {
  const [playing, setPlaying] = useState(false)
  const audioRef = useRef(null)

  const togglePlay = () => {
    if (audioRef.current) {
      if (playing) {
        audioRef.current.pause()
      } else {
        audioRef.current.play()
      }
      setPlaying(!playing)
    }
  }

  const isFromMe = message.sender_id === currentUserId

  return (
    <div className={`flex ${isFromMe ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`flex items-center gap-2 p-3 rounded-lg max-w-xs ${
          isFromMe ? 'bg-primary-100' : 'bg-gray-100'
        }`}
      >
        <button
          onClick={togglePlay}
          className={`p-2 rounded-full ${
            isFromMe ? 'bg-primary-600 hover:bg-primary-700' : 'bg-gray-600 hover:bg-gray-700'
          } text-white`}
        >
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
        <div className="flex-1">
          <p className="text-xs text-gray-600">
            {isFromMe ? 'Vous' : 'Professeur'}
          </p>
          <p className="text-xs text-gray-500">
            {new Date(message.created_at).toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit'
            })}
          </p>
        </div>
        <audio
          ref={audioRef}
          src={message.audio_url}
          onEnded={() => setPlaying(false)}
          preload="metadata"
        />
      </div>
    </div>
  )
}
