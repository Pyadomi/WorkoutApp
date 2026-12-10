import { createHashRouter } from "react-router"
import WorkoutApp from "./WorkoutApp"

export const router = createHashRouter([
  {
    Component: WorkoutApp,
    children: ["/", "/fichas", "/evolucao", "/historico", "/feed", "/search", "/profile/:username", "/post/:postId", "/alterar-senha", "*"].map(
      (path) => ({ path, element: null }),
    ),
  },
])
