import { useState, useEffect } from 'react'
import { supabase } from '../supabaseClient'

export const useAuth = () => {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Récupérer la session actuelle
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchProfile(session.user.id)
      } else {
        setLoading(false)
      }
    })

    // Écouter les changements d'authentification
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchProfile(session.user.id)
      } else {
        setProfile(null)
        setLoading(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const fetchProfile = async (userId) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) throw error
      setProfile(data)
    } catch (error) {
      console.error('Erreur lors de la récupération du profil:', error)
    } finally {
      setLoading(false)
    }
  }

  const signUp = async (email, password, fullName, role, teacherCode = null) => {
    try {
      // Créer le compte Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
      })

      if (authError) throw authError

      // Créer le profil
      const profileData = {
        id: authData.user.id,
        email,
        full_name: fullName,
        role,
        is_validated: false, // Toujours false au début
      }

      // Si c'est un élève, ajouter le code prof
      if (role === 'student' && teacherCode) {
        // Trouver la prof avec ce code
        const { data: teacher, error: teacherError } = await supabase
          .from('profiles')
          .select('id')
          .eq('teacher_code', teacherCode)
          .eq('role', 'teacher')
          .single()

        if (teacherError || !teacher) {
          throw new Error('Code professeur invalide')
        }

        profileData.linked_teacher_id = teacher.id
      }

      // Si c'est une prof, générer un code unique
      if (role === 'teacher') {
        profileData.teacher_code = generateTeacherCode()
      }

      const { error: profileError } = await supabase
        .from('profiles')
        .insert([profileData])

      if (profileError) throw profileError

      return { success: true, message: 'Inscription réussie. En attente de validation.' }
    } catch (error) {
      return { success: false, message: error.message }
    }
  }

  const signIn = async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) throw error

      // Vérifier si le compte est validé
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('is_validated')
        .eq('id', data.user.id)
        .single()

      if (profileError) throw profileError

      if (!profileData.is_validated) {
        await supabase.auth.signOut()
        return { success: false, message: 'Votre compte n\'a pas encore été validé par l\'administrateur.' }
      }

      return { success: true }
    } catch (error) {
      return { success: false, message: error.message }
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  return {
    user,
    profile,
    loading,
    signUp,
    signIn,
    signOut,
  }
}

// Générer un code prof unique (6 caractères alphanumériques)
const generateTeacherCode = () => {
  return Math.random().toString(36).substring(2, 8).toUpperCase()
}
