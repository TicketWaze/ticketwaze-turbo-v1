import { Link } from "@/i18n/navigation";
import { ArrowRight2, Icon, Microphone2, People } from "iconsax-reactjs";
import {
  Building2,
  Drama,
  Globe,
  HandCoins,
  Handshake,
  HeartHandshake,
  Laugh,
  Palette,
  PartyPopper,
  Presentation,
  Rocket,
  Trophy,
  Users,
  Utensils,
  Wrench,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import {
  CATEGORY_GROUPS,
  GROUPS,
  type CategoryGroup,
  type EventCategory,
} from "@/lib/eventCategories";

const GROUP_ICONS: Record<CategoryGroup, Icon> = {
  music: Microphone2,
  party: PartyPopper,
  stage: Drama,
  sport: Trophy,
  food: Utensils,
  art: Palette,
  learn: Presentation,
  work: Handshake,
  family: Users,
  community: HeartHandshake,
  outdoors: Globe,
};

/** Those with a drawing of their own; the others take their group's. */
const ICONS: Partial<Record<EventCategory, Icon>> = {
  conference: People,
  comedy: Laugh,
  workshop: Wrench,
  startup: Rocket,
  fundraiser: HandCoins,
  community: Building2,
};

/**
 * The in-person category grid, group by group.
 *
 * Shared because it is reached from two directions: creating an event from
 * scratch, and publishing a teaser that has been sitting on the dashboard. Both
 * end at the same wizard, so both must offer the same categories — keeping one
 * list means a category added here cannot go missing from the other route.
 *
 * `hrefPrefix` is what differs: the picker only appends `/{category}`.
 */
export default async function EventCategoryPicker({
  hrefPrefix,
}: {
  hrefPrefix: string;
}) {
  const t = await getTranslations("Events.create_event.list.inPerson");
  return (
    <div className="flex w-full flex-col gap-10 overflow-y-scroll pb-4">
      {GROUPS.map((group) => (
        <section key={group} className="flex flex-col gap-4">
          <h2 className="font-primary text-[1.8rem] font-medium text-deep-100">
            {t(`groups.${group}`)}
          </h2>
          <ul className="list-3 w-full">
            {CATEGORY_GROUPS[group].map((category) => (
              <li key={category} className="cursor-pointer">
                <EventTypeCardLink
                  Icon={ICONS[category] ?? GROUP_ICONS[group]}
                  href={`${hrefPrefix}/${category}`}
                  label={t(`categories.${category}.title`)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function EventTypeCardLink({
  href,
  Icon,
  label,
}: {
  href: string;
  Icon: Icon;
  label: string;
}) {
  return (
    <Link
      href={href}
      className={
        "py-14 px-6 rounded-[10px] bg-neutral-100 hover:bg-primary-50 flex justify-between transition-all duration-500 cursor-pointer group"
      }
    >
      <div className={"flex items-center gap-6"}>
        <Icon
          size="25"
          className=" transition-all duration-500 stroke-neutral-900 fill-neutral-900 group-hover:stroke-primary-500 group-hover:fill-primary-500"
          variant="Bulk"
        />
        <span
          className={
            "font-primary font-medium text-[2.2rem] transition-all duration-500 leading-12 text-neutral-900 group-hover:text-primary-500"
          }
        >
          {label}
        </span>
      </div>
      <div
        className={
          "w-14 h-14 rounded-full flex items-center justify-center transition-all duration-500 bg-neutral-200 group-hover:bg-primary-100"
        }
      >
        <ArrowRight2
          size="20"
          className=" transition-all duration-500 stroke-neutral-900 fill-neutral-900 group-hover:stroke-primary-500 group-hover:fill-primary-500"
          variant="Bulk"
        />
      </div>
    </Link>
  );
}
