import { ScoreJobForm } from "./score-job-form";

export default function ScorePage() {
  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">Score a job</h1>
      <p className="text-sm text-gray-400 mb-6">
        Paste a job description, read the extracted requirements and tech stack,
        then pick a resume and score. Mark as applied when you want full tracking
        in Jobs and Applications.
      </p>
      <ScoreJobForm />
    </div>
  );
}
