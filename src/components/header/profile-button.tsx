import { FirstButton } from "~/components/first/buttons";
import { ChevronsUpDown } from "~/components/first/icons";
import header from "~/lib/texts/header.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(header);

/** Opens the menu that `Later.tsx` shows at it. */
export function ProfileButton() {
  const { open, profiles } = useApp();
  const isOpen = () => open.popup()?.kind === "profiles";
  return (
    <FirstButton
      class="-ml-2 min-w-0 shrink! px-2! narrow:max-w-none compact:max-w-56 wide:max-w-80 short:max-w-[min(7rem,25vw)]"
      aria-label={text("profileMenu", { name: profiles.open().name })}
      aria-haspopup="dialog"
      aria-expanded={isOpen() ? "true" : "false"}
      onClick={({ currentTarget }) =>
        isOpen()
          ? open.hide()
          : open.show({ kind: "profiles", anchor: currentTarget })
      }
    >
      <span class="truncate font-semibold">{profiles.open().name}</span>
      <ChevronsUpDown class="text-muted-foreground max-[13rem]:hidden" />
    </FirstButton>
  );
}
