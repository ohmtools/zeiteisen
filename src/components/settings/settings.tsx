import {
  Archive,
  ArchiveRestore,
  Bug,
  FolderOpen,
  Info,
  Library,
  Link,
  RefreshCw,
  Save,
  Settings2,
  Trash2,
} from "@lucide/solid";
import { createEffect, createSignal, For } from "solid-js";

import { Brand } from "~/components/header/brand";
import { hideMissed } from "~/components/late-popup";
import { Area } from "~/components/ohmtools/area";
import { GitHubLink } from "~/components/ohmtools/github-link";
import { LanguageTabs } from "~/components/ohmtools/language-tabs";
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { saveFile } from "~/lib/export/save-file";
import { readBackup } from "~/lib/files/backup";
import { pickFiles } from "~/lib/import/pick-files";
import type { CatalogMode } from "~/lib/model/catalog";
import { LANGUAGES } from "~/lib/ohmtools/language";
import { languageName } from "~/lib/ohmtools/language-name";
import { late } from "~/lib/ohmtools/late";
import { createStep } from "~/lib/ohmtools/steps";
import { toast } from "~/lib/ohmtools/toasts";
import { updateNow } from "~/lib/start/update-now";
import data from "~/lib/texts/data.json";
import header from "~/lib/texts/header.json";
import model from "~/lib/texts/model.json";
import { useApp } from "~/state/app";
import { heldBackup } from "~/state/backup";
import type { CatalogState } from "~/state/catalog";
import { chooseLanguage, language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import type { Open } from "~/state/open";

import { version } from "../../../package.json";
import { GroupHeading } from "./group-heading";
import { askNext } from "./load-own-files";
import { GROUP, HINT } from "./look";
import { OwnFilesSection } from "./own-files-section";
import { Row } from "./row";
import { SettingsPopups } from "./settings-popups";

const text = textsOf(data);
const sayHeader = textsOf(header);
const sayModel = textsOf(model);

const MODES = {
  ignore: { label: "modeIgnore", text: "modeIgnoreText" },
  auto: { label: "modeAuto", text: "modeAutoText" },
  freeze: { label: "modeFreeze", text: "modeFreezeText" },
} as const;

const GeneralSection = () => (
  <div class={GROUP}>
    <GroupHeading>{text("language")}</GroupHeading>
    <LanguageTabs
      label={text("language")}
      locales={LANGUAGES}
      value={language()}
      onValueChange={chooseLanguage}
    />
    <p class={HINT}>{text("colourSchemeHint")}</p>
  </div>
);

function CatalogSection() {
  const { open } = useApp();
  const { catalog } = useLater();
  const mode = () => catalog.setting().mode;
  const chooseMode = (mode: CatalogMode) => {
    if (catalog.change({ mode }).hasRemovedDates)
      toast(text("catalogDatesRemoved"));
  };
  return (
    <>
      <div class={GROUP}>
        <GroupHeading>{text("catalogMode")}</GroupHeading>
        <Tabs value={mode()} onValueChange={chooseMode}>
          <TabsList
            aria-label={text("catalogMode")}
            class="h-auto w-full flex-wrap"
          >
            <For each={Object.keys(MODES) as CatalogMode[]}>
              {(one) => (
                <TabsTrigger value={one}>{text(MODES[one].label)}</TabsTrigger>
              )}
            </For>
          </TabsList>
        </Tabs>
        <p class={HINT}>{text(MODES[mode()].text)}</p>
      </div>
      <div class={GROUP}>
        <GroupHeading>{text("catalogSource")}</GroupHeading>
        <Row
          icon={Link}
          label={text("catalogAddress")}
          note={catalog.ownAddress() !== null && text("catalogAddressOwn")}
          onClick={() => open.show({ kind: "catalogAddress" })}
        />
      </div>
    </>
  );
}

async function loadBackup(open: Open) {
  const [file] = await pickFiles(".backup");
  const backup = readBackup(file.text);
  if (backup) askNext(open, { kind: "loadBackup", backup });
  else toast.error(sayModel("noBackup"));
}

function BackupSection() {
  const { open } = useApp();
  return (
    <>
      <div class={GROUP}>
        <Row
          icon={Save}
          label={text("saveBackup")}
          onClick={() => saveFile(heldBackup())}
        />
        <Row
          icon={ArchiveRestore}
          label={text("loadBackup")}
          onClick={() => void loadBackup(open)}
        />
        <p class={HINT}>{text("backupHint")}</p>
      </div>
      <div class={GROUP}>
        <Row
          icon={Trash2}
          label={text("deleteData")}
          class="text-destructive hover:text-destructive"
          onClick={() => open.show({ kind: "deleteData" })}
        />
      </div>
    </>
  );
}

function AboutSection() {
  const { open } = useApp();
  const [isUpdating, setUpdating] = createSignal(false);
  const update = async () => {
    setUpdating(true);
    const result = await updateNow();
    if (result === "loadsAnew") return;
    setUpdating(false);
    if (result === "upToDate") toast.success(text("upToDate"));
    else toast.error(text("updateNoServer"));
  };
  return (
    <div class={GROUP}>
      <div class="flex flex-wrap items-center gap-2">
        <Brand isAlone />
        <span class="font-mono text-xs text-muted-foreground">
          {`v${version}`}
        </span>
        <GitHubLink
          href="https://github.com/ohmtools/zeiteisen"
          label={text("sourceCode")}
        />
      </div>
      <p class="text-sm">{text("dataStaysHere")}</p>
      <Row
        icon={RefreshCw}
        label={text("updateApp")}
        isBusy={isUpdating()}
        onClick={() => void update()}
      />
      <Row
        icon={Bug}
        label={text("debugInfo")}
        onClick={() => open.show({ kind: "debugInfo" })}
      />
    </div>
  );
}

/** Says what of the catalog became another, also what another tab has read. */
function sayNews({ news }: CatalogState) {
  createEffect(
    () => ({
      news: news(),
      dates: text("catalogDatesUpdated"),
      locations: text("catalogLocationsUpdated"),
      degreePrograms: text("catalogDegreeProgramsUpdated"),
    }),
    ({ news, ...texts }, before) => {
      if (!news || news === before?.news) return;
      for (const kind of ["dates", "locations", "degreePrograms"] as const)
        if (news[kind]) toast.success(texts[kind]);
    },
  );
}

/** What the design draws them with */
const area = late(() => import("~/components/ohmtools/area-parts"));

export function Settings() {
  const { settings } = useApp().open;
  hideMissed(() => settings.open() && !area(), settings.hide);
  const { catalog, ownFiles } = useLater();
  sayNews(catalog);
  const step = createStep();
  /** The dialog has the section itself beside its list. */
  const onPage = <T,>(note: T) => (step() === "wide" ? undefined : note);
  const noteOnOwnFiles = () => {
    const count =
      Number(catalog.sources().datesManual) +
      Number(ownFiles.locations() !== null) +
      ownFiles.degreePrograms().length;
    if (!count) return undefined;
    return count === 1 ? text("ownFile") : text("ownFilesCount", { count });
  };
  return (
    <>
      <Area
        {...settings.area}
        title={sayHeader("settings")}
        sections={[
          {
            value: "general",
            icon: Settings2,
            label: text("general"),
            note: onPage(languageName(language())),
            content: GeneralSection,
          },
          {
            value: "ownFiles",
            icon: FolderOpen,
            label: text("ownFiles"),
            note: onPage(noteOnOwnFiles()),
            content: OwnFilesSection,
          },
          {
            value: "catalog",
            icon: Library,
            label: text("catalog"),
            note: onPage(text(MODES[catalog.setting().mode].label)),
            content: CatalogSection,
          },
          {
            value: "backup",
            icon: Archive,
            label: text("backup"),
            content: BackupSection,
          },
          {
            value: "about",
            icon: Info,
            label: text("about"),
            note: onPage(<span class="font-mono">{`v${version}`}</span>),
            content: AboutSection,
          },
        ]}
      />
      <SettingsPopups />
    </>
  );
}
