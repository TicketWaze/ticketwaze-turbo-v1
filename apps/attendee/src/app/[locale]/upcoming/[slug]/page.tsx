import { sanitizeRichHtml } from "@ticketwaze/ui/sanitize";
import AttendeeLayout from "@/components/Layouts/AttendeeLayout";
import MoreInfoDialog from "@/components/activity/MoreInfoDialog";
import ContactInfo from "@/components/activity/ContactInfo";
import { auth } from "@/lib/auth";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import EventActions from "./EventActions";
import VerifiedOrganisationCheckMark from "@/components/VerifiedOrganisationCheckMark";
import { Link, redirect } from "@/i18n/navigation";
import MapComponent from "./MapComponent";
import { RouteSquare, Warning2 } from "iconsax-reactjs";
import TicketViewer from "./TicketViewer";
import { Event, Ticket } from "@ticketwaze/typescript-config";
import BackButton from "@/components/shared/BackButton";
import Separator from "@/components/shared/Separator";
import ReturnFreeTicketView from "./ReturnFreeTicketView";
import { extractIdFromSlug, slugify } from "@/lib/Slugify";
import { notFound } from "next/navigation";
import ReturnPaidTicketView from "./ReturnPaidTicketView";
import CheckoutEmailAlert from "./CheckoutEmailAlert";
import EventImageLightbox from "@/components/shared/EventImageLightbox";
import { isChangeWindowOpen } from "@/lib/changeRefundWindow";

