import { Link, Navigate, useParams } from "react-router-dom";
import { getLesson } from "../lessons";
import { VocabularySection } from "../components/VocabularySection";
import { ListeningSection } from "../components/ListeningSection";
import { PracticeSection } from "../components/PracticeSection";
import { FinalListeningSection } from "../components/FinalListeningSection";

export function LessonPage() {
  const { lessonId } = useParams();
  const lesson = getLesson(lessonId);

  if (!lesson) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="app">
      <header className="hero">
        <nav className="lesson-nav">
          <Link to="/" className="lesson-nav-back">
            ← All courses
          </Link>
        </nav>
        {lesson.headerImageUrl && (
          <img
            className="hero-header-image"
            src={lesson.headerImageUrl}
            alt={lesson.headerImageAlt ?? lesson.title}
          />
        )}
        <h1>{lesson.title}</h1>
        <p className="hero-subtitle">{lesson.subtitle}</p>
        {lesson.briefing && (
          <div className="hero-briefing-wrap">
            {lesson.briefingDate && (
              <time className="hero-briefing-date" dateTime={lesson.briefingDate}>
                {lesson.briefingDate}
              </time>
            )}
            <p className="hero-briefing">{lesson.briefing}</p>
          </div>
        )}
      </header>

      <main className="layout" key={lesson.id}>
        <VocabularySection lesson={lesson} />
        <ListeningSection lesson={lesson} title="2. First Listening" />
        <PracticeSection lesson={lesson} />
        <FinalListeningSection lesson={lesson} />
      </main>
    </div>
  );
}
