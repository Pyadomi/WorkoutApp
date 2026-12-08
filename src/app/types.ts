// Tipos TypeScript para o Forge Tracker

export interface User {
  id: string
  email: string
  name: string
  username: string
  bio: string
  instagram?: string
  avatar?: string
  weight?: string
  height?: string
  age?: string
  created_at?: string
}

export interface Exercise {
  id: string
  name: string
  sets: number
  repsTarget: string
  restSeconds?: number
  notes?: string
}

export interface WorkoutDay {
  id: string
  name: string
  exercises: Exercise[]
}

export interface Cycle {
  id: string
  name: string
  description?: string
  weeks: number
  days: WorkoutDay[]
  user_id: string
  is_active?: boolean
  sort_order?: number
  created_at?: string
  updated_at?: string
}

export interface SetData {
  id?: string
  session_exercise_id?: string
  set_number?: number
  is_extra?: boolean
  weight: string
  reps: string
  completed?: boolean
  completed_at?: string | null
  created_at?: string
}

export interface SessionExercise {
  id: string
  session_id: string
  original_exercise_id?: string | null
  exercise_name: string
  planned_sets: number
  reps_target: string
  rest_seconds?: number | null
  notes?: string | null
  position: number
  session_sets: SetData[]
}

export interface Session {
  id: string
  cycle_id?: string | null
  day_id?: string | null
  week: number
  completed: boolean
  status: "in_progress" | "completed" | "cancelled"
  date?: string | null
  notes?: string | null
  sets_data?: Record<string, SetData[]>
  user_id: string
  cycle_name_snapshot: string
  day_name_snapshot: string
  started_at: string
  completed_at?: string | null
  duration_seconds?: number | null
  created_at: string
  session_exercises: SessionExercise[]
}

export interface Comment {
  id: string
  author: string
  author_name: string
  text: string
  created_at: string
}

export interface Post {
  id: string
  user_id: string
  user_avatar?: string
  user_name: string
  user_tag: string
  date: string
  workout_name: string
  caption: string
  photo?: string
  likes: number
  has_liked: boolean
  comments: Comment[]
  created_at?: string
}

export interface Following {
  id?: string
  user_id: string
  following_user_id: string
  following_username: string
  following_name: string
  following_avatar?: string
  following_bio?: string
  following_instagram?: string
  created_at?: string
}
