import { LatePopup } from "~/components/late-popup";
import { late } from "~/lib/ohmtools/late";
import { AllDayList } from "./all-day-list";
import { Details } from "./details";
import { ModuleDialog } from "./module-dialog";

const picker = late(() => import("./week-picker"));

/** What the grid and its bar open */
export const LateGrid = () => (
  <>
    <Details />
    <AllDayList />
    <LatePopup kind="calendar" part={() => picker()?.WeekPicker} />
    <LatePopup kind="module" part={() => ModuleDialog} />
  </>
);
