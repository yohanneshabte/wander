/**
 * Single source for health-safety copy. Warnings and pointers only: never
 * benefits, dosages, temperatures, eligibility, or regulatory claims.
 * See docs/HEALTH.md before adding text here.
 */
export const HEALTH_NOTICE = {
  heading: "Health notice",
  summary:
    "Wander is a booking and personal-log tool. It gives no medical advice and makes no health claims.",
  points: [
    "Health claims from providers, products, or anywhere else may be medically unverified or impossible to verify. Treat them with caution.",
    "Heat, cold, immersion, compression, light, and magnetic-field sessions, devices, and clinical services can carry risks for some people.",
    "Read each provider's own safety and eligibility information, and ask them before you book.",
    "If you have a medical condition, are pregnant, or take medication, talk to a qualified health professional first. Follow their advice and the provider's rules over anything shown here.",
    "Stop if you feel unwell. In an emergency, call your local emergency number.",
  ],
  short:
    "No medical advice or health claims here. Benefits described by providers may be unverified. Read their own safety information and ask a qualified professional before you go.",
} as const;
