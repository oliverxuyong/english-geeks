import { Link } from "react-router-dom";
import { LESSON_LIST } from "../lessons";

export function LessonIndexPage() {
  return (
    <div className="app">
      <header className="hero hero-index">
        <h1>English Geeks</h1>
        <p className="hero-subtitle">英语极客</p>
        <p className="hero-index-intro">选择一课开始练习。</p>
      </header>

      <main className="layout">
        <ul className="lesson-index-list">
          {LESSON_LIST.map((lesson) => (
            <li key={lesson.id}>
              <Link to={`/${lesson.id}`} className="lesson-index-link">
                <h2>{lesson.title}</h2>
                <p>{lesson.subtitle}</p>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
