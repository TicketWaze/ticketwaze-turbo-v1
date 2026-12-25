"use client";
import { useTranslations } from "next-intl";
import { SelectGroup, SelectItem, SelectLabel } from "@/components/ui/select";
import { CATEGORY_GROUPS, GROUPS } from "@/lib/eventCategories";

const itemClass = "text-[1.4rem] text-deep-100";

/**
 * The choices of a category select, under the name of their group. A list that
 * is not made of categories (the sports of a season) stays flat.
 */
export default function CategoryItems({
  categories,
  label,
}: {
  categories: readonly string[];
  label?: (category: string) => string;
}) {
  const t = useTranslations("Events.create_event.list.inPerson");
  if (label) {
    return categories.map((category) => (
      <SelectItem key={category} value={category} className={itemClass}>
        {label(category)}
      </SelectItem>
    ));
  }
  return GROUPS.map((group) => {
    const items = CATEGORY_GROUPS[group].filter((item) =>
      categories.includes(item),
    );
    if (items.length === 0) return null;
    return (
      <SelectGroup key={group}>
        <SelectLabel className="pt-4 text-[1.2rem] font-medium text-neutral-600">
          {t(`groups.${group}`)}
        </SelectLabel>
        {items.map((item) => (
          <SelectItem key={item} value={item} className={itemClass}>
            {t(`categories.${item}.title`)}
          </SelectItem>
        ))}
      </SelectGroup>
    );
  });
}
