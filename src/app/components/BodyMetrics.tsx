import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { supabase } from "../supabaseClient"

interface BodyMetricsProps {
  userId: string
}

const classifyBmi = (bmi: number) => {
  if (bmi < 18.5) return "Abaixo do peso"
  if (bmi < 25) return "Peso adequado"
  if (bmi < 30) return "Sobrepeso"
  return "Obesidade"
}

export function BodyMetrics({ userId }: BodyMetricsProps) {
  const [height, setHeight] = useState("")
  const [weight, setWeight] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    const load = async () => {
      const { data, error } = await supabase
        .from("user_body_metrics")
        .select("height_cm,weight_kg")
        .eq("user_id", userId)
        .maybeSingle()
      if (!active) return
      if (error) {
        console.error("Error loading body metrics:", error)
        toast.error("Não foi possível carregar as informações corporais")
      } else if (data) {
        setHeight(String(data.height_cm))
        setWeight(String(data.weight_kg))
      }
      setLoading(false)
    }
    load()
    return () => {
      active = false
    }
  }, [userId])

  const values = useMemo(
    () => ({ height: Number(height), weight: Number(weight) }),
    [height, weight],
  )
  const isValid =
    values.height >= 80 &&
    values.height <= 250 &&
    values.weight >= 20 &&
    values.weight <= 400
  const bmi = isValid ? values.weight / Math.pow(values.height / 100, 2) : null

  const save = async () => {
    if (!isValid) {
      toast.error("Informe altura entre 80 e 250 cm e peso entre 20 e 400 kg")
      return
    }
    setSaving(true)
    try {
      const { error } = await supabase.from("user_body_metrics").upsert(
        {
          user_id: userId,
          height_cm: values.height,
          weight_kg: values.weight,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      if (error) throw error
      toast.success("Informações corporais atualizadas")
    } catch (error) {
      console.error("Error saving body metrics:", error)
      toast.error("Não foi possível salvar as informações corporais")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4">
      <p className="font-mono text-[9px] font-bold uppercase text-[#22a05e]">
        Informações privadas
      </p>
      <h3 className="mt-1 text-sm font-black uppercase text-white">
        Informações corporais
      </h3>
      <p className="mt-1 text-[10px] text-zinc-500">
        Estes dados ficam visíveis apenas para você.
      </p>

      {loading ? (
        <div className="mt-4 h-20 animate-pulse rounded-xl bg-zinc-900" />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label>
              <span className="mb-1 block text-[10px] text-zinc-500">
                Altura (cm)
              </span>
              <input
                type="number"
                min="80"
                max="250"
                step="0.1"
                inputMode="decimal"
                value={height}
                onChange={(event) => setHeight(event.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white outline-none focus:border-[#22a05e]"
              />
            </label>
            <label>
              <span className="mb-1 block text-[10px] text-zinc-500">
                Peso atual (kg)
              </span>
              <input
                type="number"
                min="20"
                max="400"
                step="0.1"
                inputMode="decimal"
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white outline-none focus:border-[#22a05e]"
              />
            </label>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl bg-zinc-900 p-3">
            <div>
              <p className="text-[9px] uppercase text-zinc-500">IMC atual</p>
              <p className="text-lg font-black text-white">
                {bmi ? bmi.toFixed(1) : "—"}
              </p>
            </div>
            <p className="text-right text-xs font-bold text-[#22a05e]">
              {bmi ? classifyBmi(bmi) : "Preencha valores válidos"}
            </p>
          </div>

          <button
            type="button"
            onClick={save}
            disabled={!isValid || saving}
            className="mt-3 w-full rounded-xl bg-[#22a05e] py-3 text-xs font-black text-black disabled:opacity-40"
          >
            {saving ? "SALVANDO..." : "SALVAR INFORMAÇÕES"}
          </button>
        </>
      )}
    </section>
  )
}
