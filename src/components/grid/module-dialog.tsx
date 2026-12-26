import type { JSX } from "@solidjs/web";
import { createEffect, createMemo, Show } from "solid-js";

import type { PopupProps } from "~/components/late-popup";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import { nameInFull } from "~/lib/grid/details";
import { moduleOf } from "~/lib/modules";
import common from "~/lib/texts/common.json";
import details from "~/lib/texts/details.json";
import { useApp } from "~/state/app";
import { inLanguage, language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";

const text = textsOf({ ...details, ...common });

export function ModuleDialog(props: PopupProps<"module">) {
  const { open } = useApp();
  const { catalog } = useLater();
  const lesson = () => props.popup.about.entry.lesson;
  const module = createMemo(() => moduleOf(lesson(), catalog.degreePrograms()));
  // Else it would open again by itself once the module is back.
  createEffect(
    () => props.isOpen && module() === undefined,
    (isGone) => {
      if (isGone) open.hide();
    },
  );
  const number = (value: number) =>
    new Intl.NumberFormat(language()).format(value);
  return (
    <PopupDialog
      open={props.isOpen && module() !== undefined}
      title={nameInFull(lesson(), module(), language())}
      onCancel={open.hide}
      footer={
        <Button variant="secondary" onClick={open.hide}>
          {text("close")}
        </Button>
      }
    >
      <Show when={module()}>
        {(module) => (
          <div class="flex flex-col gap-4 wrap-anywhere">
            <p class="text-muted-foreground">
              {`${text("moduleCode")}: ${module().code}`}
            </p>
            <Part title={text("weeklyHours")}>
              <p>
                {text("hoursLecture", { hours: number(module().sws.lecture) })}
              </p>
              <p>
                {text("hoursExercise", {
                  hours: number(module().sws.exercise),
                })}
              </p>
              <p>
                {text("hoursLaboratory", {
                  hours: number(module().sws.laboratory),
                })}
              </p>
            </Part>
            <Show when={module().lp !== undefined}>
              <Part title={text("credits")}>
                <p>{number(module().lp!)}</p>
              </Part>
            </Show>
            <Part title={text("description")}>
              <p class="whitespace-pre-line">
                {inLanguage(module().description)}
              </p>
            </Part>
            <Part title={text("exam")}>
              <p class="whitespace-pre-line">{inLanguage(module().test)}</p>
            </Part>
          </div>
        )}
      </Show>
    </PopupDialog>
  );
}

const Part = (props: { title: string; children: JSX.Element }) => (
  <section>
    <h3 class="font-medium">{props.title}</h3>
    {props.children}
  </section>
);
