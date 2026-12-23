import type { Schemas } from "@/lib/api/browser";

type Item = Schemas["CharacterItemView"];
type Look = Schemas["CharacterLook"];

export const SLOTS = ["skin", "hair", "hairColor", "outfit", "accessory", "background"] as const;

/** Вещи примерки, которые ещё не открыты: сохранить персонажа можно, только когда их нет. */
export function lockedItems(look: Look, items: Item[]): Item[] {
  return items.filter((i) => !i.owned && SLOTS.some((slot) => slot === i.slot && look[slot] === i.id));
}
