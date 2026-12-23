import { Play } from 'lucide-react';
import exerciseVideos from '../data/exerciseVideos.json';
import { safeHttpsUrl } from '../utils/appState';

interface VideoEntry {
  url: string;
  title?: string | null;
  verified?: boolean;
}

const VIDEOS = exerciseVideos as Record<string, VideoEntry>;

export function exerciseVideoUrl(exerciseId: string, exerciseName: string): string {
  const entry = VIDEOS[exerciseId];
  const safe = safeHttpsUrl(entry?.url);
  if (safe) return safe;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `bodybuilding.com ${exerciseName}`
  )}`;
}

export function ExerciseVideoLink({
  exerciseId,
  exerciseName
}: {
  exerciseId: string;
  exerciseName: string;
}) {
  const entry = VIDEOS[exerciseId];
  return (
    <a
      className="exercise-video-link"
      href={exerciseVideoUrl(exerciseId, exerciseName)}
      target="_blank"
      rel="noopener noreferrer"
      title={entry?.title ?? `${exerciseName} form video on Bodybuilding.com (YouTube)`}
      aria-label={`Watch form video for ${exerciseName} on Bodybuilding.com YouTube`}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="exercise-video-play" aria-hidden="true">
        <Play size={13} fill="currentColor" />
      </span>
      Watch form video · Bodybuilding.com
    </a>
  );
}
