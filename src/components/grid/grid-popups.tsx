import { LatePopup } from "~/components/late-popup";
import { late } from "~/lib/ohmtools/late";
import { AllDayList } from "./all-day-list";
import { Details } from "./details";
import { showLitBlocks } from "./lit-blocks";
import { ModuleDialog } from "./module-dialog";

const picker = late(() => import("./week-picker"));

export function GridPopups() {
  showLitBlocks();
  return (
    <>
      <Details />
      <AllDayList />
      <LatePopup kind="calendar" part={() => picker()?.WeekPicker} />
      <LatePopup kind="module" part={() => ModuleDialog} />
    </>
  );
}
