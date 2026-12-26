import * as v from "valibot";

import { LessonSchema } from "./lesson";
import { ProfileSchema } from "./profile";

// The reference values hold everything as it is stored.
export const lessonIn = (stored: unknown) => v.parse(LessonSchema, stored);
export const lessonsIn = (stored: unknown[]) => stored.map(lessonIn);
export const profileIn = (stored: unknown) => v.parse(ProfileSchema, stored);
export const profilesIn = (stored: unknown[]) => stored.map(profileIn);
