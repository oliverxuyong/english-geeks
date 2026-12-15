import { lesson001 } from "./data/lesson001";
import { lesson002 } from "./data/lesson002";
import { lesson003 } from "./data/lesson003";
import { lesson004 } from "./data/lesson004";
import { lesson005 } from "./data/lesson005";

export const LESSONS = {
  lesson001,
  lesson002,
  lesson003,
  lesson004,
  lesson005,
};

/** Ordered list for the index page and navigation. */
export const LESSON_LIST = [lesson001, lesson002, lesson003, lesson004, lesson005];

export function getLesson(lessonId) {
  return LESSONS[lessonId] ?? null;
}
