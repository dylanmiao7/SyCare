import { request } from './api'

export async function askAI({ patientId, question, slots, audience = 'elder' }) {
  const meds = slots.map(({ med, time, taken }) => ({ name: med.name, dose: med.dose, time, taken }))
  try {
    const { text } = await request('ask', patientId, { question, meds, audience })
    return text || null
  } catch {
    return null
  }
}