export default async function UpcomingEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { slug } = await params;
  const { from } = await searchParams;
  const isFromCheckout = from === "checkout";
  const eventId = extractIdFromSlug(slug);
  const t = await getTranslations("Event");
  const session = await auth();
  const eventRequest = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/events/upcoming/${eventId}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session?.user.accessToken}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
    },
  );
  const eventResponse = await eventRequest.json();
  // GetUpcomingEvent uses firstOrFail and 404s for ended/deleted events, so the
  // response may not contain `event`. Bail to the not-found page instead of
  // crashing on `event.organisation` / `event.eventTicketTypes[0]`.
  const event: Event | undefined = eventResponse?.event;
  if (!eventRequest.ok || !event) {
    notFound();
  }
  const organisation = event.organisation;
  const tickets: Ticket[] = event.tickets ?? [];

  // This page shows the signed-in user's OWN tickets. With none (a stale link, or
  // someone who only bought for other people) there is nothing to show and the
  // ticket viewer below would throw, so send them to the public event page.
  if (tickets.length === 0) {
    redirect({
      href: `/explore/${slugify(event.eventName, event.eventId)}`,
      locale: await getLocale(),
    });
  }

  /**
   * The organiser moved this event under its buyers. For a short window that
   * overrides both of the usual bars — the seven-day cutoff and the ticket type
   * being non-refundable — so the return option has to be offered even when
   * `isRefundable` is false, or the refund the API now permits is unreachable.
   */
  const changeWindowOpen = isChangeWindowOpen(event);
  const canReturnPaid =
    !event.isFree &&
    (event.eventTicketTypes[0]?.isRefundable || changeWindowOpen);

  const favoriteRequest = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/events/${event.eventId}/favorite`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session?.user.accessToken}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
    },
  );
  const favoriteResponse = await favoriteRequest.json().catch(() => ({}));

  const isOnline = event.eventCategory === "meet";
  const hasCoordinates =
    Number.isFinite(event.location?.lat) &&
    Number.isFinite(event.location?.lng);

  return (
    <AttendeeLayout title={event.eventName}>
      <BackButton text={t("back")} />
      {isFromCheckout && <CheckoutEmailAlert />}

      {event.deletionStatus === "pending_deletion" && (
        <div className="flex items-start gap-4 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4">
          <Warning2
            size="22"
            color="#b45309"
            variant="Bulk"
            className="shrink-0 mt-[2px]"
          />
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-[1.4rem] leading-8 text-amber-800">
              This event is scheduled for deletion
            </span>
            <p className="text-[1.3rem] leading-7 text-amber-700">
              The organiser has requested to delete this event and may still
              cancel that request. If the event is deleted, you will be fully
              refunded for your tickets. Please note that service fees are
              non-refundable.
            </p>
          </div>
        </div>
      )}

      {event.deletionStatus === "deleted" && (
        <div className="flex items-start gap-4 rounded-2xl border border-red-300 bg-red-50 px-5 py-4">
          <Warning2
            size="22"
            color="#b91c1c"
            variant="Bulk"
            className="shrink-0 mt-[2px]"
          />
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-[1.4rem] leading-8 text-red-800">
              This event has been deleted
            </span>
            <p className="text-[1.3rem] leading-7 text-red-700">
              This event no longer exists. If you purchased tickets, the
              organiser will refund you the ticket price. Please note that
              service fees are non-refundable.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[29fr_23fr] w-full ">
        <span className="font-primary font-medium text-[2.6rem] leading-12 text-black mb-4">
          {event.eventName}
        </span>
        <div className={"flex items-center justify-between w-full"}>
          <div className={"flex items-center gap-4"}>
            {organisation?.profileImageUrl ? (
              <Image
                src={organisation.profileImageUrl}
                width={35}
                height={35}
                alt={organisation.organisationName}
                className="rounded-full"
              />
            ) : (
              <span className="w-14 h-14 flex items-center justify-center bg-black rounded-full text-white uppercase font-medium text-[2.2rem] leading-12 font-primary">
                {organisation?.organisationName.slice()[0]?.toUpperCase()}
              </span>
            )}
            <div className={"flex flex-col"}>
              <span
                className={"font-normal text-[1.4rem] leading-8 text-deep-200"}
              >
                {organisation.organisationName}{" "}
                {organisation.isVerified && <VerifiedOrganisationCheckMark />}
              </span>
            </div>
          </div>
          <Link
            href={`/organisations/${slugify(organisation.organisationName, organisation.organisationId)}`}
            className="border-2 py-[7.5px] px-6 lg:px-12 rounded-[100px] border-black font-semibold text-[1.5rem] "
          >
            {t("viewProfile")}
          </Link>
        </div>
      </div>
      <main className="w-full gap-8 flex flex-col lg:grid lg:grid-cols-[29fr_23fr] lg:min-h-0 lg:overflow-y-auto lg:h-full">
        {/* Left column content */}
        <div className="flex flex-col gap-8 lg:overflow-y-auto min-h-0">
          <EventImageLightbox
            src={event.eventImageUrl}
            alt={event.eventName}
            width={580}
            height={298}
          />

          <EventActions
            event={event}
            isFavorite={favoriteResponse?.isFavorite}
            moreInfo={
              isOnline ? undefined : (
                <MoreInfoDialog
                  aboutHtml={event.eventDescription}
                  email={organisation.organisationEmail}
                  phone={organisation.organisationPhoneNumber}
                  website={organisation.organisationWebsite}
                />
              )
            }
          />
          <Separator />

          {/* Figma: in person, the map; online, About + Contact (no venue).
              In person, About and Contact live in ⋯ → More information. */}
          {!isOnline && hasCoordinates && (
            <div className="flex flex-col gap-8">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[1.6rem] leading-8 text-deep-200">
                  {t("direction")}
                </span>
                <Link
                  href={`https://www.google.com/maps/search/?api=1&query=${event.location.lat},${event.location.lng}`}
                  target="_blank"
                  className="group flex items-center gap-4 text-[1.6rem] leading-8 text-primary-500"
                >
                  {t("open")}{" "}
                  <RouteSquare
                    variant="Bulk"
                    color="#E45B00"
                    size={20}
                    className="transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              </div>
              <MapComponent location={event.location} />
            </div>
          )}
          {isOnline && (
            <>
              <div className="flex flex-col gap-4">
                <span className="font-semibold text-[1.6rem] leading-8 text-deep-100">
                  {t("about")}
                </span>
                <div
                  className="rich-text text-[1.6rem] font-sans leading-10 text-neutral-700"
                  dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(event.eventDescription) }}
                />
              </div>
              <Separator />
              <ContactInfo
                email={organisation.organisationEmail}
                phone={organisation.organisationPhoneNumber}
                website={organisation.organisationWebsite}
              />
            </>
          )}

          <div className="flex flex-col gap-2">
            {/* <div></div>
            <div></div>
            <div></div> */}
            <div className=" flex-col w-full gap-3 hidden lg:flex">
              {changeWindowOpen && (
                <div className="flex flex-col items-start gap-4 border p-4 rounded-2xl border-neutral-300">
                  <Warning2 size="24" color="#737C8A" variant="Bulk" />
                  <div>
                    <p className="text-[1.2rem] leading-8 text-neutral-800">
                      {t("changeRefundWindowNotice")}
                    </p>
                  </div>
                </div>
              )}
              {event.eventTicketTypes[0]?.isRefundable && event.isFree && (
                <div className="flex flex-col items-start gap-4 border p-4 rounded-2xl border-neutral-300">
                  <Warning2 size="24" color="#737C8A" variant="Bulk" />
                  <div>
                    <p className="text-[1.2rem] leading-8 text-neutral-800">
                      {t("freeTicketReturnWarning")}
                    </p>
                  </div>
                </div>
              )}
              {event.eventTicketTypes[0]?.isRefundable && event.isFree && (
                <ReturnFreeTicketView ticket={tickets[0]} />
              )}
              {canReturnPaid && (
                <ReturnPaidTicketView
                  tickets={tickets}
                  eventDays={event.eventDays}
                  changeWindowOpen={changeWindowOpen}
                />
              )}
            </div>

            <div></div>
            <div></div>
            <div></div>
          </div>

          {/* Tickets on mobile */}
          <div className="lg:hidden flex flex-col gap-4">
            <TicketViewer tickets={tickets} event={event} />
          </div>
          <div className="flex lg:hidden flex-col w-full gap-3 ">
            {changeWindowOpen && (
              <div className="flex flex-col items-start gap-4 border p-4 rounded-2xl border-neutral-300">
                <Warning2 size="24" color="#737C8A" variant="Bulk" />
                <div>
                  <p className="text-[1.2rem] leading-8 text-neutral-800">
                    {t("changeRefundWindowNotice")}
                  </p>
                </div>
              </div>
            )}
            {event.eventTicketTypes[0]?.isRefundable && event.isFree && (
              <div className="flex flex-col items-start gap-4 border p-4 rounded-2xl border-neutral-300">
                <Warning2 size="24" color="#737C8A" variant="Bulk" />
                <div>
                  <p className="text-[1.2rem] leading-8 text-neutral-800">
                    {t("freeTicketReturnWarning")}
                  </p>
                </div>
              </div>
            )}
            {event.eventTicketTypes[0]?.isRefundable && event.isFree && (
              <ReturnFreeTicketView ticket={tickets[0]} />
            )}
            {canReturnPaid && (
              <ReturnPaidTicketView
                tickets={tickets}
                eventDays={event.eventDays}
                changeWindowOpen={changeWindowOpen}
              />
            )}
            <div></div>
            <div></div>
            <div></div>
          </div>
        </div>

        {/* Tickets on desktop (second column) */}
        <div className="hidden lg:flex lg:flex-col lg:overflow-y-auto min-h-0 flex-col gap-20 p-4 pt-0">
          <TicketViewer tickets={tickets} event={event} />
        </div>
      </main>
    </AttendeeLayout>
  );
}
