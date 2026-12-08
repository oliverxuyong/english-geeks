import { useEffect } from "react";
import { Route, Routes } from "react-router-dom";
import "./App.css";
import { LessonIndexPage } from "./pages/LessonIndexPage";
import { LessonPage } from "./pages/LessonPage";

function App() {
  useEffect(() => {
    function blockButtonContextMenu(event) {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest("button");
      if (!button || button.closest(".word-line")) return;
      event.preventDefault();
    }

    document.addEventListener("contextmenu", blockButtonContextMenu);
    return () => document.removeEventListener("contextmenu", blockButtonContextMenu);
  }, []);

  return (
    <Routes>
      <Route path="/" element={<LessonIndexPage />} />
      <Route path="/:lessonId" element={<LessonPage />} />
    </Routes>
  );
}

export default App;
