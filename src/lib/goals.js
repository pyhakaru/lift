// Calorie and macro recommendations. Calories: Mifflin-St Jeor BMR x activity factor, adjusted for the goal.
// Protein and fat per kg of body weight, carbs fill the rest. These are starting points: adjust after
// 2-3 weeks based on how your weight actually moves.
export const ACTIVITY = [
  ['1.375', 'Light', 'Desk job, 2–3 workouts a week'],
  ['1.55', 'Moderate', 'Desk job, 4–5 workouts a week, or on your feet a lot'],
  ['1.725', 'High', 'Physical job, or 6+ hard sessions a week'],
];

export const GOALS = {
  cut: { label: 'Cutting', blurb: 'Lose fat while keeping muscle. About 0.5–1% of body weight per week.', kcal: -0.2, protein: 2.2, fat: 0.8 },
  recomp: { label: 'Recomp', blurb: 'Slowly lose fat and gain muscle at about the same weight. Works best for newer lifters.', kcal: -0.05, protein: 2.2, fat: 0.9 },
  maintain: { label: 'Maintain', blurb: 'Keep your weight steady.', kcal: 0, protein: 1.8, fat: 0.9 },
  bulk: { label: 'Lean bulk', blurb: 'Gain muscle with little fat. About 0.25–0.5% of body weight per week.', kcal: 0.1, protein: 1.8, fat: 1.0 },
};

export function recommend({ sex, age, heightCm, weightKg, activity, goal }) {
  if (!(age > 0 && heightCm > 0 && weightKg > 0)) return null;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'female' ? -161 : 5);
  const tdee = bmr * Number(activity);
  const g = GOALS[goal];
  const kcal = Math.round((tdee * (1 + g.kcal)) / 10) * 10;
  const protein = Math.round(weightKg * g.protein);
  // Fat at least 20% of calories so hormones stay happy.
  const fat = Math.round(Math.max(weightKg * g.fat, (kcal * 0.2) / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat, tdee: Math.round(tdee), bmr: Math.round(bmr) };
}
