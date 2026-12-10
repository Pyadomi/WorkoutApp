import { createHashRouter, Navigate } from "react-router"
import WorkoutApp from "./WorkoutApp"

export const router = createHashRouter([
  { path: "/", Component: WorkoutApp },
  { path: "/search", Component: WorkoutApp },
  { path: "/profile/:username", Component: WorkoutApp },
  { path: "/post/:postId", Component: WorkoutApp },
  { path: "*", element: <Navigate to="/" replace /> },
])
