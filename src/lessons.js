import { lesson001 } from "./data/lesson001";
import { lesson002 } from "./data/lesson002";
import { lesson003 } from "./data/lesson003";
import { lesson004 } from "./data/lesson004";

export const LESSONS = {
  lesson001,
  lesson002,
  lesson003,
  lesson004,
};

/** Ordered list for the index page and navigation. */
export const LESSON_LIST = [lesson001, lesson002, lesson003, lesson004];

export function getLesson(lessonId) {
  return LESSONS[lessonId] ?? null;
}
